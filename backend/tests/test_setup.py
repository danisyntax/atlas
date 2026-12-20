from __future__ import annotations

import io
import zipfile

from fastapi.testclient import TestClient
import pytest

from app import ai, config, db, ingestion, main
from app.seed import init_db
from app.setup_imports import detect_marks


@pytest.fixture
def fresh(tmp_path, monkeypatch):
    """Exercise the real startup path with a private, initially empty data directory."""
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "atlas.db")
    for module in (config, main):
        monkeypatch.setattr(module, "DATA_DIR", tmp_path)
        monkeypatch.setattr(module, "LIBRARY_DIR", tmp_path / "library")
        monkeypatch.setattr(module, "MATERIALS_DIR", tmp_path / "materials")
    monkeypatch.setattr(ingestion, "LIBRARY_DIR", tmp_path / "library")
    monkeypatch.setattr(ai, "_RUNTIME", {})
    with TestClient(main.app) as api:
        yield api


def test_new_user_and_existing_installation(fresh):
    settings = fresh.get("/api/settings").json()
    assert not settings["setup_complete"] and not settings["user_name"]
    assert settings["ai"]["mode"] == "offline" and not settings["ai"]["configured"]
    assert all(not s["date"] and not s["room"] for s in settings["sessions"])
    assert not fresh.get("/api/review").json()["reviews"]
    dashboard = fresh.get("/api/dashboard").json()
    assert dashboard["storage"]["file_count"] == 0 and not dashboard["next_session"]
    assert not dashboard["sessions"] and dashboard["plan"]["tasks"]
    assert all(u["total"] is None and u["grade"] is None for u in dashboard["units"])
    assert all(c["mark"] is None for c in dashboard["units"][0]["components"])
    assert dashboard["stats"]["lessons_total"] == 13

    fresh.patch("/api/settings", json={"theme": "dark", "user_name": "  Lee  "})
    init_db()
    assert not fresh.get("/api/settings").json()["setup_complete"]
    # Invalid second unit rolls back both the first unit and the completion flag.
    bad = fresh.post("/api/setup/finish", json={"marks": {"unit4": {"total": 52}, "unit3": {"part_a": 37}}})
    assert bad.status_code == 400
    assert fresh.get("/api/grades").json()["units"][0]["total"] is None
    assert not fresh.get("/api/settings").json()["setup_complete"]

    r = fresh.post("/api/setup/finish", json={"marks": {"unit3": {"total": 0}, "unit4": {"total": 55}}})
    assert r.json()["setup_complete"]
    init_db()
    saved = fresh.get("/api/settings").json()
    assert saved["user_name"] == "Lee" and saved["theme"] == "dark" and saved["setup_complete"]
    u4, u3 = fresh.get("/api/grades").json()["units"]
    assert u4["total"] == 55 and u4["grade"] == "D"
    assert u3["total"] == 0 and u3["grade"] == "U"
    assert all(c["mark"] is None for c in u4["components"])
    first = fresh.put("/api/grades/unit4", json={"components": {"flowchart": 8}}).json()["units"][0]
    assert first["total_override"] is None and first["total"] == 8 and first["grade"] is None
    assert first["components"][0]["lost"] == 2 and first["components"][1]["lost"] is None
    fresh.post("/api/setup/finish", json={"marks": {}})
    assert fresh.get("/api/dashboard").json()["units"][0]["total"] == 8


def test_legacy_data_without_flag_is_not_overwritten(fresh):
    with db.get_db() as conn:
        conn.execute("DELETE FROM settings WHERE key IN ('setup_complete', 'ai_mode')")
        db.set_setting(conn, "user_name", "Returning learner")
        db.set_setting(conn, "ai_api_key", "old-key-test-data")
        conn.execute("INSERT INTO unit_marks VALUES ('unit4', 'testing', 0, '2026-01-01')")
    init_db()
    with db.get_db() as conn:
        ai.reload_runtime(conn)
    state = fresh.get("/api/settings").json()
    assert state["setup_complete"] and state["user_name"] == "Returning learner"
    assert state["ai"]["configured"] and state["ai"]["provider"] == "opencode"
    assert fresh.get("/api/dashboard").json()["units"][0]["components"][4]["mark"] == 0


