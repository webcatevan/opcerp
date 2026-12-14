"""
Bambu MQTT telemetry helpers.

Pure functions that turn raw printer report fields into the shape the
AdminPrinters UI expects (progress, temps, AMS slots, state labels).
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple


def deep_merge(dst: Dict[str, Any], src: Dict[str, Any]) -> Dict[str, Any]:
    """Merge src into dst in place; nested dicts merge, other values replace."""
    for key, value in src.items():
        if value is None:
            continue
        existing = dst.get(key)
        if isinstance(value, dict) and isinstance(existing, dict):
            deep_merge(existing, value)
        else:
            dst[key] = value
    return dst


def _hex_color(tray_color: Optional[str]) -> Optional[str]:
    """Convert Bambu RRGGBBAA (or RRGGBB) to CSS #RRGGBB."""
    if not tray_color:
        return None
    raw = str(tray_color).strip().lstrip("#")
    if len(raw) >= 6:
        return f"#{raw[:6].upper()}"
    return None


def _remaining_pct(tray: Dict[str, Any]) -> Optional[int]:
    """RFID remaining percent; None when Bambu doesn't know (no RFID)."""
    tag = str(tray.get("tag_uid") or "")
    if not tag or set(tag) <= {"0"}:
        remain = tray.get("remain")
        # Without RFID, remain is often 0 / -1 and is not trustworthy.
        if remain in (None, 0, -1, "0", "-1"):
            return None
    remain = tray.get("remain")
    if remain is None:
        return None
    try:
        n = int(remain)
    except (TypeError, ValueError):
        return None
    if n < 0:
        return None
    return max(0, min(100, n))


