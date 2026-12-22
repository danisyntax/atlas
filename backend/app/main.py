from __future__ import annotations

import hashlib
import json
import re
import shutil
import sqlite3
import tempfile
import uuid
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import Body, FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from . import ai, study_policy, holdmyhand as hm, hm_interactive
from . import preferences as pref_store
from .config import (
    DATA_DIR,
    FRONTEND_DIST,
    LIBRARY_DIR,
    MATERIALS_DIR,
    MAX_MATERIALS_BYTES,
    ensure_dirs,
)
from .db import (
    get_content,
    get_db,
    get_setting,
    init_schema,
    json_load,
    log_activity,
    now_iso,
    set_setting,
    today_local,
)
from .generators import generate_bundle
from .past_papers import check_papers, public_past_papers
from .exam_papers import attach_paper_documents
from .graders import grade_flowchart, grade_testplan, grade_u3_task
from .progress import (
    complete_for_check,
    complete_for_flashcards,
    complete_for_lesson,
    complete_for_traps,
    flashcard_stats,
    progress_summary,
)
from .review import analyse_with_ai, flowchart_editor_draft, review_payload
from .ingestion import (
    StorageLimitError,
    create_pack,
    heuristic_classify,
    ingest_uploaded_file,
    library_bytes,
    list_archive_contents,
    refresh_pack,
    reindex_file,
    scan_inbox,
    stored_file_path,
    uploaded_original_bytes,
)
from .planner import (
    build_plan,
    MARK_FIELDS,
    continue_learning,
    exam_sessions,
    grades_payload,
    lesson_progress_map,
    next_session,
    study_streak,
    unit3_summary,
    unit4_summary,
)
from .python_runner import grade_python, run_code
from .seed import init_db
from .setup_imports import setup_files, sort_starters

APP_VERSION = "1.3.0-unstable"


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    with get_db() as conn:
        ai.reload_runtime(conn)
    yield


