from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

QuantityType = Literal["pieces", "bundles", "boxes"]
Quantity = Decimal


class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    company_name: str = Field(default="", max_length=180)
    quantity: Quantity = Field(default=Decimal("0.00"), ge=0, max_digits=12, decimal_places=2)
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
    # This is an increment, not an absolute stock replacement. The database
    # adds it to the locked current value so a concurrent sale is not lost.
    quantity_to_add: Quantity = Field(default=Decimal("0.00"), ge=0, max_digits=12, decimal_places=2)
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
    delta: Quantity

    @field_validator("delta")
    @classmethod
    def non_zero(cls, value: Decimal) -> Decimal:
        if value == 0:
            raise ValueError("Adjustment cannot be zero")
        return value


class SaleCreate(BaseModel):
    product_id: UUID
    quantity: Quantity = Field(gt=0, max_digits=12, decimal_places=2)
    price: Decimal = Field(default=Decimal("0.00"), ge=0, max_digits=12, decimal_places=2)
    customer_name: str = Field(default="", max_length=180)
    sold_at: datetime

    @field_validator("customer_name")
    @classmethod
    def clean_customer_name(cls, value: str) -> str:
        return value.strip()


class SaleUpdate(BaseModel):
    product_id: UUID
    quantity: Quantity = Field(gt=0, max_digits=12, decimal_places=2)
    price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    customer_name: str = Field(default="", max_length=180)
    sold_at: datetime

    @field_validator("customer_name")
    @classmethod
    def clean_customer_name(cls, value: str) -> str:
        return value.strip()


class SaleBatchItem(BaseModel):
    product_id: UUID
    quantity: Quantity = Field(gt=0, max_digits=12, decimal_places=2)
    price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)


class SaleBatchCreate(BaseModel):
    items: list[SaleBatchItem] = Field(min_length=1, max_length=50)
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
    stock_by_type: dict[str, Decimal]
    sales_by_type_this_month: dict[str, Decimal]
    revenue_this_month: Decimal
    transactions_this_month: int
    low_stock_count: int
    low_stock_threshold: int


class MonthlySalesPoint(BaseModel):
    month_start: date
    pieces_sold: Decimal
    bundles_sold: Decimal
    boxes_sold: Decimal
    transactions: int
    revenue: Decimal


class HealthResponse(BaseModel):
    status: str
