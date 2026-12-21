from __future__ import annotations

import json

from app.db import get_db, now_iso
from app.exam_papers import attach_paper_documents, classify_exam_paper, reclassify_exam_papers
from app.ingestion import heuristic_classify

COVER_U4 = """Pearson BTEC Level 3 Nationals Extended Diploma
Computing
UNIT 4: Software Design and Development Project
Part S
Paper reference 31771H
Window for supervised period: Monday 22 April 2024 – Friday 26 April 2024
Supervised hours 6 hours
You must have: Testplan.rtf
Instructions
• This booklet contains material for the completion of the set task under supervised conditions.
• Answer all activities.
Information
• The total mark for this paper is 68.
Set Task Brief
A telecommunications company has commissioned you to write a program that provides quotes for smartphones.
Activity 1
Produce a flowchart, using British Computing Society symbols, to plan the logic and processes for the program.
TOTAL FOR TASK = 68 MARKS
W75947A
"""

COVER_U3 = """Pearson BTEC Level 3 Nationals Diploma, Extended Diploma
Computing
UNIT 3: Planning and Management of Computing Projects
Part A
Paper reference 31770H
Window for supervised period: Tuesday 10 January 2023 – Monday 16 January 2023
Supervised hours 3 hours
You must have: Project_Initiation_Document.rtf
Instructions
• Part A contains material for the completion of the set task under supervised conditions.
• Answer all activities.
Information
• The total mark for this paper is 36.
Set Task Brief
A local council would like to develop a technology hub.
Activity 1
Produce a Project Initiation Document for your project using the template.
TOTAL FOR PART A = 36 MARKS
W67963A
"""


def test_classify_exam_paper_detects_genuine_u4_and_u3_booklets():
    u4 = classify_exam_paper("BTEC L3 Computing 31771H Unit 4 Part S Jun-2024.pdf", "Past Papers/Jun 2024/paper.pdf", "pdf", COVER_U4)
    assert u4 is not None
    assert u4["unit_id"] == "exams"
    assert u4["assignment"] == "Unit 4 past papers"
    assert u4["topic"] == "June 2024"
    assert u4["doc_type"] == "Past exam paper"
    assert u4["meta"]["exam"]["paper_ref"] == "31771H"
    assert u4["meta"]["exam"]["paper_code"] == "W75947A"
    assert "22 April 2024" in u4["meta"]["exam"]["window"]
    u3 = classify_exam_paper("BTEC-Computing-31770H-Part-A-and-Part-B-Unit-3-Jan-2023.pdf", "Past Papers/U3.pdf", "pdf", COVER_U3)
    assert u3 is not None
    assert u3["unit_id"] == "exams"
    assert u3["assignment"] == "Unit 3 past papers"
    assert u3["topic"] == "January 2023"
    assert u3["meta"]["exam"]["exam_unit"] == "unit3"
    assert u3["meta"]["exam"]["paper_ref"] == "31770H"


def test_classify_exam_paper_ignores_reports_mark_schemes_and_other_files():
    assert classify_exam_paper("31771h-unit-4-pef-20240814.pdf", "x/pef.pdf", "pdf", COVER_U4) is None
    assert classify_exam_paper("31771h-unit-4-rms-20250319.pdf", "x/rms.pdf", "pdf", "Mark scheme (Results)\n" + COVER_U4) is None
    assert classify_exam_paper("31771H_unit4_paper.pdf", "x/paper.pdf", "txt", COVER_U4) is None
    assert classify_exam_paper("notes.pdf", "notes.pdf", "pdf", "A short note with no cover") is None
    assert heuristic_classify("BTEC L3 Computing 31771H Unit 4 Part S Jun-2024.pdf", "Past Papers/Jun 2024/paper.pdf", "pdf", COVER_U4)["unit_id"] == "exams"


def test_reclassify_moves_existing_paper_into_exam_section(client):
    file_id = "f_test_exam_section_move"
    with get_db() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO files (id, name, rel_path, ext, text_content, unit_id, assignment, topic, doc_type, sort_status, meta, created_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (file_id, "BTEC L3 Computing 31771H Unit 4 Part S Jun-2024.pdf", "Past Papers/Jun 2024/paper.pdf", "pdf", COVER_U4,
             "unit4", "Unit 4 materials", "General", "PDF document", "confirmed", "{}", now_iso()),
        )
        conn.execute("INSERT INTO chunks(file_id, unit_id, heading, content) VALUES(?,?,?,?)", (file_id, "unit4", "paper", "set task brief text"))
    try:
        with get_db() as conn:
            moved = reclassify_exam_papers(conn)
            assert moved >= 1
            row = conn.execute("SELECT * FROM files WHERE id=?", (file_id,)).fetchone()
            assert row["unit_id"] == "exams"
            assert row["assignment"] == "Unit 4 past papers"
            assert row["topic"] == "June 2024"
            assert row["doc_type"] == "Past exam paper"
            assert row["sort_status"] == "confirmed"
            meta = json.loads(row["meta"])
            assert meta["exam"]["paper_code"] == "W75947A"
            chunk_unit = conn.execute("SELECT unit_id FROM chunks WHERE file_id=?", (file_id,)).fetchone()["unit_id"]
            assert chunk_unit == "exams"
            assert reclassify_exam_papers(conn) == 0
    finally:
        with get_db() as conn:
            conn.execute("DELETE FROM chunks WHERE file_id=?", (file_id,))
            conn.execute("DELETE FROM files WHERE id=?", (file_id,))


