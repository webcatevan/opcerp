#!/usr/bin/env python3
"""
Import weathermachiion/bom.xlsx Sheet1 into items + initial inventory + kit BOM.

- Codes stay English (WM-xxx SKUs)
- Names stay Chinese from the BOM
- Quantity / mid-point reference price become on-hand and standard_cost
- Also upserts finished good WM-KIT with a BOM of all component lines
- Idempotent: existing SKUs are updated for cost and stock delta only

Usage (from backend/):
  python scripts/import_weather_bom_inventory.py
"""
from __future__ import annotations

import re
import sys
from decimal import Decimal
from pathlib import Path

from openpyxl import load_workbook

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

from app.db.session import SessionLocal  # noqa: E402
from app.models.bom import BOM, BOMLine  # noqa: E402
from app.models.inventory import Inventory  # noqa: E402
from app.models.item_category import ItemCategory  # noqa: E402
from app.models.material import MaterialType  # noqa: E402
from app.models.product import Product  # noqa: E402
from app.services import inventory_ledger  # noqa: E402
from app.api.v1.endpoints.items import _get_or_create_main_location  # noqa: E402

KIT_SKU = "WM-KIT"
KIT_NAME = "天气机套件"

BOM_PATH = Path("/Users/wenpu/projects/chuangye/weathermachiion/bom.xlsx")

# BOM row -> SKU / material_type code / category code / unit / item_type
# qty in Excel may be text; parsed separately.
BOM_ITEMS = [
    {
        "row": 2,
        "sku": "WM-ESP32-S3",
        "material_type": "MCU",
        "category": "HARDWARE",
        "item_type": "component",
        "unit": "EA",
    },
    {
        "row": 3,
        "sku": "WM-TFT-ST7789",
        "material_type": "DISPLAY",
        "category": "HARDWARE",
        "item_type": "component",
        "unit": "EA",
    },
    {
        "row": 4,
        "sku": "WM-BME280",
        "material_type": "SENSOR",
        "category": "HARDWARE",
        "item_type": "component",
        "unit": "EA",
    },
    {
        "row": 5,
        "sku": "WM-18650",
        "material_type": "BATTERY",
        "category": "HARDWARE",
        "item_type": "component",
        "unit": "EA",
    },
    {
        "row": 6,
        "sku": "WM-IP5306",
        "material_type": "POWER",
        "category": "HARDWARE",
        "item_type": "component",
        "unit": "EA",
    },
    {
        "row": 7,
        "sku": "WM-SW-6X6",
        "material_type": "SWITCH",
        "category": "HARDWARE",
        "item_type": "component",
        "unit": "EA",
    },
    {
        "row": 8,
        "sku": "WM-M2-INSERT",
        "material_type": "FASTENER",
        "category": "INSERTS",
        "item_type": "component",
        "unit": "EA",
        "qty_override": 4,  # 各 4
    },
    {
        "row": 9,
        "sku": "WM-WIRE-24AWG",
        "material_type": "WIRE",
        "category": "HARDWARE",
        "item_type": "supply",
        "unit": "EA",
        "qty_override": 1,  # 1 份
    },
    {
        "row": 10,
        "sku": "WM-R47K",
        "material_type": "PASSIVE",
        "category": "HARDWARE",
        "item_type": "component",
        "unit": "EA",
    },
    {
        "row": 11,
        "sku": "WM-DS3231",
        "material_type": "RTC",
        "category": "HARDWARE",
        "item_type": "component",
        "unit": "EA",
    },
    {
        "row": 12,
        "sku": "WM-CR2032",
        "material_type": "BATTERY",
        "category": "HARDWARE",
        "item_type": "component",
        "unit": "EA",
    },
    {
        "row": 13,
        "sku": "WM-DS18B20",
        "material_type": "SENSOR",
        "category": "HARDWARE",
        "item_type": "component",
        "unit": "EA",
    },
    {
        "row": 14,
        "sku": "WM-TAPE-KIT",
        "material_type": "ADHESIVE",
        "category": "HARDWARE",
        "item_type": "supply",
        "unit": "EA",
        "qty_override": 1,  # 各 1 小段
    },
    {
        "row": 15,
        "sku": "WM-PLA-SHELL",
        "material_type": "PLA_BASIC",
        "category": "PLA",
        "item_type": "material",
        "unit": "G",
        "qty_override": 50,  # 一套外壳约 40–70 g，取中值
        "cost_override": Decimal("7.00"),
    },
    {
        "row": 16,
        "sku": "WM-PACK-KIT",
        "material_type": "PACKAGING",
        "category": "PACKAGING",
        "item_type": "supply",
        "unit": "EA",
        "qty_override": 1,  # 1 套
    },
]


