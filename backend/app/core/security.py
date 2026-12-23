from typing import Any

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.database.supabase import SupabaseError, supabase_request

bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict[str, Any]:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Sign in to continue")

    token = credentials.credentials
    try:
        user = await supabase_request("GET", "/auth/v1/user", access_token=token)
    except SupabaseError as exc:
        raise HTTPException(
            status_code=401,
            detail="Your session is invalid or has expired. Please sign in again.",
        ) from exc

    if not isinstance(user, dict) or not user.get("id"):
        raise HTTPException(status_code=401, detail="Unable to verify your session")

    # The token originates only from the validated Authorization header and is
    # passed to PostgREST so PostgreSQL evaluates auth.uid() and RLS as the user.
    return {**user, "_access_token": token}
