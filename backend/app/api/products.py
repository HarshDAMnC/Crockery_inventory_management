from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.core.config import settings
from app.core.security import get_current_user
from app.database.supabase import exact_count, rpc, supabase_request
from app.schemas.models import InventoryAdjustment, ProductCreate, ProductUpdate

router = APIRouter(prefix="/products", tags=["products"])
PRODUCT_COLUMNS = "id,name,quantity,quantity_type,price,company_name,incoming_date,is_active,created_at,updated_at"


@router.get("")
async def list_products(
    include_archived: bool = False,
    low_stock_only: bool = False,
    search: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    params: dict[str, str] = {
        "select": PRODUCT_COLUMNS,
        "order": "name.asc",
        "limit": str(page_size),
        "offset": str((page - 1) * page_size),
    }
    if not include_archived:
        params["is_active"] = "eq.true"
    if low_stock_only:
        params["quantity"] = "lte." + str(max(settings.low_stock_threshold, 0))
    if search and search.strip():
        term = search.strip().replace("*", "").replace(",", " ")
        params["or"] = f"(name.ilike.*{term}*,company_name.ilike.*{term}*)"
    rows, headers = await supabase_request(
        "GET",
        "/rest/v1/products",
        access_token=user["_access_token"],
        params=params,
        prefer="count=exact",
        return_headers=True,
    )
    return {"items": rows, "total": exact_count(headers), "page": page, "page_size": page_size}


@router.post("")
async def create_product(payload: ProductCreate, user: dict[str, Any] = Depends(get_current_user)) -> Any:
    return await rpc(
        "create_product",
        {
            "p_name": payload.name,
            "p_company_name": payload.company_name,
            "p_quantity": str(payload.quantity),
            "p_incoming_date": payload.incoming_date.isoformat(),
            "p_price": str(payload.price),
            "p_quantity_type": payload.quantity_type,
        },
        user["_access_token"],
    )


@router.put("/{product_id}")
async def update_product(
    product_id: UUID,
    payload: ProductUpdate,
    user: dict[str, Any] = Depends(get_current_user),
) -> Any:
    return await rpc(
        "update_product",
        {
            "p_product_id": str(product_id),
            "p_name": payload.name,
            "p_company_name": payload.company_name,
            "p_quantity_to_add": str(payload.quantity_to_add),
            "p_incoming_date": payload.incoming_date.isoformat(),
            "p_price": str(payload.price),
            "p_quantity_type": payload.quantity_type,
        },
        user["_access_token"],
    )


@router.post("/{product_id}/adjust")
async def adjust_inventory(
    product_id: UUID,
    payload: InventoryAdjustment,
    user: dict[str, Any] = Depends(get_current_user),
) -> Any:
    return await rpc(
        "adjust_inventory",
        {"p_product_id": str(product_id), "p_delta": str(payload.delta)},
        user["_access_token"],
    )


@router.delete("/{product_id}")
async def delete_or_archive_product(product_id: UUID, user: dict[str, Any] = Depends(get_current_user)) -> Any:
    return await rpc("delete_or_archive_product", {"p_product_id": str(product_id)}, user["_access_token"])
