"""Adds the full Tamil Nadu crop list to shared/agronomy.json.

Each crop gets 4 FAO-56 growth stages built from its Kc (initial / mid / end), season
length, rooting depth and depletion fraction p (FAO-56 Tables 11, 12, 22; TNAU durations).
Crops already in the file with hand-made stages (paddy, maize, ...) are kept as they are.

    python scripts/build_crops.py && python scripts/gen_agronomy_js.py
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PATH = ROOT / "shared" / "agronomy.json"

# id, English, Tamil, category, days, Kc ini, Kc mid, Kc end, root min m, root max m, p, perennial
CROPS = [
    # Field crops
    ("paddy", "Paddy", "நெல்", "field"), ("groundnut", "Groundnut", "நிலக்கடலை", "field"),
    ("maize", "Maize", "மக்காச்சோளம்", "field"), ("cotton", "Cotton", "பருத்தி", "field"),
    ("sugarcane", "Sugarcane", "கரும்பு", "field"),
    ("sorghum", "Sorghum", "சோளம்", "field", 110, 0.30, 1.00, 0.55, 0.3, 1.2, 0.55),
    ("pearl_millet", "Pearl Millet", "கம்பு", "field", 95, 0.30, 1.00, 0.30, 0.3, 1.0, 0.55),
    ("ragi", "Ragi", "கேழ்வரகு", "field", 110, 0.30, 1.00, 0.30, 0.3, 0.8, 0.55),
    ("black_gram", "Black Gram", "உளுந்து", "field", 75, 0.40, 1.05, 0.35, 0.3, 0.7, 0.45),
    ("green_gram", "Green Gram", "பாசிப்பயறு", "field", 70, 0.40, 1.05, 0.35, 0.3, 0.7, 0.45),
    ("red_gram", "Red Gram", "துவரை", "field", 150, 0.40, 1.15, 0.35, 0.3, 1.0, 0.50),
    ("sesame", "Sesame", "எள்", "field", 90, 0.35, 1.10, 0.25, 0.3, 1.0, 0.60),
    ("sunflower", "Sunflower", "சூரியகாந்தி", "field", 100, 0.35, 1.00, 0.35, 0.3, 1.0, 0.45),
    ("castor", "Castor", "ஆமணக்கு", "field", 150, 0.35, 1.15, 0.55, 0.3, 1.2, 0.50),
    ("tapioca", "Tapioca", "மரவள்ளிக்கிழங்கு", "field", 300, 0.30, 0.80, 0.30, 0.3, 0.8, 0.35),
    # Vegetables
    ("tomato", "Tomato", "தக்காளி", "veg"),
    ("brinjal", "Brinjal", "கத்தரி", "veg", 140, 0.60, 1.05, 0.90, 0.3, 0.9, 0.45),
    ("onion", "Onion", "வெங்காயம்", "veg", 110, 0.70, 1.05, 0.75, 0.2, 0.5, 0.30),
    ("chilli", "Chilli", "மிளகாய்", "veg", 150, 0.60, 1.05, 0.90, 0.3, 0.8, 0.30),
    ("okra", "Okra", "வெண்டை", "veg", 100, 0.50, 1.00, 0.90, 0.3, 0.6, 0.40),
    ("potato", "Potato", "உருளைக்கிழங்கு", "veg", 110, 0.50, 1.15, 0.75, 0.2, 0.5, 0.35),
    ("cabbage", "Cabbage", "முட்டைக்கோஸ்", "veg", 110, 0.70, 1.05, 0.95, 0.2, 0.6, 0.45),
    ("cauliflower", "Cauliflower", "காலிஃபிளவர்", "veg", 110, 0.70, 1.05, 0.95, 0.2, 0.6, 0.45),
    ("carrot", "Carrot", "கேரட்", "veg", 100, 0.70, 1.05, 0.95, 0.2, 0.8, 0.35),
    ("beans", "Beans", "பீன்ஸ்", "veg", 80, 0.50, 1.05, 0.90, 0.3, 0.6, 0.45),
    ("avarai", "Avarai", "அவரை", "veg", 120, 0.50, 1.05, 0.90, 0.3, 0.8, 0.45),
    ("cucumber", "Cucumber", "வெள்ளரி", "veg", 90, 0.60, 1.00, 0.75, 0.3, 0.9, 0.50),
    ("bitter_gourd", "Bitter Gourd", "பாகற்காய்", "veg", 110, 0.50, 1.00, 0.80, 0.3, 0.9, 0.40),
    ("ridge_gourd", "Ridge Gourd", "பீர்க்கங்காய்", "veg", 100, 0.50, 1.00, 0.80, 0.3, 0.9, 0.40),
    ("bottle_gourd", "Bottle Gourd", "சுரைக்காய்", "veg", 110, 0.50, 1.00, 0.80, 0.3, 0.9, 0.40),
    ("snake_gourd", "Snake Gourd", "புடலங்காய்", "veg", 110, 0.50, 1.00, 0.80, 0.3, 0.9, 0.40),
    ("pumpkin", "Pumpkin", "பூசணி", "veg", 110, 0.50, 1.00, 0.80, 0.3, 1.0, 0.35),
    ("drumstick", "Drumstick", "முருங்கை", "veg", 365, 0.60, 0.90, 0.70, 0.5, 1.2, 0.50, True),
    ("beetroot", "Beetroot", "பீட்ரூட்", "veg", 80, 0.50, 1.05, 0.95, 0.2, 0.7, 0.50),
    ("radish", "Radish", "முள்ளங்கி", "veg", 45, 0.70, 0.90, 0.85, 0.2, 0.4, 0.30),
    # Fruits
    ("mango", "Mango", "மா", "fruit", 365, 0.60, 0.85, 0.70, 0.8, 1.5, 0.50, True),
    ("banana", "Banana", "வாழை", "fruit"),
    ("guava", "Guava", "கொய்யா", "fruit", 365, 0.60, 0.85, 0.70, 0.6, 1.2, 0.50, True),
    ("papaya", "Papaya", "பப்பாளி", "fruit", 300, 0.60, 1.00, 0.85, 0.4, 1.0, 0.35),
    ("sapota", "Sapota", "சப்போட்டா", "fruit", 365, 0.60, 0.85, 0.70, 0.8, 1.5, 0.50, True),
    ("pomegranate", "Pomegranate", "மாதுளை", "fruit", 365, 0.50, 0.80, 0.60, 0.6, 1.2, 0.50, True),
    ("lemon", "Lemon", "எலுமிச்சை", "fruit", 365, 0.70, 0.70, 0.70, 0.6, 1.2, 0.50, True),
    ("orange", "Orange", "ஆரஞ்சு", "fruit", 365, 0.70, 0.70, 0.70, 0.6, 1.2, 0.50, True),
    ("grapes", "Grapes", "திராட்சை", "fruit", 150, 0.30, 0.85, 0.45, 0.5, 1.5, 0.45),
    ("watermelon", "Watermelon", "தர்பூசணி", "fruit", 90, 0.40, 1.00, 0.75, 0.3, 1.0, 0.40),
    ("muskmelon", "Muskmelon", "முலாம்பழம்", "fruit", 90, 0.50, 0.85, 0.60, 0.3, 1.0, 0.40),
    ("jackfruit", "Jackfruit", "பலா", "fruit", 365, 0.60, 0.90, 0.75, 0.8, 1.5, 0.50, True),
    ("coconut", "Coconut", "தென்னை", "fruit", 365, 0.95, 0.95, 0.95, 0.7, 1.1, 0.65, True),
    ("pineapple", "Pineapple", "அன்னாசி", "fruit", 365, 0.50, 0.30, 0.30, 0.3, 0.6, 0.50, True),
    ("custard_apple", "Custard Apple", "சீதாப்பழம்", "fruit", 365, 0.60, 0.80, 0.70, 0.6, 1.2, 0.50, True),
]

SEASON = [("initial", 0.15, "Initial", "ஆரம்ப நிலை"), ("development", 0.25, "Growth", "வளர்ச்சி நிலை"),
          ("mid", 0.40, "Flowering & yield", "பூ / காய் நிலை"), ("late", 0.20, "Maturity", "முதிர்ச்சி")]
ORCHARD = [("initial", 0.15, "New leaves", "இளந்தளிர்"), ("development", 0.25, "Growth", "வளர்ச்சி"),
           ("mid", 0.40, "Flowering & fruiting", "பூ / காய் பருவம்"), ("late", 0.20, "After harvest", "அறுவடைக்குப் பின்")]


def stages(days, kc_ini, kc_mid, kc_end, r_min, r_max, perennial):
    tpl = ORCHARD if perennial else SEASON
    kcs = [kc_ini, round((kc_ini + kc_mid) / 2, 2), kc_mid, kc_end]
    roots = [r_max if perennial else r_min, r_max if perennial else round((r_min + r_max) / 2, 2), r_max, r_max]
    out, start = [], 0
    for i, (sid, frac, en, ta) in enumerate(tpl):
        end = days if i == len(tpl) - 1 else start + round(days * frac) - 1
        out.append({"id": sid, "from_day": start, "to_day": end, "kc": kcs[i], "root_m": roots[i],
                    **({"critical": True} if sid == "mid" else {}), "name": {"en": en, "ta": ta}})
        start = end + 1
    return out


def main():
    data = json.loads(PATH.read_text(encoding="utf-8"))
    existing = {c["id"]: c for c in data["crops"]}
    crops = []
    for row in CROPS:
        cid, en, ta, cat = row[:4]
        if cid in existing:
            c = existing[cid]
            c["name"] = {"en": en, "ta": ta}
            for st in c["stages"]:
                st["name"] = {k: v for k, v in st["name"].items() if k in ("en", "ta", "hi")}
        else:
            days, ki, km, ke, rmin, rmax, p = row[4:11]
            perennial = len(row) > 11 and row[11]
            c = {"id": cid, "model": "upland", "duration_days": days, "p": p, "name": {"en": en, "ta": ta},
                 "varieties": [], "stages": stages(days, ki, km, ke, rmin, rmax, perennial)}
            if perennial:
                c["perennial"] = True
        c["category"] = cat
        crops.append(c)
    data["crops"] = crops
    for group in ("soils", "methods"):
        for item in data[group]:
            item["name"] = {k: v for k, v in item["name"].items() if k in ("en", "ta", "hi")}
    data["version"] = "2026.12.2"
    PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(crops)} crops written")


if __name__ == "__main__":
    main()
