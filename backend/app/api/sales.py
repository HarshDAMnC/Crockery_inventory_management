from datetime import date, datetime, time, timedelta
from typing import Any
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query

from app.core.security import get_current_user
from app.database.supabase import exact_count, rpc, supabase_request
from app.schemas.models import SaleBatchCreate, SaleCreate, SaleUpdate

router = APIRouter(prefix="/sales", tags=["sales"])
SALE_SELECT = (
    "id,product_id,quantity,quantity_type,price,total_amount,customer_name,"
    "sold_at,created_at,updated_at,"
    "product:products!sales_product_id_fkey(id,name,company_name,quantity,quantity_type,price,is_active)"
)


def _local_boundary(value: date, *, end: bool = False) -> str:
    local_date = value + (timedelta(days=1) if end else timedelta())
    return datetime.combine(local_date, time.min).replace(tzinfo=ZoneInfo("Asia/Kolkata")).isoformat()


@router.get("")
async def list_sales(
    product_id: UUID | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    search: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    params: dict[str, str] = {
        "select": SALE_SELECT,
        "order": "sold_at.desc",
        "limit": str(page_size),
        "offset": str((page - 1) * page_size),
    }
    if product_id:
        params["product_id"] = "eq." + str(product_id)
    if start_date and end_date:
        params["and"] = f"(sold_at.gte.{_local_boundary(start_date)},sold_at.lt.{_local_boundary(end_date, end=True)})"
    elif start_date:
        params["sold_at"] = "gte." + _local_boundary(start_date)
    elif end_date:
        params["sold_at"] = "lt." + _local_boundary(end_date, end=True)
    if search and search.strip():
        term = search.strip().replace("*", "").replace(",", " ")
        params["product.or"] = f"(name.ilike.*{term}*,company_name.ilike.*{term}*)"
    rows, headers = await supabase_request(
        "GET",
        "/rest/v1/sales",
        access_token=user["_access_token"],
        params=params,
        prefer="count=exact",
        return_headers=True,
    )
    return {"items": rows, "total": exact_count(headers), "page": page, "page_size": page_size}


@router.post("")
async def create_sale(payload: SaleCreate, user: dict[str, Any] = Depends(get_current_user)) -> Any:
    return await rpc(
        "create_sale",
        {
            "p_product_id": str(payload.product_id),
            "p_quantity": str(payload.quantity),
            "p_sold_at": payload.sold_at.isoformat(),
            "p_price": str(payload.price),
            "p_customer_name": payload.customer_name,
        },
        user["_access_token"],
    )


@router.post("/batch")
async def create_sales_batch(payload: SaleBatchCreate, user: dict[str, Any] = Depends(get_current_user)) -> Any:
    items = [
        {
            "product_id": str(item.product_id),
            "quantity": str(item.quantity),
            "price": str(item.price),
        }
        for item in payload.items
    ]
    return await rpc(
        "create_sales_batch",
        {
            "p_items": items,
            "p_customer_name": payload.customer_name,
            "p_sold_at": payload.sold_at.isoformat(),
        },
        user["_access_token"],
    )


@router.put("/{sale_id}")
async def update_sale(
    sale_id: UUID,
    payload: SaleUpdate,
    user: dict[str, Any] = Depends(get_current_user),
) -> Any:
    return await rpc(
        "update_sale",
        {
            "p_sale_id": str(sale_id),
            "p_product_id": str(payload.product_id),
            "p_quantity": str(payload.quantity),
            "p_sold_at": payload.sold_at.isoformat(),
            "p_price": str(payload.price),
            "p_customer_name": payload.customer_name,
        },
        user["_access_token"],
    )


@router.delete("/{sale_id}")
async def delete_sale(sale_id: UUID, user: dict[str, Any] = Depends(get_current_user)) -> Any:
    return await rpc("delete_sale", {"p_sale_id": str(sale_id)}, user["_access_token"])
