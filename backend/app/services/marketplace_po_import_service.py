"""Parse marketplace (Taobao/Tmall/1688) order paste → match/create vendor & item → PO.

Used by purchasing 「一键录入」. Does not call external marketplace APIs.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.logging_config import get_logger
from app.models.product import Product
from app.models.product_source import ProductSource
from app.models.purchase_order import PurchaseOrder
from app.models.vendor import Vendor
from app.services import item_service, purchase_order_service, vendor_service

logger = get_logger(__name__)

_ORDER_NO = re.compile(
    r"(?:订单编号|訂單編號|订单号|訂單號)\s*[:：]?\s*(\d{10,})",
    re.I,
)
_ALIPAY = re.compile(
    r"(?:支付宝交易号|支付寶交易號)\s*[:：]?\s*(\d{10,})",
    re.I,
)
_PAID = re.compile(
    r"(?:实付款|實付款)\s*[:：]?\s*[¥￥]?\s*([\d]+(?:\.\d+)?)",
    re.I,
)
_SHIPPING = re.compile(
    r"(?:运费|運費)\s*[（(]?[^)）]*[)）]?\s*[:：]?\s*[¥￥]?\s*([\d]+(?:\.\d+)?)",
    re.I,
)
_QTY = re.compile(r"[×xX]\s*(\d+(?:\.\d+)?)")
_SPEC = re.compile(r"(?:颜色分类|顏色分類|规格|規格)\s*[:：]\s*(.+)")
_CREATED = re.compile(
    r"(?:创建时间|創建時間)\s*[:：]?\s*(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})",
    re.I,
)
_UNIT_PRICE = re.compile(r"[¥￥]\s*([\d]+(?:\.\d+)?)")


@dataclass
class ParsedMarketplaceOrder:
    channel: str = "taobao"
    order_number: str | None = None
    alipay_trade_no: str | None = None
    shop_name: str | None = None
    product_title: str | None = None
    spec: str | None = None
    quantity: Decimal = Decimal("1")
    unit_price: Decimal | None = None
    shipping_cost: Decimal = Decimal("0")
    paid_total: Decimal | None = None
    order_date: date | None = None
    raw_excerpt: str = ""


@dataclass
class MatchCandidate:
    id: int
    label: str
    score: str  # exact | fuzzy | none


@dataclass
class PreviewResult:
    parsed: ParsedMarketplaceOrder
    vendor: MatchCandidate | None = None
    product: MatchCandidate | None = None
    will_create_vendor: bool = True
    will_create_product: bool = True
    duplicate_po_id: int | None = None
    duplicate_po_number: str | None = None
    warnings: list[str] = field(default_factory=list)


def parse_marketplace_order_text(text: str) -> ParsedMarketplaceOrder:
    """Best-effort parse of copied Taobao/Tmall order detail text."""
    raw = (text or "").strip()
    if not raw:
        raise HTTPException(status_code=422, detail="请粘贴淘宝/天猫订单详情文本")

    parsed = ParsedMarketplaceOrder(raw_excerpt=raw[:2000])

    m = _ORDER_NO.search(raw)
    if m:
        parsed.order_number = m.group(1)

    m = _ALIPAY.search(raw)
    if m:
        parsed.alipay_trade_no = m.group(1)

    m = _PAID.search(raw)
    if m:
        parsed.paid_total = _dec(m.group(1))

    m = _SHIPPING.search(raw)
    if m:
        parsed.shipping_cost = _dec(m.group(1)) or Decimal("0")

    m = _QTY.search(raw)
    if m:
        parsed.quantity = _dec(m.group(1)) or Decimal("1")

    m = _SPEC.search(raw)
    if m:
        parsed.spec = m.group(1).strip().split("\n")[0].strip()[:200]

    m = _CREATED.search(raw)
    if m:
        try:
            parsed.order_date = datetime.strptime(
                m.group(1), "%Y-%m-%d %H:%M:%S"
            ).date()
        except ValueError:
            pass

    # Shop: prefer line containing 旗舰店/专营店/电子/五金 etc. before product title
    shop = _guess_shop_name(raw)
    if shop:
        parsed.shop_name = shop

    title = _guess_product_title(raw, shop=parsed.shop_name)
    if title:
        parsed.product_title = title

    # Unit price: first ¥ near title/qty, else paid/qty
    prices = [_dec(x) for x in _UNIT_PRICE.findall(raw)]
    prices = [p for p in prices if p is not None]
    if prices:
        # Prefer a price close to paid_total/qty when available
        if parsed.paid_total and parsed.quantity:
            target = parsed.paid_total / parsed.quantity
            best = min(prices, key=lambda p: abs(p - target))
            parsed.unit_price = best
        else:
            parsed.unit_price = prices[0]
    elif parsed.paid_total and parsed.quantity and parsed.quantity > 0:
        ship = parsed.shipping_cost or Decimal("0")
        parsed.unit_price = (parsed.paid_total - ship) / parsed.quantity

    if "天猫" in raw or "tmall" in raw.lower():
        parsed.channel = "tmall"
    elif "1688" in raw:
        parsed.channel = "1688"

    if not parsed.product_title and not parsed.order_number:
        raise HTTPException(
            status_code=422,
            detail="未能识别商品标题或订单编号，请粘贴完整订单详情",
        )

    return parsed


def preview_marketplace_import(db: Session, text: str) -> dict[str, Any]:
    parsed = parse_marketplace_order_text(text)
    return _preview_from_parsed(db, parsed, source="text")


def preview_marketplace_import_from_fields(
    db: Session, fields: dict[str, Any], *, source: str = "vision"
) -> dict[str, Any]:
    """Build preview from structured fields (e.g. vision LLM JSON)."""
    from app.services.marketplace_vision_service import fields_to_synthetic_text

    parsed = ParsedMarketplaceOrder(
        channel=str(fields.get("channel") or "taobao"),
        order_number=fields.get("order_number"),
        alipay_trade_no=fields.get("alipay_trade_no"),
        shop_name=fields.get("shop_name"),
        product_title=fields.get("product_title"),
        spec=fields.get("spec"),
        quantity=_dec(fields.get("quantity")) or Decimal("1"),
        unit_price=_dec(fields.get("unit_price")),
        shipping_cost=_dec(fields.get("shipping_cost")) or Decimal("0"),
        paid_total=_dec(fields.get("paid_total")),
        raw_excerpt=fields_to_synthetic_text(fields)[:2000],
    )
    od = fields.get("order_date")
    if od:
        try:
            parsed.order_date = date.fromisoformat(str(od)[:10])
        except ValueError:
            pass
    if not parsed.product_title and not parsed.order_number:
        raise HTTPException(
            status_code=422,
            detail="未能识别商品标题或订单编号",
        )
    out = _preview_from_parsed(db, parsed, source=source)
    out["synthetic_text"] = fields_to_synthetic_text(fields)
    return out


def _preview_from_parsed(
    db: Session, parsed: ParsedMarketplaceOrder, *, source: str
) -> dict[str, Any]:
    warnings: list[str] = []

    vendor_match = _match_vendor(db, parsed.shop_name)
    product_match = _match_product(db, parsed.product_title, parsed.spec)

    dup_id = dup_no = None
    if parsed.order_number:
        dup = (
            db.query(PurchaseOrder)
            .filter(PurchaseOrder.notes.ilike(f"%淘宝订单号:{parsed.order_number}%"))
            .order_by(PurchaseOrder.id.desc())
            .first()
        )
        if dup:
            dup_id = dup.id
            dup_no = dup.po_number
            warnings.append(f"系统已有采购单 {dup.po_number} 引用该淘宝订单号")

    if not parsed.shop_name:
        warnings.append("未识别到店铺名，提交时需填写供应商名称")
    if not parsed.unit_price:
        warnings.append("未识别到单价，提交时需填写")
    if source == "vision":
        warnings.append("字段由大模型从截图识别，请人工核对后再提交")

    return {
        "parsed": _parsed_dict(parsed),
        "vendor": _cand_dict(vendor_match),
        "product": _cand_dict(product_match),
        "will_create_vendor": vendor_match is None,
        "will_create_product": product_match is None,
        "duplicate_po_id": dup_id,
        "duplicate_po_number": dup_no,
        "warnings": warnings,
        "source": source,
    }


def commit_marketplace_import(
    db: Session,
    *,
    text: str | None,
    overrides: dict[str, Any] | None,
    receive_now: bool,
    create_vendor: bool = True,
    create_product: bool = True,
    vendor_id: int | None = None,
    product_id: int | None = None,
    user_id: int,
    user_email: str,
) -> dict[str, Any]:
    """Create vendor/product as needed, PO (ordered), optionally receive into stock."""
    parsed = parse_marketplace_order_text(text or "")
    ov = overrides or {}

    shop = (ov.get("shop_name") or parsed.shop_name or "").strip()
    title = (ov.get("product_title") or parsed.product_title or "").strip()
    spec = (ov.get("spec") or parsed.spec or "").strip() or None
    qty = _dec(ov.get("quantity")) or parsed.quantity or Decimal("1")
    unit_price = _dec(ov.get("unit_price")) or parsed.unit_price
    shipping = _dec(ov.get("shipping_cost"))
    if shipping is None:
        shipping = parsed.shipping_cost or Decimal("0")
    order_number = (ov.get("order_number") or parsed.order_number or "").strip() or None
    channel = (ov.get("channel") or parsed.channel or "taobao").strip()
    order_date = parsed.order_date or date.today()
    if ov.get("order_date"):
        try:
            order_date = date.fromisoformat(str(ov["order_date"])[:10])
        except ValueError:
            pass
    expected_date = None
    if ov.get("expected_date"):
        try:
            expected_date = date.fromisoformat(str(ov["expected_date"])[:10])
        except ValueError:
            expected_date = None

    if not title:
        raise HTTPException(status_code=422, detail="商品标题不能为空")
    if unit_price is None:
        raise HTTPException(status_code=422, detail="单价不能为空")
    if qty <= 0:
        raise HTTPException(status_code=422, detail="数量必须大于 0")

    if order_number:
        dup = (
            db.query(PurchaseOrder)
            .filter(PurchaseOrder.notes.ilike(f"%淘宝订单号:{order_number}%"))
            .first()
        )
        if dup:
            raise HTTPException(
                status_code=409,
                detail=f"淘宝订单号已存在于采购单 {dup.po_number}",
            )

    created_vendor = False
    created_product = False

    # Vendor
    vendor: Vendor | None = None
    if vendor_id:
        vendor = db.query(Vendor).filter(Vendor.id == vendor_id).first()
        if not vendor:
            raise HTTPException(status_code=404, detail="供应商不存在")
    else:
        matched = _match_vendor(db, shop)
        if matched:
            vendor = db.query(Vendor).filter(Vendor.id == matched.id).first()
        elif create_vendor:
            if not shop:
                raise HTTPException(status_code=422, detail="新建供应商需要店铺/供应商名称")
            vendor = vendor_service.create_vendor(
                db,
                data={
                    "name": shop[:200],
                    "country": "China",
                    "notes": f"来源:{channel} 一键录入",
                    "is_active": True,
                },
            )
            created_vendor = True
        else:
            raise HTTPException(status_code=422, detail="未匹配到供应商且未允许新建")

    # Product
    product: Product | None = None
    if product_id:
        product = db.query(Product).filter(Product.id == product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail="物料不存在")
    else:
        matched_p = _match_product(db, title, spec)
        if matched_p:
            product = db.query(Product).filter(Product.id == matched_p.id).first()
        elif create_product:
            name = title[:255]
            if spec and spec not in name:
                name = f"{title[:180]} ({spec})"[:255]
            product = item_service.create_item(
                db,
                data={
                    "name": name,
                    "description": f"{title}" + (f"\n规格:{spec}" if spec else ""),
                    "item_type": "component",
                    "procurement_type": "buy",
                    "unit": "EA",
                    "purchase_uom": "EA",
                    "purchase_factor": 1,
                    "standard_cost": unit_price,
                    "selling_price": None,
                },
            )
            created_product = True
            # Prefer taobao source row
            db.add(
                ProductSource(
                    product_id=product.id,
                    vendor_id=vendor.id if vendor else None,
                    channel=channel,
                    shop_name=shop or None,
                    product_title=title[:500],
                    vendor_sku=None,
                    unit_cost=unit_price,
                    currency_code="CNY",
                    is_preferred=True,
                    is_active=True,
                    notes=f"淘宝订单号:{order_number}" if order_number else None,
                )
            )
            db.commit()
            db.refresh(product)
        else:
            raise HTTPException(status_code=422, detail="未匹配到物料且未允许新建")

    note_parts = [
        f"渠道:{channel}",
        f"淘宝订单号:{order_number}" if order_number else None,
        f"支付宝:{parsed.alipay_trade_no}" if parsed.alipay_trade_no else None,
        f"规格:{spec}" if spec else None,
        "来源:采购一键录入",
    ]
    notes = " | ".join(p for p in note_parts if p)

    po = purchase_order_service.create_purchase_order(
        db,
        data={
            "vendor_id": vendor.id,
            "order_date": order_date,
            "expected_date": expected_date,
            "shipping_cost": shipping,
            "tax_amount": Decimal("0"),
            "payment_method": "alipay" if parsed.alipay_trade_no else None,
            "payment_reference": parsed.alipay_trade_no,
            "notes": notes,
        },
        lines_data=[
            {
                "product_id": product.id,
                "quantity_ordered": qty,
                "unit_cost": unit_price,
                "purchase_unit": getattr(product, "purchase_uom", None) or product.unit or "EA",
                "notes": spec,
            }
        ],
        created_by=user_email,
        user_id=user_id,
    )

    # Mark ordered (Taobao already paid)
    po = purchase_order_service.update_po_status(
        db, po.id, new_status="ordered", user_id=user_id
    )

    received = False
    receive_result = None
    if receive_now:
        po = purchase_order_service.get_purchase_order(db, po.id)
        line = po.lines[0]
        receive_result = purchase_order_service.receive_purchase_order(
            db,
            po.id,
            lines=[
                {
                    "line_id": line.id,
                    "quantity_received": qty,
                }
            ],
            location_id=None,
            received_date=date.today(),
            user_id=user_id,
            user_email=user_email,
        )
        received = True

    po = purchase_order_service.get_purchase_order(db, po.id)
    return {
        "ok": True,
        "po_id": po.id,
        "po_number": po.po_number,
        "status": po.status,
        "vendor_id": vendor.id,
        "vendor_name": vendor.name,
        "product_id": product.id,
        "product_sku": product.sku,
        "product_name": product.name,
        "created_vendor": created_vendor,
        "created_product": created_product,
        "received": received,
        "receive": receive_result,
        "order_number": order_number,
    }


# ----- helpers -----


def _dec(v: Any) -> Decimal | None:
    if v is None or v == "":
        return None
    try:
        return Decimal(str(v).replace(",", "").strip())
    except (InvalidOperation, ValueError):
        return None


def _guess_shop_name(raw: str) -> str | None:
    lines = [ln.strip() for ln in raw.splitlines() if ln.strip()]
    for ln in lines:
        if any(
            k in ln
            for k in (
                "旗舰店",
                "专营店",
                "专卖店",
                "官方店",
                "电子",
                "五金",
                "配单",
                "元器件",
                "工作室",
            )
        ) and "订单" not in ln and "实付" not in ln and len(ln) <= 80:
            # Strip trailing product-ish segments if glued
            return ln[:200]
    return None


def _guess_product_title(raw: str, *, shop: str | None) -> str | None:
    lines = [ln.strip() for ln in raw.splitlines() if ln.strip()]
    skip_kw = (
        "交易快照",
        "订单编号",
        "支付宝",
        "实付款",
        "运费",
        "创建时间",
        "付款时间",
        "收货地址",
        "买家已付款",
        "卖家已发货",
        "颜色分类",
        "查看物流",
        "申请开票",
        "退换",
        "支付宝支付",
    )
    for ln in lines:
        if shop and ln == shop:
            continue
        if any(k in ln for k in skip_kw):
            continue
        if ln.startswith("¥") or ln.startswith("￥"):
            continue
        if re.fullmatch(r"[×xX]\s*\d+", ln):
            continue
        if len(ln) >= 8 and not ln.startswith("http"):
            # Heuristic: product titles are relatively long
            return ln[:500]
    return None


def _match_vendor(db: Session, shop_name: str | None) -> MatchCandidate | None:
    if not shop_name:
        return None
    key = shop_name.strip()
    exact = db.query(Vendor).filter(Vendor.name == key).first()
    if exact:
        return MatchCandidate(exact.id, exact.name, "exact")
    # fuzzy: shop starts with vendor name or vice versa
    short = key[:12]
    fuzzy = (
        db.query(Vendor)
        .filter(
            or_(
                Vendor.name.ilike(f"%{short}%"),
                Vendor.name.ilike(f"{key[:6]}%"),
            )
        )
        .order_by(Vendor.id.desc())
        .first()
    )
    if fuzzy:
        return MatchCandidate(fuzzy.id, fuzzy.name, "fuzzy")
    return None


def _match_product(
    db: Session, title: str | None, spec: str | None
) -> MatchCandidate | None:
    if not title:
        return None
    # product_sources title
    src = (
        db.query(ProductSource)
        .filter(ProductSource.product_title.ilike(f"%{title[:40]}%"))
        .order_by(ProductSource.id.desc())
        .first()
    )
    if src:
        p = db.query(Product).filter(Product.id == src.product_id).first()
        if p:
            return MatchCandidate(p.id, f"{p.sku} {p.name}", "exact")

    needle = title[:30]
    filters = [Product.name.ilike(f"%{needle}%")]
    if hasattr(Product, "description"):
        filters.append(Product.description.ilike(f"%{needle}%"))
    p = (
        db.query(Product)
        .filter(or_(*filters))
        .order_by(Product.id.desc())
        .first()
    )
    if p:
        return MatchCandidate(p.id, f"{p.sku} {p.name}", "fuzzy")

    if spec:
        p2 = (
            db.query(Product)
            .filter(Product.name.ilike(f"%{spec[:20]}%"))
            .order_by(Product.id.desc())
            .first()
        )
        if p2:
            return MatchCandidate(p2.id, f"{p2.sku} {p2.name}", "fuzzy")
    return None


def _parsed_dict(p: ParsedMarketplaceOrder) -> dict[str, Any]:
    return {
        "channel": p.channel,
        "order_number": p.order_number,
        "alipay_trade_no": p.alipay_trade_no,
        "shop_name": p.shop_name,
        "product_title": p.product_title,
        "spec": p.spec,
        "quantity": float(p.quantity) if p.quantity is not None else 1,
        "unit_price": float(p.unit_price) if p.unit_price is not None else None,
        "shipping_cost": float(p.shipping_cost or 0),
        "paid_total": float(p.paid_total) if p.paid_total is not None else None,
        "order_date": p.order_date.isoformat() if p.order_date else None,
    }


def _cand_dict(c: MatchCandidate | None) -> dict[str, Any] | None:
    if not c:
        return None
    return {"id": c.id, "label": c.label, "score": c.score}
