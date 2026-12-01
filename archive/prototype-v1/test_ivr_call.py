"""
Direct IVR Call Test Runner for FarmWater 360
Tests calling the farmer's number: 6379912268
"""

import os
import sys
import asyncio
from datetime import datetime
from dotenv import load_dotenv

load_dotenv()

import ivr_server

async def main():
    phone_number = "6379912268"
    print("=" * 60)
    print(f"FARMWATER 360 — IVR CALL TEST RUN FOR +91 {phone_number}")
    print("=" * 60)
    
    # 1. Inspect Environment Credentials
    sid = os.getenv("EXOTEL_SID")
    api_key = os.getenv("EXOTEL_API_KEY")
    api_token = os.getenv("EXOTEL_API_TOKEN")
    from_number = os.getenv("EXOTEL_FROM_NUMBER", "6379912268")
    
    print(f"[*] Target Destination (To): +91 {phone_number}")
    print(f"[*] Virtual Caller ID (From): +91 {from_number}")
    print(f"[*] Exotel Account SID: {'Configured (' + sid[:4] + '...)' if sid else 'NOT SET'}")
    print(f"[*] Exotel API Key:     {'Configured' if api_key else 'NOT SET'}")
    print(f"[*] Exotel API Token:   {'Configured' if api_token else 'NOT SET'}")
    print("-" * 60)
    
    # 2. Check Spoken TTS Message (Tamil & English)
    print("\n[AUDIO FLOW] Tamil TTS Message to be Spoken:")
    print(f'"{ivr_server.IVR_MESSAGE_TAMIL}"\n')
    print("[AUDIO FLOW] English Backup TTS Message:")
    print(f'"{ivr_server.IVR_MESSAGE_ENGLISH}"\n')
    print("[DTMF KEYPAD TREE] Expecting Farmer Input:")
    print("  Press 1 -> Motor switched off (updates status to 'farmer_confirmed_off')")
    print("  Press 2 -> Need 10 more minutes (timer extends +10 mins)")
    print("  Press 3 -> Repeat voice prompt")
    print("-" * 60)
    
    # 3. Simulate or Execute Call
    req = ivr_server.TriggerNowRequest(
        farmer_phone=phone_number,
        field_id="field-paddy-thanjavur-01",
        language=ivr_server.CallLanguage.TAMIL,
        from_number=from_number
    )
    
    print("\n[*] Invoking trigger_now endpoint...")
    try:
        response = await ivr_server.trigger_now(req)
        print("\n[+] SUCCESS! Response received:")
        for k, v in response.items():
            print(f"    {k}: {v}")
    except Exception as e:
        print(f"\n[!] Notice during live dispatch: {e}")
        print("\nExplanation:")
        print("To ring a physical GSM phone in India via cellular networks, cloud telephony")
        print("gateways (Exotel, Knowlarity, or Twilio) require valid Account SID and API Token")
        print("with outbound calling credits on the registered virtual number.")

if __name__ == "__main__":
    asyncio.run(main())
