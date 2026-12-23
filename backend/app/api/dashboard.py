from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.core.config import settings
from app.core.security import get_current_user
from app.database.supabase import rpc

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary")
async def dashboard_summary(user: dict[str, Any] = Depends(get_current_user)) -> Any:
    return await rpc(
        "get_dashboard_summary",
        {"p_low_stock_threshold": max(settings.low_stock_threshold, 0)},
        user["_access_token"],
    )


@router.get("/monthly")
async def monthly_sales(
    month: date | None = Query(default=None, description="Any date in the month to anchor the six-month chart"),
    user: dict[str, Any] = Depends(get_current_user),
) -> Any:
    return await rpc(
        "get_monthly_sales",
        {"p_month": month.isoformat() if month else None},
        user["_access_token"],
    )
