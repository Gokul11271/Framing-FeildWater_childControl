"""/api/auth/* and /api/user/profile"""
from __future__ import annotations

import time

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import AuthToken, FamilyMember, User
from ..schemas import ChangePinIn, LoginIn, ProfileIn, RegisterIn, user_out
from ..security import bearer, current_user, hash_pin, issue_token, token_hash, verify_pin

router = APIRouter(tags=["Auth & profile"])

# A 4-digit PIN is guessable, so lock a number after repeated wrong PINs.
MAX_FAILS, LOCK_SECONDS = 5, 15 * 60
_fails: dict[str, tuple[int, float]] = {}


def normalise_phone(phone: str) -> str:
    """'+91 98765-43210' / '919876543210' / '09876543210' -> '9876543210' (one account per number)."""
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    return digits


def _check_lock(phone: str) -> None:
    count, until = _fails.get(phone, (0, 0.0))
    if count >= MAX_FAILS and time.time() < until:
        minutes = int((until - time.time()) // 60) + 1
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                            f"Too many wrong PINs. Try again in {minutes} min.")
    if count >= MAX_FAILS:
        _fails.pop(phone, None)


def _record_fail(phone: str) -> None:
    count, _ = _fails.get(phone, (0, 0.0))
    _fails[phone] = (count + 1, time.time() + LOCK_SECONDS)


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
def register(body: RegisterIn, db: Session = Depends(get_db)) -> dict:
    phone = normalise_phone(body.phone)
    if db.query(User).filter_by(phone=phone).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "This mobile number is already registered. Please log in.")
    user = User(name=body.name.strip(), phone=phone, pin_hash=hash_pin(body.pin), district=body.district,
                village=body.village, language=body.language, reminder_channel=body.reminder_channel,
                lat=body.lat, lng=body.lng)
    db.add(user)
    db.flush()
    for fm in body.family:
        db.add(FamilyMember(user_id=user.id, **fm.model_dump()))
    db.commit()
    return {"token": issue_token(db, user), "user": user_out(user)}


@router.post("/auth/login")
def login(body: LoginIn, db: Session = Depends(get_db)) -> dict:
    phone = normalise_phone(body.phone)
    _check_lock(phone)
    user = db.query(User).filter_by(phone=phone).first()
    if not user or not verify_pin(body.pin, user.pin_hash):
        _record_fail(phone)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Mobile number or PIN is incorrect")
    _fails.pop(phone, None)
    return {"token": issue_token(db, user), "user": user_out(user)}


@router.post("/auth/logout")
def logout(creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> dict:
    """Ends this phone's session (the token stops working). Safe to call twice."""
    if creds:
        db.query(AuthToken).filter_by(token_hash=token_hash(creds.credentials)).delete()
        db.commit()
    return {"ok": True}


@router.post("/auth/logout-all")
def logout_all(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """Signs the account out on every phone (e.g. after losing a phone)."""
    n = db.query(AuthToken).filter_by(user_id=user.id).delete()
    db.commit()
    return {"ok": True, "sessions_ended": n}


@router.put("/auth/pin")
def change_pin(body: ChangePinIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    if not verify_pin(body.old_pin, user.pin_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Current PIN is incorrect")
    user.pin_hash = hash_pin(body.new_pin)
    db.commit()
    return {"ok": True}


@router.get("/user/profile")
def get_profile(user: User = Depends(current_user)) -> dict:
    return user_out(user)


@router.put("/user/profile")
def update_profile(body: ProfileIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(user, key, value)
    db.add(user)
    db.commit()
    return user_out(user)
