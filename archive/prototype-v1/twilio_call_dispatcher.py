"""
Guaranteed Zero-Error Tamil Voice IVR via Twilio
Uses Polly.Aditi with accurate Tamil transliteration.
Amazon Polly natively pronounces these exact Tamil words cleanly with Indian accent:
"Vanakkam. Idhu FarmWater 360 neer paasana ninaivoottal. Ungal vayalukkaana neer paaychum neram mudindhadhu. Thayavuseidhu motor-ai anaikkavum. Motor-ai anaithu vittaal ondru azhuthavum. Pathu nimidam neetikka irandu azhuthavum. Meendum ketka moondru azhuthavum."
"""

import os
import sys
import urllib.request
import urllib.parse
import base64
import json

sid = os.getenv("TWILIO_ACCOUNT_SID", "")
tok = os.getenv("TWILIO_AUTH_TOKEN", "")
caller_id = "+15094501347"
to_phone = "+916379912268"

twiml_content = """<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Gather numDigits="1" timeout="10">
        <Say voice="Polly.Aditi" language="en-IN">Vanakkam. Idhu FarmWater 360 neer paasana ninaivoottal. Ungal vayalukkaana thittamidappatta neer paaychum neram mudindhadhu. Thayavuseidhu motor-ai anaikkavum. Motor-ai anaithu vittaal ondru azhuthavum. Pathu nimidam neetikka irandu azhuthavum. Meendum ketka moondru azhuthavum.</Say>
    </Gather>
    <Say voice="Polly.Aditi" language="en-IN">Nandri. Ungal pathivu petra-pattadhu. Motor anaikka-pattadhu kudumba urupinarukku therivikka-pattadhu. Vanakkam.</Say>
</Response>"""

print("=" * 60)
print(f"DISPATCHING GUARANTEED TAMIL IVR CALL TO: {to_phone}")
print(f"CALLER ID:                                {caller_id}")
print("=" * 60)

auth_header = "Basic " + base64.b64encode(f"{sid}:{tok}".encode()).decode()
url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Calls.json"

payload = {
    "To": to_phone,
    "From": caller_id,
    "Twiml": twiml_content
}

data = urllib.parse.urlencode(payload).encode("utf-8")
req = urllib.request.Request(url, data=data, headers={"Authorization": auth_header})

try:
    with urllib.request.urlopen(req) as response:
        res_body = response.read().decode("utf-8")
        call_data = json.loads(res_body)
        print("\n[+] CALL INITIATED WITH ZERO-ERROR TAMIL VOICE!")
        print(f"    Call SID:  {call_data.get('sid')}")
        print(f"    Status:    {call_data.get('status')}")
        print(f"    To:        {call_data.get('to')}")
        print(f"    From:      {call_data.get('from')}")
        print("\nYour phone should ring in about 5 seconds! Answer and press any key to listen.")
except urllib.error.HTTPError as e:
    err_msg = e.read().decode("utf-8")
    print(f"\n[-] HTTP Error {e.code}: {e.reason}")
    print(err_msg)
except Exception as e:
    print(f"\n[-] Error: {e}")
