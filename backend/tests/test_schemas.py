from datetime import date, datetime, timezone
from decimal import Decimal
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.schemas.models import InventoryAdjustment, ProductCreate, ProductUpdate, SaleCreate


def test_product_create_trims_name_and_accepts_zero_stock():
    item = ProductCreate(name=" Dinner Plate ", company_name="Acme", quantity=0,
                         quantity_type="boxes", price=Decimal("125.50"),
                         incoming_date=date(2026, 12, 23))
    assert item.name == "Dinner Plate"
    assert item.quantity == 0
    assert item.quantity_type == "boxes"
    assert item.price == Decimal("125.50")


def test_product_create_rejects_negative_stock():
    with pytest.raises(ValidationError):
        ProductCreate(name="Plate", quantity=-1, incoming_date=date(2026, 12, 23))


def test_product_create_rejects_blank_name():
    with pytest.raises(ValidationError):
        ProductCreate(name="   ", incoming_date=date(2026, 12, 23))


@pytest.mark.parametrize("quantity_type", ["pieces", "bundles", "boxes"])
def test_product_create_accepts_supported_quantity_types(quantity_type):
    item = ProductCreate(name="Plate", quantity_type=quantity_type,
                         incoming_date=date(2026, 12, 23))
    assert item.quantity_type == quantity_type


def test_product_create_rejects_unknown_quantity_type():
    with pytest.raises(ValidationError):
        ProductCreate(name="Plate", quantity_type="cartons", incoming_date=date(2026, 12, 23))


def test_product_create_rejects_negative_price():
    with pytest.raises(ValidationError):
        ProductCreate(name="Plate", price=Decimal("-0.01"), incoming_date=date(2026, 12, 23))


def test_product_update_rejects_unknown_quantity_type():
    with pytest.raises(ValidationError):
        ProductUpdate(name="Plate", quantity=2, quantity_type="dozens", price=Decimal("10"),
                      incoming_date=date(2026, 12, 23))


def test_inventory_adjustment_rejects_zero():
    with pytest.raises(ValidationError):
        InventoryAdjustment(delta=0)


def test_sale_create_requires_positive_quantity():
    with pytest.raises(ValidationError):
        SaleCreate(product_id=uuid4(), quantity=0, sold_at=datetime.now(timezone.utc))


def test_sale_create_accepts_customer_and_price():
    item = SaleCreate(product_id=uuid4(), quantity=2, price=Decimal("49.90"),
                      customer_name="  A Customer  ", sold_at=datetime.now(timezone.utc))
    assert item.customer_name == "A Customer"
    assert item.price == Decimal("49.90")


def test_sale_create_rejects_negative_price():
    with pytest.raises(ValidationError):
        SaleCreate(product_id=uuid4(), quantity=1, price=Decimal("-1"),
                   sold_at=datetime.now(timezone.utc))
