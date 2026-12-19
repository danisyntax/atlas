from __future__ import annotations

from app.graders import grade_flowchart, grade_testplan, grade_u3_task
from app.python_runner import grade_python
from app.seed_content import FLOW_SCENARIOS, PYTHON_SCENARIOS, TESTPLAN_SCENARIOS, U3_TASKS


def _E(a: str, b: str, label: str = "") -> dict:
    return {"id": f"{a}-{b}", "from": a, "to": b, "label": label}


def _valid_solar_nodes_edges():
    nodes = [
        {"id": "s", "type": "start", "label": "START"},
        {"id": "nm", "type": "io", "label": "INPUT customer name"},
        {"id": "ad", "type": "io", "label": "INPUT customer address"},
        {"id": "ln", "type": "io", "label": "INPUT roof length"},
        {"id": "lv", "type": "decision", "label": "length ≥ 5 AND length ≤ 15?"},
        {"id": "le", "type": "io", "label": "OUTPUT error: length must be 5–15"},
        {"id": "wd", "type": "io", "label": "INPUT roof width"},
        {"id": "wv", "type": "decision", "label": "width ≥ 3 AND width ≤ 5?"},
        {"id": "we", "type": "io", "label": "OUTPUT error: width must be 3–5"},
        {"id": "ar", "type": "process", "label": "area = length × width"},
        {"id": "d1", "type": "decision", "label": "area ≥ 15 AND area ≤ 21?"},
        {"id": "d2", "type": "decision", "label": "area ≥ 22 AND area ≤ 29?"},
        {"id": "d3", "type": "decision", "label": "area ≥ 30 AND area ≤ 39?"},
        {"id": "d4", "type": "decision", "label": "area ≥ 40?"},
        {"id": "p1", "type": "process", "label": "panels = 8, max power = 3kW, install fee = 2300"},
        {"id": "p2", "type": "process", "label": "panels = 12, max power = 4.5kW, install fee = 2300"},
        {"id": "p3", "type": "process", "label": "panels = 16, max power = 6.4kW, install fee = 4200"},
        {"id": "p4", "type": "process", "label": "panels = 20, max power = 8kW, install fee = 4200"},
        {"id": "nm2", "type": "io", "label": "OUTPUT No matching band"},
        {"id": "pr", "type": "process", "label": "finalPrice = 195 × panels + 1200 + installation fee"},
        {"id": "q", "type": "io", "label": "OUTPUT quote: name, address, panels, max power, total cost breakdown"},
        {"id": "e", "type": "end", "label": "END"},
    ]
    edges = [
        _E("s", "nm"), _E("nm", "ad"), _E("ad", "ln"), _E("ln", "lv"),
        _E("lv", "wd", "Yes"), _E("lv", "le", "No"), _E("le", "ln"),
        _E("wd", "wv"), _E("wv", "ar", "Yes"), _E("wv", "we", "No"), _E("we", "wd"),
        _E("ar", "d1"), _E("d1", "p1", "Yes"), _E("d1", "d2", "No"),
        _E("d2", "p2", "Yes"), _E("d2", "d3", "No"), _E("d3", "p3", "Yes"),
        _E("d3", "d4", "No"), _E("d4", "p4", "Yes"), _E("d4", "nm2", "No"),
        _E("nm2", "e"), _E("p1", "pr"), _E("p2", "pr"), _E("p3", "pr"), _E("p4", "pr"),
        _E("pr", "q"), _E("q", "e"),
    ]
    return nodes, edges


def test_flowchart_full_solar_scores_10():
    nodes, edges = _valid_solar_nodes_edges()
    res = grade_flowchart(FLOW_SCENARIOS[0], nodes, edges)
    assert res["score"] == 10, res
    assert all(c["status"] == "pass" for c in res["checks"])


def test_flowchart_empty_and_broken_are_capped():
    scenario = FLOW_SCENARIOS[0]
    empty = grade_flowchart(scenario, scenario["starter_nodes"], scenario["starter_edges"])
    assert empty["score"] == 1
    nodes, edges = _valid_solar_nodes_edges()
    # break the length validation by removing the No/retry path and mislabelling
    edges = [e for e in edges if not (e["from"] == "lv" and e["label"] == "No")]
    edges = [e for e in edges if e["from"] != "le"]
    broken = grade_flowchart(scenario, nodes, edges)
    assert broken["score"] <= 5
    checks = {c["id"]: c for c in broken["checks"]}
    assert checks["structure"]["status"] == "fail"
    assert checks["retry_loops"]["got"] < 1


