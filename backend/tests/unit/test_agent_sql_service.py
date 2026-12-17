"""Unit tests for controlled agent SQL validation."""
from app.services.agent_sql_service import validate_agent_sql


def test_accepts_count_union():
    sql = (
        "SELECT '客户' AS domain, COUNT(*)::bigint AS cnt FROM vw_agent_customers "
        "UNION ALL SELECT '报价单' AS domain, COUNT(*)::bigint AS cnt FROM vw_agent_quotes "
        "UNION ALL SELECT '销售订单' AS domain, COUNT(*)::bigint AS cnt FROM vw_agent_sales_orders "
        "LIMIT 100"
    )
    out, err = validate_agent_sql(sql)
    assert err is None
    assert out is not None
    assert "LIMIT" in out.upper()


def test_rejects_delete():
    out, err = validate_agent_sql("DELETE FROM vw_agent_customers")
    assert out is None
    assert err


def test_rejects_raw_table():
    out, err = validate_agent_sql("SELECT * FROM customers LIMIT 10")
    assert out is None
    assert "not allowed" in (err or "") or "must query" in (err or "")


def test_rejects_multi_statement():
    out, err = validate_agent_sql(
        "SELECT 1 FROM vw_agent_customers LIMIT 1; DROP TABLE customers"
    )
    assert out is None
    assert "multi-statement" in (err or "")


def test_adds_limit():
    out, err = validate_agent_sql(
        "SELECT customer_id FROM vw_agent_customers", max_rows=50
    )
    assert err is None
    assert out is not None
    assert "LIMIT 50" in out.upper()
