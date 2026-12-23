from datetime import date, datetime, timezone
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.schemas.models import InventoryAdjustment, ProductCreate, SaleCreate


def test_product_create_trims_name_and_accepts_zero_stock():
    item = ProductCreate(name=" Dinner Plate ", company_name="Acme", quantity=0, incoming_date=date(2026, 12, 23))
    assert item.name == "Dinner Plate"
    assert item.quantity == 0


def test_product_create_rejects_negative_stock():
    with pytest.raises(ValidationError):
        ProductCreate(name="Plate", quantity=-1, incoming_date=date(2026, 12, 23))


def test_product_create_rejects_blank_name():
    with pytest.raises(ValidationError):
        ProductCreate(name="   ", incoming_date=date(2026, 12, 23))


def test_inventory_adjustment_rejects_zero():
    with pytest.raises(ValidationError):
        InventoryAdjustment(delta=0)


def test_sale_create_requires_positive_quantity():
    with pytest.raises(ValidationError):
        SaleCreate(product_id=uuid4(), quantity=0, sold_at=datetime.now(timezone.utc))
