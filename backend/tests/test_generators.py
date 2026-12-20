from __future__ import annotations

import random

from app.generators import (
    band_total, fmt_num, gbp, generate_solar_params, generate_unit3_scenario,
    make_flow_scenario, make_python_scenario, make_testplan_scenario, public_bands,
)
from app.graders import grade_flowchart, grade_testplan
from app.python_runner import grade_python


def _flow_answer(params):
    lmin, lmax = fmt_num(params["length"]["min"]), fmt_num(params["length"]["max"])
    wmin, wmax = fmt_num(params["width"]["min"]), fmt_num(params["width"]["max"])
    nodes = [
        {"id": "s", "type": "start", "label": "START"},
        {"id": "nm", "type": "io", "label": "INPUT customer name"},
        {"id": "ad", "type": "io", "label": "INPUT customer address"},
        {"id": "ln", "type": "io", "label": "INPUT roof length"},
        {"id": "lv", "type": "decision", "label": f"length ≥ {lmin} AND length ≤ {lmax}?"},
        {"id": "le", "type": "io", "label": f"OUTPUT error: length must be {lmin}–{lmax}"},
        {"id": "wd", "type": "io", "label": "INPUT roof width"},
        {"id": "wv", "type": "decision", "label": f"width ≥ {wmin} AND width ≤ {wmax}?"},
        {"id": "we", "type": "io", "label": f"OUTPUT error: width must be {wmin}–{wmax}"},
        {"id": "ar", "type": "process", "label": "area = length × width"},
        {"id": "nm2", "type": "io", "label": "OUTPUT No matching band"},
        {"id": "pr", "type": "process", "label": f"finalPrice = {params['panel_price']} × panels + {params['inverter_price']} + installation fee"},
        {"id": "q", "type": "io", "label": "OUTPUT quote: name, address, panels, max power, total cost breakdown"},
        {"id": "e", "type": "end", "label": "END"},
    ]
    edges = [
        {"id": "s-nm", "from": "s", "to": "nm", "label": ""}, {"id": "nm-ad", "from": "nm", "to": "ad", "label": ""},
        {"id": "ad-ln", "from": "ad", "to": "ln", "label": ""}, {"id": "ln-lv", "from": "ln", "to": "lv", "label": ""},
        {"id": "lv-wd", "from": "lv", "to": "wd", "label": "Yes"}, {"id": "lv-le", "from": "lv", "to": "le", "label": "No"},
        {"id": "le-ln", "from": "le", "to": "ln", "label": ""}, {"id": "wd-wv", "from": "wd", "to": "wv", "label": ""},
        {"id": "wv-ar", "from": "wv", "to": "ar", "label": "Yes"}, {"id": "wv-we", "from": "wv", "to": "we", "label": "No"},
        {"id": "we-wd", "from": "we", "to": "wd", "label": ""}, {"id": "ar-d1", "from": "ar", "to": "d1", "label": ""},
    ]
    for i, b in enumerate(params["bands"]):
        did, pid = f"d{i + 1}", f"p{i + 1}"
        label = f"area ≥ {fmt_num(b['min'])} AND area ≤ {fmt_num(b['max'])}?" if i < 3 else f"area ≥ {fmt_num(b['min'])}?"
        nodes.append({"id": did, "type": "decision", "label": label})
        nodes.append({"id": pid, "type": "process", "label": f"panels = {b['panels']}, max power = {fmt_num(b['power'])}kW, install fee = {b['install']}"})
        edges.append({"id": f"{did}-{pid}", "from": did, "to": pid, "label": "Yes"})
        edges.append({"id": f"{did}-d{i + 2}", "from": did, "to": f"d{i + 2}", "label": "No"} if i < 3 else {"id": f"{did}-nm2", "from": did, "to": "nm2", "label": "No"})
        edges.append({"id": f"{pid}-pr", "from": pid, "to": "pr", "label": ""})
    edges += [{"id": "nm2-e", "from": "nm2", "to": "e", "label": ""}, {"id": "pr-q", "from": "pr", "to": "q", "label": ""}, {"id": "q-e", "from": "q", "to": "e", "label": ""}]
    return nodes, edges


