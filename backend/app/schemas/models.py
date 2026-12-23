from datetime import date, datetime
from uuid import UUID
from pydantic import BaseModel, Field, field_validator

class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    company_name: str = Field(default="", max_length=180)
    quantity: int = Field(default=0, ge=0)
    incoming_date: date
    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value: raise ValueError("Product name is required")
        return value

class ProductUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    company_name: str = Field(default="", max_length=180)
    quantity: int = Field(ge=0)
    incoming_date: date
    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value: raise ValueError("Product name is required")
        return value

class InventoryAdjustment(BaseModel):
    delta: int
    @field_validator("delta")
    @classmethod
    def non_zero(cls, value: int) -> int:
        if value == 0: raise ValueError("Adjustment cannot be zero")
        return value

class SaleCreate(BaseModel):
    product_id: UUID
    quantity: int = Field(gt=0)
    sold_at: datetime

class SaleUpdate(BaseModel):
    product_id: UUID
    quantity: int = Field(gt=0)
    sold_at: datetime

class PageResponse(BaseModel):
    items: list[dict]
    total: int | None
    page: int
    page_size: int

class DashboardSummary(BaseModel):
    total_active_products: int
    total_units_in_stock: int
    low_stock_count: int
    units_sold_this_month: int
    transactions_this_month: int
    low_stock_threshold: int

class MonthlySalesPoint(BaseModel):
    month_start: date
    units_sold: int
    transactions: int

class HealthResponse(BaseModel):
    status: str
