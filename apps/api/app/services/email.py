"""Lightweight SMTP email sender using Python's standard library.

Reads ``SMTP_*`` configuration from ``os.environ`` with a fallback to
``apps/api/.env`` so local changes take effect without restarting.
"""

from __future__ import annotations

import asyncio
import os
import smtplib
import ssl
from email.message import EmailMessage
from pathlib import Path
from typing import Any

import structlog

log = structlog.get_logger(__name__)


def load_smtp_config() -> dict[str, Any]:
    env_file = Path(__file__).resolve().parents[2] / ".env"
    file_env: dict[str, str] = {}
    if env_file.exists():
        for raw_line in env_file.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            file_env[k.strip()] = v.strip()

    def cfg(key: str, default: str = "") -> str:
        return os.environ.get(key) or file_env.get(key, default)

    return {
        "enabled": cfg("SMTP_ENABLED", "false").lower() in {"1", "true", "yes"},
        "host": cfg("SMTP_HOST").strip(),
        "port": int(cfg("SMTP_PORT", "587")),
        "encryption": cfg("SMTP_ENCRYPTION", "starttls").strip().lower(),
        "username": cfg("SMTP_USERNAME").strip(),
        "password": cfg("SMTP_PASSWORD"),
        "from_name": cfg("SMTP_FROM_NAME", "NestFlow").strip(),
        "from_email": cfg("SMTP_FROM_EMAIL").strip(),
        "frontend_url": cfg("FRONTEND_URL", "http://localhost:5173").rstrip("/"),
    }


def _send_sync(
    *,
    host: str,
    port: int,
    encryption: str,
    username: str,
    password: str,
    from_name: str,
    from_email: str,
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str | None = None,
) -> None:
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{from_name} <{from_email}>" if from_name else from_email
    msg["To"] = to_email
    msg.set_content(text_body)
    if html_body:
        msg.add_alternative(html_body, subtype="html")

    enc = encryption.lower()
    if enc == "ssl":
        context = ssl.create_default_context()
        with smtplib.SMTP_SSL(host, port, timeout=15, context=context) as server:
            if username and password:
                server.login(username, password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=15) as server:
            server.ehlo()
            if enc == "starttls":
                context = ssl.create_default_context()
                server.starttls(context=context)
                server.ehlo()
            if username and password:
                server.login(username, password)
            server.send_message(msg)


async def send_email(
    *,
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str | None = None,
    overrides: dict[str, Any] | None = None,
) -> None:
    cfg = load_smtp_config()
    if overrides:
        for key, value in overrides.items():
            if value is not None and value != "":
                cfg[key] = value

    if not cfg["host"] or not cfg["from_email"]:
        raise ValueError("SMTP host and from_email must be configured.")

    await asyncio.to_thread(
        _send_sync,
        host=str(cfg["host"]),
        port=int(cfg["port"]),
        encryption=str(cfg["encryption"]),
        username=str(cfg["username"]),
        password=str(cfg["password"]),
        from_name=str(cfg["from_name"]),
        from_email=str(cfg["from_email"]),
        to_email=to_email.strip(),
        subject=subject,
        text_body=text_body,
        html_body=html_body,
    )


async def send_admin_invite_email(
    *,
    to_email: str,
    display_name: str,
    society_name: str,
    setup_url: str,
) -> bool:
    """Best-effort invite email to a newly created society admin.

    Returns True if delivered, False if SMTP is disabled or sending failed.
    """
    cfg = load_smtp_config()
    if not cfg["enabled"] or not cfg["host"] or not cfg["from_email"]:
        log.info("email.invite.skipped", reason="smtp_disabled", to=to_email)
        return False

    subject = f"Set your password for {society_name} on NestFlow"
    text_body = (
        f"Hi {display_name},\n\n"
        f"You have been added as the administrator for {society_name} on NestFlow.\n\n"
        f"Please click the link below to set your password and activate your account:\n"
        f"{setup_url}\n\n"
        f"This link expires in 48 hours.\n\n"
        f"— NestFlow"
    )
    html_body = f"""\
<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#ffffff;font-family:Roboto,Arial,sans-serif;color:#202124;">
    <div style="max-width:520px;margin:0 auto;border:1px solid #dadce0;border-radius:12px;padding:32px;">
      <div style="font-size:20px;font-weight:600;color:#1a73e8;margin-bottom:16px;">NestFlow</div>
      <h1 style="font-size:22px;font-weight:500;margin:0 0 12px;">Welcome to {society_name}</h1>
      <p style="font-size:14px;line-height:1.6;color:#5f6368;margin:0 0 24px;">
        Hi {display_name}, you have been added as the Society Administrator for <strong>{society_name}</strong>.
        Click the button below to set your password and sign in to your dashboard.
      </p>
      <a href="{setup_url}" style="display:inline-block;background:#1a73e8;color:#ffffff;text-decoration:none;font-size:14px;font-weight:500;padding:12px 24px;border-radius:999px;">
        Set Password
      </a>
      <p style="font-size:12px;color:#80868b;margin:24px 0 0;line-height:1.5;">
        If the button doesn't work, copy and paste this link into your browser:<br />
        <a href="{setup_url}" style="color:#1a73e8;word-break:break-all;">{setup_url}</a>
      </p>
      <p style="font-size:12px;color:#80868b;margin:16px 0 0;">This link expires in 48 hours.</p>
    </div>
  </body>
</html>
"""
    try:
        await send_email(
            to_email=to_email,
            subject=subject,
            text_body=text_body,
            html_body=html_body,
        )
        log.info("email.invite.sent", to=to_email, society=society_name)
        return True
    except Exception as exc:
        log.warning("email.invite.failed", to=to_email, society=society_name, error=str(exc))
        return False