def _testplan_answer(params):
    lmin, lmax = params["length"]["min"], params["length"]["max"]
    wmin, wmax = params["width"]["min"], params["width"]["max"]
    rows = []
    for b in public_bands(params):
        s = b["sample"]
        rows.append({
            "type": "normal", "purpose": f"Valid {b['label']} normal test",
            "data": f"length {fmt_num(s['length'])}, width {fmt_num(s['width'])}",
            "expected": f"{b['panels']} panels, {fmt_num(b['power'])} kW, total {gbp(b['total'])}, installation fee {gbp(b['install'])}",
            "actual": "matches", "comments": "Pass",
        })
    rows += [
        {"type": "abnormal", "purpose": f"Length below {lmin} rejected", "data": f"length {lmin - 1}, width {wmin}", "expected": f"Error: length must be {lmin}–{lmax}, prompt again", "actual": "Pass", "comments": "Pass"},
        {"type": "abnormal", "purpose": f"Length above {lmax} rejected", "data": f"length {lmax + 1}, width {wmin}", "expected": f"Error: length must be {lmin}–{lmax}, prompt again", "actual": "Pass", "comments": "Pass"},
        {"type": "abnormal", "purpose": f"Width below {wmin} rejected", "data": f"length {lmin}, width {max(wmin - 1, 0)}", "expected": f"Error: width must be {wmin}–{wmax}, prompt again", "actual": "Pass", "comments": "Pass"},
        {"type": "abnormal", "purpose": f"Width above {wmax} rejected", "data": f"length {lmin}, width {wmax + 1}", "expected": f"Error: width must be {wmin}–{wmax}, re-prompt", "actual": "Pass", "comments": "Pass"},
        {"type": "abnormal", "purpose": "Non-numeric width rejected", "data": f"length {lmin}, width abc", "expected": "Please enter a number, re-prompt width", "actual": "Pass", "comments": "Pass"},
        {"type": "extreme", "purpose": f"Lower boundary length {lmin} accepted", "data": f"length {lmin}, width {wmin}", "expected": "Accepted boundary, specific valid quote", "actual": "Pass", "comments": "Pass"},
        {"type": "extreme", "purpose": f"Upper boundary length {lmax} accepted", "data": f"length {lmax}, width {wmax}", "expected": "Accepted boundary, specific valid quote", "actual": "Pass", "comments": "Pass"},
    ]
    return rows


def _python_answer(params):
    pp, ip = params["panel_price"], params["inverter_price"]
    lines = ["length = float(input(\"Roof length: \"))", "width = float(input(\"Roof width: \"))", "area = length * width"]
    for i, b in enumerate(params["bands"]):
        kw = "if" if i == 0 else "elif"
        cond = f"{fmt_num(b['min'])} <= area <= {fmt_num(b['max'])}" if b["max"] is not None else f"area >= {fmt_num(b['min'])}"
        lines.append(f"{kw} {cond}:")
        lines.append(f"    panels, power, install = {b['panels']}, {fmt_num(b['power'])}, {b['install']}")
    lines += [
        "else:", "    panels = None", "if panels is None:", "    print(\"No matching band.\")", "else:",
        f"    price = {pp} * panels + {ip} + install", "    print(f\"Panels: {panels}\")",
        "    print(f\"Max power: {power}kW\")", "    print(f\"Quote: £{price:.0f}\")",
    ]
    return "\n".join(lines) + "\n"


def test_generated_solar_params_are_consistent_across_many_seeds():
    rng = random.Random(2027)
    for i in range(20):
        p = generate_solar_params(rng)
        lmin, lmax = p["length"]["min"], p["length"]["max"]
        wmin, wmax = p["width"]["min"], p["width"]["max"]
        assert 3 <= lmin < lmax <= 20 and 1 <= wmin < wmax <= 8
        assert len(p["bands"]) == 4
        prev_max = 0
        for b in p["bands"]:
            lo, hi = b["min"], b["max"]
            assert lo > prev_max
            if hi is not None:
                assert hi >= lo
                prev_max = hi
            s = b["sample"]
            assert lmin <= s["length"] <= lmax and wmin <= s["width"] <= wmax
            assert s["length"] * s["width"] == s["area"]
            assert lo <= s["area"] and (hi is None or s["area"] <= hi)
            assert b["panels"] > 0 and b["power"] > 0 and band_total(p, b) == p["panel_price"] * b["panels"] + p["inverter_price"] + b["install"]
        if p["no_match"]:
            nm = p["no_match"]
            assert lmin <= nm["length"] <= lmax and wmin <= nm["width"] <= wmax
            assert not any(nm["area"] >= b["min"] and (b["max"] is None or nm["area"] <= b["max"]) for b in p["bands"])
        assert fmt_num(p["bands"][0]["power"]) != fmt_num(p["bands"][1]["power"])


