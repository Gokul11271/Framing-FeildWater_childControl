"""Twilio trial accounts can only call / SMS verified numbers.

This adds a family member's (or the farmer's) number to Twilio's Verified Caller IDs
through the API: Twilio phones the number and the person types the 6-digit code shown
in the app on their keypad. Not needed after the Twilio account is upgraded.
"""
from __future__ import annotations

import logging
import time

import httpx

from ..config import settings
from . import ivr_service

log = logging.getLogger("farmwater.verify")
_cache: tuple[float, set[str]] = (0.0, set())


def _base() -> str:
    return f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}"


def _auth() -> tuple[str, str]:
    return settings.twilio_account_sid, settings.twilio_auth_token


def enabled() -> bool:
    return settings.ivr_provider == "twilio" and ivr_service.status()["ready"]


async def verified_numbers(force: bool = False) -> set[str]:
    """All numbers this Twilio account may call (cached for a minute)."""
    global _cache
    if not force and time.time() - _cache[0] < 60:
        return _cache[1]
    nums: set[str] = set()
    async with httpx.AsyncClient(timeout=20.0) as client:
        for path in ("/OutgoingCallerIds.json", "/IncomingPhoneNumbers.json"):
            r = await client.get(_base() + path, auth=_auth(), params={"PageSize": 1000})
            if r.status_code == 200:
                for row in r.json().get("outgoing_caller_ids", []) + r.json().get("incoming_phone_numbers", []):
                    nums.add(row.get("phone_number", ""))
    _cache = (time.time(), nums)
    return nums


async def status(phones: list[str]) -> dict[str, bool]:
    """{original phone: verified?}. Without Twilio (mock), every number counts as verified."""
    if not enabled():
        return {p: True for p in phones}
    ok = await verified_numbers()
    out = {}
    for p in phones:
        try:
            out[p] = ivr_service.e164(p) in ok
        except ValueError:
            out[p] = False
    return out


async def start(phone: str, name: str) -> dict:
    """Ask Twilio to call the number. Returns the code the person must type on their keypad."""
    if not enabled():
        return {"status": "verified"}
    number = ivr_service.e164(phone)
    if number in await verified_numbers(force=True):
        return {"status": "verified"}
    async with httpx.AsyncClient(timeout=20.0) as client:
        r = await client.post(_base() + "/OutgoingCallerIds.json", auth=_auth(),
                              data={"PhoneNumber": number, "FriendlyName": (name or number)[:64]})
    if r.status_code >= 400:
        err = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
        if "already verified" in str(err.get("message", "")).lower():
            return {"status": "verified"}
        if err.get("code") == 10002 or "trial account" in str(err.get("message", "")).lower():
            # Twilio does not allow verification calls from trial accounts: verify on the Twilio website instead
            return {"status": "manual", "phone": number,
                    "url": "https://console.twilio.com/us1/develop/phone-numbers/manage/verified"}
        raise RuntimeError(ivr_service.twilio_error(err, number) if err else f"Twilio HTTP {r.status_code}")
    code = r.json().get("validation_code")
    log.info("verification call started for %s", number)
    return {"status": "calling", "code": str(code), "phone": number}
