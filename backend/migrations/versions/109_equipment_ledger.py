"""Create equipment ledger table and seed weather-machine tools.

Revision ID: 109
Revises: 108
"""
from alembic import op
import sqlalchemy as sa


revision = "109"
down_revision = "108"
branch_labels = None
depends_on = None


SEED = [
    ("EQ-PRINTER-01", "高速FDM 3D打印机", "printer", "打印尺寸不小于220×220×250mm，标配0.4mm硬化钢喷嘴", 1, 4599, "required", "品牌官方旗舰店", 10),
    ("EQ-SOLDER-01", "恒温电烙铁套装", "soldering", "可调温，含尖头、刀头、马蹄头", 1, 220, "required", "元器件商城", 20),
    ("EQ-METER-01", "数字万用表", "metering", "自动量程，带通断蜂鸣与直流电流档", 1, 120, "required", "电商自营", 30),
    ("EQ-HOTAIR-01", "热风枪", "soldering", "可调温，配热缩与拆焊风嘴", 1, 210, "recommended", "电商", 40),
    ("EQ-HAND-01", "手工工具套装", "hand_tool", "斜口钳、剥线钳、尖嘴镊子、精密螺丝刀", 1, 180, "required", "电商", 50),
    ("EQ-USB-01", "USB电流电压测试仪", "metering", "Type-C直通式，可测电压、电流与功率", 1, 45, "required", "电商", 60),
    ("EQ-SCALE-01", "电子秤", "metering", "量程不小于1kg，精度0.1g", 1, 55, "recommended", "电商", 70),
    ("EQ-BOX-01", "元件收纳盒", "storage", "多格透明防静电盒，可叠加", 2, 45, "required", "电商", 80),
    ("EQ-ESD-01", "防静电垫与腕带", "esd", "垫体不小于60×90cm，配接地线", 1, 85, "required", "电商", 90),
    ("EQ-LIGHT-01", "台灯与放大镜", "lighting", "夹持式，白光，放大倍数不小于3倍", 1, 95, "recommended", "电商", 100),
    ("EQ-CALIPER-01", "数显游标卡尺", "metering", "量程0—150mm，分辨率0.01mm", 1, 45, "recommended", "电商", 110),
]


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    if "equipment" not in inspector.get_table_names():
        op.create_table(
            "equipment",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("code", sa.String(length=50), nullable=False),
            sa.Column("name", sa.String(length=255), nullable=False),
            sa.Column("category", sa.String(length=30), nullable=False, server_default="other"),
            sa.Column("spec", sa.String(length=500), nullable=True),
            sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("unit_cost", sa.Numeric(12, 2), nullable=True),
            sa.Column("priority", sa.String(length=20), nullable=False, server_default="optional"),
            sa.Column("purchase_channel", sa.String(length=100), nullable=True),
            sa.Column("location", sa.String(length=255), nullable=True),
            sa.Column("serial_number", sa.String(length=100), nullable=True),
            sa.Column("status", sa.String(length=20), nullable=False, server_default="in_service"),
            sa.Column("purchase_date", sa.Date(), nullable=True),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("display_order", sa.Integer(), nullable=False, server_default="100"),
            sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
            sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        )
        op.create_index("ix_equipment_id", "equipment", ["id"])
        op.create_index("ix_equipment_code", "equipment", ["code"], unique=True)
        op.create_index("ix_equipment_category", "equipment", ["category"])
        op.create_index("ix_equipment_status", "equipment", ["status"])

    equipment = sa.table(
        "equipment",
        sa.column("code", sa.String),
        sa.column("name", sa.String),
        sa.column("category", sa.String),
        sa.column("spec", sa.String),
        sa.column("quantity", sa.Integer),
        sa.column("unit_cost", sa.Numeric),
        sa.column("priority", sa.String),
        sa.column("purchase_channel", sa.String),
        sa.column("status", sa.String),
        sa.column("active", sa.Boolean),
        sa.column("display_order", sa.Integer),
        sa.column("notes", sa.Text),
    )

    existing = {
        row[0]
        for row in conn.execute(sa.text("SELECT code FROM equipment")).fetchall()
    }
    rows = []
    for code, name, category, spec, qty, cost, priority, channel, order in SEED:
        if code in existing:
            continue
        rows.append(
            {
                "code": code,
                "name": name,
                "category": category,
                "spec": spec,
                "quantity": qty,
                "unit_cost": cost,
                "priority": priority,
                "purchase_channel": channel,
                "status": "in_service",
                "active": True,
                "display_order": order,
                "notes": "来自 weathermachiion/bom.xlsx 设备工具清单",
            }
        )
    if rows:
        op.bulk_insert(equipment, rows)


def downgrade() -> None:
    op.drop_table("equipment")
