"""Supabase Auth helpers and FastAPI Bearer JWT dependency.

Uses Python's standard library `urllib.request` so the backend stays lightweight
and fully compatible with Python 3.14.
"""

from __future__ import annotations

import json
import logging
from typing import Any
import urllib.error
import urllib.request

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.config import SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL

logger = logging.getLogger(__name__)

# Enables the Swagger UI "Authorize" button and enforces HTTP 401 when missing.
security = HTTPBearer(auto_error=True)


class UpstreamHTTPError(Exception):
    """Structured exception raised when an upstream HTTP JSON call fails."""

    def __init__(
        self,
        status_code: int,
        message: str,
        payload: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.payload = payload or {}


def _extract_error_message(raw_body: str, fallback: str) -> tuple[str, dict[str, Any]]:
    """Extract a human-readable error message from a JSON or plain-text HTTP body."""
    if not raw_body:
        return fallback, {}

    try:
        parsed = json.loads(raw_body)
    except json.JSONDecodeError:
        return raw_body.strip()[:300] or fallback, {}

    if isinstance(parsed, dict):
        # Handle common Supabase and Gemini error shapes.
        nested_err = parsed.get("error")
        if isinstance(nested_err, dict) and nested_err.get("message"):
            return str(nested_err["message"]), parsed
        for key in ("error_description", "msg", "message", "detail", "error"):
            value = parsed.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip(), parsed
        return fallback, parsed

    return fallback, {}


def http_json(
    url: str,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    payload: dict[str, Any] | None = None,
    timeout: int = 20,
) -> dict[str, Any]:
    """Perform an HTTP JSON request using stdlib urllib with clear error surfacing."""
    req_headers: dict[str, str] = {"Accept": "application/json"}
    if headers:
        req_headers.update(headers)

    data_bytes: bytes | None = None
    if payload is not None:
        data_bytes = json.dumps(payload).encode("utf-8")
        req_headers.setdefault("Content-Type", "application/json")

    request = urllib.request.Request(
        url=url,
        data=data_bytes,
        headers=req_headers,
        method=method.upper(),
    )

    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            raw_text = response.read().decode("utf-8", errors="replace").strip()
            if not raw_text:
                return {}
            parsed = json.loads(raw_text)
            return parsed if isinstance(parsed, dict) else {"data": parsed}
    except urllib.error.HTTPError as exc:
        raw_err = ""
        try:
            raw_err = exc.read().decode("utf-8", errors="replace")
        except Exception:
            raw_err = ""
        message, err_payload = _extract_error_message(
            raw_err,
            fallback=f"Upstream HTTP {exc.code}: {exc.reason}",
        )
        raise UpstreamHTTPError(
            status_code=exc.code,
            message=message,
            payload=err_payload,
        ) from exc
    except urllib.error.URLError as exc:
        raise UpstreamHTTPError(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            message=f"Network error contacting upstream service: {exc.reason}",
        ) from exc
    except TimeoutError as exc:
        raise UpstreamHTTPError(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            message="Upstream request timed out.",
        ) from exc


def _require_supabase_auth_config() -> None:
    """Ensure Supabase Auth URL and publishable key are configured before calling Auth."""
    if not SUPABASE_URL or not SUPABASE_PUBLISHABLE_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Supabase Auth is not configured on the server. "
                "Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in backend/.env."
            ),
        )


def _supabase_headers(access_token: str | None = None) -> dict[str, str]:
    """Build standard Supabase REST Auth headers."""
    headers = {
        "apikey": SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json",
    }
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"
    return headers


def signup_user(email: str, password: str) -> dict[str, Any]:
    """Register a new account via Supabase Auth `/auth/v1/signup`."""
    _require_supabase_auth_config()
    url = f"{SUPABASE_URL}/auth/v1/signup"

    try:
        data = http_json(
            url=url,
            method="POST",
            headers=_supabase_headers(),
            payload={"email": email, "password": password},
            timeout=20,
        )
    except UpstreamHTTPError as exc:
        logger.warning("Supabase signup failed (HTTP %s): %s", exc.status_code, exc.message)
        http_status = (
            exc.status_code
            if 400 <= exc.status_code < 500
            else status.HTTP_502_BAD_GATEWAY
        )
        raise HTTPException(status_code=http_status, detail=exc.message) from exc

    user_obj = data.get("user") if isinstance(data.get("user"), dict) else data
    session_obj = data.get("session") if isinstance(data.get("session"), dict) else data
    access_token = session_obj.get("access_token") if isinstance(session_obj, dict) else None
    refresh_token = session_obj.get("refresh_token") if isinstance(session_obj, dict) else None
    needs_confirmation = not bool(access_token)

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user_id": user_obj.get("id") if isinstance(user_obj, dict) else None,
        "email": user_obj.get("email", email) if isinstance(user_obj, dict) else email,
        "needs_email_confirmation": needs_confirmation,
        "message": (
            "Signup succeeded. Please check your email to confirm your account before logging in."
            if needs_confirmation
            else "Signup succeeded. You are now signed in."
        ),
    }