def test_library_exam_section_is_separate_from_unit_materials(client):
    file_id = "f_test_exam_section_api"
    with get_db() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO files (id, name, rel_path, ext, text_content, unit_id, assignment, topic, doc_type, sort_status, meta, created_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (file_id, "BTEC L3 Computing 31771H Unit 4 Part S Jun-2024.pdf", "Past Papers/Jun 2024/paper.pdf", "pdf", COVER_U4,
             "unit4", "Unit 4 materials", "General", "PDF document", "confirmed", "{}", now_iso()),
        )
    try:
        with get_db() as conn:
            reclassify_exam_papers(conn)
        overview = client.get("/api/library/overview").json()
        assert overview["unit_counts"]["exams"]["count"] >= 1
        exams = client.get("/api/library/files?unit=exams").json()["files"]
        assert any(f["id"] == file_id for f in exams)
        assert all(f["unit_id"] == "exams" for f in exams)
        unit4 = client.get("/api/library/files?unit=unit4").json()["files"]
        assert all(f["id"] != file_id for f in unit4)
        # Manual move into Exam papers is supported and stays confirmed.
        with get_db() as conn:
            conn.execute("UPDATE files SET unit_id='inbox', sort_status='inbox', assignment='General IT & reference' WHERE id=?", (file_id,))
        res = client.patch(f"/api/library/files/{file_id}", json={"unit_id": "exams", "assignment": "Unit 4 past papers", "topic": "June 2024", "doc_type": "Past exam paper"})
        assert res.status_code == 200
        assert res.json()["file"]["unit_id"] == "exams" and res.json()["file"]["sort_status"] == "confirmed"
    finally:
        with get_db() as conn:
            conn.execute("DELETE FROM chunks WHERE file_id=?", (file_id,))
            conn.execute("DELETE FROM files WHERE id=?", (file_id,))


def test_generated_exam_bundle_carries_realistic_paper_documents(client):
    r = client.post("/api/practice/generate", json={"tool": "exam", "template": "currency-exchange", "seed": 5})
    assert r.status_code == 200, r.text
    bundle = r.json()["scenario"]
    try:
        p4 = bundle["paper4"]
        assert p4["paper_ref"] == "31771H" and p4["paper_code"] == "W52815A"
        assert p4["series"] == "January 2019" and "7 January 2019" in p4["window"]
        assert p4["total_marks"] == 68 and p4["total_label"] == "TOTAL FOR TASK = 68 MARKS"
        assert [a["marks"] for a in p4["activities"]] == [10, 10, 6, 30, 12]
        assert p4["activities"][0]["advised"] == "1 hour and 10 minutes"
        assert any(b["kind"] == "table" for b in p4["information"])
        assert any("activity1flowchart_" in f for item in p4["outcomes"]["items"] for f in [item["text"]])
        p3 = bundle["paper3"]
        assert p3["paper_ref"] == "31770H"
        assert [part["part"] for part in p3["parts"]] == ["Part A", "Part B"]
        assert [part["total_marks"] for part in p3["parts"]] == [36, 30]
        assert [a["marks"] for a in p3["parts"][0]["activities"]] == [22, 14]
        assert [a["marks"] for a in p3["parts"][1]["activities"]] == [8, 22]
        # Existing bundles read from the API are decorated on the fly too.
        exam = client.get("/api/practice/exam").json()
        assert exam["bundles"] and all(b.get("paper4") and b.get("paper3") for b in exam["bundles"])
        assert all(b["paper4"].get("brief") and b["paper3"].get("parts") for b in exam["bundles"])
    finally:
        with get_db() as conn:
            conn.execute("DELETE FROM content_items WHERE kind='exam_bundles' AND id=?", (bundle["id"],))
            for kind in ("flow_scenarios", "testplan_scenarios", "python_scenarios"):
                conn.execute("DELETE FROM content_items WHERE kind=? AND id LIKE ?", (kind, bundle["id"].replace("-exam", "-%")))


def test_attach_paper_documents_is_idempotent_and_handles_legacy_bundle():
    legacy = {
        "id": "gen-legacy-exam", "template": "solar-quotation", "series": "June 2026",
        "unit4": {"context": "Solar quote scenario.", "key_facts": ["**Roof limits:** 5–15 m."], "bands": [], "tasks": []},
        "unit3": {"context": "A client needs a new portal.", "key_facts": ["**Budget:** £28,000.", "**Issue in Part B:** a tester was absent for 2 days."], "tasks": []},
    }
    once = attach_paper_documents(dict(legacy))
    twice = attach_paper_documents(once)
    assert once["paper4"]["paper_ref"] == "31771H" and twice["paper4"] == once["paper4"]
    assert once["paper3"]["parts"][0]["activities"][0]["marks"] == 22
    assert any("tester was absent" in block["text"] for block in once["paper3"]["parts"][1]["information"] if block["kind"] == "p")
    assert once["paper4"]["set_task_intro"][0]["kind"] == "boldp"
    assert any("**all**" in line for line in once["paper4"]["instructions"])
    assert once["paper3"]["parts"][0]["brief"][1]["kind"] == "box"