def test_generated_scenarios_all_score_10_with_reference_answers():
    rng = random.Random(11)
    for i in range(8):
        params = generate_solar_params(rng)
        flow = make_flow_scenario(params, f"gen-t{i}-flow")
        nodes, edges = _flow_answer(params)
        rf = grade_flowchart(flow, nodes, edges)
        assert rf["score"] == 10, (i, [c for c in rf["checks"] if c["status"] != "pass"])
        tp = make_testplan_scenario(params, f"gen-t{i}-tp")
        rt = grade_testplan(tp, _testplan_answer(params))
        assert rt["score"] == 10, (i, [c for c in rt["checks"] if c["status"] != "pass"])
        py = make_python_scenario(params, f"gen-t{i}-py")
        rp = grade_python(py, _python_answer(params))
        assert rp["score"] == 10, (i, [c for c in rp["checks"] if c["status"] != "pass"], py["tests"])
        assert flow["exam"]["key_facts"] and "**Roof length:**" in flow["exam"]["key_facts"][1]
        assert tp["bands"][0]["total"] == band_total(params, params["bands"][0])
        assert len(py["tests"]) >= 5


def test_generated_unit3_scenario_shape():
    rng = random.Random(3)
    u3 = generate_unit3_scenario(rng)
    assert "**Budget:**" in " ".join(u3["key_facts"])
    assert [t["marks"] for t in u3["tasks"]] == [22, 14, 8, 22]
    assert sum(t["marks"] for t in u3["tasks"]) == 66
    assert u3["mark_scheme"] and u3["context"]


def test_generated_bundle_endpoint_and_persistence(client):
    r = client.post("/api/practice/generate", json={"tool": "exam", "template": "solar-quotation", "seed": 777}).json()
    b = r["scenario"]
    assert b["template"] == "solar-quotation"
    assert b["id"].endswith("-exam") and b["unit4"]["flow_id"].endswith("-flow")
    assert b["unit4"]["testplan_id"].endswith("-testplan") and b["unit4"]["python_id"].endswith("-python")
    assert [t["marks"] for t in b["unit4"]["tasks"]] == [10, 10, 6, 30, 12]
    assert [t["marks"] for t in b["unit3"]["tasks"]] == [22, 14, 8, 22]
    exam = client.get("/api/practice/exam").json()
    assert any(x["id"] == b["id"] for x in exam["bundles"])
    assert len(exam["questions"]) == 6
    assert "past_papers" in exam and len(exam["past_papers"]["topics"]) >= 15
    # The generated scenarios are listed in each lab and can be checked.
    flows = client.get("/api/practice/flowchart/scenarios").json()["scenarios"]
    gen_flow = next(x for x in flows if x["id"] == b["unit4"]["flow_id"])
    assert gen_flow["generated"] is True and gen_flow["exam"]["bands"]
    starter = gen_flow["starter_nodes"]
    res = client.post("/api/practice/flowchart/check", json={"scenario_id": gen_flow["id"], "nodes": starter, "edges": []}).json()
    assert res["score"] == 1  # starter is a single START shape
    pys = client.get("/api/practice/python/scenarios").json()["scenarios"]
    gen_py = next(x for x in pys if x["id"] == b["unit4"]["python_id"])
    reference = _python_answer(gen_flow["params"])
    pr = client.post("/api/practice/python/check", json={"scenario_id": gen_py["id"], "code": reference}).json()
    assert pr["score"] == 10, pr
    # Generating via a specific tool returns that scenario (all three lab tools).
    rr = client.post("/api/practice/generate", json={"tool": "testplan", "template": "solar-quotation", "seed": 5}).json()
    assert rr["scenario"]["id"].endswith("-testplan")
    assert "exam" in rr["scenario"] and rr["scenario"]["exam"]["bands"]
    rf = client.post("/api/practice/generate", json={"tool": "flowchart", "template": "solar-quotation", "seed": 5}).json()
    assert rf["scenario"]["id"].endswith("-flow") and rf["scenario"]["generated"] is True
    rp = client.post("/api/practice/generate", json={"tool": "python", "template": "solar-quotation", "seed": 5}).json()
    assert rp["scenario"]["id"].endswith("-python") and rp["scenario"]["exam"]["key_facts"]
    assert client.post("/api/practice/generate", json={"tool": "nope"}).status_code == 400


