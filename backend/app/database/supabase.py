from __future__ import annotations

from typing import Any
import httpx

from app.core.config import settings

class SupabaseError(Exception):
    def __init__(self, status_code: int, message: str, code: str | None = None):
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.code = code

def _base_url() -> str:
    if not settings.is_supabase_configured:
        raise SupabaseError(503, "Supabase is not configured. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.")
    return settings.supabase_url.rstrip("/")

async def supabase_request(
    method: str,
    path: str,
    *,
    access_token: str,
    params: dict[str, Any] | None = None,
    json_body: dict[str, Any] | None = None,
    prefer: str | None = None,
    return_headers: bool = False,
) -> Any:
    headers = {
        "apikey": settings.supabase_publishable_key,
        "Authorization": "Bearer " + access_token,
        "Accept": "application/json",
    }
    if json_body is not None:
        headers["Content-Type"] = "application/json"
    if prefer:
        headers["Prefer"] = prefer

    async with httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=8.0)) as client:
        response = await client.request(
            method,
            _base_url() + path,
            headers=headers,
            params=params,
            json=json_body,
        )

    if response.is_error:
        try:
            payload = response.json()
            message = payload.get("message") or payload.get("msg") or payload.get("details") or response.text
            code = payload.get("code")
        except ValueError:
            message, code = response.text, None
        raise SupabaseError(response.status_code, str(message)[:500], code)

    if response.status_code == 204 or not response.content:
        data: Any = None
    else:
        try:
            data = response.json()
        except ValueError:
            data = response.text

    if return_headers:
        return data, dict(response.headers)
    return data

async def rpc(name: str, params: dict[str, Any], access_token: str) -> Any:
    return await supabase_request(
        "POST",
        "/rest/v1/rpc/" + name,
        access_token=access_token,
        json_body=params,
    )

def exact_count(headers: dict[str, str]) -> int | None:
    content_range = headers.get("content-range") or headers.get("Content-Range")
    if not content_range or "/" not in content_range:
        return None
    total = content_range.rsplit("/", 1)[-1]
    return int(total) if total.isdigit() else None