def test_flowchart_rejects_unlabelled_decision_and_no_retry():
    scenario = FLOW_SCENARIOS[1]  # validated-age warm-up
    nodes = [
        {"id": "s", "type": "start", "label": "START"},
        {"id": "i", "type": "io", "label": "INPUT age"},
        {"id": "d", "type": "decision", "label": "age ≥ 11 AND age ≤ 18?"},
        {"id": "bad", "type": "io", "label": "OUTPUT Invalid age"},
        {"id": "ok", "type": "io", "label": "OUTPUT Eligible"},
        {"id": "e", "type": "end", "label": "END"},
    ]
    edges = [
        _E("s", "i"), _E("i", "d"), _E("d", "ok", "Yes"), _E("d", "bad", "No"),
        _E("bad", "e"), _E("ok", "e"),
    ]
    res = grade_flowchart(scenario, nodes, edges)
    checks = {c["id"]: c for c in res["checks"]}
    assert checks["retry_loop"]["status"] == "fail"
    assert res["score"] < 9

    # Correct retry version
    edges2 = edges[:-2] + [_E("bad", "i"), _E("ok", "e")]
    res2 = grade_flowchart(scenario, nodes, edges2)
    assert res2["score"] >= 9, res2


def test_flowchart_accepts_document_and_database_symbols():
    nodes, edges = _valid_solar_nodes_edges()
    # Replace quote IO node with a Document symbol and insert a Database save node before END.
    for n in nodes:
        if n["id"] == "q":
            n["type"] = "document"
    nodes.append({"id": "db", "type": "database", "label": "SAVE quotation.txt"})
    edges = [e for e in edges if not (e["from"] == "q" and e["to"] == "e")]
    edges.extend([_E("q", "db"), _E("db", "e")])
    res = grade_flowchart(FLOW_SCENARIOS[0], nodes, edges)
    assert res["score"] == 10, res
    checks = {c["id"]: c for c in res["checks"]}
    assert checks["quote_output"]["status"] == "pass"


def _full_testplan_rows():
    return [
        {"type": "normal", "purpose": "Valid band 1 normal data", "data": "length 5, width 4", "expected": "8 panels, 3 kW, total £5,060, installation fee £2,300", "actual": "matches", "comments": "Pass"},
        {"type": "normal", "purpose": "Valid band 2 normal data", "data": "length 5, width 5", "expected": "12 panels, 4.5 kW, total £5,840, installation fee £2,300", "actual": "Pass", "comments": "Pass"},
        {"type": "normal", "purpose": "Valid band 3 normal data", "data": "length 8, width 4", "expected": "16 panels, 6.4 kW, total £8,520, installation fee £4,200", "actual": "Pass", "comments": "Pass"},
        {"type": "normal", "purpose": "Valid band 4 normal data", "data": "length 10, width 4", "expected": "20 panels, 8 kW, total £9,300, installation fee £4,200", "actual": "Pass", "comments": "Pass"},
        {"type": "abnormal", "purpose": "Length below 5 rejected", "data": "length 4, width 4", "expected": "Error: length must be between 5 and 15, prompt again", "actual": "Pass", "comments": "Pass"},
        {"type": "abnormal", "purpose": "Length above 15 rejected", "data": "length 20, width 4", "expected": "Error: length must be between 5 and 15, prompt again", "actual": "Pass", "comments": "Pass"},
        {"type": "abnormal", "purpose": "Width below 3 rejected", "data": "length 8, width 2", "expected": "Error: width must be between 3 and 5, prompt again", "actual": "Pass", "comments": "Pass"},
        {"type": "abnormal", "purpose": "Width above 5 rejected", "data": "length 8, width 6", "expected": "Error: width must be between 3 and 5, re-prompt", "actual": "Pass", "comments": "Pass"},
        {"type": "abnormal", "purpose": "Non-numeric width rejected", "data": "length 8, width abc", "expected": "Please enter a number, re-prompt width", "actual": "Pass", "comments": "Pass"},
        {"type": "extreme", "purpose": "Lower boundary length 5 accepted", "data": "length 5, width 3", "expected": "8 panels, 3 kW, total £5,060, accepted", "actual": "Pass", "comments": "Pass"},
        {"type": "extreme", "purpose": "Upper boundary length 15 accepted", "data": "length 15, width 5", "expected": "20 panels, 8 kW, total £9,300, accepted", "actual": "Pass", "comments": "Pass"},
    ]


