"""Rewrite every crop in shared/agronomy.json to the 7 standard growth stages.

Each new stage covers a fixed share of the crop's duration. Its Kc, rooting depth and
paddy ponding depth are taken from the crop's previous stage at the new stage's midpoint,
so water figures stay as before. Re-running is a no-op.

    python scripts/standard_stages.py && python scripts/gen_agronomy_js.py
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PATH = ROOT / "shared" / "agronomy.json"

# id, share of season where the stage ends, critical, English, Tamil
STAGES = [
    ("germination", 0.07, False, "Germination", "முளைப்பு"),
    ("seedling", 0.18, False, "Seedling", "நாற்று பருவம்"),
    ("vegetative", 0.45, False, "Vegetative growth", "வளர்ச்சி பருவம்"),
    ("flowering", 0.65, True, "Flowering & pollination", "பூக்கும் / மகரந்தச் சேர்க்கை பருவம்"),
    ("filling", 0.85, True, "Fruit / grain filling", "காய் / மணி பிடிக்கும் பருவம்"),
    ("maturation", 0.95, False, "Maturation", "முதிர்ச்சி பருவம்"),
    ("harvest", 1.00, False, "Harvest", "அறுவடை"),
]


# Hindi stage names (same order as STAGES)
HINDI = {"germination": "अंकुरण", "seedling": "पौध", "vegetative": "शाकीय वृद्धि", "flowering": "फूल आना और परागण", "filling": "दाना/फल भराव", "maturation": "पकना", "harvest": "कटाई"}


def at(old, day):
    for st in old:
        if day <= st["to_day"]:
            return st
    return old[-1]


def convert(crop):
    old, days = crop["stages"], crop["duration_days"]
    if [s["id"] for s in old] == [s[0] for s in STAGES]:
        return
    new, start = [], 0
    for sid, end, critical, en, ta in STAGES:
        to = days if end == 1.0 else max(start, round(days * end))
        src = at(old, (start + to) / 2)
        st = {"id": sid, "from_day": start, "to_day": to, "kc": src["kc"], "root_m": src["root_m"]}
        if "ponding_mm" in src:
            st["ponding_mm"] = src["ponding_mm"]
        if critical:
            st["critical"] = True
        st["name"] = {"en": en, "ta": ta, **({"hi": HINDI[sid]} if sid in HINDI else {})}
        new.append(st)
        start = to + 1
    crop["stages"] = new


def main():
    data = json.loads(PATH.read_text(encoding="utf-8"))
    for c in data["crops"]:
        convert(c)
    PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"updated {len(data['crops'])} crops")


if __name__ == "__main__":
    main()
