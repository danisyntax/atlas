"""Exam paper detection, Library classification and generated paper booklets.

Two jobs live here:

1. ``classify_exam_paper`` recognises genuine Pearson BTEC past-paper booklets
   (cover page, supervised window, paper reference, activities and total marks)
   so the Library can keep them in a dedicated **Exam papers** section instead of
   filing them under Unit 4 materials.
2. ``attach_paper_documents`` turns a generated exam bundle into realistic
   paper booklets (cover, learner instructions, outcomes, set task brief,
   information and set task pages) using the same structure as the PDFs.
"""
from __future__ import annotations

import json
import re
import sqlite3
from typing import Any

# ---------------------------------------------------------------------------
# Library detection: genuine past-paper booklets
# ---------------------------------------------------------------------------

PAPER_REF_BY_UNIT = {"unit4": "31771H", "unit3": "31770H"}

PAPER_SOURCE_META: dict[str, dict[str, str]] = {
    "currency-exchange": {
        "series": "January 2019",
        "code": "W52815A",
        "window": "Monday 7 January 2019 – Friday 11 January 2019",
    },
    "pizza-calculator": {
        "series": "June 2019",
        "code": "W63208A",
        "window": "Monday 29 April 2019 – Friday 3 May 2019",
    },
    "property-commission": {
        "series": "January 2020",
        "code": "W64086A",
        "window": "Monday 6 January 2020 – Friday 10 January 2020",
    },
    "student-test-results": {
        "series": "January 2021",
        "code": "W67707A",
        "window": "Monday 4 January 2021 – Friday 8 January 2021",
    },
    "lawn-work": {
        "series": "January 2022",
        "code": "W64228A",
        "window": "Tuesday 11 January 2022 – Monday 17 January 2022",
    },
    "password-rating": {
        "series": "June 2022",
        "code": "W70563A",
        "window": "Monday 25 April 2022 – Friday 29 April 2022",
    },
    "supercar-hire": {
        "series": "January 2023",
        "code": "W67965A",
        "window": "Tuesday 10 January 2023 – Monday 16 January 2023",
    },
    "parcel-calculator": {
        "series": "June 2023",
        "code": "W71607A",
        "window": "Monday 24 April 2023 – Friday 28 April 2023",
    },
    "computer-games-scores": {
        "series": "January 2024",
        "code": "W75911A",
        "window": "Tuesday 9 January 2024 – Monday 15 January 2024",
    },
    "mobile-phone-price": {
        "series": "June 2024",
        "code": "W75947A",
        "window": "Monday 22 April 2024 – Friday 26 April 2024",
    },
    "username-password": {
        "series": "January 2025",
        "code": "W81125A",
        "window": "Tuesday 7 January 2025 – Monday 13 January 2025",
    },
    "race-times": {
        "series": "June 2018",
        "code": "P51744A",
        "window": "Monday 30 April 2018 – Friday 4 May 2018",
    },
    "maths-quiz": {
        "series": "June 2025",
        "code": "W81221A",
        "window": "Monday 28 April 2025 – Friday 2 May 2025",
    },
    "typing-speed": {
        "series": "January 2026",
        "code": "W84476A",
        "window": "Tuesday 6 January 2026 – Monday 12 January 2026",
    },
}

_EXAM_EXCLUDE_RE = re.compile(
    r"(?:^|[/_\s.-])(?:pef|rms|er|examiners?|report|mark[\s_-]*scheme|marks?\.pdf)(?:[/_\s.-]|$)",
    re.I,
)
_WEEKDAY = r"(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)"
_MONTH = r"(?:January|February|March|April|May|June|July|August|September|October|November|December)"
_WINDOW_RE = re.compile(
    rf"({_WEEKDAY}\s+\d{{1,2}}\s+{_MONTH}\s+\d{{4}})\s*[–—\-]\s*({_WEEKDAY}\s+\d{{1,2}}\s+{_MONTH}\s+\d{{4}})",
    re.I,
)
_SERIES_RE = re.compile(r"(jan(?:uary)?|jun(?:e)?|summer|autumn|nov(?:ember)?)[\s_-]*(20\d{2})", re.I)
_CODE_RE = re.compile(r"\*?([A-Z]\d{5}[A-Z]?)\*?")
_HOURS_RE = re.compile(r"Supervised\s+hours\s*:?\s*(\d+)\s*hours?", re.I)
_TOTAL_RE = re.compile(r"total\s+mark\s+for\s+this\s+paper\s+is\s+(\d+)", re.I)