def test_generator_rotates_through_general_past_paper_scenarios(client):
    from app.past_papers import TEMPLATE_FACTORIES

    seen: list[str] = []
    for i in range(len(TEMPLATE_FACTORIES)):
        r = client.post("/api/practice/generate", json={"tool": "exam", "seed": 100 + i})
        assert r.status_code == 200, r.text
        b = r.json()["scenario"]
        seen.append(b["template"])
        assert b["unit4"]["flow_id"].endswith("-flow") and b["unit4"]["testplan_id"].endswith("-testplan")
        assert len(b["unit4"]["key_facts"]) >= 3
        assert len(b["unit4"]["tasks"]) == 5 and sum(t["marks"] for t in b["unit4"]["tasks"]) == 68
    # Least-used rotation guarantees every built-in topic appears in one cycle, never solar-only.
    assert set(seen) == set(TEMPLATE_FACTORIES)
    assert all(a != b for a, b in zip(seen, seen[1:]))
    assert seen.count("solar-quotation") == 1


def test_past_paper_templates_generate_valid_bundles_and_labs(client):
    from app.past_papers import TEMPLATE_FACTORIES

    for key in TEMPLATE_FACTORIES:
        r = client.post("/api/practice/generate", json={"tool": "exam", "template": key, "seed": 42})
        assert r.status_code == 200, (key, r.text)
        b = r.json()["scenario"]
        assert b["template"] == key and b["unit4"]["flow_id"] and b["unit4"]["testplan_id"]
        flow = next(x for x in client.get("/api/practice/flowchart/scenarios").json()["scenarios"] if x["id"] == b["unit4"]["flow_id"])
        tp = next(x for x in client.get("/api/practice/testplan/scenarios").json()["scenarios"] if x["id"] == b["unit4"]["testplan_id"])
        if key == "solar-quotation":
            assert b["unit4"]["python_id"].endswith("-python")
        elif key in ("maths-quiz", "typing-speed"):
            assert b["unit4"]["python_id"] == ""
        else:
            assert b["unit4"]["python_id"].endswith("-python")
            py = next(x for x in client.get("/api/practice/python/scenarios").json()["scenarios"] if x["id"] == b["unit4"]["python_id"])
            assert py["tests"] and py["static_checks"] and py["exam"]["key_facts"]
            pr = client.post("/api/practice/python/check", json={"scenario_id": py["id"], "code": ""}).json()
            assert pr["score"] == 0 and pr["test_results"]
        # Checking an empty/start-only attempt must respond with structured feedback.
        fr = client.post("/api/practice/flowchart/check", json={"scenario_id": flow["id"], "nodes": flow["starter_nodes"], "edges": []}).json()
        assert fr["score"] == 1 and "checks" in fr
        tr = client.post("/api/practice/testplan/check", json={"scenario_id": tp["id"], "rows": tp["starter_rows"]}).json()
        assert tr["score"] == 0 and "checks" in tr


