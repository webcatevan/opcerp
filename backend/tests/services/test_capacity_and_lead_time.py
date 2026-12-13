"""Unit tests for lead-time offset and capacity load balance."""
from datetime import date, timedelta

from app.services.requirement_explosion import offset_need_date
from app.services.capacity_planning_service import (
    build_capacity_load_report,
    report_to_dict,
)


def test_offset_need_date_made_subtracts_lead_time():
    parent = date(2026, 5, 20)
    assert offset_need_date(parent, 5, made=True) == date(2026, 5, 15)


def test_offset_need_date_purchased_keeps_parent_due():
    parent = date(2026, 5, 20)
    assert offset_need_date(parent, 7, made=False) == parent


def test_offset_need_date_none_parent():
    assert offset_need_date(None, 5, made=True) is None


def test_capacity_load_report_empty_db(db):
    """Smoke: empty active WC list still returns a well-formed report."""
    report = build_capacity_load_report(
        db,
        start_date=date.today(),
        end_date=date.today() + timedelta(days=6),
    )
    payload = report_to_dict(report)
    assert payload["window_days"] == 7
    assert "work_centers" in payload
    assert payload["overloaded_count"] >= 0
