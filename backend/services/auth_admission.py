"""Bound unauthenticated password work without trusting forwarded-IP headers."""

from fastapi import Request


async def _admit(
    request: Request,
    scope: str,
    peer_env: str,
    peer_default: str,
    global_env: str,
    global_default: str,
) -> None:
    # Lazy import avoids a cycle through authenticated AI-limit dependencies.
    from services.rate_limit import _enforce_limit

    await _enforce_limit(
        scope=scope + "_global", identity="all", env_name=global_env, default=global_default
    )
    await _enforce_limit(
        scope=scope,
        identity=request.client.host if request.client else "unknown",
        env_name=peer_env,
        default=peer_default,
    )


async def enforce_login_rate_limit(request: Request) -> None:
    await _admit(
        request, "login", "AUTH_RATE_LIMIT", "20/minute", "AUTH_GLOBAL_RATE_LIMIT", "200/minute"
    )


async def enforce_password_reset_rate_limit(request: Request) -> None:
    await _admit(
        request,
        "password_reset",
        "PASSWORD_RESET_RATE_LIMIT",
        "5/minute",
        "PASSWORD_RESET_GLOBAL_RATE_LIMIT",
        "100/minute",
    )
