"""IVR voice calls: Mock provider (default, zero cost) and Twilio (optional).

Call flow
---------
Timer ends -> scheduler -> place_call() -> farmer's phone hears the message in
their language -> presses a key -> /api/ivr/webhook -> handle_digit():
    1 = motor switched OFF   -> session completed, family notified
    2 = extend 10 minutes    -> planned end pushed back, reminder re-armed
    3 = repeat message
"""
from __future__ import annotations

import logging
import uuid
from datetime import timedelta
from xml.sax.saxutils import escape

import httpx
from sqlalchemy.orm import Session

from ..config import settings
from ..database import utcnow
from ..models import FamilyMember, IrrigationSession, IvrCall, User
from . import notification_service

log = logging.getLogger("farmwater.ivr")

SCRIPTS = {
    "ta": ("வணக்கம். உங்கள் வயலுக்கான நீர்ப்பாசன நேரம் முடிந்துள்ளது. தயவுசெய்து மோட்டாரை அணைக்கவும். "
           "மோட்டாரை அணைத்துவிட்டால் 1-ஐ அழுத்தவும். 10 நிமிடம் நீட்டிக்க 2-ஐ அழுத்தவும். "
           "மீண்டும் கேட்க 3-ஐ அழுத்தவும்."),
    "hi": ("नमस्ते। आपके खेत की सिंचाई का समय पूरा हो गया है। कृपया मोटर बंद कर दें। "
           "मोटर बंद हो गई हो तो 1 दबाएँ। 10 मिनट बढ़ाने के लिए 2 दबाएँ। संदेश दोबारा सुनने के लिए 3 दबाएँ।"),
    "en": ("Hello. The irrigation time for your field is complete. Please switch off the motor. "
           "Press 1 if the motor is off. Press 2 to extend by 10 minutes. Press 3 to repeat this message."),
    "kn": ("ನಮಸ್ಕಾರ. ನಿಮ್ಮ ಹೊಲದ ನೀರಾವರಿ ಸಮಯ ಮುಗಿದಿದೆ. ದಯವಿಟ್ಟು ಮೋಟಾರ್ ಆಫ್ ಮಾಡಿ. "
           "ಮೋಟಾರ್ ಆಫ್ ಮಾಡಿದ್ದರೆ 1 ಒತ್ತಿ. 10 ನಿಮಿಷ ವಿಸ್ತರಿಸಲು 2 ಒತ್ತಿ. ಮತ್ತೆ ಕೇಳಲು 3 ಒತ್ತಿ."),
    "ml": ("നമസ്കാരം. നിങ്ങളുടെ വയലിലെ ജലസേചന സമയം പൂർത്തിയായി. ദയവായി മോട്ടോർ ഓഫ് ചെയ്യുക. "
           "മോട്ടോർ ഓഫ് ചെയ്തെങ്കിൽ 1 അമർത്തുക. 10 മിനിറ്റ് നീട്ടാൻ 2 അമർത്തുക. വീണ്ടും കേൾക്കാൻ 3 അമർത്തുക."),
}
# Romanised Tamil read by Polly.Aditi (en-IN) - the voice that worked reliably in the first prototype.
TAMIL_TRANSLITERATED = (
    "Vanakkam. Idhu Uzhavan Neervalam neer paasana ninaivoottal. Ungal vayalukkaana neer paaychum neram mudindhadhu. "
    "Thayavuseidhu motor-ai anaikkavum. Motor-ai anaithu vittaal ondru azhuthavum. "
    "Pathu nimidam neetikka irandu azhuthavum. Meendum ketka moondru azhuthavum."
)
PROTOTYPE_TWIML = (
    '<?xml version="1.0" encoding="UTF-8"?><Response><Gather numDigits="1" timeout="10">'
    f'<Say voice="Polly.Aditi" language="en-IN">{TAMIL_TRANSLITERATED}</Say></Gather>'
    '<Say voice="Polly.Aditi" language="en-IN">Nandri. Vanakkam.</Say></Response>'
)
REPLIES = {  # spoken after a keypress: (motor off, extended)
    "ta": ("நன்றி. மோட்டார் அணைக்கப்பட்டது என பதிவு செய்யப்பட்டது. வணக்கம்.", "சரி. 10 நிமிடம் நீட்டிக்கப்பட்டது. வணக்கம்."),
    "ta_latin": ("Nandri. Motor anaikka-pattadhu endru pathivu seiyya-pattadhu. Vanakkam.", "Sari. Pathu nimidam neetikka-pattadhu. Vanakkam."),
    "en": ("Thank you. Motor off has been recorded. Goodbye.", "Okay. Extended by 10 minutes. Goodbye."),
    "kn": ("ಧನ್ಯವಾದ. ಮೋಟಾರ್ ಆಫ್ ದಾಖಲಾಗಿದೆ.", "ಸರಿ. 10 ನಿಮಿಷ ವಿಸ್ತರಿಸಲಾಗಿದೆ."),
    "ml": ("നന്ദി. മോട്ടോർ ഓഫ് രേഖപ്പെടുത്തി.", "ശരി. 10 മിനിറ്റ് നീട്ടി."),
    "hi": ("धन्यवाद। मोटर बंद होना दर्ज कर लिया गया है।", "ठीक है। 10 मिनट बढ़ा दिए गए हैं।"),
}
CONFIRMS = {  # short call after the farmer taps "Motor OFF" in the app (no keypress needed)
    "ta": "வணக்கம். உங்கள் வயலுக்கான நீர்ப்பாசனம் முடிந்தது. மோட்டார் அணைக்கப்பட்டது என பதிவு செய்யப்பட்டது. நன்றி.",
    "ta_latin": "Vanakkam. Ungal vayalukkaana neer paasanam mudindhadhu. Motor anaikka-pattadhu endru pathivu seiyya-pattadhu. Nandri.",
    "hi": "नमस्ते। आपके खेत की सिंचाई पूरी हो गई है। मोटर बंद होना दर्ज कर लिया गया है। धन्यवाद।",
    "en": "Hello. Irrigation for your field is complete. Motor off has been recorded. Thank you.",
    "kn": "ನಮಸ್ಕಾರ. ನಿಮ್ಮ ಹೊಲದ ನೀರಾವರಿ ಮುಗಿದಿದೆ. ಮೋಟಾರ್ ಆಫ್ ದಾಖಲಾಗಿದೆ. ಧನ್ಯವಾದ.",
    "ml": "നമസ്കാരം. നിങ്ങളുടെ വയലിലെ ജലസേചനം പൂർത്തിയായി. മോട്ടോർ ഓഫ് രേഖപ്പെടുത്തി. നന്ദി.",
}
GOOGLE_VOICES = {"ta": "Google.ta-IN-Standard-A", "kn": "Google.kn-IN-Standard-A", "ml": "Google.ml-IN-Standard-A"}