def parse_qty(raw) -> Decimal:
    if raw is None:
        return Decimal("1")
    if isinstance(raw, (int, float, Decimal)):
        return Decimal(str(raw))
    text = str(raw).strip()
    m = re.search(r"(\d+(?:\.\d+)?)", text)
    if not m:
        return Decimal("1")
    return Decimal(m.group(1))


def parse_price(raw) -> Decimal:
    """Take midpoint of ranges like '20–35 元' or single '2 元'."""
    if raw is None:
        return Decimal("0")
    if isinstance(raw, (int, float, Decimal)):
        return Decimal(str(raw))
    text = str(raw).replace("元", "").replace(",", "").strip()
    text = text.replace("–", "-").replace("—", "-").replace("~", "-")
    nums = [Decimal(x) for x in re.findall(r"\d+(?:\.\d+)?", text)]
    if not nums:
        return Decimal("0")
    if len(nums) == 1:
        return nums[0]
    return (nums[0] + nums[1]) / Decimal("2")


def main() -> None:
    if not BOM_PATH.exists():
        raise SystemExit(f"BOM not found: {BOM_PATH}")

    wb = load_workbook(BOM_PATH, data_only=True)
    ws = wb["Sheet1"]
    db = SessionLocal()
    created, updated, stocked = [], [], []
    bom_components = []  # (product_id, qty, unit, sequence)

    try:
        location = _get_or_create_main_location(db)
        # Prefer Chinese name for MAIN if newly created / still English
        if location.name in (None, "", "Main Warehouse"):
            location.name = "主仓库"

        cats = {c.code: c for c in db.query(ItemCategory).all()}
        mtypes = {m.code: m for m in db.query(MaterialType).all()}

        for seq, spec in enumerate(BOM_ITEMS, start=10):
            row = list(ws.iter_rows(min_row=spec["row"], max_row=spec["row"], values_only=True))[0]
            name = str(row[1]).strip()
            notes = str(row[2] or "").strip()
            qty = (
                Decimal(str(spec["qty_override"]))
                if "qty_override" in spec
                else parse_qty(row[3])
            )
            cost = (
                spec["cost_override"]
                if "cost_override" in spec
                else parse_price(row[4])
            )

            cat = cats.get(spec["category"])
            mt = mtypes.get(spec["material_type"])
            sku = spec["sku"]

            product = db.query(Product).filter(Product.sku == sku).first()
            # Per-kit BOM qty: Excel "各 N" / qty_override is kit usage.
            # Inventory seed uses the same number as a starter kit stock.
            bom_qty = qty
            payload = {
                "name": name,
                "description": notes or None,
                "item_type": spec["item_type"],
                "procurement_type": "buy",
                "unit": spec["unit"],
                "purchase_uom": spec["unit"],
                "standard_cost": cost,
                "average_cost": cost,
                "category_id": cat.id if cat else None,
                "material_type_id": mt.id if mt else None,
                "is_raw_material": spec["item_type"] in ("material", "component", "supply"),
                "stocking_policy": "stocked",
                "active": True,
            }

            if product:
                for key, value in payload.items():
                    setattr(product, key, value)
                updated.append(sku)
            else:
                product = Product(sku=sku, **payload)
                db.add(product)
                db.flush()
                created.append(sku)

            bom_components.append((product.id, bom_qty, spec["unit"], seq))

            inv = (
                db.query(Inventory)
                .filter(
                    Inventory.product_id == product.id,
                    Inventory.location_id == location.id,
                )
                .first()
            )
            current = Decimal(str(inv.on_hand_quantity or 0)) if inv else Decimal("0")
            delta = qty - current
            if delta != 0:
                inventory_ledger.post(
                    db,
                    product_id=product.id,
                    location_id=location.id,
                    transaction_type="initial" if current == 0 else "adjustment",
                    quantity_delta=delta,
                    cost_per_unit=cost,
                    unit=spec["unit"],
                    reference_type="bom_import",
                    reference_id=product.id,
                    notes=f"天气机 BOM 初始化入库（{BOM_PATH.name}）",
                    created_by="bom-import",
                )
                stocked.append(f"{sku} -> {qty} {spec['unit']}")

        # Finished kit + BOM (make-to-order; no initial FG stock)
        total_cost = Decimal("0")
        for pid, q, _u, _s in bom_components:
            comp = db.query(Product).filter(Product.id == pid).first()
            if comp and comp.standard_cost is not None:
                total_cost += Decimal(str(comp.standard_cost)) * Decimal(str(q))

        kit = db.query(Product).filter(Product.sku == KIT_SKU).first()
        kit_payload = {
            "name": KIT_NAME,
            "description": "天气机整机套件（由 BOM 展开用料）",
            "item_type": "finished_good",
            "procurement_type": "make",
            "unit": "EA",
            "purchase_uom": "EA",
            "standard_cost": total_cost,
            "average_cost": total_cost,
            "stocking_policy": "on_demand",
            "has_bom": True,
            "is_raw_material": False,
            "active": True,
        }
        if kit:
            for key, value in kit_payload.items():
                setattr(kit, key, value)
            updated.append(KIT_SKU)
        else:
            kit = Product(sku=KIT_SKU, **kit_payload)
            db.add(kit)
            db.flush()
            created.append(KIT_SKU)

        bom = (
            db.query(BOM)
            .filter(BOM.product_id == kit.id, BOM.active.is_(True))
            .order_by(BOM.id.desc())
            .first()
        )
        if not bom:
            bom = BOM(
                product_id=kit.id,
                code=f"BOM-{KIT_SKU}",
                name=f"{KIT_NAME} 物料清单",
                version=1,
                revision="1.0",
                active=True,
                total_cost=total_cost,
                notes="由 import_weather_bom_inventory.py 生成",
            )
            db.add(bom)
            db.flush()
        else:
            bom.total_cost = total_cost
            bom.name = f"{KIT_NAME} 物料清单"
            bom.notes = "由 import_weather_bom_inventory.py 生成"

        existing_lines = {line.component_id: line for line in bom.lines}
        seen = set()
        for pid, q, unit, sequence in bom_components:
            seen.add(pid)
            line = existing_lines.get(pid)
            if line:
                line.quantity = q
                line.unit = unit
                line.sequence = sequence
            else:
                db.add(
                    BOMLine(
                        bom_id=bom.id,
                        component_id=pid,
                        sequence=sequence,
                        quantity=q,
                        unit=unit,
                        consume_stage="production",
                        is_cost_only=False,
                    )
                )
        for cid, line in existing_lines.items():
            if cid not in seen:
                db.delete(line)

        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

    print(f"CREATED {len(created)}: {', '.join(created) or '-'}")
    print(f"UPDATED {len(updated)}: {', '.join(updated) or '-'}")
    print(f"STOCKED {len(stocked)}")
    for line in stocked:
        print(" ", line)
    print(f"KIT BOM: {KIT_SKU} ({KIT_NAME}) with {len(BOM_ITEMS)} components")


if __name__ == "__main__":
    main()