app = FastAPI(title="Atlas — Units 3 & 4 Learning Hub", version=APP_VERSION, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:8000", "http://127.0.0.1:8000"],
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _content_item(conn: sqlite3.Connection, kind: str, item_id: str) -> dict[str, Any] | None:
    row = conn.execute("SELECT data FROM content_items WHERE kind=? AND id=?", (kind, item_id)).fetchone()
    return json_load(row["data"]) if row else None


def _attempt_payload(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    d["payload"] = json_load(d.get("payload"), {})
    d["feedback"] = json_load(d.get("feedback"), {})
    return d


def _save_attempt(conn: sqlite3.Connection, tool: str, scenario_id: str, score: float, payload: Any, feedback: Any, unit_id: str = "") -> dict[str, Any]:
    created = now_iso()
    cur = conn.execute(
        "INSERT INTO attempts(tool, scenario_id, score, payload, feedback, created_at) VALUES(?,?,?,?,?,?)",
        (tool, scenario_id, float(score), json.dumps(payload, ensure_ascii=False), json.dumps(feedback, ensure_ascii=False), created),
    )
    log_activity(conn, f"attempt:{tool}", f"{scenario_id} · {score:g}/10", unit_id)
    return {"id": cur.lastrowid, "created_at": created}


def _storage_info(conn: sqlite3.Connection) -> dict[str, Any]:
    used = library_bytes(conn)
    uploads = uploaded_original_bytes(conn)
    row = conn.execute("SELECT COUNT(*) AS n FROM files").fetchone()
    pending = conn.execute("SELECT COUNT(*) AS n FROM files WHERE sort_status='pending'").fetchone()["n"]
    return {
        "library_bytes": used,
        "uploaded_bytes": uploads,
        "limit_bytes": MAX_MATERIALS_BYTES,
        "file_count": int(row["n"]),
        "pending_sort": int(pending),
        "inbox_path": str(MATERIALS_DIR),
    }


# ---------------------------------------------------------------------------
# Health, settings, dashboard
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health() -> dict[str, Any]:
    with get_db() as conn:
        s = _storage_info(conn)
    return {
        "ok": True, "version": APP_VERSION, "ai": ai.ai_info(),
        "storage": s, "today": today_local(), "now": now_iso(),
        "paths": {"data": str(DATA_DIR), "inbox": str(MATERIALS_DIR)},
    }


@app.get("/api/settings")
def get_settings() -> dict[str, Any]:
    with get_db() as conn:
        prefs = pref_store.get_preferences(conn)
        return {
            "setup_complete": get_setting(conn, "setup_complete", True),
            "user_name": get_setting(conn, "user_name", ""),
            "daily_minutes": int(prefs["study_schedule"]["default_minutes"]),
            "theme": prefs["appearance"]["theme"],
            "paused_dates": get_setting(conn, "paused_dates", []) or [],
            "sessions": exam_sessions(conn, include_empty=True),
            "ai": ai.ai_info(),
            "storage": _storage_info(conn),
            "paths": {"data": str(DATA_DIR), "inbox": str(MATERIALS_DIR)},
            "version": APP_VERSION,
            **pref_store.public_preferences(conn),
        }


@app.patch("/api/settings")
def patch_settings(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as conn:
        if "user_name" in body:
            name = str(body["user_name"]).strip()[:40]
            set_setting(conn, "user_name", name)
        if "daily_minutes" in body:
            try:
                pref_store.set_legacy_daily_minutes(conn, body["daily_minutes"])
            except ValueError as exc:
                raise HTTPException(400, str(exc))
        if "theme" in body and body["theme"] in ("light", "dark", "system"):
            pref_store.set_legacy_theme(conn, body["theme"])
        if "preferences" in body:
            try:
                pref_store.update_preferences(conn, body["preferences"])
            except ValueError as exc:
                raise HTTPException(400, str(exc))
        # Convenience: allow a single named section to be patched directly.
        for raw_key, raw_val in body.items():
            if raw_key in pref_store.SECTION_ALIASES and raw_key != "preferences":
                try:
                    pref_store.update_section(conn, raw_key, raw_val)
                except ValueError as exc:
                    raise HTTPException(400, str(exc))
        if "ai_mode" in body:
            if body["ai_mode"] not in ("online", "offline"):
                raise HTTPException(400, "ai_mode must be online or offline")
            set_setting(conn, "ai_mode", body["ai_mode"])
            ai.reload_runtime(conn)
        if "paused_dates" in body and isinstance(body["paused_dates"], list):
            clean = sorted({str(d) for d in body["paused_dates"] if isinstance(d, str) and len(d) == 10})
            set_setting(conn, "paused_dates", clean)
        if "sessions" in body and isinstance(body["sessions"], list):
            for s in body["sessions"]:
                if not isinstance(s, dict) or "id" not in s:
                    continue
                existing = conn.execute("SELECT * FROM exam_sessions WHERE id=?", (s["id"],)).fetchone()
                if not existing:
                    continue
                date_v = str(s.get("date", existing["date"]))
                start_v = str(s.get("start_time", existing["start_time"]))
                end_v = str(s.get("end_time", existing["end_time"]))
                room_v = str(s.get("room", existing["room"]))[:30]
                try:
                    # A blank date leaves this slot unscheduled.
                    start = datetime.fromisoformat(f"{date_v or '2000-01-01'}T{start_v}:00")
                    end = datetime.fromisoformat(f"{date_v or '2000-01-01'}T{end_v}:00")
                    if end <= start:
                        raise ValueError("End must follow start")
                except Exception:
                    raise HTTPException(400, f"Invalid date/time for session {s['id']}")
                conn.execute("UPDATE exam_sessions SET date=?, start_time=?, end_time=?, room=? WHERE id=?", (date_v, start_v, end_v, room_v, s["id"]))
    return get_settings()


@app.post("/api/settings/reset")
def reset_settings_section(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    """Reset one preferences section only; never touches papers, work, grades, sessions or credentials."""
    section = str(body.get("section") or "")
    with get_db() as conn:
        try:
            pref_store.reset_section(conn, section)
        except ValueError as exc:
            raise HTTPException(400, str(exc))
    return get_settings()


@app.put("/api/settings/ai")
def put_ai_settings(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as conn:
        try:
            ai.save_config(conn, body)
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        conn.commit()
        ai.reload_runtime(conn)
        return {"saved": True, "ai": ai.ai_info()}


@app.post("/api/settings/ai/test")
def test_ai_settings() -> dict[str, Any]:
    try:
        res = ai.test_connection()
    except ai.AIError as exc:
        return {"ok": False, "error": str(exc)}
    except Exception as exc:
        return {"ok": False, "error": f"Could not reach the provider ({type(exc).__name__})."}
    # If the key belongs to the other OpenCode billing channel (Go ↔ API balance), persist the
    # endpoint that actually worked so Tutor, sorting and review analysis use it immediately.
    if res.get("switched_base_url"):
        with get_db() as conn:
            set_setting(conn, "ai_base_url", res["switched_base_url"])
            ai.reload_runtime(conn)
    res["ai"] = ai.ai_info()
    return res


@app.post("/api/plan/pause")
def pause_today(body: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    with get_db() as conn:
        day = str(body.get("date") or today_local())
        paused = bool(body.get("paused", True))
        dates = set(get_setting(conn, "paused_dates", []) or [])
        if paused:
            dates.add(day)
        else:
            dates.discard(day)
        set_setting(conn, "paused_dates", sorted(dates))
        return build_plan(conn)


@app.get("/api/dashboard")
def dashboard() -> dict[str, Any]:
    now = datetime.now()
    with get_db() as conn:
        storage = _storage_info(conn)
        recent_files = [
            dict(r) for r in conn.execute(
                "SELECT id, name, ext, unit_id, assignment, topic, doc_type, sort_status, preview_type, created_at, size FROM files ORDER BY created_at DESC, rowid DESC LIMIT 5"
            ).fetchall()
        ]
        last_activity = conn.execute("SELECT kind, detail, unit_id, created_at FROM activity_log ORDER BY id DESC LIMIT 1").fetchone()
        ps = progress_summary(conn)
        return {
            "user_name": get_setting(conn, "user_name", ""),
            "now": now.isoformat(timespec="seconds"),
            "today": now.strftime("%Y-%m-%d"),
            "next_session": next_session(conn, now),
            "sessions": exam_sessions(conn),
            "plan": build_plan(conn, now),
            "units": [unit4_summary(conn), unit3_summary(conn)],
            "continue_learning": continue_learning(conn, 3),
            "stats": {
                "streak": study_streak(conn),
                "lessons_completed": ps["lessons_completed"],
                "lessons_total": ps["lessons_total"],
                "cards_done": ps["cards_done"],
                "cards_total": ps["cards_total"],
                "attempts": ps["attempts"],
                "avg_score": ps["avg_score"],
                "flashcards_reviewed": ps["flashcards_reviewed"],
                "flashcards_today": ps["flashcards_today"],
                "attempts_today": ps["attempts_today"],
                "lessons_today": ps["lessons_today"],
                "traps_mastered": ps["traps_mastered"],
            },
            "progress": ps,
            "recent_activity": ps["recent_activity"],
            "recent_files": recent_files,
            "recent_attempts": [_attempt_payload(r) for r in conn.execute("SELECT * FROM attempts ORDER BY id DESC LIMIT 4").fetchall()],
            "last_activity": dict(last_activity) if last_activity else None,
            "storage": storage,
            "ai": ai.ai_info(),
        }


@app.get("/api/progress")
def get_progress() -> dict[str, Any]:
    """Persistent study log + derived progress counters."""
    with get_db() as conn:
        return progress_summary(conn)


# ---------------------------------------------------------------------------
# Plan
# ---------------------------------------------------------------------------

@app.post("/api/plan/toggle")
def toggle_plan(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    day = str(body.get("date") or today_local())
    key = str(body.get("task_key") or "")
    if not key:
        raise HTTPException(400, "task_key required")
    with get_db() as conn:
        plan = build_plan(conn)
        if day != plan["date"]:
            raise HTTPException(400, "Can only tick off today's plan")
        valid = {t["key"] for t in plan["tasks"]}
        if key not in valid:
            raise HTTPException(404, "Task not in today's plan")
        existing = conn.execute("SELECT 1 FROM plan_completions WHERE date=? AND task_key=?", (day, key)).fetchone()
        if existing:
            conn.execute("DELETE FROM plan_completions WHERE date=? AND task_key=?", (day, key))
        else:
            conn.execute("INSERT INTO plan_completions(date, task_key, completed_at) VALUES(?,?,?)", (day, key, now_iso()))
            task = next(t for t in plan["tasks"] if t["key"] == key)
            log_activity(conn, "plan_task", task["title"], task["unit_id"])
        return build_plan(conn)


# ---------------------------------------------------------------------------
# Grades (Units 3 & 4 only)
# ---------------------------------------------------------------------------

@app.get("/api/grades")
def get_grades() -> dict[str, Any]:
    with get_db() as conn:
        return grades_payload(conn)


def save_marks(conn: sqlite3.Connection, unit: str, values: dict[str, Any], *, strict: bool = False) -> None:
    """Save a reported total or update individual scores. Blank and zero are different."""
    import math

    if unit not in MARK_FIELDS or not isinstance(values, dict):
        raise HTTPException(400, "Invalid unit or marks")
    limits = {field["key"]: field["max"] for field in MARK_FIELDS[unit]}
    limits["total"] = sum(limits.values())
    if not values or not values.keys() <= limits.keys():
        raise HTTPException(400, "Unknown mark field")
    if "total" in values and len(values) != 1:
        raise HTTPException(400, "Choose a total or a breakdown")
    if "total" not in values:
        values = {**values, "total": None}
    for key, val in values.items():
        num = None
        if val is not None and val != "":
            try:
                num = float(val)
            except (ValueError, TypeError, OverflowError):
                raise HTTPException(400, f"Invalid mark for {key}")
            if isinstance(val, bool) or not math.isfinite(num) or (strict and not 0 <= num <= limits[key]):
                raise HTTPException(400, f"Enter a mark between 0 and {limits[key]} for {key}")
            num = max(0.0, min(float(limits[key]), num))
        conn.execute(
            "INSERT INTO unit_marks(unit_id,key,value,updated_at) VALUES(?,?,?,?) "
            "ON CONFLICT(unit_id,key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
            (unit, key, num, now_iso()),
        )


@app.get("/api/setup/imports")
def get_setup_imports() -> dict[str, Any]:
    with get_db() as conn:
        return setup_files(conn)


@app.post("/api/setup/finish")
def finish_setup(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    """Only finish after every ambiguous file has an explicit destination."""
    with get_db() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if conn.execute(
            """SELECT 1 FROM files f JOIN source_packs p ON p.id=f.pack_id
               WHERE p.kind='setup' AND f.sort_status='pending' LIMIT 1"""
        ).fetchone():
            raise HTTPException(409, "Confirm the remaining files before finishing setup.")
        marks = body.get("marks", {})
        if not isinstance(marks, dict):
            raise HTTPException(400, "Invalid marks")
        for unit, values in marks.items():
            save_marks(conn, unit, values, strict=True)
        conn.execute("UPDATE source_packs SET kind='upload', status='ready' WHERE kind='setup'")
        set_setting(conn, "setup_complete", True)
    return {"setup_complete": True}


@app.put("/api/grades/unit4")
def update_unit4(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as conn:
        save_marks(conn, "unit4", body if "total" in body else body.get("components"))
        return grades_payload(conn)


@app.put("/api/grades/unit3")
def update_unit3(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as conn:
        save_marks(conn, "unit3", body)
        return grades_payload(conn)


# ---------------------------------------------------------------------------
# Lessons & examiner insights
# ---------------------------------------------------------------------------

@app.get("/api/lessons")
def list_lessons(unit: str | None = None) -> dict[str, Any]:
    with get_db() as conn:
        lessons = get_content(conn, "lessons")
        prog = lesson_progress_map(conn)
        out = []
        for lesson in lessons:
            if unit and lesson["unit_id"] != unit:
                continue
            p = prog.get(lesson["id"], {})
            cards = lesson.get("cards", [])
            out.append({
                "id": lesson["id"], "unit_id": lesson["unit_id"], "title": lesson["title"],
                "subtitle": lesson.get("subtitle", ""), "minutes": lesson.get("minutes", 8),
                "priority": bool(lesson.get("priority")), "icon": lesson.get("icon", "BookOpen"),
                "source": lesson.get("source", ""), "cards_total": len(cards),
                "cards_done": int(p.get("cards_done", 0) or 0), "completed": bool(p.get("completed", 0)),
                "quiz_correct": int(p.get("quiz_correct", 0) or 0), "quiz_total": int(p.get("quiz_total", 0) or 0),
                "practice": lesson.get("practice"),
            })
        return {"lessons": out}


@app.get("/api/lessons/{lesson_id}")
def get_lesson(lesson_id: str) -> dict[str, Any]:
    with get_db() as conn:
        lesson = _content_item(conn, "lessons", lesson_id)
        if not lesson:
            raise HTTPException(404, "Lesson not found")
        p = conn.execute("SELECT * FROM lesson_progress WHERE lesson_id=?", (lesson_id,)).fetchone()
        progress = dict(p) if p else {"lesson_id": lesson_id, "cards_done": 0, "completed": 0, "quiz_correct": 0, "quiz_total": 0}
        return {"lesson": lesson, "progress": progress}


@app.post("/api/lessons/{lesson_id}/progress")
def update_lesson_progress(lesson_id: str, body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as conn:
        lesson = _content_item(conn, "lessons", lesson_id)
        if not lesson:
            raise HTTPException(404, "Lesson not found")
        cards_total = len(lesson.get("cards", []))
        existing = conn.execute("SELECT * FROM lesson_progress WHERE lesson_id=?", (lesson_id,)).fetchone()
        prev_done = int(existing["cards_done"]) if existing else 0
        prev_completed = bool(existing["completed"]) if existing else False
        try:
            cards_done = int(body.get("cards_done", prev_done))
        except Exception:
            cards_done = prev_done
        cards_done = max(prev_done, max(0, min(cards_total, cards_done)))
        prev_qc = int(existing["quiz_correct"]) if existing else 0
        prev_qt = int(existing["quiz_total"]) if existing else 0
        try:
            quiz_correct = max(0, int(body.get("quiz_correct", prev_qc) or 0))
        except Exception:
            quiz_correct = prev_qc
        try:
            quiz_total = max(0, int(body.get("quiz_total", prev_qt) or 0))
        except Exception:
            quiz_total = prev_qt
        completed = bool(prev_completed or body.get("completed") or (cards_total > 0 and cards_done >= cards_total))
        if completed and cards_total > 0:
            cards_done = max(cards_done, cards_total)
        conn.execute(
            """INSERT INTO lesson_progress(lesson_id, cards_done, completed, quiz_correct, quiz_total, updated_at)
               VALUES(?,?,?,?,?,?)
               ON CONFLICT(lesson_id) DO UPDATE SET cards_done=excluded.cards_done, completed=excluded.completed,
                 quiz_correct=excluded.quiz_correct, quiz_total=excluded.quiz_total, updated_at=excluded.updated_at""",
            (lesson_id, cards_done, int(completed), max(quiz_correct, prev_qc), max(quiz_total, prev_qt), now_iso()),
        )
        if completed and not prev_completed:
            log_activity(conn, "lesson_completed", lesson["title"], lesson["unit_id"])
        plan_completed = complete_for_lesson(conn, lesson_id) if completed else []
        row = conn.execute("SELECT * FROM lesson_progress WHERE lesson_id=?", (lesson_id,)).fetchone()
        return {"progress": dict(row), "plan_completed": plan_completed}


@app.get("/api/insights")
def list_insights(unit: str | None = None) -> dict[str, Any]:
    with get_db() as conn:
        items = [i for i in get_content(conn, "insights") if not unit or i["unit_id"] == unit]
        return {"insights": items}


# ---------------------------------------------------------------------------
# Practice: Flowchart, Test Plan, Python, Unit 3, traps, flashcards
# ---------------------------------------------------------------------------

@app.get("/api/practice/flowchart/scenarios")
def flow_scenarios() -> dict[str, Any]:
    with get_db() as conn:
        items = get_content(conn, "flow_scenarios")
        attempts = {}
        for r in conn.execute("SELECT scenario_id, MAX(id) AS id, score, created_at FROM attempts WHERE tool='flowchart' GROUP BY scenario_id").fetchall():
            attempts[r["scenario_id"]] = {"score": r["score"], "created_at": r["created_at"], "attempt_id": r["id"]}
        return {"scenarios": items, "latest": attempts}


@app.post("/api/practice/flowchart/check")
def check_flowchart(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    scenario_id = str(body.get("scenario_id", ""))
    nodes = body.get("nodes") or []
    edges = body.get("edges") or []
    if not isinstance(nodes, list) or not isinstance(edges, list):
        raise HTTPException(400, "nodes and edges must be lists")
    if len(nodes) > 250 or len(edges) > 400:
        raise HTTPException(400, "Too many nodes or edges")
    with get_db() as conn:
        scenario = _content_item(conn, "flow_scenarios", scenario_id)
        if not scenario:
            raise HTTPException(404, "Scenario not found")
        feedback = grade_flowchart(scenario, nodes, edges)
        info = _save_attempt(conn, "flowchart", scenario_id, feedback["score"], {"nodes": nodes, "edges": edges}, feedback, scenario.get("unit_id", "unit4"))
        plan_completed = complete_for_check(conn, "flowchart", scenario_id, feedback["score"])
        return {**feedback, "attempt": info, "scenario_id": scenario_id, "plan_completed": plan_completed}


@app.get("/api/practice/testplan/scenarios")
def testplan_scenarios() -> dict[str, Any]:
    with get_db() as conn:
        items = get_content(conn, "testplan_scenarios")
        attempts = {}
        for r in conn.execute("SELECT scenario_id, MAX(id) AS id, score, created_at FROM attempts WHERE tool='testplan' GROUP BY scenario_id").fetchall():
            attempts[r["scenario_id"]] = {"score": r["score"], "created_at": r["created_at"], "attempt_id": r["id"]}
        return {"scenarios": items, "latest": attempts}


@app.post("/api/practice/testplan/check")
def check_testplan(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    scenario_id = str(body.get("scenario_id", ""))
    rows = body.get("rows") or []
    if not isinstance(rows, list) or len(rows) > 80:
        raise HTTPException(400, "rows must be a list of at most 80 rows")
    with get_db() as conn:
        scenario = _content_item(conn, "testplan_scenarios", scenario_id)
        if not scenario:
            raise HTTPException(404, "Scenario not found")
        feedback = grade_testplan(scenario, rows)
        info = _save_attempt(conn, "testplan", scenario_id, feedback["score"], {"rows": rows}, feedback, scenario.get("unit_id", "unit4"))
        plan_completed = complete_for_check(conn, "testplan", scenario_id, feedback["score"])
        return {**feedback, "attempt": info, "scenario_id": scenario_id, "plan_completed": plan_completed}


@app.get("/api/practice/python/scenarios")
def python_scenarios() -> dict[str, Any]:
    with get_db() as conn:
        items = get_content(conn, "python_scenarios")
        latest = {}
        for r in conn.execute("SELECT scenario_id, MAX(id) AS id, score, created_at FROM attempts WHERE tool='python' GROUP BY scenario_id").fetchall():
            latest[r["scenario_id"]] = {"score": r["score"], "created_at": r["created_at"], "attempt_id": r["id"]}
        return {"scenarios": items, "latest": latest}


@app.post("/api/practice/python/run")
def python_run(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    code = str(body.get("code", ""))
    stdin_text = str(body.get("stdin", "") or "")
    return run_code(code, stdin_text)


@app.post("/api/practice/python/check")
def python_check(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    scenario_id = str(body.get("scenario_id", ""))
    code = str(body.get("code", ""))
    with get_db() as conn:
        scenario = _content_item(conn, "python_scenarios", scenario_id)
        if not scenario:
            raise HTTPException(404, "Scenario not found")
        feedback = grade_python(scenario, code)
        info = _save_attempt(conn, "python", scenario_id, feedback["score"], {"code": code}, feedback, scenario.get("unit_id", "unit4"))
        plan_completed = complete_for_check(conn, "python", scenario_id, feedback["score"])
        return {**feedback, "attempt": info, "scenario_id": scenario_id, "plan_completed": plan_completed}


@app.get("/api/practice/u3/tasks")
def u3_tasks() -> dict[str, Any]:
    with get_db() as conn:
        items = get_content(conn, "u3_tasks")
        latest = {}
        for r in conn.execute("SELECT scenario_id, MAX(id) AS id, score, created_at FROM attempts WHERE tool='u3' GROUP BY scenario_id").fetchall():
            latest[r["scenario_id"]] = {"score": r["score"], "created_at": r["created_at"], "attempt_id": r["id"]}
        return {"tasks": items, "latest": latest}


@app.post("/api/practice/u3/check")
def u3_check(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    task_id = str(body.get("task_id", ""))
    fields = body.get("fields") or {}
    if not isinstance(fields, dict):
        raise HTTPException(400, "fields must be an object")
    with get_db() as conn:
        task = _content_item(conn, "u3_tasks", task_id)
        if not task:
            raise HTTPException(404, "Task not found")
        feedback = grade_u3_task(task_id, fields)
        info = _save_attempt(conn, "u3", task_id, feedback["score"], {"fields": fields}, feedback, "unit3")
        plan_completed = complete_for_check(conn, "u3", task_id, feedback["score"])
        return {**feedback, "attempt": info, "task_id": task_id, "plan_completed": plan_completed}


@app.get("/api/practice/traps")
def list_traps(unit: str | None = None) -> dict[str, Any]:
    with get_db() as conn:
        traps = [t for t in get_content(conn, "traps") if not unit or t["unit_id"] == unit]
        progress = {r["trap_id"]: dict(r) for r in conn.execute("SELECT * FROM trap_answers").fetchall()}
        return {"traps": traps, "progress": progress}


@app.post("/api/practice/traps/answer")
def answer_trap(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    trap_id = str(body.get("trap_id", ""))
    answer = body.get("answer")
    with get_db() as conn:
        trap = _content_item(conn, "traps", trap_id)
        if not trap:
            raise HTTPException(404, "Trap not found")
        try:
            answer_idx = int(answer)
        except Exception:
            raise HTTPException(400, "answer index required")
        correct = answer_idx == int(trap["answer"])
        row = conn.execute("SELECT * FROM trap_answers WHERE trap_id=?", (trap_id,)).fetchone()
        prev_attempts = int(row["attempts"]) if row else 0
        conn.execute(
            """INSERT INTO trap_answers(trap_id, correct, attempts, updated_at) VALUES(?,?,?,?)
               ON CONFLICT(trap_id) DO UPDATE SET correct=MAX(correct, excluded.correct), attempts=excluded.attempts, updated_at=excluded.updated_at""",
            (trap_id, int(correct), prev_attempts + 1, now_iso()),
        )
        log_activity(conn, "trap", f"{trap_id} · {'correct' if correct else 'retry'}", trap["unit_id"])
        plan_completed = complete_for_traps(conn)
        return {"correct": correct, "correct_index": trap["answer"], "explain": trap["explain"], "source": trap.get("source", ""), "attempts": prev_attempts + 1, "plan_completed": plan_completed}


def _sm2(ease: float, interval: float, rating: str) -> tuple[float, float, int]:
    # rating: again | hard | good | easy
    if rating == "again":
        return max(1.3, ease - 0.2), 0.0, 0
    if rating == "hard":
        return max(1.3, ease - 0.15), 1.0 if interval <= 1 else interval * 1.2, 60 * 60 * 8
    if rating == "easy":
        return min(3.2, ease + 0.15), 4.0 if interval <= 1 else interval * ease * 1.3, 60 * 60 * 24 * 4
    # good
    if interval <= 0:
        return ease, 1.0, 60 * 60 * 24
    if interval <= 1:
        return ease, 3.0, 60 * 60 * 24 * 3
    return ease, interval * ease, 60 * 60 * 24 * 6


@app.get("/api/practice/flashcards")
def get_flashcards(unit: str | None = None, limit: int = Query(20, ge=1, le=60)) -> dict[str, Any]:
    with get_db() as conn:
        cards = [c for c in get_content(conn, "flashcards") if not unit or c["unit_id"] == unit]
        reviews = {r["card_id"]: dict(r) for r in conn.execute("SELECT * FROM flashcard_reviews").fetchall()}
        now = now_iso()
        due, fresh, later = [], [], []
        for c in cards:
            r = reviews.get(c["id"])
            item = {**c, "review": r}
            if not r:
                fresh.append(item)
            elif r["due"] <= now:
                due.append(item)
            else:
                later.append(item)
        deck = (due + fresh + later)[:limit]
        fc_stats = flashcard_stats(conn)
        return {
            "cards": deck, "due_count": len(due), "fresh_count": len(fresh), "later_count": len(later),
            "total": len(cards), "reviews": reviews,
            "reviewed_today": fc_stats["reviewed_today"], "reviewed_total": fc_stats["reviewed_total"],
        }


@app.post("/api/practice/flashcards/review")
def review_flashcard(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    card_id = str(body.get("card_id", ""))
    rating = str(body.get("rating", "good")).lower()
    if rating not in ("again", "hard", "good", "easy"):
        raise HTTPException(400, "rating must be again, hard, good or easy")
    with get_db() as conn:
        card = _content_item(conn, "flashcards", card_id)
        if not card:
            raise HTTPException(404, "Card not found")
        existing = conn.execute("SELECT * FROM flashcard_reviews WHERE card_id=?", (card_id,)).fetchone()
        ease = float(existing["ease"]) if existing else 2.5
        interval = float(existing["interval"]) if existing else 0.0
        new_ease, new_interval, delay = _sm2(ease, interval, rating)
        due = (datetime.now(timezone.utc) + timedelta(seconds=delay if delay else 60)).isoformat(timespec="seconds")
        reviews = (int(existing["reviews"]) + 1) if existing else 1
        previous_lapses = int(existing["lapses"]) if existing else 0
        lapses = previous_lapses + (1 if rating == "again" else 0)
        conn.execute(
            """INSERT INTO flashcard_reviews(card_id, ease, interval, due, reviews, lapses, updated_at) VALUES(?,?,?,?,?,?,?)
               ON CONFLICT(card_id) DO UPDATE SET ease=excluded.ease, interval=excluded.interval, due=excluded.due,
                 reviews=excluded.reviews, lapses=excluded.lapses, updated_at=excluded.updated_at""",
            (card_id, new_ease, new_interval, due, reviews, lapses, now_iso()),
        )
        log_activity(conn, "flashcard", f"{(card.get('front') or card_id)[:70]} · {rating}", card["unit_id"])
        plan_completed = complete_for_flashcards(conn)
        fc_stats = flashcard_stats(conn)
        return {
            "card_id": card_id, "ease": round(new_ease, 2), "interval_days": round(new_interval, 2), "due": due,
            "reviews": reviews, "lapses": lapses, "plan_completed": plan_completed,
            "reviewed_today": fc_stats["reviewed_today"], "reviewed_total": fc_stats["reviewed_total"],
        }


@app.get("/api/attempts")
def list_attempts(tool: str | None = None, scenario_id: str | None = None, limit: int = Query(20, ge=1, le=100)) -> dict[str, Any]:
    with get_db() as conn:
        sql = "SELECT * FROM attempts WHERE 1=1"
        params: list[Any] = []
        if tool:
            sql += " AND tool=?"
            params.append(tool)
        if scenario_id:
            sql += " AND scenario_id=?"
            params.append(scenario_id)
        sql += " ORDER BY id DESC LIMIT ?"
        params.append(limit)
        rows = conn.execute(sql, params).fetchall()
        return {"attempts": [_attempt_payload(r) for r in rows]}


# ---------------------------------------------------------------------------
# Library
# ---------------------------------------------------------------------------

def _pack_dict(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    d["note"] = d.get("note") or ""
    return d


@app.get("/api/library/overview")
def library_overview() -> dict[str, Any]:
    with get_db() as conn:
        packs = [_pack_dict(r) for r in conn.execute("SELECT * FROM source_packs ORDER BY created_at DESC, rowid DESC").fetchall()]
        unit_counts = {r["unit_id"]: {"count": r["n"], "pending": r["p"]} for r in conn.execute(
            "SELECT unit_id, COUNT(*) AS n, SUM(CASE WHEN sort_status='pending' THEN 1 ELSE 0 END) AS p FROM files GROUP BY unit_id"
        ).fetchall()}
        total_files = sum(v["count"] for v in unit_counts.values())
        pending_total = sum(v["pending"] for v in unit_counts.values())
        return {
            "packs": packs,
            "unit_counts": unit_counts,
            "total_files": total_files,
            "pending_total": pending_total,
            "storage": _storage_info(conn),
            "ai": ai.ai_info(),
            "inbox_path": str(MATERIALS_DIR),
        }


@app.post("/api/library/check-hashes")
def check_library_hashes(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    items = body.get("files")
    if not isinstance(items, list):
        raise HTTPException(400, "files list required")
    candidates: list[tuple[str, str]] = []
    for item in items[:500]:
        if not isinstance(item, dict):
            continue
        digest = str(item.get("sha256") or "").strip().lower()
        name = str(item.get("name") or "").strip()[:300]
        if len(digest) == 64 and all(ch in "0123456789abcdef" for ch in digest):
            candidates.append((name, digest))
    if not candidates:
        return {"duplicates": []}
    unique_hashes = list({d for _, d in candidates})
    placeholders = ",".join("?" for _ in unique_hashes)
    with get_db() as conn:
        rows = conn.execute(
            f"SELECT id, pack_id, name, ext, size, unit_id, assignment, sort_status, sha256, stored_path FROM files WHERE sha256 IN ({placeholders})",
            unique_hashes,
        ).fetchall()
    by_hash: dict[str, dict[str, Any]] = {}
    for r in rows:
        if r["stored_path"] and stored_file_path(r["stored_path"]).exists():
            by_hash[r["sha256"]] = {
                "id": r["id"],
                "pack_id": r["pack_id"],
                "name": r["name"],
                "ext": r["ext"],
                "size": r["size"],
                "unit_id": r["unit_id"],
                "assignment": r["assignment"],
                "sort_status": r["sort_status"],
            }
    dups = [
        {"name": name, "sha256": digest, "existing": by_hash[digest]}
        for name, digest in candidates
        if digest in by_hash
    ]
    return {"duplicates": dups}


@app.get("/api/library/packs")
def list_packs() -> dict[str, Any]:
    return library_overview()


@app.post("/api/library/packs")
def new_pack(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    name = str(body.get("name") or "Upload").strip()[:180] or "Upload"
    kind = str(body.get("kind") or "upload")
    if kind not in ("upload", "folder", "zip", "seed", "setup"):
        kind = "upload"
    with get_db() as conn:
        pack_id = create_pack(conn, name, kind=kind, source_kind="upload", original_filename=body.get("original_filename"))
        row = conn.execute("SELECT * FROM source_packs WHERE id=?", (pack_id,)).fetchone()
        return {"pack": _pack_dict(row)}


@app.post("/api/library/packs/{pack_id}/files")
async def upload_pack_file(pack_id: str, file: UploadFile = File(...), rel_path: str = Form("")) -> dict[str, Any]:
    ensure_dirs()
    with get_db() as conn:
        pack = conn.execute("SELECT * FROM source_packs WHERE id=?", (pack_id,)).fetchone()
        if not pack:
            raise HTTPException(404, "Pack not found")
    filename = Path(file.filename or "upload.bin").name
    if not filename:
        filename = "upload.bin"
    tmp_dir = Path(tempfile.mkdtemp(prefix="atlas_up_", dir=str(DATA_DIR)))
    tmp_path = tmp_dir / filename
    size = 0
    try:
        with tmp_path.open("wb") as out:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                size += len(chunk)
                if size > 1024 * 1024 * 1024:
                    raise HTTPException(413, "File exceeds the 1 GB single-file upload limit. Use the materials/ inbox folder for huge files.")
                out.write(chunk)
        with get_db() as conn:
            try:
                outcome = ingest_uploaded_file(conn, pack_id, tmp_path, filename, rel_path=rel_path or filename)
            except StorageLimitError as exc:
                raise HTTPException(413, str(exc))
            if pack["kind"] == "setup":
                conn.execute("UPDATE files SET sort_status='pending' WHERE pack_id=?", (pack_id,))
            conn.execute(
                "UPDATE source_packs SET duplicate_count = COALESCE(duplicate_count, 0) + ?, skipped_count = COALESCE(skipped_count, 0) + ? WHERE id=?",
                (outcome.duplicates, outcome.skipped, pack_id),
            )
            files = []
            if outcome.added:
                placeholders = ",".join("?" for _ in outcome.added)
                files = [dict(r) for r in conn.execute(f"SELECT id, name, rel_path, ext, size, unit_id, assignment, topic, doc_type, confidence, sort_status, sort_reason, preview_type FROM files WHERE id IN ({placeholders})", outcome.added).fetchall()]
            return {"outcome": outcome.as_dict(), "files": files}
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


@app.post("/api/library/packs/{pack_id}/finalize")
def finalize_pack(pack_id: str, target: str = "auto", use_ai: bool = False) -> dict[str, Any]:
    with get_db() as conn:
        pack = conn.execute("SELECT * FROM source_packs WHERE id=?", (pack_id,)).fetchone()
        if not pack:
            raise HTTPException(404, "Pack not found")
        # Archive containers without their own signal inherit the dominant unit of the files extracted from them.
        unit_rows = conn.execute(
            "SELECT unit_id, COUNT(*) AS n FROM files WHERE pack_id=? AND ext != 'zip' AND unit_id IN ('unit3','unit4') GROUP BY unit_id ORDER BY n DESC",
            (pack_id,),
        ).fetchall()
        if unit_rows:
            dominant = unit_rows[0]["unit_id"]
            # only inherit when one unit clearly dominates (or only one is present)
            if len(unit_rows) == 1 or unit_rows[0]["n"] >= unit_rows[1]["n"] * 2:
                orphans = conn.execute("SELECT id, name FROM files WHERE pack_id=? AND ext='zip' AND unit_id='inbox'", (pack_id,)).fetchall()
                for o in orphans:
                    conn.execute(
                        "UPDATE files SET unit_id=?, assignment='Source pack', topic='Archive pack', doc_type='Archive', confidence=0.8, sort_reason=?, sort_status='pending' WHERE id=?",
                        (dominant, f"Inherited {('Unit 3' if dominant == 'unit3' else 'Unit 4')} from the extracted files inside this archive.", o["id"]),
                    )
                    conn.execute("UPDATE chunks SET unit_id=? WHERE file_id=?", (dominant, o["id"]))
        pending_ids = [
            r["id"]
            for r in conn.execute(
                "SELECT id FROM files WHERE pack_id=? AND (sort_status='pending' OR (sort_status='inbox' AND COALESCE(confidence, 0) < 0.8)) ORDER BY created_at ASC, rowid ASC",
                (pack_id,),
            ).fetchall()
        ]
        ai_updated = 0
        if pack["kind"] == "setup":
            if target not in ("auto", "unit3", "unit4"):
                raise HTTPException(400, "Choose automatic sorting, Unit 3 or Unit 4.")
            ai_updated = sort_starters(conn, pack_id, target, use_ai)
        elif pending_ids:
            ai_updated = ai.classify_files_ai(conn, pending_ids, max_files=40)
        refresh_pack(conn, pack_id, status="ready")
        row = conn.execute("SELECT * FROM source_packs WHERE id=?", (pack_id,)).fetchone()
        # Drop empty duplicate-only/skipped packs so re-uploading doesn't leave 0-file clutter behind.
        if pack["kind"] != "setup" and int(row["file_count"] or 0) == 0:
            dup_count = int(row["duplicate_count"] or 0)
            skip_count = int(row["skipped_count"] or 0)
            conn.execute("DELETE FROM source_packs WHERE id=?", (pack_id,))
            return {"pack": None, "removed_empty_pack": True, "duplicates": dup_count, "skipped": skip_count, "ai_updated": 0}
        conn.execute("UPDATE source_packs SET note=? WHERE id=?", (f"Atlas AI refined {ai_updated} suggestion(s)." if ai_updated else ("Sorted with smart rules — confirm or edit each suggestion." if pending_ids else None), pack_id))
        row = conn.execute("SELECT * FROM source_packs WHERE id=?", (pack_id,)).fetchone()
        return {"pack": _pack_dict(row), "removed_empty_pack": False, "ai_updated": ai_updated}


@app.get("/api/library/files")
def list_files(
    unit: str | None = None,
    status: str | None = None,
    q: str | None = None,
    pack_id: str | None = None,
    limit: int = Query(300, ge=1, le=1000),
) -> dict[str, Any]:
    with get_db() as conn:
        sql = "SELECT id, pack_id, name, rel_path, ext, size, preview_type, status, unit_id, assignment, topic, doc_type, confidence, sort_reason, sort_status, source_kind, meta, created_at FROM files WHERE 1=1"
        params: list[Any] = []
        if unit:
            sql += " AND unit_id=?"
            params.append(unit)
        if status:
            sql += " AND sort_status=?"
            params.append(status)
        if pack_id:
            sql += " AND pack_id=?"
            params.append(pack_id)
        if q:
            sql += " AND (LOWER(name) LIKE ? OR LOWER(rel_path) LIKE ? OR LOWER(assignment) LIKE ? OR LOWER(topic) LIKE ? OR LOWER(text_content) LIKE ?)"
            like = f"%{q.lower()}%"
            params.extend([like] * 5)
        sql += " ORDER BY CASE sort_status WHEN 'pending' THEN 0 WHEN 'inbox' THEN 1 ELSE 2 END, created_at DESC, rowid DESC LIMIT ?"
        params.append(limit)
        rows = conn.execute(sql, params).fetchall()
        files = []
        for r in rows:
            d = dict(r)
            d["meta"] = json_load(d.get("meta"), {})
            files.append(d)
        return {"files": files, "count": len(files)}


@app.get("/api/library/files/{file_id}")
def get_file(file_id: str) -> dict[str, Any]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM files WHERE id=?", (file_id,)).fetchone()
        if not row:
            raise HTTPException(404, "File not found")
        d = dict(row)
        text = d.pop("text_content", "") or ""
        d["meta"] = json_load(d.get("meta"), {})
        d["preview_text"] = text[:7000]
        d["text_length"] = len(text)
        d["truncated_preview"] = len(text) > 7000
        d["chunk_count"] = conn.execute("SELECT COUNT(*) AS n FROM chunks WHERE file_id=?", (file_id,)).fetchone()["n"]
        pack = conn.execute("SELECT * FROM source_packs WHERE id=?", (d.get("pack_id"),)).fetchone()
        d["pack"] = _pack_dict(pack) if pack else None
        if (d.get("ext") or "").lower() == "zip" or d.get("preview_type") == "archive":
            entries, summary = list_archive_contents(conn, row)
            d["archive_files"] = entries
            d["archive_summary"] = summary
        else:
            from_id = d["meta"].get("from_archive_id")
            from_name = d["meta"].get("from_archive_name")
            if from_id:
                parent = conn.execute("SELECT id, name FROM files WHERE id=?", (from_id,)).fetchone()
                if parent:
                    d["parent_archive"] = {"id": parent["id"], "name": parent["name"]}
                elif from_name:
                    d["parent_archive"] = {"id": None, "name": from_name}
            elif d.get("pack_id"):
                parent = conn.execute(
                    "SELECT id, name FROM files WHERE pack_id=? AND ext='zip' ORDER BY created_at ASC LIMIT 1",
                    (d["pack_id"],),
                ).fetchone()
                if parent:
                    d["parent_archive"] = {"id": parent["id"], "name": parent["name"]}
        return {"file": d}


@app.post("/api/library/files/{file_id}/reindex")
def reindex_library_file(file_id: str) -> dict[str, Any]:
    with get_db() as conn:
        try:
            res = reindex_file(conn, file_id)
        except FileNotFoundError as exc:
            raise HTTPException(404, str(exc))
        return res


@app.get("/api/library/files/{file_id}/download")
def download_file(file_id: str):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM files WHERE id=?", (file_id,)).fetchone()
        if not row or not row["stored_path"]:
            raise HTTPException(404, "File not found")
        path = stored_file_path(row["stored_path"])
        if not path.exists():
            raise HTTPException(404, "Stored file is missing")
        return FileResponse(path, filename=row["name"], media_type="application/octet-stream")


@app.get("/api/library/files/{file_id}/raw")
def raw_file(file_id: str):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM files WHERE id=?", (file_id,)).fetchone()
        if not row or not row["stored_path"]:
            raise HTTPException(404, "File not found")
        path = stored_file_path(row["stored_path"])
        if not path.exists():
            raise HTTPException(404, "Stored file is missing")
        return FileResponse(path, filename=row["name"])


@app.patch("/api/library/files/{file_id}")
def update_file(file_id: str, body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM files WHERE id=?", (file_id,)).fetchone()
        if not row:
            raise HTTPException(404, "File not found")
        unit_id = body.get("unit_id", row["unit_id"])
        if unit_id not in ("unit3", "unit4", "inbox", "exams"):
            raise HTTPException(400, "unit_id must be unit3, unit4, inbox or exams")
        changed = unit_id != row["unit_id"]
        fallback = (
            "Past exam papers" if unit_id == "exams"
            else f"Unit {unit_id[-1]} materials" if unit_id != "inbox"
            else "General IT & reference"
        )
        assignment = str(body.get("assignment", fallback if changed else row["assignment"]) or "")[:140]
        topic = str(body.get("topic", ("General IT" if unit_id == "inbox" else "") if changed else row["topic"]) or "")[:140]
        doc_type = str(body.get("doc_type", row["doc_type"]) or "")[:80]
        sort_status = body.get("sort_status", row["sort_status"])
        if sort_status not in ("pending", "confirmed", "inbox"):
            sort_status = row["sort_status"]
        if body.get("confirm"):
            sort_status = "confirmed" if unit_id in ("unit3", "unit4", "exams") else "inbox"
        elif unit_id == "exams":
            sort_status = "confirmed"
        elif unit_id == "inbox" and row["sort_status"] == "confirmed":
            sort_status = "inbox"
        conn.execute(
            "UPDATE files SET unit_id=?, assignment=?, topic=?, doc_type=?, sort_status=? WHERE id=?",
            (unit_id, assignment, topic, doc_type, sort_status, file_id),
        )
        conn.execute("UPDATE chunks SET unit_id=? WHERE file_id=?", (unit_id, file_id))
        updated = conn.execute("SELECT * FROM files WHERE id=?", (file_id,)).fetchone()
        d = dict(updated)
        text = d.pop("text_content", "") or ""
        d["preview_text"] = text[:7000]
        d["meta"] = json_load(d.get("meta"), {})
        return {"file": d}


@app.delete("/api/library/files/{file_id}")
def delete_file(file_id: str) -> dict[str, Any]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM files WHERE id=?", (file_id,)).fetchone()
        if not row:
            raise HTTPException(404, "File not found")
        conn.execute("DELETE FROM files WHERE id=?", (file_id,))
        if row["stored_path"]:
            try:
                stored_file_path(row["stored_path"]).unlink(missing_ok=True)
            except Exception:
                pass
        if row["pack_id"]:
            refresh_pack(conn, row["pack_id"])
        return {"deleted": file_id}


@app.post("/api/library/confirm")
def confirm_files(body: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    ids = body.get("file_ids")
    with get_db() as conn:
        if ids:
            if not isinstance(ids, list):
                raise HTTPException(400, "file_ids must be a list")
            placeholders = ",".join("?" for _ in ids)
            cur = conn.execute(f"UPDATE files SET sort_status='confirmed' WHERE id IN ({placeholders}) AND unit_id IN ('unit3','unit4','exams')", ids)
        else:
            cur = conn.execute("UPDATE files SET sort_status='confirmed' WHERE sort_status='pending' AND unit_id IN ('unit3','unit4','exams')")
        return {"confirmed": cur.rowcount, "storage": _storage_info(conn)}


@app.post("/api/library/reclassify")
def reclassify_files(body: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    ids = body.get("file_ids")
    with get_db() as conn:
        if ids:
            rows = conn.execute(f"SELECT * FROM files WHERE id IN ({','.join('?' for _ in ids)})", ids).fetchall()
        else:
            rows = conn.execute("SELECT * FROM files WHERE sort_status IN ('pending','inbox')").fetchall()
        changed = 0
        pending_for_ai: list[str] = []
        for r in rows:
            cls = heuristic_classify(r["name"], r["rel_path"], r["ext"], r["text_content"] or "")
            status = (
                "pending" if cls["unit_id"] in ("unit3", "unit4")
                else "confirmed" if cls["unit_id"] == "exams"
                else "inbox"
            )
            conn.execute(
                "UPDATE files SET unit_id=?, assignment=?, topic=?, doc_type=?, confidence=?, sort_reason=?, sort_status=? WHERE id=?",
                (cls["unit_id"], cls["assignment"], cls["topic"], cls["doc_type"], cls["confidence"], cls["sort_reason"], status, r["id"]),
            )
            conn.execute("UPDATE chunks SET unit_id=? WHERE file_id=?", (cls["unit_id"], r["id"]))
            changed += 1
            if status == "pending":
                pending_for_ai.append(r["id"])
        ai_updated = ai.classify_files_ai(conn, pending_for_ai, max_files=40) if pending_for_ai else 0
        return {"reclassified": changed, "ai_updated": ai_updated}


@app.post("/api/library/scan-inbox")
def scan_library_inbox() -> dict[str, Any]:
    with get_db() as conn:
        result = scan_inbox(conn)
        if result.get("files") and ai.ai_configured():
            pending = [r["id"] for r in conn.execute("SELECT id FROM files WHERE sort_status IN ('pending','inbox') ORDER BY created_at DESC LIMIT 40").fetchall()]
            result["ai_updated"] = ai.classify_files_ai(conn, pending, max_files=40) if pending else 0
        return {**result, "storage": _storage_info(conn)}


# ---------------------------------------------------------------------------
# Tutor
# ---------------------------------------------------------------------------

@app.get("/api/tutor/suggestions")
def tutor_suggestions() -> dict[str, Any]:
    with get_db() as conn:
        item = _content_item(conn, "tutor_suggestions", "suggestions") or {}
        return {"suggestions": item, "ai": ai.ai_info()}


@app.get("/api/tutor/conversations")
def list_conversations() -> dict[str, Any]:
    with get_db() as conn:
        rows = conn.execute("SELECT id, title, created_at, updated_at FROM conversations ORDER BY updated_at DESC, id DESC LIMIT 40").fetchall()
        return {"conversations": [dict(r) for r in rows]}


@app.get("/api/tutor/conversations/{conversation_id}")
def get_conversation(conversation_id: int) -> dict[str, Any]:
    with get_db() as conn:
        conv = conn.execute("SELECT * FROM conversations WHERE id=?", (conversation_id,)).fetchone()
        if not conv:
            raise HTTPException(404, "Conversation not found")
        msgs = []
        for r in conn.execute(
            """SELECT id, conversation_id, role, content, sources, created_at FROM messages
               WHERE conversation_id=? ORDER BY id ASC""", (conversation_id,)
        ).fetchall():
            d = dict(r)
            d["sources"] = json_load(d.get("sources"), [])
            d["refused"] = d["role"] == "assistant" and d["content"] == study_policy.REFUSAL
            msgs.append(d)
        return {"conversation": dict(conv), "messages": msgs}


@app.delete("/api/tutor/conversations/{conversation_id}")
def delete_conversation(conversation_id: int) -> dict[str, Any]:
    with get_db() as conn:
        conn.execute("DELETE FROM conversations WHERE id=?", (conversation_id,))
        return {"deleted": conversation_id}


@app.post("/api/tutor/chat")
def tutor_chat(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    message = str(body.get("message") or "").strip()
    if not message:
        raise HTTPException(400, "Message required")
    if len(message) > 4000:
        raise HTTPException(400, "Message too long (max 4000 chars)")
    use_web = bool(body.get("use_web", True))
    unit_filter = str(body.get("unit_filter") or "all")
    if unit_filter not in ("all", "unit3", "unit4"):
        unit_filter = "all"
    conversation_id = body.get("conversation_id")
    with get_db() as conn:
        if conversation_id is not None:
            conv = conn.execute("SELECT * FROM conversations WHERE id=?", (conversation_id,)).fetchone()
            if not conv:
                raise HTTPException(404, "Conversation not found")
        else:
            title = message.strip().replace("\n", " ")[:60] or "New chat"
            cur = conn.execute("INSERT INTO conversations(title, created_at, updated_at) VALUES(?,?,?)", (title, now_iso(), now_iso()))
            conversation_id = cur.lastrowid
        history_rows = conn.execute("SELECT role, content, reasoning FROM messages WHERE conversation_id=? ORDER BY id ASC", (conversation_id,)).fetchall()
        history = [{"role": r["role"], "content": r["content"], "reasoning": r["reasoning"] or ""} for r in history_rows]
        conn.execute("INSERT INTO messages(conversation_id, role, content, sources, created_at) VALUES(?,?,?,?,?)", (conversation_id, "user", message, "[]", now_iso()))
        conn.execute("UPDATE conversations SET updated_at=? WHERE id=?", (now_iso(), conversation_id))
    # Use a fresh connection for the AI call to avoid holding a transaction during network I/O
    with get_db() as conn2:
        result = ai.tutor_reply(conn2, message, history, use_web=use_web, unit_filter=unit_filter)
        cur = conn2.execute(
            "INSERT INTO messages(conversation_id, role, content, sources, reasoning, created_at) VALUES(?,?,?,?,?,?)",
            (conversation_id, "assistant", result["answer"], json.dumps(result["sources"], ensure_ascii=False), result.get("reasoning") or "", now_iso()),
        )
        conn2.execute("UPDATE conversations SET updated_at=? WHERE id=?", (now_iso(), conversation_id))
        log_activity(conn2, "tutor", message[:80], unit_filter if unit_filter != "all" else "")
        # Provider-specific reasoning stays server-side for follow-up calls.
        msg_row = conn2.execute(
            "SELECT id, conversation_id, role, content, sources, created_at FROM messages WHERE id=?",
            (cur.lastrowid,),
        ).fetchone()
        assistant = dict(msg_row)
        assistant["sources"] = json_load(assistant["sources"], [])
        assistant["refused"] = result["refused"]
    return {"conversation_id": conversation_id, "message": assistant, "answer": result["answer"], **{k: result[k] for k in ("used_ai", "web_used", "online", "mode", "ai_configured", "ai_error")}}


# ---------------------------------------------------------------------------
# Infinite exam scenarios & clean exam questions
# ---------------------------------------------------------------------------

@app.get("/api/practice/exam")
def exam_questions() -> dict[str, Any]:
    with get_db() as conn:
        questions = get_content(conn, "exam_questions")
        bundles = [attach_paper_documents(b) for b in reversed(get_content(conn, "exam_bundles"))]
        # Checks the Library + materials inbox every time so a newly uploaded past-paper
        # ZIP/PDF is picked up immediately by the scenario generator.
        past_papers = check_papers(conn)
        return {"questions": questions, "bundles": bundles, "past_papers": public_past_papers(past_papers)}


@app.post("/api/practice/generate")
def generate_scenario(body: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    tool = str(body.get("tool") or "exam")
    if tool not in ("flowchart", "testplan", "python", "exam"):
        raise HTTPException(400, "tool must be flowchart, testplan, python or exam")
    seed_val = body.get("seed")
    seed_int: int | None = None
    if seed_val is not None:
        try:
            seed_int = int(seed_val)
        except Exception:
            raise HTTPException(400, "seed must be an integer")
    template = body.get("template")
    if template is not None:
        template = str(template).strip()[:80] or None
    with get_db() as conn:
        papers_info = check_papers(conn)
        try:
            result = generate_bundle(conn, seed=seed_int, template=template, tool=tool, papers=papers_info["papers"])
        except ValueError as exc:
            raise HTTPException(400, str(exc))
    scenario = result["bundle"] if tool == "exam" else result[{"flowchart": "flow", "testplan": "testplan", "python": "python"}[tool]]
    return {"tool": tool, "scenario": scenario, "bundle": result["bundle"], "past_papers": public_past_papers(papers_info)}


# ---------------------------------------------------------------------------
# Post-exam review
# ---------------------------------------------------------------------------

@app.get("/api/review")
def get_review() -> dict[str, Any]:
    with get_db() as conn:
        return review_payload(conn)


@app.get("/api/review/{review_id}/editor")
def review_flowchart_editor(review_id: str, focus: str = "") -> dict[str, Any]:
    draft = flowchart_editor_draft(review_id, focus=focus)
    if not draft:
        raise HTTPException(404, "This review does not have an editable flowchart draft")
    return draft


def _ensure_review_file_ready(conn: sqlite3.Connection, file_id: str, unit_id: str, kind: str) -> None:
    doc_type = "Past exam paper" if kind == "past_paper" else "Marked script"
    topic = "Past exam papers" if kind == "past_paper" else "My marked scripts"
    conn.execute(
        "UPDATE files SET unit_id=?, assignment='Post-exam review', topic=?, doc_type=?, sort_status='confirmed', confidence=1.0, sort_reason='Uploaded to Post-exam review for analysis.' WHERE id=?",
        (unit_id, topic, doc_type, file_id),
    )
    conn.execute("UPDATE chunks SET unit_id=? WHERE file_id=?", (unit_id, file_id))


@app.post("/api/review/upload")
async def upload_review_file(
    file: UploadFile = File(...),
    title: str = Form(""),
    unit_id: str = Form("unit4"),
    kind: str = Form("past_paper"),
    review_title: str = Form(""),
) -> dict[str, Any]:
    ensure_dirs()
    if unit_id not in ("unit3", "unit4"):
        unit_id = "unit4"
    if kind not in ("past_paper", "script"):
        kind = "past_paper"
    filename = Path(file.filename or "upload.pdf").name or "upload.pdf"
    tmp_dir = Path(tempfile.mkdtemp(prefix="atlas_rev_", dir=str(DATA_DIR)))
    tmp_path = tmp_dir / filename
    size = 0
    try:
        with tmp_path.open("wb") as out:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                size += len(chunk)
                if size > 1024 * 1024 * 1024:
                    raise HTTPException(413, "File exceeds the 1 GB upload limit. Put large files in the materials/ inbox and add them from Library.")
                out.write(chunk)
        sha = hashlib.sha256(tmp_path.read_bytes()).hexdigest() if size <= 40 * 1024 * 1024 else ""
        with get_db() as conn:
            file_id: str | None = None
            if sha:
                existing = conn.execute("SELECT id FROM files WHERE sha256=? LIMIT 1", (sha,)).fetchone()
                if existing:
                    file_id = existing["id"]
                    _ensure_review_file_ready(conn, file_id, unit_id, kind)
            if not file_id:
                pack_name = f"Post-exam review · {' / '.join(Path(filename).parts[-2:])}"[:160]
                pack_id = create_pack(conn, pack_name, kind="upload", source_kind="upload", original_filename=filename)
                try:
                    outcome = ingest_uploaded_file(conn, pack_id, tmp_path, filename, rel_path=filename)
                except StorageLimitError as exc:
                    raise HTTPException(413, str(exc))
                refresh_pack(conn, pack_id, status="ready")
                if outcome.added:
                    file_id = outcome.added[0]
                else:
                    row = conn.execute("SELECT id FROM files WHERE sha256=?", (hashlib.sha256(tmp_path.read_bytes()).hexdigest(),)).fetchone()
                    file_id = row["id"] if row else None
                if file_id:
                    _ensure_review_file_ready(conn, file_id, unit_id, kind)
            if not file_id:
                raise HTTPException(400, "Could not store that file")
            display_title = (review_title or title or filename.rsplit(".", 1)[0]).strip()[:120] or filename
            review_id = "rev-" + uuid.uuid4().hex[:10]
            default_summary = (
                "Uploaded past paper. Read it in the Your paper tab, then add the mistakes you made manually or run AI analysis once Online mode and your API key are set."
                if kind == "past_paper" else
                "Uploaded marked script. Read the examiner's marks in the Your paper tab, then add each mistake you made manually or run AI analysis once Online mode and your API key are set."
            )
            conn.execute(
                "INSERT INTO exam_reviews(id, title, unit_id, kind, file_id, summary, created_at) VALUES(?,?,?,?,?,?,?)",
                (review_id, display_title, unit_id, "upload", file_id, default_summary, now_iso()),
            )
            payload = review_payload(conn)
            return {"review_id": review_id, "file_id": file_id, "payload": payload}
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


@app.post("/api/review/link")
def link_review_file(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    file_id = str(body.get("file_id") or "")
    if not file_id:
        raise HTTPException(400, "file_id required")
    with get_db() as conn:
        f = conn.execute("SELECT * FROM files WHERE id=?", (file_id,)).fetchone()
        if not f:
            raise HTTPException(404, "File not found")
        unit_id = body.get("unit_id") if body.get("unit_id") in ("unit3", "unit4") else (f["unit_id"] if f["unit_id"] in ("unit3", "unit4") else "unit4")
        kind = body.get("kind") if body.get("kind") in ("past_paper", "script") else ("script" if "activity" in f["name"].lower() else "past_paper")
        _ensure_review_file_ready(conn, file_id, unit_id, kind)
        title = str(body.get("title") or f["name"].rsplit(".", 1)[0])[:120]
        existing = conn.execute("SELECT id FROM exam_reviews WHERE file_id=?", (file_id,)).fetchone()
        review_id = existing["id"] if existing else "rev-" + uuid.uuid4().hex[:10]
        if not existing:
            conn.execute(
                "INSERT INTO exam_reviews(id, title, unit_id, kind, file_id, summary, created_at) VALUES(?,?,?,?,?,?,?)",
                (review_id, title, unit_id, "upload", file_id, "Added from your Library. Inspect it in the viewer and record the mistakes to fix.", now_iso()),
            )
        return {"review_id": review_id, "payload": review_payload(conn)}


@app.post("/api/review/{review_id}/analyse")
def analyse_review(review_id: str, body: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    notes = str(body.get("notes") or "")[:6000]
    with get_db() as conn:
        try:
            result = analyse_with_ai(conn, review_id, notes=notes)
        except ValueError:
            raise HTTPException(404, "Review not found")
        if result.get("analysed"):
            conn.execute("UPDATE exam_reviews SET summary=? WHERE id=?", ("AI analysis added new mistakes — review each card, practise the fix and mark it fixed when you can do it unaided.", review_id))
        return {**result, "payload": review_payload(conn)}


@app.post("/api/review/{review_id}/mistakes")
def add_review_mistake(review_id: str, body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as conn:
        review = conn.execute("SELECT * FROM exam_reviews WHERE id=?", (review_id,)).fetchone()
        if not review:
            raise HTTPException(404, "Review not found")
        topic = str(body.get("topic") or "General").strip()[:80] or "General"
        question = str(body.get("question") or "").strip()[:140]
        what = str(body.get("what_happened") or "").strip()[:1500]
        fix = str(body.get("fix") or "").strip()[:1500]
        if not question or not fix:
            raise HTTPException(400, "question and fix are required")
        why = str(body.get("why_lost") or "").strip()[:1500]
        try:
            marks = max(0.0, min(30.0, float(body.get("marks_lost") or 0)))
        except Exception:
            marks = 0.0
        severity = body.get("severity") if body.get("severity") in ("high", "medium", "low") else "medium"
        route = str(body.get("practice_route") or "")[:200]
        lesson_id = str(body.get("lesson_id") or "")[:80]
        label = str(body.get("practice_label") or ("Practise this fix" if route else ""))[:80]
        now = now_iso()
        cur = conn.execute(
            """INSERT INTO review_mistakes(review_id, topic, question, what_happened, why_lost, fix, marks_lost, severity, status,
               practice_route, practice_label, lesson_id, source, created_at, updated_at)
               VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (review_id, topic, question, what, why, fix, marks, severity, "open", route, label, lesson_id, "Manual entry", now, now),
        )
        row = conn.execute("SELECT * FROM review_mistakes WHERE id=?", (cur.lastrowid,)).fetchone()
        return {"mistake": dict(row), "payload": review_payload(conn)}


@app.patch("/api/review/mistakes/{mistake_id}")
def update_review_mistake(mistake_id: int, body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM review_mistakes WHERE id=?", (mistake_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Mistake not found")
        fields = dict(row)
        for key in ("topic", "question", "what_happened", "why_lost", "fix", "practice_route", "practice_label", "lesson_id"):
            if key in body and body[key] is not None:
                fields[key] = str(body[key])[:1500]
        if "marks_lost" in body:
            try:
                fields["marks_lost"] = max(0.0, min(30.0, float(body["marks_lost"] or 0)))
            except Exception:
                pass
        if body.get("severity") in ("high", "medium", "low"):
            fields["severity"] = body["severity"]
        if body.get("status") in ("open", "practising", "fixed"):
            fields["status"] = body["status"]
        conn.execute(
            """UPDATE review_mistakes SET topic=?, question=?, what_happened=?, why_lost=?, fix=?, marks_lost=?, severity=?, status=?,
               practice_route=?, practice_label=?, lesson_id=?, updated_at=? WHERE id=?""",
            (fields["topic"], fields["question"], fields["what_happened"], fields["why_lost"], fields["fix"], fields["marks_lost"], fields["severity"], fields["status"],
             fields["practice_route"], fields["practice_label"], fields["lesson_id"], now_iso(), mistake_id),
        )
        if fields["status"] != row["status"]:
            unit_id = conn.execute("SELECT unit_id FROM exam_reviews WHERE id=?", (row["review_id"],)).fetchone()
            log_activity(conn, "review_mistake", f"{fields['question'][:60]} → {fields['status']}", unit_id["unit_id"] if unit_id else "")
        updated = conn.execute("SELECT * FROM review_mistakes WHERE id=?", (mistake_id,)).fetchone()
        return {"mistake": dict(updated), "payload": review_payload(conn)}


@app.delete("/api/review/mistakes/{mistake_id}")
def delete_review_mistake(mistake_id: int) -> dict[str, Any]:
    with get_db() as conn:
        row = conn.execute("SELECT id FROM review_mistakes WHERE id=?", (mistake_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Mistake not found")
        conn.execute("DELETE FROM review_mistakes WHERE id=?", (mistake_id,))
        return {"deleted": mistake_id, "payload": review_payload(conn)}


@app.delete("/api/review/{review_id}")
def delete_review(review_id: str) -> dict[str, Any]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM exam_reviews WHERE id=?", (review_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Review not found")
        if row["kind"] == "seeded":
            raise HTTPException(400, "Seeded reviews cannot be deleted")
        conn.execute("DELETE FROM exam_reviews WHERE id=?", (review_id,))
        return {"deleted": review_id, "payload": review_payload(conn)}


# ---------------------------------------------------------------------------
# HoldMyHand — reviewed lessons, sessions, sync, coaching, exports & Gantt
# ---------------------------------------------------------------------------

@app.get("/api/holdmyhand/catalog")
def holdmyhand_catalog() -> dict[str, Any]:
    with get_db() as conn:
        return hm.catalog(conn)


@app.get("/api/holdmyhand/lessons/{lesson_id}")
def holdmyhand_lesson(lesson_id: str) -> dict[str, Any]:
    with get_db() as conn:
        lesson = hm.get_lesson(conn, lesson_id)
        if not lesson:
            raise HTTPException(404, "Lesson not found")
        return lesson


@app.post("/api/holdmyhand/sessions")
def holdmyhand_create_session(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as conn:
        try:
            session = hm.create_session(conn, body)
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        return {"session": session}


@app.get("/api/holdmyhand/sessions")
def holdmyhand_list_sessions(lesson_id: str | None = None, limit: int = Query(40, ge=1, le=200)) -> dict[str, Any]:
    with get_db() as conn:
        return {"sessions": hm.list_sessions(conn, lesson_id=lesson_id, limit=limit)}


@app.get("/api/holdmyhand/sessions/{session_id}")
def holdmyhand_get_session(session_id: str) -> dict[str, Any]:
    with get_db() as conn:
        try:
            return {"session": hm.get_session(conn, session_id)}
        except KeyError:
            raise HTTPException(404, "Session not found")


@app.patch("/api/holdmyhand/sessions/{session_id}")
def holdmyhand_update_session(session_id: str, body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as conn:
        try:
            return hm.update_session(conn, session_id, body)
        except KeyError:
            raise HTTPException(404, "Session not found")
        except PermissionError as exc:
            raise HTTPException(409, str(exc))
        except ValueError as exc:
            raise HTTPException(400, str(exc))


@app.delete("/api/holdmyhand/sessions/{session_id}")
def holdmyhand_delete_session(session_id: str) -> dict[str, Any]:
    with get_db() as conn:
        try:
            hm.delete_session(conn, session_id)
        except Exception:
            pass
        return {"deleted": session_id}


@app.post("/api/holdmyhand/sessions/{session_id}/submit")
def holdmyhand_submit_session(session_id: str, body: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    with get_db() as conn:
        try:
            return hm.submit_session(conn, session_id, body)
        except KeyError:
            raise HTTPException(404, "Session not found")
        except ValueError as exc:
            raise HTTPException(400, str(exc))


@app.get("/api/holdmyhand/sessions/{session_id}/export")
def holdmyhand_export_session(session_id: str, type: str = "revision") -> Response:
    if type not in ("revision", "clean"):
        raise HTTPException(400, "type must be revision or clean")
    with get_db() as conn:
        try:
            pdf = hm.export_session_pdf(conn, session_id, type)
            session = hm.get_session(conn, session_id)
        except KeyError:
            raise HTTPException(404, "Session not found")
        except ValueError as exc:
            raise HTTPException(400, str(exc))
    filename = f"atlas-holdmyhand-{session.get('lesson_id', 'lesson')}-{type}.pdf"
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@app.get("/api/holdmyhand/sessions/{session_id}/annotations")
def holdmyhand_list_annotations(session_id: str) -> dict[str, Any]:
    with get_db() as conn:
        try:
            return {"annotations": hm.list_annotations(conn, session_id)}
        except KeyError:
            raise HTTPException(404, "Session not found")


@app.put("/api/holdmyhand/sessions/{session_id}/annotations")
def holdmyhand_save_annotations(session_id: str, body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    annotations = body.get("annotations")
    if not isinstance(annotations, list):
        raise HTTPException(400, "annotations must be a list")
    with get_db() as conn:
        try:
            saved = hm.save_annotations(conn, session_id, annotations)
        except KeyError:
            raise HTTPException(404, "Session not found")
        except PermissionError as exc:
            raise HTTPException(409, str(exc))
        return {"annotations": saved}


@app.post("/api/holdmyhand/mark-viewed")
def holdmyhand_mark_viewed(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    lesson_id = str(body.get("lesson_id") or "")
    if not lesson_id:
        raise HTTPException(400, "lesson_id required")
    with get_db() as conn:
        hm.mark_viewed(conn, lesson_id, str(body.get("activity_id") or ""))
        return hm.get_progress_for(conn, lesson_id)


@app.get("/api/holdmyhand/progress")
def holdmyhand_progress(lesson_id: str | None = None) -> dict[str, Any]:
    with get_db() as conn:
        return hm.get_progress_for(conn, lesson_id)


@app.post("/api/holdmyhand/check")
def holdmyhand_check(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    """Instant deterministic feedback for Guided practice; never records an attempt."""
    lesson_id = str(body.get("lesson_id") or "")
    activity_id = str(body.get("activity_id") or "")
    with get_db() as conn:
        lesson = hm.get_lesson(conn, lesson_id)
        if not lesson:
            raise HTTPException(404, "Lesson not found")
        activity = next((a for a in lesson["activities"] if a["id"] == activity_id), None)
        if not activity:
            raise HTTPException(404, "Activity not found")
        state = body.get("state") if isinstance(body.get("state"), dict) else {}
        answer = body.get("answer")
        if answer is not None:
            state = {**state, "answers": {**(state.get("answers") or {}), activity_id: answer}}
        mode = str(body.get("mode") or "guided")
        if mode == "exam" and not body.get("submitted"):
            raise HTTPException(403, "Checks and coaching are withheld in Exam mode until submission.")
        result = hm.evaluate_activity(lesson, activity, state, mode)
        result["recorded"] = False
        result["kind"] = "instant_check"
        return result


@app.post("/api/holdmyhand/coach")
def holdmyhand_coach(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as conn:
        try:
            return hm.coach(conn, body)
        except ValueError as exc:
            raise HTTPException(400, str(exc))


@app.post("/api/holdmyhand/sync")
def holdmyhand_sync(body: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    with get_db() as conn:
        return hm.sync(conn, body)


@app.get("/api/holdmyhand/sync")
def holdmyhand_sync_snapshot(device_id: str = "") -> dict[str, Any]:
    with get_db() as conn:
        return hm.sync_snapshot(conn, device_id)


@app.get("/api/holdmyhand/conflicts")
def holdmyhand_conflicts() -> dict[str, Any]:
    with get_db() as conn:
        return {"conflicts": hm.list_conflicts(conn)}


@app.post("/api/holdmyhand/conflicts/{conflict_id}/resolve")
def holdmyhand_resolve_conflict(conflict_id: str, body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    resolution = str(body.get("resolution") or "")
    with get_db() as conn:
        try:
            return hm.resolve_conflict(conn, conflict_id, resolution)
        except KeyError:
            raise HTTPException(404, "Conflict not found")
        except ValueError as exc:
            raise HTTPException(400, str(exc))


@app.post("/api/holdmyhand/python/run")
def holdmyhand_python_run(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    code = str(body.get("code", ""))
    stdin_text = str(body.get("stdin", "") or "")
    return run_code(code, stdin_text)


def _interactive_call(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except hm_interactive.InteractiveError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.detail())


@app.get("/api/holdmyhand/python/interactive/capability")
def holdmyhand_python_interactive_capability() -> dict[str, Any]:
    return hm_interactive.capability()


@app.post("/api/holdmyhand/python/interactive")
def holdmyhand_python_interactive_start(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    return _interactive_call(hm_interactive.start_run, body)


@app.get("/api/holdmyhand/python/interactive/{run_id}")
def holdmyhand_python_interactive_poll(run_id: str, owner: str = "local", after: int = 0, wait_ms: int = 8000) -> dict[str, Any]:
    return _interactive_call(hm_interactive.poll_run, run_id, owner, after, wait_ms)


@app.post("/api/holdmyhand/python/interactive/{run_id}/input")
def holdmyhand_python_interactive_input(run_id: str, body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    return _interactive_call(hm_interactive.send_input, run_id, body)


@app.post("/api/holdmyhand/python/interactive/{run_id}/stop")
def holdmyhand_python_interactive_stop(run_id: str, body: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    return _interactive_call(hm_interactive.stop_run, run_id, body)


@app.post("/api/holdmyhand/gantt/compute")
def holdmyhand_gantt_compute(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    try:
        return hm.compute_gantt(body)
    except ValueError as exc:
        raise HTTPException(400, str(exc))


@app.post("/api/holdmyhand/gantt/export")
def holdmyhand_gantt_export(kind: str = "gantt", body: dict[str, Any] = Body(...)) -> Response:
    if kind not in ("gantt", "resources", "cost"):
        raise HTTPException(400, "kind must be gantt, resources or cost")
    try:
        computed = hm.compute_gantt(body)
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    pdf = hm.export_gantt(computed, kind)
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="atlas-{kind}.pdf"'})


@app.post("/api/holdmyhand/gantt/import")
async def holdmyhand_gantt_import(file: UploadFile = File(...)) -> dict[str, Any]:
    from .gantt_io import import_gantt_file
    data = await file.read()
    if len(data) > 25 * 1024 * 1024:
        raise HTTPException(400, "Project file too large (max 25 MB)")
    try:
        project = import_gantt_file(data, file.filename or "imported")
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        raise HTTPException(400, f"Could not import project file ({type(exc).__name__}: {exc})")
    try:
        computed = hm.compute_gantt(project)
    except ValueError as exc:
        raise HTTPException(400, f"Imported project has invalid scheduling data: {exc}")
    return {"project": project, "computed": computed, "format": (project.get("imported") or {}).get("format", "Project")}


@app.post("/api/holdmyhand/gantt/export-xml")
def holdmyhand_gantt_export_xml(body: dict[str, Any] = Body(...)) -> Response:
    from .gantt_io import export_project_xml
    try:
        computed = hm.compute_gantt(body)
        project = body.get("project") if isinstance(body.get("project"), dict) else body
        xml_bytes = export_project_xml(project, computed)
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    filename = re.sub(r"[^a-z0-9_-]+", "-", str(computed.get("name") or "atlas-project").lower()).strip("-")[:50] or "atlas-project"
    return Response(content=xml_bytes, media_type="application/xml", headers={"Content-Disposition": f'attachment; filename="{filename}.xml"'})


@app.post("/api/holdmyhand/downloads")
def holdmyhand_register_download(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as conn:
        try:
            return hm.register_download(conn, body)
        except ValueError as exc:
            raise HTTPException(400, str(exc))


@app.get("/api/holdmyhand/downloads")
def holdmyhand_downloads() -> dict[str, Any]:
    with get_db() as conn:
        return {"downloads": hm.list_downloads(conn)}


# ---------------------------------------------------------------------------
# Static frontend (production build)
# ---------------------------------------------------------------------------

if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    assets = FRONTEND_DIST / "assets"
    if assets.exists():
        app.mount("/assets", StaticFiles(directory=str(assets)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa_fallback(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(404, "Not found")
        if full_path:
            candidate = (FRONTEND_DIST / full_path).resolve()
            if str(candidate).startswith(str(FRONTEND_DIST.resolve())) and candidate.is_file():
                return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
