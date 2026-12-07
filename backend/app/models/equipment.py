"""
Equipment ledger (设备台账) — workshop tools and fixtures.

Distinct from Printers (connected FDM machines used for dispatch) and from
material types (consumable BOM parts). Use this for soldering irons, meters,
hand tools, ESD gear, and similar assets.
"""
from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, Date, DateTime, Integer, Numeric, String, Text

from app.db.base import Base


class Equipment(Base):
    __tablename__ = "equipment"

    id = Column(Integer, primary_key=True, index=True)

    code = Column(String(50), unique=True, nullable=False, index=True)
    name = Column(String(255), nullable=False)

    # printer | soldering | metering | hand_tool | esd | storage | lighting | other
    category = Column(String(30), nullable=False, default="other", index=True)

    # Free-text model / key specs from the purchase list
    spec = Column(String(500), nullable=True)

    quantity = Column(Integer, nullable=False, default=1)
    unit_cost = Column(Numeric(12, 2), nullable=True)

    # required | recommended | optional
    priority = Column(String(20), nullable=False, default="optional")

    purchase_channel = Column(String(100), nullable=True)
    location = Column(String(255), nullable=True)
    serial_number = Column(String(100), nullable=True)

    # in_service | spare | maintenance | retired
    status = Column(String(20), nullable=False, default="in_service", index=True)

    purchase_date = Column(Date, nullable=True)
    notes = Column(Text, nullable=True)

    active = Column(Boolean, nullable=False, default=True)
    display_order = Column(Integer, nullable=False, default=100)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    def __repr__(self) -> str:
        return f"<Equipment {self.code}: {self.name}>"