def test_currency_reference_flowchart_and_testplan_score_10(client):
    r = client.post("/api/practice/generate", json={"tool": "exam", "template": "currency-exchange", "seed": 9}).json()
    b = r["scenario"]
    flow_id, tp_id = b["unit4"]["flow_id"], b["unit4"]["testplan_id"]
    nodes = [
        {"id": "s", "type": "start", "label": "START"},
        {"id": "amt", "type": "io", "label": "INPUT GBP amount"},
        {"id": "cur", "type": "io", "label": "INPUT currency USD/EUR/BRL/JPY/TRY"},
        {"id": "limit", "type": "decision", "label": "GBP amount > 0 AND <= 2500 valid?"},
        {"id": "err", "type": "io", "label": "OUTPUT error: amount must be 0-2500"},
        {"id": "rate", "type": "process", "label": "rate = exchange rate for chosen currency"},
        {"id": "conv", "type": "process", "label": "converted = GBP amount × exchange rate"},
        {"id": "fee", "type": "process", "label": "fee = 3.5% / 3% / 2.5% / 2% / 1.5% tier"},
        {"id": "staff", "type": "decision", "label": "Customer is a staff member?"},
        {"id": "disc", "type": "process", "label": "discount = 5% of total cost"},
        {"id": "out", "type": "io", "label": "OUTPUT converted amount, fee, discount and total cost"},
        {"id": "e", "type": "end", "label": "END"},
    ]
    edges = [
        {"id": "1", "from": "s", "to": "amt", "label": ""},
        {"id": "2", "from": "amt", "to": "cur", "label": ""},
        {"id": "3", "from": "cur", "to": "limit", "label": ""},
        {"id": "4", "from": "limit", "to": "rate", "label": "Yes"},
        {"id": "5", "from": "limit", "to": "err", "label": "No"},
        {"id": "6", "from": "err", "to": "amt", "label": ""},
        {"id": "7", "from": "rate", "to": "conv", "label": ""},
        {"id": "8", "from": "conv", "to": "fee", "label": ""},
        {"id": "9", "from": "fee", "to": "staff", "label": ""},
        {"id": "10", "from": "staff", "to": "disc", "label": "Yes"},
        {"id": "11", "from": "staff", "to": "out", "label": "No"},
        {"id": "12", "from": "disc", "to": "out", "label": ""},
        {"id": "13", "from": "out", "to": "e", "label": ""},
    ]
    fr = client.post("/api/practice/flowchart/check", json={"scenario_id": flow_id, "nodes": nodes, "edges": edges}).json()
    assert fr["score"] == 10, [c for c in fr["checks"] if c["status"] != "pass"]
    rows = [
        {"type": "normal", "purpose": "Normal USD conversion 2000 GBP", "data": "2000 GBP USD no staff", "expected": "Converted $2800.00, fee £40.00, discount £0.00, total £2040.00"},
        {"type": "normal", "purpose": "Normal EUR conversion 500 GBP", "data": "500 GBP EUR", "expected": "Converted €570.00, fee £15.00, total £515.00"},
        {"type": "normal", "purpose": "Staff member discount on USD order", "data": "2000 GBP USD staff yes", "expected": "5% staff discount £102.00, total £1938.00"},
        {"type": "normal", "purpose": "JPY conversion at lower fee tier", "data": "1500 GBP JPY", "expected": "Converted ¥226575.00, fee 2% £30.00, total £1530.00"},
        {"type": "extreme", "purpose": "Boundary £300 uses 3.5% fee tier", "data": "300 GBP USD", "expected": "Converted $420.00, fee £10.50, total £310.50"},
        {"type": "extreme", "purpose": "Maximum £2500 limit accepted", "data": "2500 GBP EUR", "expected": "Converted €2850.00, fee 1.5% £37.50, total £2537.50"},
        {"type": "extreme", "purpose": "Boundary £2000 uses 2% fee tier", "data": "2000 GBP JPY", "expected": "Converted ¥302100.00, fee £40.00, total £2040.00"},
        {"type": "abnormal", "purpose": "Amount over the 2500 maximum limit", "data": "3000 GBP USD", "expected": "Error: amount must be between 0 and 2500, rejected"},
        {"type": "abnormal", "purpose": "Non-numeric currency amount abc", "data": "abc GBP USD", "expected": "Error: please enter a number, non-numeric rejected"},
        {"type": "abnormal", "purpose": "Unknown currency code", "data": "100 GBP XYZ", "expected": "Error: unknown currency rejected"},
    ]
    tr = client.post("/api/practice/testplan/check", json={"scenario_id": tp_id, "rows": rows}).json()
    assert tr["score"] == 10, [c for c in tr["checks"] if c["status"] != "pass"]
