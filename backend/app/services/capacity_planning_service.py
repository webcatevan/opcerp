"""
Work-center capacity load vs available hours (产能负荷平衡).

Aggregates open production-order operations into work-center load for a
date window, compares against capacity_hours_per_day, and suggests moving
unscheduled load toward under-utilized centers of the same type.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional

from sqlalchemy.orm import Session, joinedload

from app.models.production_order import ProductionOrder, ProductionOrderOperation
from app.models.work_center import WorkCenter


OPEN_OP_STATUSES = frozenset(["pending", "ready", "queued", "running", "blocked"])
OPEN_ORDER_STATUSES = frozenset(["draft", "released", "in_progress"])


@dataclass
class LoadBalanceSuggestion:
    from_work_center_id: int
    from_work_center_code: str
    to_work_center_id: int
    to_work_center_code: str
    hours: float
    reason: str


@dataclass
class WorkCenterLoadRow:
    work_center_id: int
    code: str
    name: str
    center_type: str
    is_bottleneck: bool
    capacity_hours_per_day: float
    window_days: int
    available_hours: float
    scheduled_hours: float
    unscheduled_hours: float
    total_load_hours: float
    utilization_percent: float
    overload_hours: float
    operation_count: int
    suggestions: List[LoadBalanceSuggestion] = field(default_factory=list)


@dataclass
class CapacityLoadReport:
    start_date: date
    end_date: date
    window_days: int
    work_centers: List[WorkCenterLoadRow]
    overloaded_count: int
    total_overload_hours: float
    suggestions: List[LoadBalanceSuggestion]


def _op_hours(op: ProductionOrderOperation) -> float:
    setup = float(op.planned_setup_minutes or 0)
    run = float(op.planned_run_minutes or 0)
    return (setup + run) / 60.0


def _clip_hours(
    start: Optional[datetime],
    end: Optional[datetime],
    window_start: datetime,
    window_end: datetime,
) -> float:
    if not start or not end:
        return 0.0
    if start.tzinfo is not None:
        start = start.astimezone(timezone.utc).replace(tzinfo=None)
    if end.tzinfo is not None:
        end = end.astimezone(timezone.utc).replace(tzinfo=None)
    clip_start = max(start, window_start)
    clip_end = min(end, window_end)
    if clip_end <= clip_start:
        return 0.0
    return (clip_end - clip_start).total_seconds() / 3600.0


def build_capacity_load_report(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    default_capacity_hours: float = 8.0,
) -> CapacityLoadReport:
    """Compute load vs capacity per active work center for [start, end]."""
    today = date.today()
    start = start_date or today
    end = end_date or (today + timedelta(days=13))
    if end < start:
        end = start

    window_days = (end - start).days + 1
    window_start = datetime.combine(start, datetime.min.time())
    window_end = datetime.combine(end, datetime.max.time())

    centers = (
        db.query(WorkCenter)
        .filter(WorkCenter.is_active.is_(True))
        .order_by(WorkCenter.code)
        .all()
    )

    ops = (
        db.query(ProductionOrderOperation)
        .options(
            joinedload(ProductionOrderOperation.production_order),
            joinedload(ProductionOrderOperation.work_center),
        )
        .join(ProductionOrder)
        .filter(
            ProductionOrder.status.in_(list(OPEN_ORDER_STATUSES)),
            ProductionOrderOperation.status.in_(list(OPEN_OP_STATUSES)),
        )
        .all()
    )

    scheduled: Dict[int, float] = {wc.id: 0.0 for wc in centers}
    unscheduled: Dict[int, float] = {wc.id: 0.0 for wc in centers}
    op_counts: Dict[int, int] = {wc.id: 0 for wc in centers}

    for op in ops:
        wc_id = op.work_center_id
        if wc_id not in scheduled:
            continue
        hours = _op_hours(op)
        if hours <= 0:
            continue
        op_counts[wc_id] = op_counts.get(wc_id, 0) + 1

        if op.scheduled_start and op.scheduled_end:
            clipped = _clip_hours(
                op.scheduled_start, op.scheduled_end, window_start, window_end
            )
            if clipped > 0:
                scheduled[wc_id] += clipped
            else:
                # Scheduled outside window — ignore for this report
                op_counts[wc_id] -= 1
        else:
            # Unscheduled open work counted as planned load in the window
            unscheduled[wc_id] += hours

    rows: List[WorkCenterLoadRow] = []
    for wc in centers:
        cap_day = float(wc.capacity_hours_per_day or default_capacity_hours)
        available = cap_day * window_days
        sched = scheduled.get(wc.id, 0.0)
        unsched = unscheduled.get(wc.id, 0.0)
        total = sched + unsched
        util = (total / available * 100.0) if available > 0 else 0.0
        overload = max(0.0, total - available)
        rows.append(
            WorkCenterLoadRow(
                work_center_id=wc.id,
                code=wc.code,
                name=wc.name,
                center_type=wc.center_type or "production",
                is_bottleneck=bool(wc.is_bottleneck),
                capacity_hours_per_day=cap_day,
                window_days=window_days,
                available_hours=round(available, 2),
                scheduled_hours=round(sched, 2),
                unscheduled_hours=round(unsched, 2),
                total_load_hours=round(total, 2),
                utilization_percent=round(min(util, 999.0), 1),
                overload_hours=round(overload, 2),
                operation_count=op_counts.get(wc.id, 0),
            )
        )

    # Balance suggestions: move unscheduled hours from overloaded → slack WCs
    suggestions: List[LoadBalanceSuggestion] = []
    by_type: Dict[str, List[WorkCenterLoadRow]] = {}
    for row in rows:
        by_type.setdefault(row.center_type, []).append(row)

    slack_remaining: Dict[int, float] = {
        r.work_center_id: max(0.0, r.available_hours - r.total_load_hours)
        for r in rows
    }

    for group in by_type.values():
        overloaded = [r for r in group if r.overload_hours > 0 and r.unscheduled_hours > 0]
        slack = sorted(
            [r for r in group if slack_remaining.get(r.work_center_id, 0) > 0],
            key=lambda r: slack_remaining.get(r.work_center_id, 0),
            reverse=True,
        )
        for src in sorted(overloaded, key=lambda r: r.overload_hours, reverse=True):
            remaining = min(src.overload_hours, src.unscheduled_hours)
            for dst in slack:
                if remaining <= 0:
                    break
                if dst.work_center_id == src.work_center_id:
                    continue
                room = slack_remaining.get(dst.work_center_id, 0.0)
                if room <= 0:
                    continue
                move = round(min(remaining, room), 2)
                if move <= 0:
                    continue
                suggestion = LoadBalanceSuggestion(
                    from_work_center_id=src.work_center_id,
                    from_work_center_code=src.code,
                    to_work_center_id=dst.work_center_id,
                    to_work_center_code=dst.code,
                    hours=move,
                    reason=(
                        f"Move ~{move:.1f}h unscheduled load from overloaded "
                        f"{src.code} to under-utilized {dst.code}"
                    ),
                )
                suggestions.append(suggestion)
                src.suggestions.append(suggestion)
                remaining -= move
                slack_remaining[dst.work_center_id] = round(room - move, 2)

    overloaded_count = sum(1 for r in rows if r.overload_hours > 0)
    total_overload = round(sum(r.overload_hours for r in rows), 2)

    return CapacityLoadReport(
        start_date=start,
        end_date=end,
        window_days=window_days,
        work_centers=rows,
        overloaded_count=overloaded_count,
        total_overload_hours=total_overload,
        suggestions=suggestions,
    )


def report_to_dict(report: CapacityLoadReport) -> dict:
    return {
        "start_date": report.start_date.isoformat(),
        "end_date": report.end_date.isoformat(),
        "window_days": report.window_days,
        "overloaded_count": report.overloaded_count,
        "total_overload_hours": report.total_overload_hours,
        "suggestions": [
            {
                "from_work_center_id": s.from_work_center_id,
                "from_work_center_code": s.from_work_center_code,
                "to_work_center_id": s.to_work_center_id,
                "to_work_center_code": s.to_work_center_code,
                "hours": s.hours,
                "reason": s.reason,
            }
            for s in report.suggestions
        ],
        "work_centers": [
            {
                "work_center_id": r.work_center_id,
                "code": r.code,
                "name": r.name,
                "center_type": r.center_type,
                "is_bottleneck": r.is_bottleneck,
                "capacity_hours_per_day": r.capacity_hours_per_day,
                "window_days": r.window_days,
                "available_hours": r.available_hours,
                "scheduled_hours": r.scheduled_hours,
                "unscheduled_hours": r.unscheduled_hours,
                "total_load_hours": r.total_load_hours,
                "utilization_percent": r.utilization_percent,
                "overload_hours": r.overload_hours,
                "operation_count": r.operation_count,
                "suggestions": [
                    {
                        "from_work_center_id": s.from_work_center_id,
                        "from_work_center_code": s.from_work_center_code,
                        "to_work_center_id": s.to_work_center_id,
                        "to_work_center_code": s.to_work_center_code,
                        "hours": s.hours,
                        "reason": s.reason,
                    }
                    for s in r.suggestions
                ],
            }
            for r in report.work_centers
        ],
    }
