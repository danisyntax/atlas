from __future__ import annotations

import json


def test_seeded_review_payload_is_complete(client):
    r = client.get("/api/review").json()
    assert [x["id"] for x in r["reviews"][:2]] == ["rev-u4-flowchart", "rev-u4-paper"]
    flow = r["reviews"][0]
    paper = r["reviews"][1]
    # Personal submissions are no longer bundled as seed assets; the demo review may have no file.
    assert flow["file"] is None or flow["file"]["name"].startswith("activity1flowchart_")
    assert paper["file"]["name"] == "Marks.pdf"
    assert len(flow["mistakes"]) == 5 and len(paper["mistakes"]) == 5
    assert flow["stats"]["marks_targeted"] == 3.0
    assert paper["stats"]["marks_targeted"] == 41.0
    assert r["summary"]["total"] == 10 and r["summary"]["marks_targeted"] == 44.0
    assert r["summary"]["open"] == 10
    titles = " ".join(m["question"] for m in flow["mistakes"]).lower()
    assert "your " in titles and "loop" in titles and "oval" in titles and "diamond" in titles
    assert any("You wrote" in m["what_happened"] for m in flow["mistakes"])
    assert any("3 <= length <= 15" in m["what_happened"] for m in flow["mistakes"])
    assert flow["editor"]["kind"] == "flowchart" and flow["editor"]["scenario_id"] == "solar-quote"
    assert all(m.get("editor_href", "").startswith("/practice?tab=flowchart&scenario=solar-quote&review=rev-u4-flowchart") for m in flow["mistakes"])
    assert all("editor_href" not in m for m in paper["mistakes"])
    # Every seeded mistake has a fix and a valid practice route or lesson
    for rev in r["reviews"]:
        for m in rev["mistakes"]:
            assert m["fix"] and m["why_lost"] and m["practice_route"].startswith("/")
    groups = {p["group"] for p in r["papers"]}
    assert "Past exam & mock papers" in groups and "Your scripts & marks" in groups and "Examiner reports" in groups
    assert any(p["name"].startswith("BTEC-Computing-31770H") for p in r["papers"])


def test_manual_mistake_crud_and_status_progress(client):
    payload = client.get("/api/review").json()
    rid = "rev-u4-flowchart"
    before_review = next(x for x in payload["reviews"] if x["id"] == rid)["stats"]
    before = payload["summary"]
    created = client.post(f"/api/review/{rid}/mistakes", json={
        "topic": "Test plan", "question": "Forgot extreme boundary tests",
        "what_happened": "Only used length 5 and width 5.",
        "why_lost": "No boundary coverage.", "fix": "Add extreme rows for 5, 15, 3 and 5.",
        "marks_lost": 1.5, "severity": "high",
        "practice_route": "/practice?tab=testplan&scenario=solar-quote-testplan",
        "practice_label": "Test Plan lab", "lesson_id": "u4-testplans",
    }).json()
    m = created["mistake"]
    assert m["status"] == "open" and m["marks_lost"] == 1.5 and m["review_id"] == rid
    s = created["payload"]["summary"]
    assert s["total"] == before["total"] + 1 and s["marks_targeted"] == before["marks_targeted"] + 1.5
    assert next(x for x in created["payload"]["reviews"] if x["id"] == rid)["stats"]["total"] == before_review["total"] + 1

    upd = client.patch(f"/api/review/mistakes/{m['id']}", json={"status": "practising"}).json()
    assert upd["mistake"]["status"] == "practising"
    assert upd["payload"]["summary"]["practising"] == 1
    upd = client.patch(f"/api/review/mistakes/{m['id']}", json={"status": "fixed", "fix": "Updated fix"}).json()
    assert upd["mistake"]["status"] == "fixed" and upd["mistake"]["fix"] == "Updated fix"
    assert upd["payload"]["summary"]["marks_recovered"] == 1.5
    # revert a seeded flowchart mistake to fixed then back to open for test isolation
    seeded = next(x for x in upd["payload"]["reviews"] if x["id"] == "rev-u4-paper")["mistakes"][0]
    client.patch(f"/api/review/mistakes/{seeded['id']}", json={"status": "fixed"})
    r2 = client.patch(f"/api/review/mistakes/{seeded['id']}", json={"status": "open"}).json()
    assert all(x["status"] != "fixed" or x["id"] == m["id"] for rr in r2["payload"]["reviews"] for x in rr["mistakes"])

    deleted = client.delete(f"/api/review/mistakes/{m['id']}").json()
    assert deleted["deleted"] == m["id"]
    assert deleted["payload"]["summary"]["total"] == before["total"]
    assert client.patch("/api/review/mistakes/999999", json={"status": "fixed"}).status_code == 404
    assert client.delete("/api/review/mistakes/999999").status_code == 404
    assert client.post(f"/api/review/{rid}/mistakes", json={"topic": "x", "question": "", "fix": ""}).status_code == 400
    # seeded reviews cannot be deleted
    assert client.delete("/api/review/rev-u4-flowchart").status_code == 400


