"""Unit tests for Taobao order paste parser (no DB)."""
from app.services.marketplace_po_import_service import parse_marketplace_order_text


SAMPLE = """
交易快照
买家已付款
亨发电子 模块 元器件配单 IC芯片工具
1.8寸彩色TFT显示屏 高清IPS LCD液晶屏模块128*160 SPI接口
颜色分类:1.8寸彩屏包铁框(焊接好排针)
¥12.58
×1
运费(快递 免运费): ¥0.00
实付款：¥12.58
订单编号：3316609815048033577
支付宝支付
支付宝交易号：2026121723001113101697717585
创建时间：2026-12-17 11:36:51
付款时间：2026-12-17 11:37:08
"""


def test_parse_taobao_sample():
    p = parse_marketplace_order_text(SAMPLE)
    assert p.order_number == "3316609815048033577"
    assert p.alipay_trade_no == "2026121723001113101697717585"
    assert p.shop_name and "亨发" in p.shop_name
    assert p.product_title and "TFT" in p.product_title
    assert p.spec and "铁框" in p.spec
    assert float(p.quantity) == 1
    assert p.unit_price is not None
    assert abs(float(p.unit_price) - 12.58) < 0.001
    assert float(p.shipping_cost or 0) == 0
    assert p.order_date is not None
    assert p.order_date.isoformat() == "2026-12-17"
