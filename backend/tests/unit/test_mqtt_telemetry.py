"""Unit tests for Bambu MQTT telemetry parsing (no network)."""

import pytest

from app.services.mqtt.telemetry import (
    COMMAND_MAP,
    build_live_view,
    derive_state_fields,
    format_hms_codes,
    parse_ams,
    resolve_print_command,
)


def test_resolve_print_command_maps_cancel_to_stop():
    assert resolve_print_command("cancel") == "stop"
    assert resolve_print_command("PAUSE") == "pause"
    assert resolve_print_command("clear_error") == "clean_print_error"
    with pytest.raises(ValueError):
        resolve_print_command("reboot")
    assert set(COMMAND_MAP) >= {"pause", "resume", "cancel", "stop", "clear_error"}


def test_parse_ams_slots_and_active():
    ams = {
        "ams": [
            {
                "id": "0",
                "humidity": "4",
                "temp": "22.7",
                "tray": [
                    {"id": "0", "tray_type": "PLA", "tray_color": "FF0000FF", "remain": 80,
                     "tag_uid": "ABCDEF0123456789"},
                    {"id": "1"},
                    {"id": "2", "tray_type": "PETG", "tray_color": "00FF00FF", "remain": -1,
                     "tag_uid": "0000000000000000"},
                    {"id": "3"},
                ],
            }
        ]
    }
    slots, units = parse_ams(ams, tray_now=0)
    assert len(units) == 1
    assert units[0]["id"] == 0
    assert units[0]["env_sensors"] is True
    assert units[0]["temp_c"] == 22.7

    active = [s for s in slots if s["active"]]
    assert len(active) == 1
    assert active[0]["slot"] == 1
    assert active[0]["material"] == "PLA"
    assert active[0]["color"] == "#FF0000"
    assert active[0]["remaining_pct"] == 80

    petg = next(s for s in slots if s["material"] == "PETG")
    assert petg["remaining_pct"] is None  # no RFID


def test_format_hms_codes():
    codes = format_hms_codes(
        [{"attr": 0x0500_0500, "code": 0x0001_0007}, {"attr": 1, "code": 2}]
    )
    assert codes[0] == "05000500_00010007"
    assert codes[1] == "00000001_00000002"


def test_derive_state_fields():
    assert derive_state_fields("PREPARE")["state"] == "preparing"
    assert derive_state_fields("RUNNING", percent=23)["state_label"] == "Printing 23%"
    assert derive_state_fields("FINISH")["state"] == "needs_clearing"
    assert derive_state_fields("PAUSE", hms_codes=["ABCD"])["state_label"] == "Paused · ABCD"


def test_build_live_view():
    cache = {
        "gcode_state": "RUNNING",
        "mc_percent": 42,
        "mc_remaining_time": 65,
        "nozzle_temper": 220.5,
        "bed_temper": 60,
        "subtask_name": "benchy",
        "tray_now": 255,
        "ams": {"ams": []},
        "hms": [],
        "print_error": 0,
    }
    view = build_live_view(cache, printer_id=7, connected=True)
    assert view["id"] == "7"
    assert view["status"] == "printing"
    assert view["progress"] == 42
    assert view["nozzle_temp"] == 220.5
    assert view["bed_temp"] == 60
    assert view["current_job"] == "benchy"
    assert view["remaining_minutes"] == 65
    assert view["control_available"] is True

    offline = build_live_view(cache, printer_id=7, connected=False)
    assert offline["status"] == "offline"
    assert offline["control_available"] is False