def login_user(email: str, password: str) -> dict[str, Any]:
    """Authenticate an existing account via Supabase `/auth/v1/token?grant_type=password`."""
    _require_supabase_auth_config()
    url = f"{SUPABASE_URL}/auth/v1/token?grant_type=password"

    try:
        data = http_json(
            url=url,
            method="POST",
            headers=_supabase_headers(),
            payload={"email": email, "password": password},
            timeout=20,
        )
    except UpstreamHTTPError as exc:
        logger.warning("Supabase login failed (HTTP %s): %s", exc.status_code, exc.message)
        if exc.status_code in (400, 401):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=exc.message or "Invalid email or password.",
            ) from exc
        http_status = (
            exc.status_code
            if 400 <= exc.status_code < 500
            else status.HTTP_502_BAD_GATEWAY
        )
        raise HTTPException(status_code=http_status, detail=exc.message) from exc

    access_token = data.get("access_token")
    user_obj = data.get("user") if isinstance(data.get("user"), dict) else {}
    if not access_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Supabase did not return an access token. Verify your account credentials.",
        )

    return {
        "access_token": access_token,
        "refresh_token": data.get("refresh_token"),
        "token_type": data.get("token_type", "bearer"),
        "expires_in": data.get("expires_in"),
        "user_id": user_obj.get("id"),
        "email": user_obj.get("email", email),
    }


def get_current_user_id(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> str:
    """Validate a Bearer JWT with Supabase `/auth/v1/user` and return the user's UUID."""
    _require_supabase_auth_config()

    token = credentials.credentials.strip()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer access token.",
        )

    url = f"{SUPABASE_URL}/auth/v1/user"
    try:
        data = http_json(
            url=url,
            method="GET",
            headers=_supabase_headers(access_token=token),
            timeout=15,
        )
    except UpstreamHTTPError as exc:
        if exc.status_code in (401, 403):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired session token. Please log in again.",
            ) from exc
        logger.warning(
            "Supabase token verification error (HTTP %s): %s",
            exc.status_code,
            exc.message,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unavailable.",
        ) from exc

    user_id = data.get("id")
    if not isinstance(user_id, str) or not user_id.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not verify user identity from token.",
        )

    return user_id.strip()


def request_password_reset(email: str, redirect_to: str | None = None) -> dict[str, Any]:
    """Send a password recovery email via Supabase Auth `/auth/v1/recover`."""
    _require_supabase_auth_config()
    url = f"{SUPABASE_URL}/auth/v1/recover"
    payload: dict[str, Any] = {"email": email}
    if redirect_to:
        payload["redirect_to"] = redirect_to

    try:
        http_json(
            url=url,
            method="POST",
            headers=_supabase_headers(),
            payload=payload,
            timeout=20,
        )
    except UpstreamHTTPError as exc:
        logger.warning("Supabase password reset failed (HTTP %s): %s", exc.status_code, exc.message)
        http_status = (
            exc.status_code
            if 400 <= exc.status_code < 500
            else status.HTTP_502_BAD_GATEWAY
        )
        raise HTTPException(status_code=http_status, detail=exc.message) from exc

    return {
        "sent": True,
        "message": "If an account exists for that email, a password recovery link has been sent.",
    }


def update_user_password(access_token: str, new_password: str) -> dict[str, Any]:
    """Update the authenticated or recovering user's password via Supabase `/auth/v1/user`."""
    _require_supabase_auth_config()
    token = access_token.strip()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing recovery or session access token.",
        )

    url = f"{SUPABASE_URL}/auth/v1/user"
    try:
        data = http_json(
            url=url,
            method="PUT",
            headers=_supabase_headers(access_token=token),
            payload={"password": new_password},
            timeout=20,
        )
    except UpstreamHTTPError as exc:
        logger.warning("Supabase password update failed (HTTP %s): %s", exc.status_code, exc.message)
        http_status = (
            exc.status_code
            if 400 <= exc.status_code < 500
            else status.HTTP_502_BAD_GATEWAY
        )
        raise HTTPException(status_code=http_status, detail=exc.message) from exc

    return {
        "updated": True,
        "email": data.get("email"),
        "message": "Password updated successfully! You can now continue in Lucky Tails Sanctuary.",
    }