def test_review_flowchart_editor_draft_loads_and_grades(client):
    r = client.get("/api/review/rev-u4-flowchart/editor").json()
    assert r["scenario_id"] == "solar-quote" and r["review_id"] == "rev-u4-flowchart"
    assert len(r["nodes"]) == 25 and len(r["edges"]) == 27
    assert "Your submitted Activity 1 flowchart" == r["title"] and "7/10" in r["subtitle"]
    assert r["focus_nodes"] == [] and "Retry loops & dead ends" in r["topics"]
    focused = client.get("/api/review/rev-u4-flowchart/editor", params={"focus": "Retry loops & dead ends"}).json()
    assert focused["focus_nodes"] == ["n_err_len", "n_err_wid", "n_no_match"]
    assert client.get("/api/review/rev-u4-flowchart/editor", params={"focus": "Nope"}).json()["focus_nodes"] == []
    assert client.get("/api/review/rev-u4-paper/editor").status_code == 404
    assert client.get("/api/review/missing/editor").status_code == 404

    # The unedited submitted draft reflects the real mistakes (dead ends cap it at 4/10).
    draft = client.post("/api/practice/flowchart/check", json={"scenario_id": r["scenario_id"], "nodes": r["nodes"], "edges": r["edges"]}).json()
    assert draft["score"] == 4 and draft["checks"][0]["status"] == "fail"
    assert "dead ends" in draft["checks"][0]["detail"]
    len_check = next(c for c in draft["checks"] if c["id"] == "validate_length")
    assert len_check["status"] == "partial"
    retry_check = next(c for c in draft["checks"] if c["id"] == "retry_loops")
    assert retry_check["status"] == "fail"

    # Fixing the length limit and adding the retry arrows takes the same chart to 10/10.
    nodes = [dict(n) for n in r["nodes"]]
    for n in nodes:
        if n["id"] == "n_dec_len":
            n["label"] = "length ≥ 5 AND length ≤ 15?"
        if n["id"] == "n_err_len":
            n["label"] = "OUTPUT Enter a number from 5 to 15"
    edges = list(r["edges"]) + [
        {"id": "e_fix_len", "from": "n_err_len", "to": "n_length", "label": ""},
        {"id": "e_fix_wid", "from": "n_err_wid", "to": "n_width", "label": ""},
        {"id": "e_fix_nomatch", "from": "n_no_match", "to": "n_length", "label": ""},
    ]
    fixed = client.post("/api/practice/flowchart/check", json={"scenario_id": r["scenario_id"], "nodes": nodes, "edges": edges}).json()
    assert fixed["score"] == 10 and fixed["checks"][0]["status"] == "pass"


