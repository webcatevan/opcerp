"""
Bambu MQTT Client

Direct MQTT connection to a single Bambu printer.
Uses paho-mqtt with TLS (port 8883).
Implements merge-caching for delta-based telemetry and print control
(pause / resume / stop / clear_error).
"""

from __future__ import annotations

import json
import logging
import ssl
import threading
from datetime import datetime, timezone
from typing import Any, Callable, Dict, Optional

from .telemetry import (
    build_live_view,
    deep_merge,
    resolve_print_command,
)

logger = logging.getLogger(__name__)

try:
    import paho.mqtt.client as mqtt

    PAHO_AVAILABLE = True
except ImportError:  # pragma: no cover - exercised when dep missing
    mqtt = None  # type: ignore
    PAHO_AVAILABLE = False


class BambuMQTTClient:
    """
    MQTT client for a single Bambu printer.

    CRITICAL: Uses MERGE pattern - never replaces cache, only updates
    fields that have changed. This preserves data between delta updates.
    """

    def __init__(
        self,
        printer_id: int,
        host: str,
        serial: Optional[str],
        access_code: str,
        on_event: Optional[Callable] = None,
    ):
        if not PAHO_AVAILABLE:
            raise RuntimeError(
                "paho-mqtt is not installed. Add paho-mqtt to requirements."
            )

        self.printer_id = printer_id
        self.host = host
        # Serial can be empty: we learn it from the TLS cert CN or report topic.
        self.serial = (serial or "").strip() or None
        self.access_code = access_code
        self.on_event = on_event

        self.client = mqtt.Client(
            callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
            client_id=f"filaops_{printer_id}",
        )
        self.client.username_pw_set("bblp", access_code)

        # Bambu presents a self-signed cert; LAN-only so CERT_NONE is accepted.
        self.client.tls_set(cert_reqs=ssl.CERT_NONE)
        self.client.tls_insecure_set(True)

        self.client.on_connect = self._on_connect
        self.client.on_disconnect = self._on_disconnect
        self.client.on_message = self._on_message

        self._status_cache: Dict[str, Any] = {}
        self._connected = False
        self._last_message_time: Optional[datetime] = None
        self._previous_gcode_state: Optional[str] = None
        self._seq = 0
        self._seq_lock = threading.Lock()
        self._cache_lock = threading.Lock()

    def _next_seq(self) -> str:
        with self._seq_lock:
            self._seq += 1
            return str(self._seq)

    def connect(self) -> bool:
        """Connect to the printer's MQTT broker."""
        try:
            logger.info(
                "Connecting to printer %s at %s:8883", self.printer_id, self.host
            )
            self.client.connect(self.host, 8883, keepalive=60)
            self.client.loop_start()
            return True
        except Exception as e:
            logger.error("Failed to connect to printer %s: %s", self.printer_id, e)
            return False

    def disconnect(self):
        """Disconnect from the printer."""
        try:
            self.client.loop_stop()
            self.client.disconnect()
        except Exception as e:
            logger.debug("Disconnect cleanup for printer %s: %s", self.printer_id, e)
        self._connected = False
        logger.info("Disconnected from printer %s", self.printer_id)

    def is_connected(self) -> bool:
        return self._connected

    def get_cached_status(self) -> Dict[str, Any]:
        """Merged raw+friendly status (instant, no network)."""
        with self._cache_lock:
            cache = dict(self._status_cache)
        return {
            "printer_id": self.printer_id,
            "connected": self._connected,
            "last_update": (
                self._last_message_time.isoformat() if self._last_message_time else None
            ),
            **cache,
        }

    def get_live_view(self, production_order_id: Optional[int] = None) -> Dict[str, Any]:
        """UI-facing live overlay for AdminPrinters."""
        with self._cache_lock:
            cache = dict(self._status_cache)
        return build_live_view(
            cache,
            printer_id=self.printer_id,
            connected=self._connected,
            last_update=(
                self._last_message_time.isoformat() if self._last_message_time else None
            ),
            production_order_id=production_order_id,
        )

    def request_full_status(self):
        """Request full printer status via pushall (needs known serial)."""
        if not self._connected or not self.serial:
            return
        try:
            request = {
                "pushing": {
                    "sequence_id": self._next_seq(),
                    "command": "pushall",
                    "version": 1,
                    "push_target": 1,
                }
            }
            topic = f"device/{self.serial}/request"
            self.client.publish(topic, json.dumps(request))
            logger.debug("Sent pushall request to printer %s", self.printer_id)
        except Exception as e:
            logger.error("Failed to send pushall to printer %s: %s", self.printer_id, e)

    def _set_serial(self, serial: str, *, source: str) -> None:
        """Record printer serial once known; used for topics + pushall."""
        serial = (serial or "").strip()
        if not serial or serial == self.serial:
            return
        self.serial = serial
        logger.info(
            "Printer %s serial learned via %s: %s",
            self.printer_id,
            source,
            serial,
        )
        if self.on_event:
            self.on_event(
                {
                    "type": "serial_discovered",
                    "printer_id": self.printer_id,
                    "serial": serial,
                    "source": source,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
            )
        # Now that we know the topic, ask for a full snapshot.
        self.request_full_status()

    def _try_learn_serial_from_cert(self) -> None:
        """Bambu LAN cert CN is the device serial (observed on A1/P1/X1)."""
        if self.serial:
            return
        try:
            sock = self.client.socket()
            if sock is None or not hasattr(sock, "getpeercert"):
                return
            der = sock.getpeercert(binary_form=True)
            if not der:
                return
            from cryptography import x509
            from cryptography.hazmat.backends import default_backend

            cert = x509.load_der_x509_certificate(der, default_backend())
            attrs = cert.subject.get_attributes_for_oid(x509.NameOID.COMMON_NAME)
            if attrs:
                self._set_serial(str(attrs[0].value), source="tls_cert")
        except Exception as e:
            logger.debug(
                "Printer %s: could not read serial from TLS cert: %s",
                self.printer_id,
                e,
            )

    def _report_topic(self) -> str:
        if self.serial:
            return f"device/{self.serial}/report"
        # Learn serial from the first report when the DB row has none yet.
        return "device/+/report"

    def _request_topic(self) -> Optional[str]:
        if not self.serial:
            return None
        return f"device/{self.serial}/request"

    def send_command(self, command: str) -> Dict[str, Any]:
        """
        Send a print control command.

        Accepted frontend names: pause, resume, cancel/stop, clear_error.
        Requires LAN Mode + Developer Mode on the printer for writes.
        """
        if not self._connected:
            raise ConnectionError("Printer MQTT not connected")
        topic = self._request_topic()
        if not topic:
            raise ConnectionError(
                "Printer serial unknown — cannot send commands yet. "
                "Wait for MQTT telemetry or fill in the serial number."
            )

        bambu_cmd = resolve_print_command(command)
        seq = self._next_seq()

        if bambu_cmd == "clean_print_error":
            with self._cache_lock:
                print_error = self._status_cache.get("print_error") or 0
                subtask_id = str(self._status_cache.get("subtask_id") or "0")
            payload = {
                "print": {
                    "sequence_id": seq,
                    "command": "clean_print_error",
                    "subtask_id": subtask_id,
                    "print_error": print_error,
                }
            }
        else:
            payload = {
                "print": {
                    "sequence_id": seq,
                    "command": bambu_cmd,
                    "param": "",
                }
            }

        info = self.client.publish(topic, json.dumps(payload), qos=1)
        if info.rc != mqtt.MQTT_ERR_SUCCESS:
            raise RuntimeError(f"MQTT publish failed (rc={info.rc})")

        logger.info(
            "Sent command %s (%s) to printer %s", command, bambu_cmd, self.printer_id
        )
        return {
            "ok": True,
            "command": command,
            "bambu_command": bambu_cmd,
            "sequence_id": seq,
            "printer_id": self.printer_id,
        }

    def _on_connect(self, client, userdata, flags, reason_code, properties):
        if reason_code == 0:
            self._connected = True
            # Prefer serial from the printer's self-signed cert when missing.
            self._try_learn_serial_from_cert()
            topic = self._report_topic()
            client.subscribe(topic)
            logger.info(
                "Printer %s connected, subscribed to %s", self.printer_id, topic
            )
            self.request_full_status()
            if self.on_event:
                self.on_event(
                    {
                        "type": "connected",
                        "printer_id": self.printer_id,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "serial": self.serial,
                    }
                )
        else:
            logger.error(
                "Printer %s connection failed with code %s",
                self.printer_id,
                reason_code,
            )

    def _on_disconnect(self, client, userdata, disconnect_flags, reason_code, properties):
        self._connected = False
        logger.warning(
            "Printer %s disconnected (rc=%s)", self.printer_id, reason_code
        )
        if self.on_event:
            self.on_event(
                {
                    "type": "disconnected",
                    "printer_id": self.printer_id,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "reason_code": str(reason_code),
                }
            )

    def _on_message(self, client, userdata, msg):
        try:
            # Topic is device/{serial}/report — learn serial if we subscribed with +.
            topic = getattr(msg, "topic", "") or ""
            parts = topic.split("/")
            if len(parts) >= 3 and parts[0] == "device" and parts[1] and parts[1] != "+":
                self._set_serial(parts[1], source="mqtt_topic")

            data = json.loads(msg.payload)
            self._last_message_time = datetime.now(timezone.utc)

            if "print" in data and isinstance(data["print"], dict):
                self._merge_print_status(data["print"])

            self._check_for_events(data)
        except json.JSONDecodeError as e:
            logger.error("Invalid JSON from printer %s: %s", self.printer_id, e)
        except Exception as e:
            logger.error(
                "Error processing message from printer %s: %s", self.printer_id, e
            )

    def _merge_print_status(self, print_data: Dict[str, Any]):
        with self._cache_lock:
            deep_merge(self._status_cache, print_data)
            self._update_friendly_fields()

    def _update_friendly_fields(self):
        """Map raw Bambu fields to friendly names (mutates cache under lock)."""
        mappings = {
            "gcode_state": "status",
            "mc_percent": "percent_complete",
            "mc_remaining_time": "remaining_minutes",
            "layer_num": "current_layer",
            "total_layer_num": "total_layers",
            "nozzle_temper": "nozzle_temp_current",
            "nozzle_target_temper": "nozzle_temp_target",
            "bed_temper": "bed_temp_current",
            "bed_target_temper": "bed_temp_target",
            "fan_gear": "fan_speed_percent",
            "wifi_signal": "wifi_signal_dbm",
        }
        for raw_key, friendly_key in mappings.items():
            if raw_key in self._status_cache:
                self._status_cache[friendly_key] = self._status_cache[raw_key]

    def _check_for_events(self, data: Dict[str, Any]):
        if not self.on_event:
            return

        print_data = data.get("print", {})
        current_state = print_data.get("gcode_state")

        if current_state and current_state != self._previous_gcode_state:
            if current_state == "FINISH" and self._previous_gcode_state in [
                "RUNNING",
                "PAUSE",
            ]:
                self.on_event(
                    {
                        "type": "print_completed",
                        "printer_id": self.printer_id,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "gcode_file": self._status_cache.get("gcode_file"),
                    }
                )
            elif current_state == "FAILED":
                self.on_event(
                    {
                        "type": "print_failed",
                        "printer_id": self.printer_id,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "gcode_file": self._status_cache.get("gcode_file"),
                        "error": print_data.get("print_error"),
                    }
                )
            elif current_state == "PAUSE" and self._previous_gcode_state == "RUNNING":
                self.on_event(
                    {
                        "type": "print_paused",
                        "printer_id": self.printer_id,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }
                )
            elif current_state in ["OFFLINE", "ERROR"]:
                self.on_event(
                    {
                        "type": "printer_error",
                        "printer_id": self.printer_id,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "state": current_state,
                        "error": print_data.get("print_error"),
                    }
                )

            self._previous_gcode_state = current_state

        if print_data.get("ams_status") == 2:
            self.on_event(
                {
                    "type": "filament_runout",
                    "printer_id": self.printer_id,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
            )
