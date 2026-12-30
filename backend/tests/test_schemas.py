from datetime import date, datetime, timezone
from decimal import Decimal
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.schemas.models import InventoryAdjustment, ProductCreate, ProductUpdate, SaleBatchCreate, SaleCreate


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



def test_product_create_accepts_half_unit_quantity():
    item = ProductCreate(
        name="Glass",
        quantity=Decimal("0.50"),
        incoming_date=date(2026, 12, 30),
    )
    assert item.quantity == Decimal("0.50")


def test_product_create_rejects_more_than_two_quantity_decimals():
    with pytest.raises(ValidationError):
        ProductCreate(
            name="Glass",
            quantity=Decimal("0.125"),
            incoming_date=date(2026, 12, 30),
        )


def test_product_update_quantity_is_additive_and_decimal():
    item = ProductUpdate(
        name="Glass",
        quantity_to_add=Decimal("10.50"),
        quantity_type="pieces",
        price=Decimal("12.00"),
        incoming_date=date(2026, 12, 30),
    )
    assert item.quantity_to_add == Decimal("10.50")


def test_product_update_rejects_more_than_two_addition_decimals():
    with pytest.raises(ValidationError):
        ProductUpdate(
            name="Glass",
            quantity_to_add=Decimal("0.125"),
            quantity_type="pieces",
            price=Decimal("12.00"),
            incoming_date=date(2026, 12, 30),
        )


def test_inventory_adjustment_accepts_decimal_delta():
    item = InventoryAdjustment(delta=Decimal("0.50"))
    assert item.delta == Decimal("0.50")


def test_sale_create_accepts_decimal_quantity():
    item = SaleCreate(
        product_id=uuid4(),
        quantity=Decimal("1.50"),
        price=Decimal("49.90"),
        sold_at=datetime.now(timezone.utc),
    )
    assert item.quantity == Decimal("1.50")


def test_batch_sale_accepts_multiple_decimal_items():
    item = SaleBatchCreate(
        items=[
            {"product_id": str(uuid4()), "quantity": "0.50", "price": "10.00"},
            {"product_id": str(uuid4()), "quantity": "1.25", "price": "20.00"},
        ],
        customer_name="Buyer",
        sold_at=datetime.now(timezone.utc),
    )
    assert len(item.items) == 2
    assert item.items[0].quantity == Decimal("0.50")
    assert item.items[1].quantity == Decimal("1.25")


def test_batch_sale_rejects_empty_items():
    with pytest.raises(ValidationError):
        SaleBatchCreate(items=[], sold_at=datetime.now(timezone.utc))


def test_batch_sale_rejects_more_than_fifty_items():
    with pytest.raises(ValidationError):
        SaleBatchCreate(
            items=[
                {"product_id": str(uuid4()), "quantity": "1", "price": "1"}
                for _ in range(51)
            ],
            sold_at=datetime.now(timezone.utc),
        )