def test_review_upload_creates_viewable_review_and_handles_no_key(client):
    content = b"Unit 4 mock script. Activity 1 flowchart. My validation loop was missing and my error message said 3-15 instead of 5-15."
    r = client.post(
        "/api/review/upload",
        files={"file": ("my_mock_flowchart.txt", content, "text/plain")},
        data={"title": "My Unit 4 mock", "unit_id": "unit4", "kind": "script"},
    )
    assert r.status_code == 200, r.text
    res = r.json()
    rid = res["review_id"]
    fid = res["file_id"]
    payload = res["payload"]
    rev = next(x for x in payload["reviews"] if x["id"] == rid)
    assert rev["kind"] == "upload" and rev["unit_id"] == "unit4" and rev["file"]["id"] == fid
    assert rev["file"]["name"] == "my_mock_flowchart.txt"
    # Uploaded file is confirmed in Library and attached to Post-exam review
    f = client.get(f"/api/library/files/{fid}").json()["file"]
    assert f["assignment"] == "Post-exam review" and f["unit_id"] == "unit4" and f["sort_status"] == "confirmed"
    assert "validation loop" in f["preview_text"]
    assert any(p["id"] == fid and p["group"] == "Post-exam review uploads" for p in payload["papers"])
    # No key -> AI analysis returns a helpful ai_required state instead of failing
    a = client.post(f"/api/review/{rid}/analyse", json={"notes": "Examiner said validation missing"}).json()
    assert a["ai_required"] is True and a["analysed"] == 0
    assert "Settings → AI" in a["message"] and "API key" in a["message"]
    # Manual mistake works on the uploaded review
    add = client.post(f"/api/review/{rid}/mistakes", json={"topic": "Flowcharts", "question": "Missing loop", "what_happened": "No arrow back", "fix": "Loop to input", "marks_lost": 2}).json()
    assert add["mistake"]["status"] == "open"
    # Duplicate upload reuses file and creates one review for that file
    r2 = client.post("/api/review/upload", files={"file": ("my_mock_flowchart.txt", content, "text/plain")}, data={"title": "Duplicate mock", "unit_id": "unit4", "kind": "script"}).json()
    assert r2["file_id"] == fid
    # Delete upload review, file stays in Library
    d = client.delete(f"/api/review/{rid}").json()
    assert not any(x["id"] == rid for x in d["payload"]["reviews"])
    if r2["review_id"] != rid:
        client.delete(f"/api/review/{r2['review_id']}")
    client.delete(f"/api/library/files/{fid}")


def test_review_ai_analysis_creates_mistake_cards(client, monkeypatch):
    from app import ai
    content = b"Flowchart answer: decisions have one unlabelled exit and invalid width ends the program."
    up = client.post(
        "/api/review/upload",
        files={"file": ("ai_review_sample.txt", content, "text/plain")},
        data={"title": "AI analysis sample", "unit_id": "unit4", "kind": "script"},
    ).json()
    rid = up["review_id"]
    captured = {}

    def fake_chat(messages, temperature=0.2, max_tokens=900):
        captured["prompt"] = messages[-1]["content"]
        return json.dumps([
            {
                "topic": "Flowcharts", "question": "Unlabelled decision exit",
                "what_happened": "The decision has only one unlabelled exit.",
                "why_lost": "Every decision needs Yes and No exits for full marks.",
                "fix": "Add a second exit labelled No and connect it to END or a retry loop.",
                "marks_lost": 1, "severity": "high",
                "practice_route": "/practice?tab=flowchart&scenario=solar-quote",
                "practice_label": "Practise flowchart exits", "lesson_id": "u4-flowchart-symbols",
                "source": "student script",
            },
            {"topic": "Bad route", "question": "Invalid route sanitised", "what_happened": "x", "fix": "y",
             "practice_route": "https://evil.example.com", "lesson_id": "bad", "severity": "weird", "marks_lost": "abc"},
            {"topic": "No content"},  # ignored
        ])

    monkeypatch.setattr(ai, "ai_configured", lambda: True)
    monkeypatch.setattr(ai, "chat_completion", fake_chat)
    res = client.post(f"/api/review/{rid}/analyse", json={"notes": "Examiner: label exits"}).json()
    assert res["analysed"] == 2 and res["ai_required"] is False
    assert "Examiner: label exits" in captured["prompt"] and "Flowchart answer" in captured["prompt"]
    rev = next(x for x in res["payload"]["reviews"] if x["id"] == rid)
    ai_cards = [m for m in rev["mistakes"] if m["source"] == "AI analysis"]
    assert len(ai_cards) == 2
    first = next(m for m in ai_cards if m["topic"] == "Flowcharts")
    assert first["practice_route"] == "/practice?tab=flowchart&scenario=solar-quote" and first["severity"] == "high" and first["marks_lost"] == 1
    second = next(m for m in ai_cards if m["topic"] == "Bad route")
    assert second["practice_route"] == "/practice?tab=flowchart&scenario=solar-quote" and second["lesson_id"] == "" and second["severity"] == "medium" and second["marks_lost"] == 0
    assert "AI analysis" in rev["summary"]

    # AI failure falls back gracefully with an error message
    def failing_chat(*a, **k):
        raise ai.AIError("provider down")
    monkeypatch.setattr(ai, "chat_completion", failing_chat)
    bad = client.post(f"/api/review/{rid}/analyse", json={}).json()
    assert bad["analysed"] == 0 and "provider down" in (bad.get("error") or "")
    client.delete(f"/api/review/{rid}")
    client.delete(f"/api/library/files/{up['file_id']}")