def script_for(language: str) -> str:
    return SCRIPTS.get(language, SCRIPTS["en"])


def e164(phone: str) -> str:
    """'98765 43210' / '09876543210' / '919876543210' -> '+919876543210' (Twilio needs E.164)."""
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    if str(phone).strip().startswith("+"):
        return "+" + digits
    cc = settings.default_country_code.lstrip("+")
    if len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) == 10:
        return f"+{cc}{digits}"
    if digits.startswith(cc) and len(digits) == len(cc) + 10:
        return "+" + digits
    raise ValueError(f"Invalid phone number: {phone!r}")


def _say(language: str, text_key: str = "script", reply: int | None = None) -> str:
    """<Say> element with the right voice for the language."""
    transliterate = language == "ta" and settings.ivr_tamil_voice != "google"
    if text_key == "confirm":
        text = CONFIRMS["ta_latin" if transliterate else language if language in CONFIRMS else "en"]
    elif reply is not None:
        text = REPLIES["ta_latin" if transliterate else language if language in REPLIES else "en"][reply]
    else:
        text = TAMIL_TRANSLITERATED if transliterate else script_for(language)
    if language == "hi" and not transliterate:
        voice, lang = "Polly.Aditi", "hi-IN"            # Aditi speaks Hindi natively
    elif transliterate or language not in GOOGLE_VOICES:
        voice, lang = "Polly.Aditi", "en-IN"
    else:
        voice, lang = GOOGLE_VOICES[language], f"{language}-IN"
    return f'<Say voice="{voice}" language="{lang}">{escape(text)}</Say>'


