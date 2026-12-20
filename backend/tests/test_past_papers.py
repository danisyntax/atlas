from __future__ import annotations

from app.config import MATERIALS_DIR
from app.db import get_db, now_iso
from app.past_papers import TEMPLATE_FACTORIES, TEMPLATE_MATCHERS, classify_paper


def _paper_text(brief: str, *, filler: bool = True) -> str:
    extra = (
        "\nYou are asked to use your software design, development, testing and evaluation skills to produce a program that meets a client's requirements. "
        "You must design, implement and test your program. You must also justify and evaluate your decisions. "
        "When you are designing and developing the solution ensure that standard programming conventions have been followed, the program is efficient and robust, it is user friendly and there is output."
    ) if filler else ""
    return f"Pearson BTEC Level 3 Nationals Computing Unit 4: Software Design and Development Project\n\nSet Task Brief\n{brief}\n{extra}\n\nActivity 1\nProduce a flowchart using British Computing Society symbols."


def test_classify_paper_matches_every_builtin_past_paper_topic():
    sample_phrases = {
        "currency-exchange": "A local travel agent converts pounds sterling (GBP) into another currency and calculates a transaction fee.",
        "pizza-calculator": "The owner of a local pizza restaurant wants a program to calculate takeaway pizza orders.",
        "property-commission": "A local property agency wants to calculate the commission and properties sold by each employee.",
        "student-test-results": "A school wants to record test results for students and alert when a distinction is achieved.",
        "lawn-work": "A local gardener cuts lawns and calculates a lawn care bill.",
        "password-rating": "A data storage company wants to create secure passwords using a password security rating.",
        "supercar-hire": "A supercar experience company charges for additional laps and chosen cars.",
        "parcel-calculator": "A parcel collection and delivery service needs a parcel delivery calculator.",
        "computer-games-scores": "A computer games club records scores and calculates the highest score.",
        "mobile-phone-price": "A telecoms company quotes for smartphones with a set-up option.",
        "username-password": "Create a user ID and temporary password for each new customer.",
        "race-times": "An athletics coach records race times and compares them with the world record and european record.",
        "maths-quiz": "A school wants pupils to learn simple mathematics by choosing addition and subtraction.",
        "typing-speed": "A company tests typing speed and accuracy with a randomly generated group of characters.",
    }
    assert set(sample_phrases) == set(TEMPLATE_MATCHERS)
    for idx, key in enumerate(TEMPLATE_FACTORIES):
        if key == "solar-quotation":
            continue
        path = f"Past Papers/Jan {2020 + idx}/31771H_unit4_paper.pdf"
        tok = classify_paper(_paper_text(sample_phrases[key]), "31771H_unit4_paper.pdf", path)
        assert tok is not None, key
        assert tok["key"] == key, (key, tok)
        assert tok["unseen"] is False
        assert tok["series"].endswith(str(2020 + idx))
        assert tok["series"].split()[0] == "January"


def test_classify_paper_ignores_unit3_and_examiner_reports():
    unit3 = _paper_text("A local council wants a project manager to plan a technology hub using project planning and management skills and 31770H criteria.")
    assert classify_paper(unit3, "BTEC-Computing-31770H-Part-A-and-Part-B-Unit-3-Jan-2023.pdf", "Past Papers/Jan 2023/Unit 3.pdf") is None
    report = _paper_text("This Examiners' Report discusses a travel agent, currency and transaction fee.", filler=False)
    assert classify_paper(report, "31771H_unit4_pef_20210317.pdf", "Past Papers/Jan 2021/31771H_unit4_pef_20210317.pdf") is None
    assert classify_paper("A short note with no brief", "notes.txt", "notes.txt") is None


def test_classify_new_unseen_past_paper_builds_a_usable_scenario():
    text = _paper_text(
        "A robotics club has commissioned you as a Junior Software Developer to write a program that records each robot's name and battery percentage, calculates the average battery level and displays a warning when a battery is below 20%."
    )
    tok = classify_paper(text, "31771H_unit4_que_20270113.pdf", "Past Papers/Jan 2027/31771H_unit4_que_20270113.pdf")
    assert tok is not None and tok["unseen"] is True
    assert tok["key"].startswith("unseen-") and len(tok["key"]) == 15
    assert tok["series"] == "January 2027"
    assert "robotics" in tok["context"].lower() or "robotics" in tok["topic"].lower()
    assert tok["key_facts"] and tok["brief"]