def _flat(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def _series_from_meta(name: str, rel_path: str, window: str) -> str:
    both = f"{rel_path or ''} {name or ''}"
    m = _SERIES_RE.search(both)
    if m:
        raw = m.group(1).lower()
        month = "January" if raw.startswith("jan") else "June" if raw.startswith("jun") or raw == "summer" else "November"
        return f"{month} {m.group(2)}"
    wm = re.search(rf"\d{{1,2}}\s+({_MONTH})\s+(\d{{4}})", window or "", re.I)
    if wm:
        month_name = wm.group(1).capitalize()
        year = wm.group(2)
        if month_name in ("January", "February"):
            return f"January {year}"
        if month_name in ("March", "April", "May", "June"):
            return f"June {year}"
        if month_name in ("September", "October", "November"):
            return f"November {year}"
        return f"January {int(year) + 1}"
    return "Past paper"


def extract_paper_meta(text: str, name: str, rel_path: str) -> dict[str, Any]:
    """Pull the cover fields from an exam paper's extracted text."""
    flat = _flat(text)
    win_m = _WINDOW_RE.search(flat)
    window = f"{win_m.group(1)} – {win_m.group(2)}" if win_m else ""
    head = flat[:1800]
    code_m = _CODE_RE.search(head)
    code = code_m.group(1) if code_m else ""
    hours_m = _HOURS_RE.search(flat[:2500])
    hours = f"{hours_m.group(1)} hours" if hours_m else "6 hours"
    total_m = _TOTAL_RE.search(flat[:3000])
    total = int(total_m.group(1)) if total_m else None
    low = flat[:3500].lower()
    if re.search(r"31770|unit\s*3|planning and management", f"{rel_path} {name} {low}"):
        unit, ref = "unit3", "31770H"
        if "part a" in low and "part b" in low and "2 hours" in low:
            hours = "3 hours (Part A) · 2 hours (Part B)"
    else:
        unit, ref = "unit4", "31771H"
    series = _series_from_meta(name, rel_path, window)
    return {
        "exam_unit": unit,
        "paper_ref": ref,
        "series": series,
        "paper_code": code,
        "window": window,
        "supervised_hours": hours,
        "total_marks": total,
    }


def classify_exam_paper(name: str, rel_path: str, ext: str, text: str) -> dict[str, Any] | None:
    """Return Library classification metadata for a genuine past exam paper PDF."""
    ext_clean = (ext or "").lower().lstrip(".")
    if ext_clean != "pdf":
        return None
    both = f"{rel_path or ''} {name or ''}".lower()
    if _EXAM_EXCLUDE_RE.search(both):
        return None
    if len(text or "") < 300:
        return None
    flat = _flat(text)
    low = flat.lower()
    if not ("pearson btec" in low or "btec level 3" in low):
        return None
    head_low = low[:1400]
    if "mark scheme" in head_low or "examiners’ report" in head_low or "examiners' report" in head_low or "examiner report" in head_low:
        return None
    has_window = "window for supervised period" in low or bool(_WINDOW_RE.search(flat))
    has_cover = has_window and ("supervised hours" in low or "paper reference" in low)
    has_marks = "total mark for this paper" in low or "total for task" in low or "total for part" in low
    has_tasks = "activity 1" in low or "part a set task" in low or ("set task" in low and "activity 1" in low)
    if not (has_cover and has_marks and has_tasks):
        return None
    scope_text = f"{both} {low[:3000]}"
    if re.search(r"31770|unit\s*3|unit3|unit-3|planning and management", scope_text):
        unit = "unit3"
    elif re.search(r"31771|unit\s*4|unit4|unit-4|software design and development", scope_text):
        unit = "unit4"
    else:
        return None
    meta = extract_paper_meta(text, name, rel_path)
    meta["exam_unit"] = unit
    meta["paper_ref"] = PAPER_REF_BY_UNIT[unit]
    series = meta["series"]
    return {
        "unit_id": "exams",
        "assignment": f"Unit {unit[-1]} past papers",
        "topic": series,
        "doc_type": "Past exam paper",
        "confidence": 0.98,
        "sort_reason": (
            f"Official Unit {unit[-1]} past exam paper ({series}) detected from the Pearson cover, "
            "supervised window and total marks — kept in Exam papers, separate from unit materials."
        ),
        "meta": {"exam": meta},
    }


def reclassify_exam_papers(conn: sqlite3.Connection) -> int:
    """Move existing past-paper PDFs into the dedicated Exam papers section (idempotent)."""
    try:
        rows = conn.execute(
            "SELECT id, name, rel_path, ext, unit_id, meta, text_content FROM files "
            "WHERE lower(ext)='pdf' AND unit_id != 'exams' ORDER BY created_at ASC"
        ).fetchall()
    except sqlite3.Error:
        return 0
    moved = 0
    for row in rows:
        cls = classify_exam_paper(row["name"] or "", row["rel_path"] or "", row["ext"] or "pdf", row["text_content"] or "")
        if not cls:
            continue
        try:
            meta = json.loads(row["meta"] or "{}")
            if not isinstance(meta, dict):
                meta = {}
        except Exception:
            meta = {}
        meta = {**meta, **cls["meta"]}
        conn.execute(
            "UPDATE files SET unit_id=?, assignment=?, topic=?, doc_type=?, confidence=?, sort_reason=?, "
            "sort_status='confirmed', meta=? WHERE id=?",
            (cls["unit_id"], cls["assignment"], cls["topic"], cls["doc_type"], cls["confidence"],
             cls["sort_reason"], json.dumps(meta, ensure_ascii=False), row["id"]),
        )
        conn.execute("UPDATE chunks SET unit_id=? WHERE file_id=?", (cls["unit_id"], row["id"]))
        moved += 1
    return moved


# ---------------------------------------------------------------------------
# Generated paper booklets (structure mirrors the Pearson PDFs)
# ---------------------------------------------------------------------------

def _p(text: str) -> dict[str, Any]:
    return {"kind": "p", "text": text}


def _boldp(text: str) -> dict[str, Any]:
    return {"kind": "boldp", "text": text}


def _italicp(text: str) -> dict[str, Any]:
    return {"kind": "italicp", "text": text}


def _box(blocks: list[dict[str, Any]]) -> dict[str, Any]:
    return {"kind": "box", "blocks": blocks}


def _sub(text: str) -> dict[str, Any]:
    return {"kind": "subheading", "text": text}


def _bullets(items: list[Any]) -> dict[str, Any]:
    out = []
    for item in items:
        if isinstance(item, dict):
            out.append({"text": str(item.get("text") or ""), "depth": int(item.get("depth") or 0)})
        else:
            out.append({"text": str(item), "depth": 0})
    return {"kind": "bullets", "items": out}


def _table(headers: list[str], rows: list[list[str]], note: str = "") -> dict[str, Any]:
    return {"kind": "table", "headers": headers, "rows": rows, "note": note}


def _gbp(value: float | int) -> str:
    v = float(value)
    if abs(v - round(v)) < 1e-9:
        return f"£{int(round(v)):,}"
    return f"£{v:,.2f}"


def _fmt_num(value: float | int) -> str:
    v = float(value)
    if abs(v - round(v)) < 1e-9:
        return str(int(round(v)))
    return f"{v:.2f}".rstrip("0").rstrip(".")


def _paragraphs(text: str, per_para: int = 2) -> list[str]:
    clean = _flat(text)
    if not clean:
        return []
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", clean) if s.strip()]
    return [" ".join(sentences[i:i + per_para]) for i in range(0, len(sentences), per_para)]


def _clean_fact_label(fact: str) -> str:
    return re.sub(r"^[\s*]+", "", fact or "").split(":", 1)[0].strip().lower()


def _info_blocks(key: str, facts: list[str], unit4: dict[str, Any]) -> list[dict[str, Any]]:
    blocks: list[dict[str, Any]] = []
    dropped: set[int] = set()

    def add_table(title: str, headers: list[str], rows: list[list[str]], drop_prefixes: tuple[str, ...] = (), note: str = "") -> None:
        if title:
            blocks.append(_sub(title))
        blocks.append(_table(headers, rows, note))
        for i, f in enumerate(facts):
            if any(_clean_fact_label(f).startswith(p) for p in drop_prefixes):
                dropped.add(i)

    if key == "solar-quotation" and unit4.get("bands"):
        blocks.append(_sub("Roof area bands"))
        blocks.append(_table(
            ["Roof area", "Panels", "Max power", "Installation", "Total"],
            [[str(b.get("label") or ""), str(b.get("panels") or ""), f"{_fmt_num(b.get('power') or 0)} kW",
              _gbp(b.get("install") or 0), _gbp(b.get("total") or 0)] for b in unit4.get("bands") or []],
        ))
    elif key == "currency-exchange":
        add_table("Exchange Rates", ["Currency", "Exchange rate (1 GBP =)"], [
            ["American Dollars (USD)", "1.40 USD"], ["Euros (EUR)", "1.14 EUR"],
            ["Brazilian Real (BRL)", "4.77 BRL"], ["Japanese Yen (JPY)", "151.05 JPY"],
            ["Turkish Lira (TRY)", "5.68 TRY"],
        ], ("exchange rates",))
        add_table("Transaction Fees", ["Amount", "Fee"], [
            ["Up to 300 GBP", "3.5%"], ["Over 300 GBP", "3%"], ["Over 750 GBP", "2.5%"],
            ["Over 1000 GBP", "2%"], ["Over 2000 GBP", "1.5%"],
        ], ("transaction fee",))
    elif key == "mobile-phone-price":
        add_table("Prices for each smartphone type", ["Smartphone type", "Cost per smartphone"], [
            ["Basic", "£250"], ["Standard", "£450"], ["Superior", "£950"],
        ], ("phone prices",))
        add_table("Cost of set-up options", ["Set-up option", "Cost per smartphone"], [
            ["Option A (up to 5 apps)", "£30"], ["Option B (up to 10 apps)", "£50"],
        ], ("set-up options",))
    elif key == "parcel-calculator":
        add_table("Standard sizes and costs of parcels", ["Size (nearest whole centimetre)", "Maximum weight", "Price"], [
            ["Small – less than 95 cm", "2 kg", "£5.00"],
            ["Medium – 95 to 150 cm", "15 kg", "£20.00"],
            ["Large – 151 to 450 cm", "30 kg", "£30.00"],
        ], ("size bands",), note="If the size and weight of the parcel result in a different price, the highest price should be applied.")
    elif key == "lawn-work":
        add_table("Lawn care product costs", ["Quality", "Cost per square metre (excluding VAT)"], [
            ["Luxury", "£1.15"], ["Standard", "£0.80"], ["Economy", "£0.45"],
        ], ("lawn care products",), note="The same lawn care product must be used for the whole lawn.")
    elif key == "supercar-hire":
        add_table("Cars and three-lap price", ["Car", "Price (including three laps)"], [
            ["Lamborghini Gallardo", "£59"], ["Lamborghini Huracan", "£59"], ["Ferrari F40", "£49"],
            ["Porsche Boxster", "£39"], ["Audi A5", "£39"], ["BMW i8", "£39"], ["Lotus Elise", "£30"],
        ], ("cars & 3-lap price",))
    elif key == "race-times":
        add_table("Athletics records", ["Record", "Men's", "Women's"], [
            ["World record", "9.58 seconds", "10.49 seconds"],
            ["European record", "9.86 seconds", "10.73 seconds"],
            ["British record", "9.87 seconds", "10.99 seconds"],
        ], ("men's records", "women's records"))
    elif key == "pizza-calculator":
        add_table("Standard sizes and costs of pizzas", ["Pizza size", "Price"], [
            ["Small", "£3.25"], ["Medium", "£5.50"], ["Large", "£7.15"],
        ], ("pizza sizes",))
    elif key == "student-test-results":
        add_table("Grade boundaries", ["Grade", "Score range"], [
            ["Fail", "Less than 40"], ["Pass", "40 to 50"], ["Merit", "51 to 69"], ["Distinction", "70 and over"],
        ], ("grade boundaries",))
    elif key == "password-rating":
        add_table("Password security ratings", ["Rating", "Score range"], [
            ["Very low", "20 or less"], ["Low", "21 to 40"], ["Medium", "41 to 70"],
            ["High", "71 to 80"], ["Very high", "81 and above"],
        ], ("ratings",))

    rest = [f for i, f in enumerate(facts) if i not in dropped]
    if rest:
        blocks.append(_bullets(rest))
    return blocks


U4_LEARNER_INSTRUCTIONS = [
    "Read the set task information carefully.",
    "This contains all the information you need to complete each activity within the set task.",
    "Plan your time carefully to allow for the preparation and completion of all the activities.",
    "Your centre will advise you of the timing for the supervised period. It is likely that you will be given more than one timetabled session to complete these tasks.",
    "Internet access is not allowed.",
    "You will complete this set task under supervision and your work will be kept securely at all times.",
    "You must work independently throughout the supervised assessment period and should not share your work with other learners.",
    "You may use a calculator and will have access to a computer. All activities should be completed using a computer.",
    "Your teacher/tutor and/or invigilator may clarify the wording that appears in this task but cannot provide any guidance in completion of the task.",
    "The task must be completed using a C family language or Python 3.4 or later version.",
    "You will have access to the offline help files contained within your chosen development environment.",
]

U4_SAVE_SUFFIX = "_[Registration number]_[surname]_[first letter of first name]"


def _u4_activities() -> list[dict[str, Any]]:
    return [
        {
            "number": 1,
            "title": "",
            "marks": 10,
            "advised": "1 hour and 10 minutes",
            "blocks": [
                _p("Produce a flowchart, using British Computing Society symbols, to plan the logic and processes for the program."),
            ],
            "save": [{"text": "Save your flowchart as a PDF in your folder for submission as",
                      "files": [f"activity1flowchart{U4_SAVE_SUFFIX}"]}],
        },
        {
            "number": 2,
            "title": "",
            "marks": 10,
            "advised": "1 hour and 10 minutes",
            "blocks": [
                _p("Produce pseudocode that a software developer could use to create the program."),
            ],
            "save": [{"text": "Save your pseudocode as a PDF in your folder for submission as",
                      "files": [f"activity2pseudocode{U4_SAVE_SUFFIX}"]}],
        },
        {
            "number": 3,
            "title": "",
            "marks": 6,
            "advised": "35 minutes",
            "blocks": [
                _p("Use the document **testplan.rtf** to plan the testing of your complete program."),
                _p("You should complete these columns:"),
                _bullets(["Test number", "Purpose of test", "Test data", "Expected result."]),
                _p("You will need to save this file so that you can complete the testing in Activity 4."),
            ],
            "save": [{"text": "Save your test plan as a PDF in your folder for submission as",
                      "files": [f"activity3testplan{U4_SAVE_SUFFIX}"]}],
        },
        {
            "number": 4,
            "title": "",
            "marks": 30,
            "advised": "2 hours and 20 minutes",
            "blocks": [
                _p("Use your flowchart, pseudocode and test plan to help write and test your program. You should:"),
                _bullets([
                    "write a program that meets the scenario requirements",
                    "use a C family language or Python 3.4 or later version",
                    "test your solution throughout the development process to ensure that it functions as expected",
                    "record the outcomes of your testing and any actions taken in your test plan document.",
                ]),
                _p("Your evidence should include:"),
                _bullets([
                    "a copy of your code containing annotations/comments",
                    "a copy of your fully completed test plan document.",
                ]),
            ],
            "save": [
                {"text": "Save your code as a PDF and as a .txt file in your folder for submission as",
                 "files": [f"activity4code{U4_SAVE_SUFFIX}"]},
                {"text": "Save your testing document as a PDF in your folder for submission as",
                 "files": [f"activity4testing{U4_SAVE_SUFFIX}"]},
            ],
        },
        {
            "number": 5,
            "title": "",
            "marks": 12,
            "advised": "45 minutes",
            "blocks": [
                _p("Evaluate your program solution."),
                _p("You should cover:"),
                _bullets([
                    "how well your solution meets the requirements of the scenario",
                    "the quality and performance of your program",
                    "the choices you made about coding conventions",
                    "the changes you made during the development process.",
                ]),
            ],
            "save": [{"text": "Save your evaluation as a PDF in your folder for submission as",
                      "files": [f"activity5evaluation{U4_SAVE_SUFFIX}"]}],
        },
    ]


def _u4_outcomes(activities: list[dict[str, Any]]) -> dict[str, Any]:
    items: list[dict[str, str]] = []
    for act in activities:
        for save in act.get("save") or []:
            for filename in save.get("files") or []:
                items.append({"label": f"Activity {act['number']}", "text": filename})
    return {
        "intro": [
            _p("You must create a folder to submit your work. Your folder should be named according to this naming convention:"),
            _p("[CentreNumber]_[Registration number]_[surname]_[first letter of first name]"),
            _p("Example: Joshua Smith with registration number F180542 at centre 12345 would have a folder titled"),
            _p("12345_F180542_Smith_J"),
            _p("You will need to submit 6 PDF documents and 1 .txt document, within your folder, using the file names listed."),
        ],
        "items": items,
        "outro": [
            _p("An authentication sheet must be completed by each learner and submitted with the final outcomes."),
            _p("The work should be submitted by the end of the supervised assessment period."),
        ],
    }


def _cover_instructions(total_marks: int, hours: str = "6 hours") -> list[str]:
    return [
        "This booklet contains material for the completion of the set task under supervised conditions.",
        "This booklet is specific to each series and this material must only be issued to learners who have been entered to undertake the task in the relevant series.",
        f"This booklet should be kept securely until the start of the {hours} supervised assessment period and between sessions.",
        "This set task should be undertaken during the assessment period of 1 week timetabled by Pearson.",
        "This booklet should not be returned to Pearson.",
        "Answer **all** activities.",
    ]


def build_unit4_paper(bundle: dict[str, Any]) -> dict[str, Any]:
    u4 = bundle.get("unit4") or {}
    key = str(bundle.get("template") or u4.get("template") or "")
    meta = PAPER_SOURCE_META.get(key, {})
    pmeta = u4.get("paper_meta") if isinstance(u4.get("paper_meta"), dict) else {}
    series = str(meta.get("series") or pmeta.get("series") or bundle.get("series") or "Practice paper")
    window = str(meta.get("window") or pmeta.get("window") or "Practice window — one week timetabled by your centre")
    code = str(meta.get("code") or pmeta.get("paper_code") or "31771H")
    ref = str(pmeta.get("paper_ref") or "31771H")
    context = str(u4.get("context") or "").strip()
    brief: list[dict[str, Any]] = [
        _p("You are asked to use your software design, development, testing and evaluation skills to produce a program that meets the client’s requirements."),
    ]
    for para in _paragraphs(context, per_para=2):
        brief.append(_p(para))
    brief.append(_p("You must design, implement and test your program. You must also justify and evaluate your decisions."))
    brief.append(_p("When you are designing and developing the solution make sure that:"))
    brief.append(_bullets([
        "standard programming conventions have been followed",
        "the program is efficient and robust",
        "a suitable data structure is used",
        "the outputs are meaningful",
        "the program is easy to use",
        "you have tested the solution using normal, abnormal and extreme data",
        "there is an output displaying the required results.",
    ]))
    facts = [str(f) for f in (u4.get("key_facts") or []) if str(f).strip()]
    information = [_p("You are provided with this information to use when designing and developing your program:")]
    information += _info_blocks(key, facts, u4)
    activities = _u4_activities()
    return {
        "unit": "unit4",
        "paper_ref": ref,
        "qualification": "Pearson BTEC Level 3 Nationals Extended Diploma",
        "subject": "Computing",
        "title": "UNIT 4: Software Design and Development Project",
        "part": "Part S",
        "series": series,
        "window": window,
        "hours": "6 hours",
        "required": ["Testplan.rtf"],
        "paper_code": code,
        "total_marks": 68,
        "instructions": _cover_instructions(68, "6-hour"),
        "information_line": "The total mark for this paper is 68.",
        "learner_instructions": U4_LEARNER_INSTRUCTIONS,
        "set_task_intro": [
            _boldp("You must complete ALL activities within the set task."),
            _boldp("Produce your documents using a computer."),
            _boldp("Save your documents in your folder ready for submission using the formats and naming conventions indicated."),
        ],
        "outcomes": _u4_outcomes(activities),
        "brief": brief,
        "information": information,
        "activities": activities,
        "total_label": "TOTAL FOR TASK = 68 MARKS",
        "variant_note": f"Generated practice variant based on {series}" if key not in ("", "solar-quotation") else "Generated practice variant",
        "copyright_year": (re.search(r"(20\d{2})", series or "") or [None, "2026"])[1],
    }


U3_PART_A_LEARNER_INSTRUCTIONS = [
    "Read the set task information carefully.",
    "You must plan your time accordingly and be prepared to submit all the required evidence by the date specified.",
    "You will complete this set task under supervision and your work will be kept securely at all times.",
    "You may use a calculator and will have access to a computer. All activities must be completed using a computer.",
    "There will be no access to the internet.",
    "You must work independently throughout the supervised assessment period and should not share your work with other learners.",
]
U3_PART_B_LEARNER_INSTRUCTIONS = [
    "Read the set task information carefully.",
    "You must plan your time accordingly and be prepared to submit all the required evidence by the date specified.",
    "You will need to refer to your work from Part A to complete the set task in Part B.",
    "You will complete this set task under supervision and your work will be kept securely at all times.",
    "You may use a calculator and will have access to a computer. All activities must be completed using a computer.",
    "There will be no access to the internet.",
    "You must work independently throughout the supervised assessment period and should not share your work with other learners.",
]
U3_SAVE_SUFFIX = "_[Registration number #]_[surname]_[first letter of first name]"


def _u3_part_a_activities() -> list[dict[str, Any]]:
    return [
        {
            "number": 1,
            "title": "",
            "marks": 22,
            "advised": "1 hour and 30 minutes",
            "blocks": [
                _p("Produce a Project Initiation Document for your project using the template **Project_Initiation_Document.rtf**."),
                _p("The ‘Business case’ section has already been populated."),
                _italicp("Add further lines to the Project Initiation Document sections if required."),
            ],
            "save": [{"text": "Save your PID as a PDF in your folder for submission as:",
                      "files": [f"activity1PID{U3_SAVE_SUFFIX}"]}],
        },
        {
            "number": 2,
            "title": "",
            "marks": 14,
            "advised": "1 hour",
            "blocks": [
                _p("Project planning documentation is needed to go with your PID. You need to produce a Gantt chart, resource list and cost plan for the computing project."),
                _p("Produce the following project planning documentation based on the information provided in the set task brief:"),
                _bullets(["(a) a Gantt chart", "(b) a resource list", "(c) a cost plan."]),
            ],
            "save": [
                {"text": "Gantt chart as", "files": [f"activity2gantt{U3_SAVE_SUFFIX}"]},
                {"text": "Resource list as", "files": [f"activity2resource{U3_SAVE_SUFFIX}"]},
                {"text": "Cost plan as", "files": [f"activity2cost{U3_SAVE_SUFFIX}"]},
            ],
        },
    ]


def _u3_part_b_activities() -> list[dict[str, Any]]:
    return [
        {
            "number": 3,
            "title": "",
            "marks": 8,
            "advised": "45 minutes",
            "blocks": [
                _p("Produce the Project Checkpoint Report for your project, using the given template **Project_Checkpoint_Report.rtf**."),
                _p("It must include information from the start of the project to completion including:"),
                _bullets(["a summary of the work completed by the project team", "an issues log", "a summary of lessons learned."]),
                _italicp("You should refer to your completed project documentation produced in your **Part A** task to help you complete this task."),
                _italicp("You may need to adjust the outcomes of your planning documentation based on the new information provided."),
                _italicp("Add further lines to the Project Checkpoint Report sections if required."),
            ],
            "save": [{"text": "Save your Project Checkpoint Report as a PDF in your folder for submission as",
                      "files": [f"activity3checkpoint{U3_SAVE_SUFFIX}"]}],
        },
        {
            "number": 4,
            "title": "Reviewing the project",
            "marks": 22,
            "advised": "1 hour and 15 minutes",
            "blocks": [
                _p("The project has now been signed off. You must now feedback to the sponsor on the success of the project."),
                _p("Using your company’s email system, your feedback should take the form of a written account of:"),
                _bullets([
                    "final cost of the project with justification of any over/underspend",
                    "how the project has performed against the success criteria",
                    "an evaluation of how successful the project management has been throughout the stages of the project lifecycle",
                    "a summary of the lessons learned, with an explanation of the key lessons that it would be helpful to transfer to future projects, including successes as well as project issues.",
                ]),
                _p("Produce your email to send to the sponsor using the email template **Email.rtf**. Extend the box space to fit your answer."),
            ],
            "save": [{"text": "Save your email as a PDF in your folder for submission as",
                      "files": [f"activity4email{U3_SAVE_SUFFIX}"]}],
        },
    ]


def _u3_outcomes(activities: list[dict[str, Any]], part: str) -> dict[str, Any]:
    letter = "A" if part == "Part A" else "B"
    items: list[dict[str, str]] = []
    for act in activities:
        for save in act.get("save") or []:
            for filename in save.get("files") or []:
                items.append({"label": f"Activity {act['number']}", "text": filename})
    return {
        "intro": [
            _p("You must create a folder to submit your work. Your folder should be named according to this naming convention:"),
            _p(f"[Centre #]_[Registration number #]_[surname]_[first letter of first name]_U3{letter}"),
            _p("Example: Joshua Smith with registration number F180542 at centre 12345 would have a folder titled"),
            _p(f"12345_F180542_Smith_J_U3{letter}"),
            _p(f"You will need to submit {len(items)} PDF document{'s' if len(items) != 1 else ''}, within your folder, using the file names listed."),
        ],
        "items": items,
        "outro": [
            _p("An authentication sheet must be completed by each learner and submitted with the final outcomes."),
            _p("The work should be submitted by the end of the supervised assessment period."),
        ],
    }


def _clean_issue_fact(fact: str) -> str:
    text = re.sub(r"^\*\*[^*]+:\*\*\s*", "", (fact or "").strip())
    text = re.sub(r"^(?:issue in part b|also in part b)\s*:\s*", "", text, flags=re.I).strip()
    if not text:
        return ""
    text = text[0].upper() + text[1:]
    if not text.endswith("."):
        text += "."
    return text


def build_unit3_paper(bundle: dict[str, Any]) -> dict[str, Any]:
    u3 = bundle.get("unit3") or {}
    context = str(u3.get("context") or "").strip()
    facts = [str(f) for f in (u3.get("key_facts") or []) if str(f).strip()]
    part_b_facts = [f for f in facts if "issue in part b" in f.lower() or "also in part b" in f.lower()]
    part_a_facts = [f for f in facts if f not in part_b_facts]
    if not part_a_facts:
        part_a_facts = facts

    brief_a: list[dict[str, Any]] = [
        _p("You are asked to use your project planning and management understanding and skills within a given computing project scenario."),
        _box([
            *[_p(para) for para in _paragraphs(context, per_para=2)],
            _p("In **Part A** you are required to complete project documentation to initiate and launch the project."),
            _p("In **Part B** you will monitor and control the project’s progress to its completion and closure."),
        ]),
        _boldp("You are advised to spend 30 minutes reading the information, task instructions and the activities you are to complete."),
        _boldp("You may make notes and/or highlight information to use in the completion of your project documents."),
    ]

    brief_b: list[dict[str, Any]] = [
        _p("You are asked to use your project management and evaluation understanding and skills within a given computing project scenario. The project is underway and you are monitoring and controlling its progress to its completion and closure."),
        _p("You need to review the project’s progress and lessons learned. It is time for you to provide a Project Checkpoint report for the sponsor and the relevant people from the project team. You will need to write a review of the project delivery and describe any issues that have occurred."),
    ]

    info_a: list[dict[str, Any]] = [
        _p("The following information has been provided to help you plan and manage the project:"),
        _bullets(part_a_facts),
    ]
    cleaned_issues = [_clean_issue_fact(f) for f in part_b_facts]
    cleaned_issues = [x for x in cleaned_issues if x]
    info_b: list[dict[str, Any]] = (
        [_p(x) for x in cleaned_issues]
        if cleaned_issues
        else [_p("Refer to the project documentation produced in Part A and the issues described in the set task brief.")]
    )

    acts_a = _u3_part_a_activities()
    acts_b = _u3_part_b_activities()
    window = "Practice window — one week timetabled by your centre"
    part_a = {
        "part": "Part A",
        "paper_ref": "31770H",
        "paper_code": "31770H",
        "qualification": "Pearson BTEC Level 3 Nationals Diploma, Extended Diploma",
        "subject": "Computing",
        "title": "UNIT 3: Planning and Management of Computing Projects",
        "window": window,
        "hours": "3 hours",
        "required": ["Project_Initiation_Document.rtf"],
        "total_marks": 36,
        "instructions": [
            "**Part A** will need to have been completed in preparation for **Part B**.",
            "**Part A** and **Part B** tasks will be submitted together for each learner on completion of **Part B**.",
            "**Part A** contains material for the completion of the set task under supervised conditions.",
            "**Part A** should be undertaken in 3 hours during the assessment period of one week timetabled by Pearson.",
            "**Part A** is specific to each series and this material must only be issued to learners who have been entered to undertake the task on a date set by Pearson in the relevant series.",
            "**Part A** must be kept securely until the start of the 3-hour supervised assessment period.",
            "**Part B** materials for the set task will be issued prior to the start of the supervised assessment period according to the guidance in the specification.",
            "This booklet should not be returned to Pearson.",
            "Answer **all** activities.",
        ],
        "information_line": "The total mark for this paper is 36.",
        "learner_instructions": U3_PART_A_LEARNER_INSTRUCTIONS,
        "set_task_intro": [
            _boldp("You must complete ALL activities within the set task."),
            _boldp("You are reminded that you need to produce your documents using a computer and software of your choice."),
            _boldp("Your documents must be saved in your folder ready for submission using the formats and naming conventions indicated."),
            _p("You need to complete your company’s Project Initiation Document (PID) for the computing project."),
        ],
        "outcomes": _u3_outcomes(acts_a, "Part A"),
        "brief": brief_a,
        "information": info_a,
        "activities": acts_a,
        "total_label": "TOTAL FOR PART A = 36 MARKS",
        "copyright_year": "2026",
    }
    part_b = {
        "part": "Part B",
        "paper_ref": "31770H",
        "paper_code": "31770H",
        "qualification": "Pearson BTEC Level 3 Nationals Diploma, Extended Diploma",
        "subject": "Computing",
        "title": "UNIT 3: Planning and Management of Computing Projects",
        "window": "Practice window — one week timetabled by your centre",
        "hours": "2 hours",
        "required": ["Project_Checkpoint_Report.rtf", "Email.rtf"],
        "total_marks": 30,
        "instructions": [
            "**Part A** should be completed before attempting **Part B**.",
            "There are 36 marks for **Part A** and 30 marks for **Part B**, giving a total mark for both parts of 66.",
            "**Part A** and **Part B** tasks will be submitted together for each learner on completion of **Part B**.",
            "**Part B** contains material for the completion of the set task under supervised conditions.",
            "**Part B** should be undertaken in 2 hours during the assessment period of 3 days timetabled by Pearson.",
            "**Part B** is specific to each series and this material must only be issued to learners who have been entered to undertake the task on a date set by Pearson in the relevant series.",
            "**Part B** should be kept securely until the start of the 2-hour supervised assessment period.",
            "This booklet should not be returned to Pearson.",
            "Answer **all** activities.",
        ],
        "information_line": "The total mark for this paper is 30.",
        "learner_instructions": U3_PART_B_LEARNER_INSTRUCTIONS,
        "set_task_intro": [
            _boldp("You must complete ALL activities within the Set Task."),
            _boldp("Produce your documents using a computer."),
            _boldp("Save your documents in your folder ready for submission using the formats and naming conventions indicated."),
        ],
        "outcomes": _u3_outcomes(acts_b, "Part B"),
        "brief": brief_b,
        "information": info_b,
        "activities": acts_b,
        "total_label": "TOTAL FOR PART B = 30 MARKS",
        "copyright_year": "2026",
    }
    return {
        "unit": "unit3",
        "paper_ref": "31770H",
        "qualification": "Pearson BTEC Level 3 Nationals Diploma, Extended Diploma",
        "subject": "Computing",
        "title": "UNIT 3: Planning and Management of Computing Projects",
        "series": "Practice paper",
        "parts": [part_a, part_b],
    }


PAPER_VERSION = 2


def attach_paper_documents(bundle: dict[str, Any]) -> dict[str, Any]:
    """Ensure a generated exam bundle carries its current paper booklets (idempotent)."""
    if not isinstance(bundle, dict):
        return bundle
    stale = bundle.get("paper_version") != PAPER_VERSION
    if stale or not bundle.get("paper4"):
        bundle["paper4"] = build_unit4_paper(bundle)
    if stale or not bundle.get("paper3"):
        bundle["paper3"] = build_unit3_paper(bundle)
    bundle["paper_version"] = PAPER_VERSION
    return bundle