def twiml(call: IvrCall, level: int = 0) -> str:
    """level 0 = full; 1 = no 'no key pressed' redirect; 2 = old-script style (no callback URL at all)."""
    if getattr(call, "purpose", None) == "motor_off_confirm":
        return f'<?xml version="1.0" encoding="UTF-8"?><Response>{_say(call.language, "confirm")}</Response>'
    say = _say(call.language)
    if settings.public_base_url and level == 1:
        action = f"{settings.public_base_url}/api/ivr/webhook?call_id={call.id}"
        return (f'<?xml version="1.0" encoding="UTF-8"?><Response>'
                f'<Gather numDigits="1" timeout="10" action="{escape(action)}" method="POST">{say}</Gather>{say}</Response>')
    if level >= 2:
        return f'<?xml version="1.0" encoding="UTF-8"?><Response><Gather numDigits="1" timeout="10">{say}</Gather>{say}</Response>'
    if settings.public_base_url:
        action = f"{settings.public_base_url}/api/ivr/webhook?call_id={call.id}"
        body = (f'<Gather numDigits="1" timeout="10" action="{escape(action)}" method="POST">{say}</Gather>'
                f'<Redirect method="POST">{escape(action)}&amp;Digits=timeout</Redirect>')
    else:
        # No public URL: Twilio cannot report the keypress back, so just say the message twice.
        body = f'{say}<Pause length="1"/>{say}'
    return f'<?xml version="1.0" encoding="UTF-8"?><Response>{body}</Response>'


def reply_twiml(call: IvrCall, digit: str) -> str:
    if digit == "3":
        return twiml(call)
    if digit in ("1", "2"):
        return f'<?xml version="1.0" encoding="UTF-8"?><Response>{_say(call.language, reply=0 if digit == "1" else 1)}<Hangup/></Response>'
    return '<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>'


# Plain-language help for the Twilio errors farmers actually hit
TWILIO_HELP = {
    21219: "{phone} is not verified in Twilio. A trial account can only call verified numbers: add it at "
           "console.twilio.com > Phone Numbers > Verified Caller IDs, or upgrade the Twilio account.",
    21608: "{phone} is not verified in Twilio. A trial account can only send SMS to verified numbers: add it at "
           "console.twilio.com > Phone Numbers > Verified Caller IDs, or upgrade the Twilio account.",
    21215: "Calls to {phone} are not enabled. In Twilio turn on India under Voice > Settings > Geo permissions.",
    21408: "SMS to {phone} is not enabled. In Twilio turn on India under Messaging > Settings > Geo permissions.",
    21211: "{phone} is not a valid phone number.",
    21614: "{phone} cannot receive SMS (not a mobile number).",
}


def twilio_error(err: dict, phone: str) -> str:
    code = err.get("code")
    if code in TWILIO_HELP:
        return TWILIO_HELP[code].format(phone=phone) + f" (Twilio {code})"
    return f"Twilio error {code}: {err.get('message')}"


def status() -> dict:
    """What the IVR needs and what is missing (shown in the app and /api/health)."""
    missing: list[str] = []
    if settings.ivr_provider == "twilio":
        for key, val in (("TWILIO_ACCOUNT_SID", settings.twilio_account_sid), ("TWILIO_AUTH_TOKEN", settings.twilio_auth_token),
                         ("TWILIO_FROM_NUMBER", settings.twilio_from_number)):
            if not val:
                missing.append(key)
    return {
        "provider": settings.ivr_provider,
        "ready": not missing,
        "missing": missing,
        "keypress_capture": settings.ivr_provider == "mock" or bool(settings.public_base_url),
        "tamil_voice": settings.ivr_tamil_voice,
    }


