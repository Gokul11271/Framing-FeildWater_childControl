"""The phone (app/js/services/engine.js) and the server (water_engine.py) must give identical answers."""
from __future__ import annotations

import itertools
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from app import agronomy
from app.services import water_engine

ROOT = Path(__file__).resolve().parents[2]
NODE = shutil.which("node")

FORECASTS = [
    [],
    [{"rain_mm": 0, "rain_prob": 5}, {"rain_mm": 0, "rain_prob": 10}],
    [{"rain_mm": 6, "rain_prob": 70}, {"rain_mm": 3, "rain_prob": 60}],
    [{"rain_mm": 18, "rain_prob": 85}, {"rain_mm": 14, "rain_prob": 75}],
    [{"rain_mm": 30, "rain_prob": 90}],
    [{"rain_mm": 30, "rain_prob": 20}],
]


def _cases() -> list[dict]:
    d = agronomy.data()
    cases = []
    soils = [s["id"] for s in d["soils"]]
    methods = [m["id"] for m in d["methods"]]
    for crop in d["crops"]:
        for st, soil, method in itertools.product(crop["stages"], soils, methods):
            for i, fc in enumerate(FORECASTS):
                if (len(cases) + i) % 3:  # sample to keep the run fast but broad
                    continue
                cases.append({"crop_id": crop["id"], "stage_id": st["id"], "soil_id": soil, "method_id": method,
                              "area_acres": 2.5, "et0_mm": 4.6 + i * 0.3, "forecast": fc,
                              "pump_lpm": 380, "tmax_c": 33 + i})
    return cases


@pytest.mark.skipif(NODE is None, reason="node is not installed")
def test_js_and_python_engines_agree(tmp_path):
    cases = _cases()
    assert len(cases) > 300
    runner = tmp_path / "run.js"
    runner.write_text(
        "const fs=require('fs'),vm=require('vm');const ctx={window:{},console};ctx.window=ctx;vm.createContext(ctx);"
        f"for (const f of {json.dumps([str(ROOT / 'app/js/data/agronomy.js'), str(ROOT / 'app/js/services/engine.js')])})"
        " vm.runInContext(fs.readFileSync(f,'utf8'),ctx);"
        "const cases=JSON.parse(fs.readFileSync(0,'utf8'));"
        "process.stdout.write(JSON.stringify(cases.map(c=>ctx.FW.engine.calculate(c))));",
        encoding="utf-8")
    out = subprocess.run([NODE, str(runner)], input=json.dumps(cases), capture_output=True, text=True,
                         encoding="utf-8", check=True)
    js_results = json.loads(out.stdout)
    for case, js in zip(cases, js_results):
        py = water_engine.calculate(**case)
        assert py == js, f"mismatch for {case}:\npy={py}\njs={js}"


def test_generated_agronomy_js_is_current():
    import importlib.util
    spec = importlib.util.spec_from_file_location("gen", ROOT / "scripts" / "gen_agronomy_js.py")
    gen = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gen)
    current = (ROOT / "app/js/data/agronomy.js").read_text(encoding="utf-8")
    assert current == gen.render(), "Run: python scripts/gen_agronomy_js.py"


@pytest.mark.skipif(NODE is None, reason="node is not installed")
def test_hindi_labels_are_pure_devanagari():
    """Machine translation once slipped Urdu/Tamil letters into Hindi labels; keep them clean."""
    script = ("const fs=require('fs'),vm=require('vm');const c={window:{},FW:{}};c.window=c;vm.createContext(c);"
              f"vm.runInContext(fs.readFileSync({json.dumps(str(ROOT / 'app/js/core/i18n.js'))},'utf8'),c);"
              "const D=c.FW.i18n.DICT;process.stdout.write(JSON.stringify({en:Object.keys(D.en),hi:D.hi}));")
    out = json.loads(subprocess.run([NODE, "-e", script], capture_output=True, text=True, encoding="utf-8", check=True).stdout)
    assert not [k for k in out["en"] if k not in out["hi"]], "Hindi is missing keys"
    import re
    bad = {k: v for k, v in out["hi"].items()
           if re.search(r"[؀-ۿ஀-௿]", v.replace("உழவன் நீர்வளம்", "").replace("தமிழ்", ""))}
    assert not bad, bad