def test_testplan_full_scores_10_and_vague_scores_low():
    scenario = TESTPLAN_SCENARIOS[0]
    full = grade_testplan(scenario, _full_testplan_rows())
    assert full["score"] == 10, full
    vague = grade_testplan(scenario, [{"type": "normal", "purpose": "test", "data": "length 5 width 5", "expected": "works"}])
    assert vague["score"] <= 2
    # empty rows
    assert grade_testplan(scenario, [{"type": "normal", "purpose": "", "data": "", "expected": ""}])["score"] == 0
    # Missing all abnormal/extreme/data-type tests should not reach top
    partial = grade_testplan(scenario, _full_testplan_rows()[:4])
    assert partial["score"] <= 5


PY_REF = {
    "py-hello": 'name = input("Name: ")\naddress = input("Address: ")\nprint(f"Hello {name}")\nprint(f"Address: {address}")\n',
    "py-length": 'while True:\n    try:\n        length = float(input("Length: "))\n    except ValueError:\n        print("Please enter a number.")\n        continue\n    if 5 <= length <= 15:\n        print(f"Valid length: {length}")\n        break\n    print("Length must be between 5 and 15.")\n',
    "py-bands": 'length = float(input("Length: "))\nwidth = float(input("Width: "))\narea = length * width\nif 15 <= area <= 21:\n    panels, power, install = 8, 3, 2300\nelif 22 <= area <= 29:\n    panels, power, install = 12, 4.5, 2300\nelif 30 <= area <= 39:\n    panels, power, install = 16, 6.4, 4200\nelif area >= 40:\n    panels, power, install = 20, 8, 4200\nelse:\n    panels = None\nif panels is None:\n    print("No matching band.")\nelse:\n    price = 195 * panels + 1200 + install\n    print(f"Panels: {panels}")\n    print(f"Max power: {power}kW")\n    print(f"Quote: £{price:.0f}")\n',
    "py-full": '''# Full solar quote solution — constants, validation, selection, output and save
PANEL_PRICE = 195
INVERTER_PRICE = 1200
# Customer details
name = input("Please enter your name: ")
address = input("Please enter your address: ")
# Validate roof length and width with retry loops
while True:
    try:
        length = float(input("Roof length (5-15 m): "))
    except ValueError:
        print("Please enter a number.")
        continue
    if 5 <= length <= 15:
        break
    print("Length must be between 5 and 15.")
while True:
    try:
        width = float(input("Roof width (3-5 m): "))
    except ValueError:
        print("Please enter a number.")
        continue
    if 3 <= width <= 5:
        break
    print("Width must be between 3 and 5.")
# Choose exactly one band using if / elif
area = length * width
if 15 <= area <= 21:
    panels, max_power, install = 8, 3, 2300
elif 22 <= area <= 29:
    panels, max_power, install = 12, 4.5, 2300
elif 30 <= area <= 39:
    panels, max_power, install = 16, 6.4, 4200
elif area >= 40:
    panels, max_power, install = 20, 8, 4200
else:
    panels = None
if panels is None:
    print("No matching band.")
else:
    final_price = PANEL_PRICE * panels + INVERTER_PRICE + install
    quote = (
        f"Solar quote for {name}, living at {address}\\n"
        f"{panels} panels, max power {max_power}kW\\n"
        f"Panels: {panels} x £{PANEL_PRICE} = £{PANEL_PRICE * panels}\\n"
        f"Inverter: £{INVERTER_PRICE}\\nInstallation: £{install}\\n"
        f"Total: £{final_price:.0f}"
    )
    print(quote)
    with open("quotation.txt", "a", encoding="utf-8") as f:
        f.write(quote + "\\n\\n")
''',
    "py-debug": '''length = 5
while True:
    try:
        width = float(input("Width (3-5): "))
    except ValueError:
        print("Please enter a number.")
        continue
    if 3 <= width <= 5:
        break
    print("Must be 3-5")
print(f"Valid width: {width}")
area = length * width
if 15 <= area <= 21:
    print("8 panels, 3kW, Quote: £5060")
elif 22 <= area <= 29:
    print("12 panels, 4.5kW, Quote: £5840")
elif 30 <= area <= 39:
    print("16 panels, 6.4kW, Quote: £8520")
elif area >= 40:
    print("20 panels, 8kW, Quote: £9300")
''',
}


def test_python_reference_solutions_score_10():
    scenarios = {s["id"]: s for s in PYTHON_SCENARIOS}
    for sid, code in PY_REF.items():
        res = grade_python(scenarios[sid], code)
        assert res["score"] == 10, (sid, res["summary"], [c for c in res["checks"] if c["status"] != "pass"])