async def _twilio_dial(call: IvrCall) -> str:
    st = status()
    if not st["ready"]:
        raise RuntimeError("Twilio not configured, missing: " + ", ".join(st["missing"]))
    url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Calls.json"
    base = {"To": e164(call.phone), "From": settings.twilio_from_number}
    callbacks = {}
    if settings.public_base_url:
        callbacks = {"StatusCallback": f"{settings.public_base_url}/api/ivr/status-callback?call_id={call.id}",
                     "StatusCallbackEvent": "completed"}
    # Trial accounts reject some optional parameters ("limited parameter access"). Try the full request
    # first, then simpler ones, ending with exactly what the original working script sent.
    attempts = [{**base, **callbacks, "Twiml": twiml(call, 0)}, {**base, "Twiml": twiml(call, 0)},
                {**base, "Twiml": twiml(call, 1)}, {**base, "Twiml": twiml(call, 2)}]
    if settings.public_base_url:
        # Some trial accounts refuse inline TwiML outright; let Twilio fetch it from us instead.
        attempts.append({**base, "Url": f"{settings.public_base_url}/api/ivr/twiml?call_id={call.id}", "Method": "GET"})
        attempts.append({**base, "Url": f"{settings.public_base_url}/api/ivr/twiml?call_id={call.id}"})
    if getattr(call, "purpose", None) != "motor_off_confirm":
        attempts.append({**base, "Twiml": PROTOTYPE_TWIML})  # byte-for-byte what the first prototype sent
    seen, unique = set(), []
    for a in attempts:
        k = tuple(sorted(a.items()))
        if k not in seen:
            seen.add(k)
            unique.append(a)
    async with httpx.AsyncClient(timeout=15.0) as client:
        for i, data in enumerate(unique):
            resp = await client.post(url, auth=(settings.twilio_account_sid, settings.twilio_auth_token), data=data)
            if resp.status_code < 400:
                if i:
                    log.warning("Twilio accepted the call only in simplified form #%d (trial account limits)", i)
                break
            try:
                limited = "limited parameter access" in resp.json().get("message", "") or resp.json().get("code") == 0
            except ValueError:
                limited = False
            if not limited:
                break
            log.warning("Twilio rejected call form #%d (params: %s): %s; trying a simpler one",
                        i, ",".join(sorted(data)), resp.text[:300])
    if resp.status_code >= 400:
        try:
            msg = twilio_error(resp.json(), e164(call.phone))
        except ValueError:
            msg = f"Twilio HTTP {resp.status_code}"
        raise RuntimeError(msg)
    return resp.json().get("sid", "")


def create_call(db: Session, *, user: User, phone: str, language: str, session_id: int | None = None,
                family_member_id: int | None = None, scheduled_time=None, purpose: str = "motor_off") -> IvrCall:
    call = IvrCall(
        id=str(uuid.uuid4()), user_id=user.id, family_member_id=family_member_id, session_id=session_id,
        phone=phone, language=language, purpose=purpose, scheduled_time=scheduled_time or utcnow(),
        call_status="scheduled", provider=settings.ivr_provider, script=script_for(language),
    )
    db.add(call)
    db.flush()
    return call


async def place_call(db: Session, call: IvrCall) -> IvrCall:
    """Dial now. Mock calls go to 'ringing' and wait for a simulated keypress."""
    call.error = None
    try:
        if call.provider == "twilio":
            call.provider_ref = await _twilio_dial(call)
            log.info("Twilio call %s -> %s placed (%s)", call.id, e164(call.phone), call.provider_ref)
        else:
            call.provider_ref = f"mock-{call.id[:8]}"
        call.call_status = "ringing"
    except Exception as exc:
        log.error("IVR dial failed for %s: %s", call.id, exc)
        call.call_status = "failed"
        call.error = str(exc)
    db.commit()
    return call


def handle_digit(db: Session, call: IvrCall, digit: str) -> dict:
    call.response = (digit or "")[:16]
    session = db.get(IrrigationSession, call.session_id) if call.session_id else None
    user = db.get(User, call.user_id)
    result = {"call_id": call.id, "digit": digit}

    if digit == "1":
        call.call_status = "completed"
        if session and session.status == "running":
            session.status = "completed"
            session.ended_at = utcnow()
            session.completed_via = "ivr"
            notification_service.irrigation_completed(db, user, session, via="ivr")
        result["action"] = "motor_off_confirmed"
    elif digit == "2":
        call.call_status = "completed"
        if session and session.status == "running":
            base = max(session.planned_end, utcnow())
            session.planned_end = base + timedelta(minutes=settings.ivr_extend_minutes)
            session.planned_minutes += settings.ivr_extend_minutes
            session.reminder_sent = False
        result["action"] = "extended"
        result["extend_minutes"] = settings.ivr_extend_minutes
    elif digit == "3":
        call.call_status = "ringing"
        result["action"] = "repeat"
        result["script"] = call.script
    elif digit == "timeout":
        call.call_status = "no_answer"
        result["action"] = "no_response"
    else:
        result["action"] = "ignored"
    db.commit()
    return result


def reminder_targets(db: Session, user: User) -> list[tuple[str, str, int | None]]:
    """(phone, language, family_member_id) for everyone who should get a voice call."""
    targets: list[tuple[str, str, int | None]] = []
    if user.phone:  # the registered farmer is always called when the timer ends
        targets.append((user.phone, user.language, None))
    for fm in db.query(FamilyMember).filter_by(user_id=user.id, channel="ivr"):
        if fm.phone != user.phone:
            targets.append((fm.phone, fm.language, fm.id))
    return targets
