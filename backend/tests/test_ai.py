from __future__ import annotations

import json

from app import ai


def test_ai_classification_refines_pending_file(client, monkeypatch):
    ai_info = {"configured": False}
    monkeypatch.setattr(ai, "ai_configured", lambda: True)
    monkeypatch.setattr(ai, "WEB_ENABLED", False)
    monkeypatch.setattr(ai, "OPENCODE_MODEL", "test-model")

    pack = client.post("/api/library/packs", json={"name": "Unsorted notes", "kind": "upload"}).json()["pack"]
    body = b"Some ambiguous notes about validate loop and decision symbols."
    up = client.post(
        f"/api/library/packs/{pack['id']}/files",
        files={"file": ("notes_unknown.txt", body, "text/plain")},
        data={"rel_path": "notes_unknown.txt"},
    ).json()
    fid = up["files"][0]["id"]
    assert up["files"][0]["unit_id"] == "inbox"

    captured = {}

    def fake_chat(messages, temperature=0.2, max_tokens=900):
        captured["messages"] = messages
        return json.dumps([{
            "id": fid, "unit_id": "unit4", "assignment": "Activity 4 · Program",
            "topic": "Python", "doc_type": "Lesson notes", "confidence": 0.91,
            "reason": "Validation and decision loop notes",
        }])

    monkeypatch.setattr(ai, "chat_completion", fake_chat)
    fin = client.post(f"/api/library/packs/{pack['id']}/finalize").json()
    assert fin["ai_updated"] == 1
    f = client.get(f"/api/library/files/{fid}").json()["file"]
    assert f["unit_id"] == "unit4"
    assert f["assignment"] == "Activity 4 · Program"
    assert f["sort_status"] == "pending"
    assert f["sort_reason"].startswith("Atlas AI:")
    assert f["confidence"] == 0.91
    assert "notes_unknown.txt" in captured["messages"][1]["content"]
    client.delete(f"/api/library/files/{fid}")


def test_tutor_ai_path_and_failure_fallback(client, monkeypatch):
    monkeypatch.setattr(ai, "ai_configured", lambda: True)
    monkeypatch.setattr(ai, "WEB_ENABLED", True)
    monkeypatch.setattr(ai, "web_search", lambda q, max_results=3: ([], True))
    seen = {}

    def fake_chat(messages, temperature=0.2, max_tokens=900):
        seen["messages"] = messages
        return "**Short answer** — use specific expected results [S1]."

    monkeypatch.setattr(ai, "chat_completion", fake_chat)
    r = client.post("/api/tutor/chat", json={"message": "What makes a good test plan?", "use_web": True, "unit_filter": "unit4"}).json()
    assert r["used_ai"] is True
    assert r["ai_error"] is None
    assert r["message"]["content"].startswith("**Short answer**")
    assert "[S1]" in r["answer"]
    assert r["message"]["sources"]
    assert all(s.get("unit_id") in (None, "unit4") for s in r["message"]["sources"])
    prompt = seen["messages"][-1]["content"]
    assert "Student question: What makes a good test plan?" in prompt
    assert "SOURCES" in prompt
    assert "cite" in prompt.lower() or "citations" in prompt.lower()
    cid = r["conversation_id"]

    # Provider failure → source summary fallback, never a 500
    def failing_chat(*args, **kwargs):
        raise ai.AIError("upstream boom")

    monkeypatch.setattr(ai, "chat_completion", failing_chat)
    r2 = client.post("/api/tutor/chat", json={"message": "Explain flowcharts", "conversation_id": cid, "use_web": True}).json()
    assert r2["used_ai"] is False
    assert "upstream boom" in (r2["ai_error"] or "")
    assert "AI provider unavailable" in r2["answer"]
    assert "From your Units 3 & 4 sources" in r2["answer"]


def test_tutor_offline_when_web_unavailable(client, monkeypatch):
    monkeypatch.setattr(ai, "ai_configured", lambda: False)
    monkeypatch.setattr(ai, "WEB_ENABLED", True)
    monkeypatch.setattr(ai, "web_search", lambda q, max_results=3: ([], False))
    r = client.post("/api/tutor/chat", json={"message": "Explain validation loops", "use_web": True}).json()
    assert r["online"] is False
    assert r["web_used"] is False
    assert "No internet access detected" in r["answer"]
    assert r["used_ai"] is False