def parse_ams(
    ams_obj: Optional[Dict[str, Any]],
    tray_now: Any = None,
    vt_tray: Optional[Dict[str, Any]] = None,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Build ams_slots + ams_units for the frontend.

    Slot numbering is 1-based across AMS units (unit0 tray0 -> slot 1).
    tray_now: 255 = none, 254 = external/vt_tray, else ams_id*4 + tray_id.
    """
    slots: List[Dict[str, Any]] = []
    units: List[Dict[str, Any]] = []

    try:
        tray_now_i = int(tray_now) if tray_now is not None else 255
    except (TypeError, ValueError):
        tray_now_i = 255

    ams_list = []
    if isinstance(ams_obj, dict):
        ams_list = ams_obj.get("ams") or []

    for unit in ams_list:
        if not isinstance(unit, dict):
            continue
        try:
            unit_id = int(unit.get("id", 0))
        except (TypeError, ValueError):
            unit_id = 0

        humidity_raw = unit.get("humidity")
        temp_raw = unit.get("temp")
        humidity_pct = None
        temp_c = None
        try:
            if humidity_raw is not None and str(humidity_raw) != "":
                # Bambu often reports humidity as a coarse level 1–5; pass through
                # when it looks like a percent (>5), else leave as level*20 approx.
                h = float(humidity_raw)
                humidity_pct = int(h) if h > 5 else int(h * 20)
        except (TypeError, ValueError):
            humidity_pct = None
        try:
            if temp_raw is not None and str(temp_raw) != "":
                temp_c = float(temp_raw)
        except (TypeError, ValueError):
            temp_c = None

        has_env = humidity_pct is not None or temp_c is not None
        units.append(
            {
                "id": unit_id,
                "type": unit.get("type") or "AMS",
                "env_sensors": has_env,
                "humidity_pct": humidity_pct,
                "temp_c": temp_c,
            }
        )

        for tray in unit.get("tray") or []:
            if not isinstance(tray, dict):
                continue
            try:
                tray_id = int(tray.get("id", 0))
            except (TypeError, ValueError):
                continue
            slot_num = unit_id * 4 + tray_id + 1
            material = tray.get("tray_type") or tray.get("tray_sub_brands") or None
            if material == "":
                material = None
            brand = tray.get("tray_sub_brands") or None
            if brand == "":
                brand = None
            slots.append(
                {
                    "slot": slot_num,
                    "unit": unit_id,
                    "tray": tray_id,
                    "material": material,
                    "brand": brand,
                    "color": _hex_color(tray.get("tray_color") or (tray.get("cols") or [None])[0]),
                    "remaining_pct": _remaining_pct(tray) if material else None,
                    "active": tray_now_i == unit_id * 4 + tray_id,
                }
            )

    # External spool / vt_tray
    if isinstance(vt_tray, dict) and (
        vt_tray.get("tray_type") or vt_tray.get("id") is not None
    ):
        material = vt_tray.get("tray_type") or None
        if material == "":
            material = None
        slots.append(
            {
                "slot": 0,
                "unit": -1,
                "tray": -1,
                "material": material,
                "brand": vt_tray.get("tray_sub_brands") or None,
                "color": _hex_color(vt_tray.get("tray_color")),
                "remaining_pct": _remaining_pct(vt_tray) if material else None,
                "active": tray_now_i == 254,
            }
        )

    return slots, units


def format_hms_codes(hms: Any) -> List[str]:
    """Normalize Bambu HMS entries to ATTR_CODE hex strings."""
    if not isinstance(hms, list):
        return []
    codes: List[str] = []
    for entry in hms:
        if isinstance(entry, str):
            codes.append(entry)
            continue
        if not isinstance(entry, dict):
            continue
        attr = entry.get("attr")
        code = entry.get("code")
        try:
            if attr is not None and code is not None:
                codes.append(f"{int(attr):08X}_{int(code):08X}")
            elif entry.get("module_id") is not None:
                # Alternate shape seen in some firmware dumps
                codes.append(str(entry.get("module_id")))
        except (TypeError, ValueError):
            continue
    return codes


def map_gcode_state(gcode_state: Optional[str]) -> str:
    """Map Bambu gcode_state to Core printer status string."""
    if not gcode_state:
        return "unknown"
    mapping = {
        "IDLE": "idle",
        "READY": "idle",
        "FINISH": "idle",
        "RUNNING": "printing",
        "PREPARE": "printing",
        "SLICING": "printing",
        "PAUSE": "paused",
        "FAILED": "error",
        "OFFLINE": "offline",
        "UNKNOWN": "unknown",
    }
    return mapping.get(str(gcode_state).upper(), "unknown")


def derive_state_fields(
    gcode_state: Optional[str],
    percent: Any = None,
    print_error: Any = None,
    hms_codes: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Produce status / state / state_label for the printers UI.

    `state` is the finer live word (preparing, needs_clearing, …);
    `status` is the coarse Core status used for actions (printing/paused/…).
    """
    raw = (gcode_state or "").upper()
    status = map_gcode_state(gcode_state)
    state = status
    try:
        pct = int(float(percent)) if percent is not None else None
    except (TypeError, ValueError):
        pct = None

    if raw == "PREPARE" or raw == "SLICING":
        state = "preparing"
        status = "printing"
        label = "Preparing"
    elif raw == "RUNNING":
        state = "printing"
        label = f"Printing {pct}%" if pct is not None else "Printing"
    elif raw == "PAUSE":
        state = "paused"
        err = None
        try:
            if print_error and int(print_error) != 0:
                err = str(print_error)
        except (TypeError, ValueError):
            err = None
        if hms_codes:
            err = hms_codes[0]
        label = f"Paused · {err}" if err else "Paused"
    elif raw == "FAILED":
        state = "error"
        status = "error"
        err = (hms_codes or [None])[0]
        label = f"Error · {err}" if err else "Error"
    elif raw in ("FINISH",):
        # Job done, plate may still be on bed
        state = "needs_clearing"
        status = "idle"
        label = "Needs clearing"
    elif raw in ("IDLE", "READY"):
        state = "idle"
        label = "Idle"
    elif raw == "OFFLINE":
        state = "offline"
        label = "Offline"
    else:
        label = raw.title() if raw else "Unknown"

    return {"status": status, "state": state, "state_label": label}


def build_live_view(
    cache: Dict[str, Any],
    *,
    printer_id: int,
    connected: bool,
    last_update: Optional[str] = None,
    production_order_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Flatten a client status cache into the AdminPrinters live overlay shape."""
    hms_codes = format_hms_codes(cache.get("hms"))
    gcode_state = cache.get("gcode_state")
    percent = cache.get("mc_percent", cache.get("percent_complete"))
    state_fields = derive_state_fields(
        gcode_state,
        percent=percent,
        print_error=cache.get("print_error"),
        hms_codes=hms_codes,
    )

    ams_slots, ams_units = parse_ams(
        cache.get("ams") if isinstance(cache.get("ams"), dict) else None,
        tray_now=cache.get("tray_now"),
        vt_tray=cache.get("vt_tray") if isinstance(cache.get("vt_tray"), dict) else None,
    )

    nozzle_temp = cache.get("nozzle_temper", cache.get("nozzle_temp_current"))
    bed_temp = cache.get("bed_temper", cache.get("bed_temp_current"))
    try:
        progress = int(float(percent)) if percent is not None else None
    except (TypeError, ValueError):
        progress = None

    remaining = cache.get("mc_remaining_time", cache.get("remaining_minutes"))
    try:
        remaining_minutes = int(float(remaining)) if remaining is not None else None
    except (TypeError, ValueError):
        remaining_minutes = None

    nozzle = None
    diameter = cache.get("nozzle_diameter")
    nozzle_type = cache.get("nozzle_type") or cache.get("nozzle_diameter_type")
    if diameter is not None or nozzle_type:
        try:
            diameter_mm = float(diameter) if diameter is not None else None
        except (TypeError, ValueError):
            diameter_mm = None
        nozzle = {"diameter_mm": diameter_mm, "type": nozzle_type}

    current_job = (
        cache.get("subtask_name")
        or cache.get("gcode_file")
        or cache.get("task_name")
    )

    control_available = connected
    control_reason = None if connected else "Printer MQTT not connected (need LAN + access code)"

    return {
        "id": str(printer_id),
        "printer_id": printer_id,
        "connected": connected,
        "last_update": last_update,
        "production_order_id": production_order_id,
        "status": state_fields["status"] if connected else "offline",
        "state": state_fields["state"] if connected else "offline",
        "state_label": state_fields["state_label"] if connected else "Offline",
        "progress": progress,
        "remaining_minutes": remaining_minutes,
        "mc_remaining_time": remaining_minutes,
        "current_layer": cache.get("layer_num", cache.get("current_layer")),
        "total_layers": cache.get("total_layer_num", cache.get("total_layers")),
        "nozzle_temp": nozzle_temp,
        "bed_temp": bed_temp,
        "nozzle_temp_target": cache.get("nozzle_target_temper"),
        "bed_temp_target": cache.get("bed_target_temper"),
        "current_job": current_job,
        "ams_slots": ams_slots,
        "ams_units": ams_units,
        "hms_codes": hms_codes,
        "hms_descriptions": [],  # catalog resolution is a later enhancement
        "print_error": cache.get("print_error") or 0,
        "nozzle": nozzle,
        "control_available": control_available,
        "control_reason": control_reason,
        "gcode_state": gcode_state,
        "wifi_signal": cache.get("wifi_signal"),
    }


# Frontend command names -> Bambu MQTT print.command
COMMAND_MAP = {
    "pause": "pause",
    "resume": "resume",
    "cancel": "stop",
    "stop": "stop",
    "clear_error": "clean_print_error",
}


def resolve_print_command(command: str) -> str:
    key = (command or "").strip().lower()
    if key not in COMMAND_MAP:
        raise ValueError(f"Unsupported command: {command}")
    return COMMAND_MAP[key]