def test_exam_endpoint_detects_new_library_paper_and_generates_unseen_scenario(client):
    paper_name = "31771H_unit4_que_Jan 2027_robotics.pdf"
    rel_path = "Past Papers/Jan 2027/31771H_unit4_que_Jan 2027_robotics.pdf"
    text = _paper_text(
        "A robotics club has commissioned you as a Junior Software Developer to write a program that records each robot's name and battery percentage, calculates the average battery level and displays a warning when a battery is below 20%."
    )
    file_id = "f_test_unseen_paper"
    stored: list[str] = []
    try:
        with get_db() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO files (id, name, rel_path, ext, text_content, unit_id, doc_type, topic, sort_status, created_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?)",
                (file_id, paper_name, rel_path, "pdf", text, "unit4", "PDF document", "Unit 4 materials", "confirmed", now_iso()),
            )
        exam = client.get("/api/practice/exam").json()
        unseen = [t for t in exam["past_papers"]["topics"] if t.get("unseen")]
        assert len(unseen) == 1, exam["past_papers"]
        topic = unseen[0]
        assert topic["series"] == "January 2027"
        assert topic["from_upload"] is True and topic["python"] is False
        r = client.post("/api/practice/generate", json={"tool": "exam", "template": topic["key"], "seed": 5})
        assert r.status_code == 200, r.text
        bundle = r.json()["scenario"]
        stored.append(bundle["id"])
        assert bundle["template"] == topic["key"]
        assert "2027" in bundle["series"] or "January 2027" == bundle["series"]
        assert bundle["unit4"]["python_id"] == ""
        assert len(bundle["unit4"]["key_facts"]) >= 1 and len(bundle["unit4"]["tasks"]) == 5
        assert "robotics" in " ".join(bundle["unit4"]["key_facts"]).lower()
        # The unseen scenario still works in the Flowchart and Test Plan labs.
        flow_res = client.post("/api/practice/flowchart/check", json={"scenario_id": bundle["unit4"]["flow_id"], "nodes": [{"id": "n1", "type": "start", "label": "START"}], "edges": []})
        assert flow_res.status_code == 200 and flow_res.json()["checks"]
        tp_res = client.post("/api/practice/testplan/check", json={"scenario_id": bundle["unit4"]["testplan_id"], "rows": []})
        assert tp_res.status_code == 200 and tp_res.json()["checks"]
    finally:
        with get_db() as conn:
            conn.execute("DELETE FROM files WHERE id=?", (file_id,))
            for bid in stored:
                conn.execute("DELETE FROM content_items WHERE kind='exam_bundles' AND id=?", (bid,))
                for kind in ("flow_scenarios", "testplan_scenarios", "python_scenarios"):
                    conn.execute("DELETE FROM content_items WHERE kind=? AND id LIKE ?", (kind, bid.replace("-exam", "-%")))


def test_scan_inbox_new_paper_is_checked_automatically(client):
    inbox = MATERIALS_DIR / "inbox"
    inbox.mkdir(parents=True, exist_ok=True)
    filename = "31771H_unit4_paper_Jan 2027_garden.txt"
    path = inbox / filename
    text = _paper_text(
        "A garden centre has commissioned you to write a program that calculates the cost of plant pots and compost for customers. It should display an itemised receipt and save each sale to a text file."
    )
    path.write_text(text, encoding="utf-8")
    try:
        exam = client.get("/api/practice/exam").json()
        assert any(t.get("series") == "January 2027" and t.get("unseen") for t in exam["past_papers"]["topics"]), exam["past_papers"]
    finally:
        path.unlink(missing_ok=True)
        with get_db() as conn:
            rows = conn.execute("SELECT id, pack_id FROM files WHERE name=?", (filename,)).fetchall()
            for row in rows:
                conn.execute("DELETE FROM chunks WHERE file_id=?", (row["id"],))
                conn.execute("DELETE FROM files WHERE id=?", (row["id"],))
                if row["pack_id"]:
                    conn.execute("DELETE FROM source_packs WHERE id=?", (row["pack_id"],))
            conn.execute("DELETE FROM content_items WHERE kind='exam_bundles' AND data LIKE '%unseen-%' AND data LIKE '%garden centre%'")