def test_manual_assignment_zip_partial_review_and_search_index(fresh):
    def add(name, data, target):
        pack = fresh.post("/api/library/packs", json={"kind": "setup", "name": "Starter files"}).json()["pack"]
        url = "/api/library/packs/" + pack["id"]
        upload = fresh.post(url + "/files", files={"file": (name, data)})
        assert upload.status_code == 200, upload.text
        assert fresh.post(url + "/finalize?target=" + target).status_code == 200
        return upload.json()["outcome"]

    mixed = io.BytesIO()
    with zipfile.ZipFile(mixed, "w") as pack:
        pack.writestr("Unit3/notes.txt", "A project initiation document")
        pack.writestr("Unit4/marks.txt", "Activity 3 test plan. Total 44/68")
        pack.writestr("unknown.txt", "Which unit?")
    assert add("pack.zip", mixed.getvalue(), "auto")["added"] == 4
    assert add("handout.txt", b"Explicit Unit 4 choice", "unit3")["added"] == 1
    assert add("handout.txt", b"Explicit Unit 4 choice", "unit4")["duplicates"] == 1
    data = fresh.get("/api/setup/imports").json()
    files = {f["name"]: f for f in data["files"]}
    assert files["notes.txt"]["unit_id"] == "unit3" and files["notes.txt"]["sort_status"] == "confirmed"
    assert files["marks.txt"]["unit_id"] == "unit4" and files["marks.txt"]["sort_status"] == "confirmed"
    assert files["handout.txt"]["unit_id"] == "unit3" and files["handout.txt"]["confidence"] == 1
    assert files["unknown.txt"]["sort_status"] == "pending"
    assert data["candidates"][0]["total"] == 44
    assert fresh.post("/api/setup/finish", json={}).status_code == 409
    for file in files.values():
        if file["sort_status"] == "pending":
            unit = "unit4" if file["name"] == "unknown.txt" else "inbox"
            assert fresh.patch("/api/library/files/" + file["id"], json={"unit_id": unit, "confirm": True}).is_success
    assert fresh.post("/api/setup/finish", json={}).is_success
    assert not fresh.get("/api/setup/imports").json()["files"]
    assert fresh.get("/api/library/files").json()["count"] == 5
    with db.get_db() as conn:
        assert not conn.execute("SELECT 1 FROM chunks c JOIN files f ON c.file_id=f.id WHERE c.unit_id!=f.unit_id").fetchone()


def test_marks_suggestions_are_conservative():
    assert not detect_marks("notes.txt", "Target 55/68. Exam on 24/06/2027.", "unit4")
    assert not detect_marks("Marks.pdf", "Unit 4. Total 69/68", "unit4")
    both = detect_marks("Grades.txt", "Unit 3 42/66. Unit 4 48/68.", "unit4")
    assert {c["total"] for c in both} == {42, 48} and all(c["confidence"] < .9 for c in both)
    mixed = detect_marks("Marks.pdf", "Total 22/66. Total 24/66.", "unit3")
    assert len(mixed) == 2 and all(c["confidence"] < .9 for c in mixed)
    parts = detect_marks("mock.txt", "Part A: 0/36. Part B: 23 out of 30.", "unit3")
    assert parts[0]["breakdown"] == {"part_a": 0, "part_b": 23} and parts[0]["total"] == 23
    assert ingestion.heuristic_classify("Marks.pdf", "Marks.pdf", "pdf", "")["unit_id"] == "inbox"
    assert ingestion.heuristic_classify("Marks.pdf", "Marks.pdf", "pdf", "Unit 3. 22/66")["unit_id"] == "unit3"


