"""Controlled read-only SQL execution for opcerp-agent Text2SQL.

Only SELECT/WITH against vw_agent_* views. Enforces statement timeout,
row cap, and keyword/table allowlists. Authz is the caller's staff token;
row-level filters belong in the views.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal
from datetime import date, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

_FORBIDDEN = re.compile(
    r"\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|copy|call|"
    r"execute|into\s+outfile|load_file|dblink|pg_read_file|set\s+role|"
    r"pg_sleep|lo_import|lo_export)\b",
    re.I,
)
_LIMIT = re.compile(r"\blimit\s+(\d+)\b", re.I)
_WITH_CTE = re.compile(r"\bwith\s+([a-z_][\w]*)\s+as\s*\(", re.I)
_WITH_MORE = re.compile(r",\s*([a-z_][\w]*)\s+as\s*\(", re.I)
_FROM_JOIN = re.compile(
    r"\b(?:from|join)\s+(?:only\s+)?([a-zA-Z_][\w.]*)",
    re.I,
)
_COMMENT_LINE = re.compile(r"--[^\n]*")
_COMMENT_BLOCK = re.compile(r"/\*.*?\*/", re.S)
_STRING = re.compile(r"'(?:''|[^'])*'")

# Physical objects created by migration 115 (expand as more views land).
ALLOWED_VIEWS: frozenset[str] = frozenset(
    {
        "vw_agent_customers",
        "vw_agent_quotes",
        "vw_agent_quote_lines",
        "vw_agent_sales_orders",
        "vw_agent_sales_order_lines",
        "vw_agent_shipments",
        "vw_agent_items",
        "vw_agent_inventory_balances",
        "vw_agent_locations",
    }
)

DEFAULT_MAX_ROWS = 500
DEFAULT_TIMEOUT_MS = 10_000


@dataclass
class AgentSqlResult:
    ok: bool
    columns: list[str]
    rows: list[dict[str, Any]]
    row_count: int
    truncated: bool = False
    sql: str = ""
    error: str | None = None


def _strip_noise(sql: str) -> str:
    s = _COMMENT_BLOCK.sub(" ", sql)
    s = _COMMENT_LINE.sub(" ", s)
    s = _STRING.sub("''", s)
    return s


def _cte_names(sql_no_noise: str) -> set[str]:
    names: set[str] = set()
    m = _WITH_CTE.search(sql_no_noise)
    if not m:
        return names
    names.add(m.group(1).lower())
    for m2 in _WITH_MORE.finditer(sql_no_noise):
        names.add(m2.group(1).lower())
    return names


def validate_agent_sql(
    sql: str,
    *,
    allowed_views: frozenset[str] | set[str] = ALLOWED_VIEWS,
    max_rows: int = DEFAULT_MAX_ROWS,
) -> tuple[str | None, str | None]:
    """Return (normalized_sql, error)."""
    raw = (sql or "").strip()
    if not raw:
        return None, "empty sql"
    s = raw.rstrip().rstrip(";").strip()
    if ";" in s:
        return None, "multi-statement forbidden"

    low = s.lower()
    if not (low.startswith("select") or low.startswith("with")):
        return None, "only SELECT/WITH allowed"
    if _FORBIDDEN.search(s):
        return None, "forbidden keyword"

    noise_free = _strip_noise(s)
    ctes = _cte_names(noise_free)
    allowed_lower = {v.lower() for v in allowed_views} | ctes

    for m in _FROM_JOIN.finditer(noise_free):
        rel = m.group(1)
        base = rel.split(".")[-1].lower()
        if base not in allowed_lower:
            return None, f"table not allowed: {rel}"

    # Must touch at least one agent view (not only CTEs over nothing)
    views_used = [
        m.group(1).split(".")[-1].lower()
        for m in _FROM_JOIN.finditer(noise_free)
        if m.group(1).split(".")[-1].lower().startswith("vw_agent_")
    ]
    if not views_used:
        return None, "must query vw_agent_* views"
    for v in views_used:
        if v not in {x.lower() for x in allowed_views}:
            return None, f"table not allowed: {v}"

    m = _LIMIT.search(s)
    if not m:
        s = f"{s} LIMIT {max_rows}"
    else:
        n = int(m.group(1))
        if n > max_rows:
            s = _LIMIT.sub(f"LIMIT {max_rows}", s, count=1)

    return s, None


def _jsonable(v: Any) -> Any:
    if v is None:
        return None
    if isinstance(v, (str, int, float, bool)):
        return v
    if isinstance(v, Decimal):
        return float(v)
    if isinstance(v, (datetime, date)):
        return v.isoformat()
    if isinstance(v, UUID):
        return str(v)
    if isinstance(v, (bytes, memoryview)):
        return None
    return str(v)


def execute_readonly_sql(
    db: Session,
    sql: str,
    *,
    max_rows: int = DEFAULT_MAX_ROWS,
    timeout_ms: int = DEFAULT_TIMEOUT_MS,
) -> AgentSqlResult:
    normalized, err = validate_agent_sql(sql, max_rows=max_rows)
    if err or not normalized:
        return AgentSqlResult(
            ok=False, columns=[], rows=[], row_count=0, error=err or "invalid sql"
        )

    # Fetch max_rows+1 to detect truncation; clamp statement timeout.
    timeout_ms = max(100, min(int(timeout_ms), 60_000))
    max_rows = max(1, min(int(max_rows), 2000))
    fetch_limit = max_rows + 1

    # Ensure outer LIMIT cannot exceed fetch window for truncation probe.
    # (Already capped by validate; probe uses cursor fetchmany.)
    try:
        # Nested transaction so SET LOCAL applies, then we can continue the
        # request session even if the statement fails.
        with db.begin_nested():
            db.execute(text("SET LOCAL transaction_read_only = on"))
            db.execute(text(f"SET LOCAL statement_timeout = {int(timeout_ms)}"))
            result = db.execute(text(normalized))
            keys = list(result.keys()) if result.returns_rows else []
            raw_rows = list(result.fetchmany(fetch_limit)) if result.returns_rows else []
    except Exception as e:  # noqa: BLE001
        msg = str(e).split("\n")[0][:300]
        return AgentSqlResult(
            ok=False,
            columns=[],
            rows=[],
            row_count=0,
            sql=normalized,
            error=msg,
        )

    truncated = len(raw_rows) > max_rows
    raw_rows = raw_rows[:max_rows]
    rows = [
        {keys[i]: _jsonable(val) for i, val in enumerate(tuple(r))}
        for r in raw_rows
    ]
    return AgentSqlResult(
        ok=True,
        columns=keys,
        rows=rows,
        row_count=len(rows),
        truncated=truncated,
        sql=normalized,
    )
