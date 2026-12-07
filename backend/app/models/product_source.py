"""
ProductSource — where a product/material can be purchased from.

Typical China workflow: one item has several Taobao/Tmall/1688 listings
(and optionally a formal Vendor). Preferred row drives default purchasing.
"""
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.db.base import Base


class ProductSource(Base):
    __tablename__ = "product_sources"

    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(
        Integer,
        ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # Optional link to the vendors master; Taobao shops often skip this.
    vendor_id = Column(
        Integer,
        ForeignKey("vendors.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # Platform: taobao | tmall | 1688 | jd | pinduoduo | other
    channel = Column(String(30), nullable=False, default="taobao", server_default="taobao")
    shop_name = Column(String(200), nullable=True)
    product_title = Column(String(500), nullable=True)
    # Primary field for淘宝采购 — item detail URL
    product_url = Column(String(1000), nullable=True)
    shop_url = Column(String(1000), nullable=True)
    # Seller / listing SKU or规格编码
    vendor_sku = Column(String(100), nullable=True)

    unit_cost = Column(Numeric(18, 4), nullable=True)
    currency_code = Column(String(10), nullable=False, default="CNY", server_default="CNY")
    min_order_qty = Column(Numeric(18, 4), nullable=True)
    lead_time_days = Column(Integer, nullable=True)

    is_preferred = Column(Boolean, nullable=False, default=False, server_default="false")
    is_active = Column(Boolean, nullable=False, default=True, server_default="true")
    display_order = Column(Integer, nullable=False, default=100, server_default="100")
    notes = Column(Text, nullable=True)

    created_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    product = relationship("Product", back_populates="sources")
    vendor = relationship("Vendor")

    def __repr__(self):
        return f"<ProductSource product={self.product_id} channel={self.channel}>"