def test_duplicate_only_and_unreadable_imports_stay_graceful(fresh):
    def upload(name, data, target="auto"):
        pack_id = fresh.post("/api/library/packs", json={"kind": "setup", "name": "Starter files"}).json()["pack"]["id"]
        res = fresh.post(f"/api/library/packs/{pack_id}/files", files={"file": (name, data)})
        assert res.status_code == 200, res.text
        fin = fresh.post(f"/api/library/packs/{pack_id}/finalize?target={target}")
        assert fin.status_code == 200, fin.text
        return res.json()["outcome"]

    first = upload("notes.txt", b"Unit 4 flowchart notes")
    assert first["added"] == 1
    duplicate = upload("notes.txt", b"Unit 4 flowchart notes")
    assert duplicate["added"] == 0 and duplicate["duplicates"] == 1
    assert not fresh.get("/api/setup/imports").json()["files"][0]["sort_status"] == "pending"
    assert fresh.post("/api/setup/finish", json={}).is_success
    # Reopening setup can import unreadable reports without crashing or inventing marks.
    corrupt_pdf = upload("Marks.pdf", b"%PDF-1.4 this is not a real pdf")
    assert corrupt_pdf["added"] == 1
    corrupt_zip = upload("broken.zip", b"PK\x03\x04not a zip")
    assert corrupt_zip["added"] == 1 and corrupt_zip["skipped"] == 1
    data = fresh.get("/api/setup/imports").json()
    by_name = {f["name"]: f for f in data["files"]}
    assert by_name["Marks.pdf"]["sort_status"] == "pending" and by_name["Marks.pdf"]["unit_id"] == "inbox"
    assert not data["candidates"]
    assert fresh.post("/api/setup/finish", json={}).status_code == 409
    for file in data["files"]:
        if file["sort_status"] == "pending":
            assert fresh.patch("/api/library/files/" + file["id"], json={"unit_id": "inbox", "confirm": True}).is_success
    assert fresh.post("/api/setup/finish", json={}).is_success
    assert fresh.get("/api/library/files").json()["count"] == 3
    assert fresh.post("/api/setup/finish", json={"marks": {"unit3": {"total": "lots"}}}).status_code == 400
    assert fresh.post("/api/setup/finish", json={"marks": {"unit4": {"flowchart": 8, "total": 20}}}).status_code == 400


def test_reported_total_and_breakdown_precedence(fresh):
    fresh.post("/api/setup/finish", json={})
    u4 = fresh.put("/api/grades/unit4", json={"total": 55}).json()["units"][0]
    assert u4["total"] == 55 and u4["total_override"] == 55 and u4["grade"] == "D"
    # Saving part of a breakdown replaces the reported total with a partial score.
    u4 = fresh.put("/api/grades/unit4", json={"components": {"flowchart": 8, "program": 20}}).json()["units"][0]
    assert u4["total_override"] is None and u4["total"] == 28 and u4["grade"] is None and not u4["complete"]
    # A newly reported total wins over the old breakdown while keeping both rows stored.
    u4 = fresh.put("/api/grades/unit4", json={"total": 60}).json()["units"][0]
    assert u4["total"] == 60 and u4["total_override"] == 60 and u4["grade"] == "D"
    marks = {c["key"]: c["mark"] for c in u4["components"]}
    assert marks["flowchart"] == 8 and marks["program"] == 20
    assert fresh.put("/api/grades/unit4", json={"components": {"flowchart": 8}, "total": 20}).status_code == 400


def test_setup_sorting_uses_ai_only_when_opted_in(fresh, monkeypatch):
    picks = []
    def classify(conn, ids, max_files):
        picks.extend(ids)
        return 0

    monkeypatch.setattr(ai, "classify_files_ai", classify)
    for i in range(2):
        pack_id = fresh.post("/api/library/packs", json={"kind": "setup"}).json()["pack"]["id"]
        path = "/api/library/packs/" + pack_id
        for name in ("Unit_3.txt", "unknown.txt"):
            fresh.post(path + "/files", files={"file": (name, f"{i} {name}")})
        fresh.post(path + ("/finalize" if not i else "/finalize?use_ai=true"))
        assert len(picks) == i
    assert fresh.get("/api/library/files/" + picks[0]).json()["file"]["name"] == "unknown.txt"