def test_python_broken_solutions_score_lower():
    scenarios = {s["id"]: s for s in PYTHON_SCENARIOS}
    # empty code scores 0
    assert grade_python(scenarios["py-bands"], "")["score"] == 0
    # double-quote bug: separate ifs + missing bands
    buggy = '''length = float(input("Length: "))
width = float(input("Width: "))
area = length * width
if 15 <= area <= 21:
    print("Panels: 8")
    print("Max power: 3kW")
    print("Quote: £5060")
if 22 <= area <= 29:
    print("Panels: 12")
    print("Max power: 4.5kW")
    print("Quote: £5840")
'''
    res = grade_python(scenarios["py-bands"], buggy)
    assert res["score"] <= 6
    # width prompt outside loop cannot recover from abc
    broken_len = 'width = float(input("w: "))\nwhile width < 3 or width > 5:\n    print("Must be 3-5")\nprint("Valid width:", width)\n'
    res2 = grade_python(scenarios["py-debug"], broken_len)
    assert res2["score"] < 10
    check = next(c for c in res2["checks"] if c["id"] == "static:prompt_in_loop")
    assert check["status"] == "fail"


def _u3_samples():
    pid = {
        "project_title": "Order Processing System replacement — Sponsor: Director of Operations",
        "business_case": "The current sales order system is slow and manual, causing delays of 2 days per order and costing £18,000 a year in admin overtime. Replacing it will reduce order processing time by 40% and cut errors for the 120 staff who use it.",
        "objectives": "1. Analyse requirements with 12 sales staff and sign off the requirements specification by 14 February.\n2. Design the new order database and gain sponsor approval by 28 February.\n3. Build and migrate the order module with 100% of legacy orders transferred by 20 March.\n4. Complete testing of 40 test cases and fix all critical defects by 10 April.\n5. Train 25 staff in four 2-hour sessions by 24 April with 90% attendance.",
        "scope": "In scope: order capture, stock check, invoicing and staff training for the Leeds office.\nOut of scope: warehouse handheld scanners and mobile app (phase 2).",
        "deliverables": "Signed requirements specification (14 Feb)\nTested order processing module with 40 passing test cases (10 Apr)\nStaff user guide and training for 25 users (24 Apr)\nProject closure report signed by sponsor (30 Apr)",
        "constraints": "Budget of £25,000 — fixed by the sponsor, so extra spend needs change control approval.\nSenior developer unavailable 2–3 March — because they are on leave, so migration must be scheduled around this.\nGo-live before 30 April — due to the contract renewal date.",
        "risks": "Senior developer absent during data migration | Medium | High | Cross-train backup developer and document migration runbook before 20 March.\nLegacy data quality issues delay migration | Medium | Medium | Run a data audit on 16 March and allocate 2 buffer days; contingency plan to migrate in two batches.\nLow staff attendance at training | Low | Medium | Offer four session dates and record sessions for absent staff.",
        "stakeholders": "Sponsor (Director of Operations) | approve milestones and budget | report + meeting | fortnightly\nSales staff (25 users) | understand changes and give feedback | workshop + email | weekly during design\nProject team | allocate tasks and resolve blockers | stand-up meeting | daily\nIT support | prepare hardware and access | phone call + email | as needed at milestones",
    }
    plans = {
        "tasks": "Requirements analysis | 12 Jan | 16 Jan | 5 days | — | Business analyst\nRequirements sign-off | 19 Jan | 19 Jan | 1 day | Requirements analysis | Project manager\nDatabase design | 20 Jan | 26 Jan | 5 days | Sign-off | Solution designer\nBuild order module | 27 Jan | 14 Feb | 15 days | Database design | Developer 1\nBuild invoicing module | 3 Feb | 21 Feb | 15 days | Database design | Developer 2\nSystem testing | 22 Feb | 28 Feb | 5 days | Build | Tester\nUser acceptance testing | 1 Mar | 4 Mar | 4 days | System testing | Tester + sales users\nStaff training | 8 Mar | 12 Mar | 5 days | UAT | Trainer\nGo-live and installation | 15 Mar | 17 Mar | 3 days | Staff training | IT support\nProject review | 18 Mar | 19 Mar | 2 days | Go-live | Project manager",
        "milestones": "Design sign-off — 19 January 2027\nTesting complete — 4 March 2027\nGo-live — 15 March 2027",
        "resources": "Business analyst (40 hrs), 2 developers (240 hrs), tester (40 hrs), trainer (30 hrs), 5 test devices, 25 software licences, training room, project manager (35 hrs)",
        "costs": "Item | Calculation | Cost\nBusiness analyst | 40 hrs × £35 | £1,400\nDeveloper 1 | 120 hrs × £40 | £4,800\nDeveloper 2 | 120 hrs × £40 | £4,800\nTester | 40 hrs × £30 | £1,200\nTrainer | 30 hrs × £30 | £900\nProject manager | 35 hrs × £45 | £1,575\nTest devices | 5 × £120 | £600\nSoftware licences | 25 × £80 | £2,000\nTraining materials | 25 × £10 | £250\nContingency | 10% | £1,752.50\nTOTAL | | £19,277.50",
        "notes": "Rates are taken from the scenario. Total is £5,722.50 under the £25,000 budget; 10% contingency included.",
    }
    checkpoint = {
        "progress": "Analysis and design were signed off on 19 January and 28 January as planned. Order module build is complete; invoicing is 2 days behind after the senior developer was absent for 2 days. Data migration is on track for 20 March; testing starts 22 March, one day late.",
        "issues": "Senior developer absent 2 days during build | Invoicing module delayed 2 days | Backup developer covered invoicing build and two extra hours were approved | Project manager | 3 March | Closed\nDBA unavailable due to previous project overrun | Data migration at risk of slipping | Replanned migration to 18–19 March using backup DBA | Project manager | 4 March | Closed",
        "quality": "The order module passed 38 of 40 planned test cases and all critical defects were fixed before sign-off. Acceptance criteria in the PID were reviewed by the tester and sponsor; one minor reporting defect remains open with a fix date of 25 March. Quality checks are owned by the tester and signed off by the project manager.",
        "lifecycle": "Analysis went well: 12 sales staff were interviewed and requirements signed off on time. Design slipped slightly while the database schema was reviewed. Build was affected by the developer absence, and testing is starting one day late. Review will compare actual results with the PID objectives.",
        "lessons": "Only one developer knew the invoicing module, which caused a 2-day delay when they were absent; next time pair-programme critical modules and keep a runbook.\nThe DBA was unavailable due to a previous project; in future check resource availability before finalising the Gantt chart and name a backup DBA in the PID.",
    }
    email = {
        "subject": "Project close-out: Order Processing System — outcomes and recommendations",
        "greeting": "Dear Director of Operations,",
        "progress": "I am writing to report the completion of the Order Processing System replacement. The system was delivered within the £25,000 budget, and all core objectives from the PID were met, with invoicing two days behind plan after a developer absence.",
        "success": "Objective 1 — requirements signed off by 14 February: met, with 12 sales staff interviewed and documented sign-off.\nObjective 2 — database design approved by 28 February: met, sponsor sign-off received on 28 February.\nObjective 3 — migrate 100% of legacy orders by 20 March: partly met; migration completed on 21 March, one day late, with 100% of orders transferred and reconciled.\nObjective 4 — test 40 cases and fix critical defects by 10 April: met; 38 of 40 passed and all critical defects were closed before go-live.\nObjective 5 — train 25 staff with 90% attendance by 24 April: met; 24 of 25 staff attended (96%) and sessions were recorded.",
        "performance": "Performance was strong overall, although the build phase was affected by the senior developer's two-day absence. Because only one developer knew the invoicing module, the delay cost two days; the backup developer covered the work and zero extra cost was incurred. User feedback from the UAT pilot was positive, with 18 of 20 users rating the system easier to use.",
        "lessons": "Two transferable lessons emerged: pair-programme critical modules so absence does not delay delivery, and confirm DBA availability before finalising the Gantt chart. I recommend adding a named backup DBA and a cross-training day to the next project plan, and scheduling a benefits review in three months.",
        "closing": "I recommend formal project sign-off. I would be happy to walk through the closure report at Thursday's review.\nKind regards,\nDaniel Mensah\nProject Manager",
    }
    return {"u3-pid": pid, "u3-plans": plans, "u3-checkpoint": checkpoint, "u3-email": email}


def test_u3_reference_answers_score_high_and_empty_scores_low():
    samples = _u3_samples()
    for task in U3_TASKS:
        res = grade_u3_task(task["id"], samples[task["id"]])
        assert res["score"] >= 9, (task["id"], res["score"], [c for c in res["checks"] if c["status"] != "pass"])
        empty = grade_u3_task(task["id"], {})
        assert empty["score"] in (0, 1)
    # vague PID should score low
    vague = grade_u3_task("u3-pid", {"business_case": "It will be good.", "objectives": "Do the project well.", "risks": "Something might go wrong."})
    assert vague["score"] <= 3
