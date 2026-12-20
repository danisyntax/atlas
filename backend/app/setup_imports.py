"""First-run imports share the Library's files, search index and pack lifecycle."""
from __future__ import annotations

import re
import sqlite3
from typing import Any

from . import ai
from .planner import MARK_FIELDS

AUTO_SORT = 0.90
# Only recognise explicit scores, never bare numbers in a brief, date or grade boundary.
_SCORE = re.compile(r"(?<![\w./-])(\d{1,2}(?:\.\d+)?)\s*(?:/|out of)\s*(66|68|36|30|10|24|12|6)(?![\d/]|\.\d)", re.I)
_LABELS = {
    "unit3": {"part_a": r"part\s*a\b", "part_b": r"part\s*b\b"},
    "unit4": {
        "flowchart": r"flow\s*chart|activity\s*1\b",
        "pseudocode": r"p(?:seudo|suedo)\s*code|activity\s*2\b",
        "test_plan": r"test\s*plan|activity\s*3\b",
        "program": r"program(?:ming)?\b|python|activity\s*4\b",
        "testing": r"testing(?: evidence)?",
        "evaluation": r"evaluation|activity\s*5\b",
    },
}


def detect_marks(name: str, text: str, unit_id: str) -> list[dict[str, Any]]:
    """Propose scores for review. Ambiguous or contradictory reports never auto-fill."""
    if not text or unit_id not in MARK_FIELDS:
        return []
    report = bool(re.search(r"marks?|results?|grades?|feedback|scores?", name, re.I))
    report |= bool(re.search(r"\b(?:scored|achieved|awarded|results?|my (?:grades?|marks?))\b", text[:500], re.I))
    matches = list(_SCORE.finditer(text))
    result = []
    for unit, fields in MARK_FIELDS.items():
        maximum = sum(field["max"] for field in fields)
        totals = set()
        scores: dict[str, float] = {}
        conflict = False
        labelled = False
        for match in matches:
            value, limit = float(match[1]), int(match[2])
            if value > limit:
                continue
            context = text[max(0, match.start() - 65):match.start()].lower()
            if limit == maximum:
                if re.search(r"\b(?:target|boundary|pass mark|aim for|example)\W*$", context):
                    continue
                totals.add(value)
                labelled |= bool(re.search(r"(?:total|scored?|result|awarded|unit\s*" + unit[-1] + r")\W*$", context))
                continue
            if unit != unit_id:
                continue
            possible = [f["key"] for f in fields if f["max"] == limit]
            labels = [(m.end(), key) for key in possible for m in re.finditer(_LABELS[unit][key], context)]
            if not labels:
                continue
            key = max(labels)[1]
            if key in scores and scores[key] != value:
                conflict = True
            scores[key] = value

        complete = len(scores) == len(fields)
        if not totals and not scores:
            continue
        if complete:
            score_sum = round(sum(scores.values()), 1)
            if not totals:
                totals.add(score_sum)
            if totals != {score_sum}:
                conflict = True
        uncertain = (conflict or len(totals) > 1 or unit != unit_id or not (report or labelled or complete)
                     or any(int(m[2]) in (66, 68) and int(m[2]) != maximum for m in matches))
        # A total or a complete breakdown can fill a blank form. Partial marks need a click.
        for total in sorted(totals) or [None]:
            confidence = 0.6 if uncertain else 0.8 if total is None else 0.97 if labelled or complete else 0.93
            result.append({
                "unit_id": unit, "total": total, "confidence": confidence,
                "breakdown": scores if not conflict and (complete or total is None) else {},
                "source": name,
            })
    return result


def setup_files(conn: sqlite3.Connection) -> dict[str, Any]:
    files, candidates = [], []
    for row in conn.execute(
        """SELECT f.id, f.name, f.unit_id, f.sort_status, f.confidence, f.sort_reason, f.text_content,
                  f.ext, f.preview_type FROM files f JOIN source_packs p ON f.pack_id=p.id
           WHERE p.kind='setup' ORDER BY (f.sort_status='pending') DESC, f.rowid"""
    ):
        file = dict(row)
        text = file.pop("text_content")
        if file["sort_status"] == "confirmed":
            candidates.extend(detect_marks(file["name"], text, file["unit_id"]))
        files.append(file)
    return {"files": files, "candidates": candidates}


def sort_starters(conn: sqlite3.Connection, pack_id: str, target: str, use_ai: bool) -> int:
    """Only setup can auto-confirm. Regular Library uploads retain the existing review process."""
    if target in MARK_FIELDS:
        conn.execute(
            """UPDATE files SET assignment=CASE WHEN unit_id=? THEN assignment ELSE ? END,
               topic=CASE WHEN unit_id=? THEN topic ELSE 'General' END,
               unit_id=?, confidence=1, sort_status='confirmed', sort_reason='You chose this unit.'
               WHERE pack_id=?""",
            (target, f"Unit {target[-1]} materials", target, target, pack_id),
        )
        conn.execute("UPDATE chunks SET unit_id=? WHERE file_id IN (SELECT id FROM files WHERE pack_id=?)",
                     (target, pack_id))
        return 0
    refined = 0
    if use_ai:
        uncertain = [r[0] for r in conn.execute(
            "SELECT id FROM files WHERE pack_id=? AND (unit_id='inbox' OR confidence<?)", (pack_id, AUTO_SORT)
        )]
        refined = ai.classify_files_ai(conn, uncertain, max_files=40)
    conn.execute(
        """UPDATE files SET sort_status=CASE WHEN unit_id IN ('unit3','unit4') AND confidence>=?
           THEN 'confirmed' ELSE 'pending' END WHERE pack_id=?""", (AUTO_SORT, pack_id),
    )
    return refined
