from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

QuantityType = Literal["pieces", "bundles", "boxes"]


class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    company_name: str = Field(default="", max_length=180)
    quantity: int = Field(default=0, ge=0)
    quantity_type: QuantityType = "pieces"
    price: Decimal = Field(default=Decimal("0.00"), ge=0, max_digits=12, decimal_places=2)
    incoming_date: date

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Product name is required")
        return value


class ProductUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    company_name: str = Field(default="", max_length=180)
    quantity: int = Field(ge=0)
    quantity_type: QuantityType
    price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    incoming_date: date

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Product name is required")
        return value


class InventoryAdjustment(BaseModel):
    delta: int

    @field_validator("delta")
    @classmethod
    def non_zero(cls, value: int) -> int:
        if value == 0:
            raise ValueError("Adjustment cannot be zero")
        return value


class SaleCreate(BaseModel):
    product_id: UUID
    quantity: int = Field(gt=0)
    price: Decimal = Field(default=Decimal("0.00"), ge=0, max_digits=12, decimal_places=2)
    customer_name: str = Field(default="", max_length=180)
    sold_at: datetime

    @field_validator("customer_name")
    @classmethod
    def clean_customer_name(cls, value: str) -> str:
        return value.strip()


class SaleUpdate(BaseModel):
    product_id: UUID
    quantity: int = Field(gt=0)
    price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    customer_name: str = Field(default="", max_length=180)
    sold_at: datetime

    @field_validator("customer_name")
    @classmethod
    def clean_customer_name(cls, value: str) -> str:
        return value.strip()


class PageResponse(BaseModel):
    items: list[dict]
    total: int | None
    page: int
    page_size: int


class DashboardSummary(BaseModel):
    total_active_products: int
    stock_by_type: dict[str, int]
    sales_by_type_this_month: dict[str, int]
    revenue_this_month: Decimal
    transactions_this_month: int
    low_stock_count: int
    low_stock_threshold: int


class MonthlySalesPoint(BaseModel):
    month_start: date
    pieces_sold: int
    bundles_sold: int
    boxes_sold: int
    transactions: int
    revenue: Decimal


class HealthResponse(BaseModel):
    status: str