async def send_member_invite_email(
    *,
    to_email: str,
    display_name: str,
    society_name: str,
    setup_url: str,
) -> bool:
    """Best-effort invite / password-setup email to a newly created member."""
    cfg = load_smtp_config()
    if not cfg["enabled"] or not cfg["host"] or not cfg["from_email"]:
        log.info("email.member_invite.skipped", reason="smtp_disabled", to=to_email)
        return False

    subject = f"Set your password for {society_name} on NestFlow"
    text_body = (
        f"Hi {display_name},\n\n"
        f"You have been added as a member of {society_name} on NestFlow.\n\n"
        f"Click the link below to set your password and sign in:\n"
        f"{setup_url}\n\n"
        f"This link expires in 48 hours.\n\n"
        f"— NestFlow"
    )
    html_body = f"""\
<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#ffffff;font-family:Roboto,Arial,sans-serif;color:#202124;">
    <div style="max-width:520px;margin:0 auto;border:1px solid #dadce0;border-radius:12px;padding:32px;">
      <div style="font-size:20px;font-weight:600;color:#1a73e8;margin-bottom:16px;">NestFlow</div>
      <h1 style="font-size:22px;font-weight:500;margin:0 0 12px;">Welcome to {society_name}</h1>
      <p style="font-size:14px;line-height:1.6;color:#5f6368;margin:0 0 24px;">
        Hi {display_name}, your account has been created for <strong>{society_name}</strong>.
        Click the button below to set your password and sign in.
      </p>
      <a href="{setup_url}" style="display:inline-block;background:#1a73e8;color:#ffffff;text-decoration:none;font-size:14px;font-weight:500;padding:12px 24px;border-radius:999px;">
        Set Password
      </a>
      <p style="font-size:12px;color:#80868b;margin:24px 0 0;line-height:1.5;">
        If the button doesn't work, copy and paste this link into your browser:<br />
        <a href="{setup_url}" style="color:#1a73e8;word-break:break-all;">{setup_url}</a>
      </p>
      <p style="font-size:12px;color:#80868b;margin:16px 0 0;">This link expires in 48 hours.</p>
    </div>
  </body>
</html>
"""
    try:
        await send_email(
            to_email=to_email,
            subject=subject,
            text_body=text_body,
            html_body=html_body,
        )
        log.info("email.member_invite.sent", to=to_email, society=society_name)
        return True
    except Exception as exc:
        log.warning("email.member_invite.failed", to=to_email, society=society_name, error=str(exc))
        return False


def _signing_key() -> bytes:
    import hashlib

    cfg = load_smtp_config()
    raw = os.environ.get("JWT_SECRET_KEY") or os.environ.get("SECRET_KEY") or cfg["password"] or "nestflow-invite-secret"
    return hashlib.sha256(raw.encode("utf-8")).digest()


def create_password_setup_token(*, email: str, society_id: str | None, expires_hours: int = 48) -> str:
    """Create a URL-safe HMAC-signed token for setting an initial password."""
    import base64
    import hashlib
    import hmac
    import json
    import time

    payload = {
        "email": email.strip().lower(),
        "society_id": str(society_id) if society_id else None,
        "exp": int(time.time()) + expires_hours * 3600,
    }
    raw = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).rstrip(b"=")
    sig = base64.urlsafe_b64encode(hmac.new(_signing_key(), raw, hashlib.sha256).digest()).rstrip(b"=")
    return f"{raw.decode('ascii')}.{sig.decode('ascii')}"


def verify_password_setup_token(token: str) -> dict[str, Any]:
    """Verify an invite token and return its payload, or raise ValueError."""
    import base64
    import hashlib
    import hmac
    import json
    import time

    parts = token.strip().split(".")
    if len(parts) != 2:
        raise ValueError("Invalid password setup link.")

    raw_b64, sig_b64 = parts
    expected_sig = base64.urlsafe_b64encode(
        hmac.new(_signing_key(), raw_b64.encode("ascii"), hashlib.sha256).digest()
    ).rstrip(b"=").decode("ascii")
    if not hmac.compare_digest(sig_b64, expected_sig):
        raise ValueError("Invalid or tampered password setup link.")

    padded = raw_b64 + "=" * (-len(raw_b64) % 4)
    try:
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
    except Exception as exc:
        raise ValueError("Malformed password setup link.") from exc

    if int(payload.get("exp", 0)) < int(time.time()):
        raise ValueError("This password setup link has expired.")
    return payload
