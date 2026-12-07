"""Schemas for product purchase sources (Taobao / vendor listings)."""
from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


CHANNELS = frozenset({"taobao", "tmall", "1688", "jd", "pinduoduo", "other"})


class ProductSourceBase(BaseModel):
    vendor_id: Optional[int] = None
    channel: str = Field("taobao", max_length=30)
    shop_name: Optional[str] = Field(None, max_length=200)
    product_title: Optional[str] = Field(None, max_length=500)
    product_url: Optional[str] = Field(None, max_length=1000)
    shop_url: Optional[str] = Field(None, max_length=1000)
    vendor_sku: Optional[str] = Field(None, max_length=100)
    unit_cost: Optional[Decimal] = None
    currency_code: str = Field("CNY", max_length=10)
    min_order_qty: Optional[Decimal] = None
    lead_time_days: Optional[int] = Field(None, ge=0)
    is_preferred: bool = False
    is_active: bool = True
    display_order: int = 100
    notes: Optional[str] = None

    @field_validator("channel")
    @classmethod
    def _channel(cls, value: str) -> str:
        key = (value or "taobao").strip().lower()
        if key not in CHANNELS:
            raise ValueError(f"channel must be one of: {', '.join(sorted(CHANNELS))}")
        return key

    @field_validator("product_url", "shop_url")
    @classmethod
    def _strip_url(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        text = value.strip()
        return text or None


class ProductSourceCreate(ProductSourceBase):
    pass


class ProductSourceUpdate(BaseModel):
    vendor_id: Optional[int] = None
    channel: Optional[str] = Field(None, max_length=30)
    shop_name: Optional[str] = Field(None, max_length=200)
    product_title: Optional[str] = Field(None, max_length=500)
    product_url: Optional[str] = Field(None, max_length=1000)
    shop_url: Optional[str] = Field(None, max_length=1000)
    vendor_sku: Optional[str] = Field(None, max_length=100)
    unit_cost: Optional[Decimal] = None
    currency_code: Optional[str] = Field(None, max_length=10)
    min_order_qty: Optional[Decimal] = None
    lead_time_days: Optional[int] = Field(None, ge=0)
    is_preferred: Optional[bool] = None
    is_active: Optional[bool] = None
    display_order: Optional[int] = None
    notes: Optional[str] = None

    @field_validator("channel")
    @classmethod
    def _channel(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        key = value.strip().lower()
        if key not in CHANNELS:
            raise ValueError(f"channel must be one of: {', '.join(sorted(CHANNELS))}")
        return key


class ProductSourceResponse(ProductSourceBase):
    id: int
    product_id: int
    vendor_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
