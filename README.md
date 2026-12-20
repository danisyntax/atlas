<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/atlas-wordmark-white.png">
    <img src="docs/brand/atlas-wordmark-dark.png" alt="Atlas" width="320">
  </picture>
</h1>

A clean, Apple-inspired, single-user learning hub for **Pearson BTEC Level 3 National in Computing**:

- **Unit 4 — Software Design and Development Project (31771H)** · 68 marks
- **Unit 3 — Planning and Management of Computing Projects (31770H)** · 66 marks

Atlas is a “modded NotebookLM” built for one job: turn your notes, mocks, examiner reports and old lessons into a focused 17-day revision system — without walls of reading.

> **Current state:** running locally on this Mac at **http://127.0.0.1:8000** while the server is up. Everything is stored in `atlas/data/`; nothing is sent to a third party except when you switch on AI/web features.

> **Agent handoff (`[Deepseek]`):** If you are an AI agent picking up work here, read **[`../HANDOFF.md`](../HANDOFF.md)** first. It holds the current verified state, what has been done, run/test instructions, open items and the change log (tagged `[Deepseek]`). After every change, update the handoff, tag your entry with your own agent name, and refer to `HANDOFF.md` in your reply.

---

## Quick start

```bash
cd /path/to/atlas   # from your local clone

# 1. Optional — add your OpenCode API key
#    Either on the Atlas website: Settings → AI & mode → paste key → Save
#    Or copy .env.example to .env, set OPENCODE_API_KEY=oc_sk_..., restart.

# 2. Start
./scripts/start.sh
```

Open **http://127.0.0.1:8000**.

`scripts/start.sh` installs missing dependencies, builds the frontend if needed, and starts the backend serving the built UI. For live development use `./scripts/dev.sh` (Vite on `:5173`, API on `:8000`).

### Offline / Online mode, model & effort

Atlas has two explicit modes, switched from the **top-bar pill** or **Settings → AI & mode**:

- **Offline** — no AI calls and no web requests at all. Tutor becomes a local source summariser, library sorting uses smart rules, and every lab, PDF viewer, review card and generator still works.
- **Online** — uses your OpenCode API key for AI Tutor answers, AI file sorting, script analysis and full AI feedback, plus optional web fallback. With no key saved, Online still works as a local summariser with web fallback.

Everything is editable on the website — **Settings → AI & mode**:

- Paste / replace / remove your **OpenCode API key** (password field; stored only in local SQLite, masked as `oc_••••5678` in every API response, never returned to the browser).
- Pick the **model**. The default is **DeepSeek V4.1 Flash 1214** (`deepseek-v4.1-flash`), with presets for `deepseek-v4.1-flash-fast` and `glm-5.3`, plus a custom model ID field.
- Pick the **reasoning effort**: **Default** (omitted), **Low**, **High** or **Max** — sent as `reasoning_effort` on the Chat Completions request (`low` / `high` / `max` are the levels DeepSeek V4.1 Flash 1214 accepts).
- **OpenCode plan / endpoint:** choose **Go subscription** (default, `https://opencode.ai/inference/go/openai/v1`), **API balance** (`https://opencode.ai/inference/openai/v1`, pay-as-you-go credits) or **Custom**. The same key format works on both OpenCode endpoints but they bill differently.
- **Test connection** saves the fields on screen, sends a tiny `OK` prompt with the selected model and effort, and reports the reply or exact error. If OpenCode rejects the request with a billing/entitlement mismatch (`402` “billed from your balance, not your Go subscription”, `403` “OpenCode Go subscription required”, etc.), Atlas automatically retries the other official endpoint, persists the one that worked, and tells you it switched. Normal chat calls use the same auto-fallback.
- Requests to `opencode.ai` send the stable `x-opencode-session: atlas-study-hub` header and an `AtlasStudyHub/1.0` User-Agent, as OpenCode Go asks non-TUI clients to do.

`.env` still works as a fallback (`OPENCODE_API_KEY`, `OPENCODE_MODEL`, `OPENCODE_BASE_URL`; default `OPENCODE_BASE_URL` is now the Go endpoint, with optional `OPENCODE_GO_BASE_URL` / `OPENCODE_API_BASE_URL`); a key saved in Settings overrides it. DeepSeek V4.1 Flash 1214 accepts text + image input and supports `reasoning_effort`; Atlas also echoes stored `reasoning_content` on earlier assistant turns because OpenCode's gateway requires it for multi-turn chat.

- **Without a key**, Atlas still works fully offline: deterministic local grading, PDF viewer, generator, review tools, lessons, plan and grades.
- Live AI status appears in the **top-bar pill**, **Tutor**, **Post-exam review → Add mistakes** and **Settings**.

The **sidebar can be minimised** to a 78 px icon rail with the button beside the Atlas breadcrumb; the preference is remembered across reloads. On phones/tablets the sidebar stays a slide-out drawer.

---

## What is inside

| Page | What it does |
|---|---|
| **Dashboard** | Next exam session with live countdown, today’s ≤60 minute plan, streak, module progress, a **Study log** (flashcards rated today, lessons completed, checks saved, traps mastered + the latest logged actions, marked “Saved locally”), Unit 3/4 grade cards, continue-learning, recent practice and library. Matching plan tasks tick automatically when you finish the lesson, rate enough flashcards, answer enough traps or pass a check. |
| **Library** | Upload files, folders and ZIP archives; recursive extraction; parsed previews; AI/smart suggestions into **Unit → Assignment → Topic**, which you confirm or edit. Folder view groups everything by unit and assignment. **PDFs open in a built-in PDF.js viewer** (page navigation, zoom, fit-width, rotate, keyboard arrows, download) with an **Extracted text** tab. |
| **Learn** | 13 short modules (55 bite-size cards) and 17 examiner-report insights, built from the June 2026 Unit 4 examiner report and Pearson Unit 3 examiner reports. Flowcharts and test plans are the priority. Each card has a quick check. |
| **Practice** | Starts with a simple **grid of labs** (plus quick-recall tiles), then opens one tool at a time with a compact tab bar and an **All practice** back button. Seven tools: **Flowchart builder**, **Test Plan lab**, **Python lab (mini IDE)**, **Unit 3 workspaces**, **Exam questions** (clean sheets + infinite generated papers), **Examiner traps**, **Flashcards**. Every check returns **1–10** with specific fixes and saves the attempt. |
| **Post-exam review** | Starts with a **visual grid of questions/exams per unit** (PDF thumbnails of your real papers, progress, upload tile), not a stats dashboard. Click a review → detail page with **Mistakes / Your paper / Add mistakes** tabs. Seeded cards are written directly to you (“What you did”) from your real files, and the **Activity 1 flowchart opens in the Flowchart builder as an editable draft** with its mistakes highlighted. |
| **Tutor** | Source-grounded chat across your confirmed library files, built-in lessons and examiner insights. Web fallback when online; strictly units-only when offline. Saves conversations. |
| **Grades** | Units 3 & 4 only. Unit 4 baseline 24/68 with component breakdown and live what-if sliders; Unit 3 Part A/B entry with live projection; boundaries; “where your marks are hiding” links. |
| **Settings** | Light / Dark / System theme, name, daily cap, pause today, editable exam sessions, **AI & mode** (offline/online, API key, model, effort, test connection), storage paths, inbox scanner. |

### The five fixed exam sessions (seeded, editable in Settings)

| Assessment | Date (2027) | Time | Room |
|---|---|---|---|
| Unit 4 · Session 1 | Tue 5 Jan | 13:15–15:15 | P314 |
| Unit 4 · Session 2 | Wed 6 Jan | 09:30–11:30 | P308A |
| Unit 4 · Session 3 | Thu 7 Jan | 09:30–11:30 | P308A |
| Unit 3 · Part A | Tue 12 Jan | 13:15–16:15 | P314 |
| Unit 3 · Part B | Thu 14 Jan | 09:30–11:30 | P308A |

> The timetable screenshot’s “Proposed Sessions” column showed 2026 while the exam windows were 2027; Atlas seeds the sessions as **2027**. If your college changes a date or room, edit it in **Settings → Exam sessions**.

### Daily plan

- Hard-capped at **60 minutes/day** (changeable between 15 and 60 in Settings).
- **Before Unit 4 week:** 60% Unit 4 / 40% Unit 3 (~55 min across five short tasks).
- **During Unit 4 week:** focused Unit 4 recap only.
- **After Unit 4 until Unit 3 Part A/B:** 100% Unit 3.
- Miss a day or pause today? Nothing piles up — the plan is generated fresh per day.
- Tasks tick off and feed your streak; every check, lesson completion and flashcard review also counts.

---

## Clean exam questions & infinite generated scenarios

### Exam questions tab

Practice → **Exam questions** replaces walls of text with a clean exam sheet:

- **Context** in one short paragraph.
- **Key facts in bold** as separate scannable cards (limits, validation rules, formula, edge cases).
- **Band data** in four at-a-glance cards (band, panels, max power, install fee, total, worked example).
- **What the examiner asks** as numbered tasks with mark badges.
- **Mark scheme & examiner notes** collapsed in a `<details>` panel until opened.
- Curated questions cover Unit 4 Activities 1, 3, 4 and 5 and Unit 3 Parts A and B; the side list switches between them without reloading.

The same `ScenarioBrief` component renders the brief inside the Flowchart, Test Plan and Python labs — collapsed behind **Show brief & key facts** so the interactive workspace stays above the fold.

### Generate your own scenarios

**Generate new exam paper** (or **New scenario** inside Flowchart builder, Test Plan lab and Python lab) calls `POST /api/practice/generate`. Each call builds a consistent, fresh scenario with:

- a new company/product, roof-length and roof-width limits (e.g. 4–14 m, 3–6 m),
- four new contiguous-ish area bands with computed achievable examples and a real gap for the “No matching band” path,
- new panel counts, max power outputs, panel price, inverter price and two installation fees,
- pre-computed exact expected totals for every band,
- a paired **Unit 3 project scenario** (client, system, budget, go-live date, users, team absence, second Part B issue, success criteria).

One generated bundle creates **four linked practice artifacts** that share the same numbers:

1. Flowchart scenario — the flowchart grader reads limits, bands, powers and prices from the scenario, not hardcoded solar values.
2. Test-plan scenario — the test-plan grader recomputes band totals, limits and boundaries from the scenario.
3. Python scenario — input/output tests, sample examples and static checks are generated from the same numbers; reference solutions achieve 10/10 across random seeds.
4. Unit 3 scenario — clean exam sheet for PID/Gantt/checkpoint/email practice.

Generated scenarios persist in SQLite (latest 30 per kind, latest 3 shown as chips per lab plus the seeded ones, and latest 6 bundles in Exam questions) so you can revisit them across restarts. `pytest` covers 8–20 random seeds end-to-end for all three auto-graded labs.

## The labs (and how scoring works)

All practice checks are deterministic, run locally, save to SQLite, and return a **score out of 10** plus checks with exact fixes. Nothing is graded on a curve.

### Python lab (mini IDE)

A CodeMirror 6 editor with Python syntax highlighting, line numbers, a console, stdin box and attempt history. Five scenarios build from the skills in your own Unit 4 submission:

1. **Hello, solar customer** — input/print basics.
2. **Validate roof length (5–15 m)** — `while`, `try/except ValueError`, range checks.
3. **Roof area → panels, power & price** — single `if/elif` chain, formatting, the exact totals (£5,060 / £5,840 / £8,520 / £9,300).
4. **Full solar quote** — validation for length & width, one band, itemised quote, append to `quotation.txt`. The checker runs **two separate executions in the same folder** to prove the second quote is appended, not overwritten.
5. **Debug the broken quote** — your real bugs: prompt outside loop, no `ValueError`, separate `if`s causing duplicate quotes.

Checks combine hidden/sample I/O tests (stdout matches, exact quote counts, forbidden output, files created with correct content) with static AST/regex checks (loop, exception handling, `elif`, append mode, informative comments, prompt inside loop). Reference solutions are tested at **10/10**; starters score **1–3/10**.

`Run` executes `solution.py` in an isolated temp folder with a 3-second timeout, minimal environment and no access to your API key. `Check my work` runs the scenario tests. Every attempt saves the code and feedback so you can reload it.

### Progress logging & persistence

Every meaningful action is written straight to SQLite (`PRAGMA synchronous=FULL`, WAL) and is independent of Offline/Online mode:

- **Lessons** — answering a quick check and pressing **Next/Finish** saves immediately with a retry (up to 3 attempts) and a visible **Saving… / Saved / Not saved — retry** indicator. `cards_done` means *cards finished*, so resuming opens the next card (previously it skipped a card on reload). A completed module reopens on its completion screen, and completion never moves backwards.
- **Flashcards** — every rating is stored in `flashcard_reviews` immediately (`today` and `saved` counters persist across reloads), and the deck keeps the next-due state. The header shows `due · new · scheduled` and `rated today · saved`.
- **Daily plan** — ticks are stored in `plan_completions`. They tick **automatically** when you:
  - finish the day’s `/learn/...` module,
  - rate enough flashcards for the recall task (e.g. 6 Unit 4 cards),
  - get a matching **Check my work** at 6+ (8+ for Python / `py-full`), or
  - answer 3 correct traps in the matching unit.
  Manual circle toggles still work, and nothing double-ticks.
- **Study log** — `/api/progress` returns persistent counters (lessons, cards, flashcards today/total, attempts, avg score, traps mastered, plan ticks) and the latest 15 activity entries; the Dashboard renders the same data. Lesson completions, flashcard ratings (showing the card front + rating), trap answers, check attempts, plan ticks, reviews and tutor questions are all logged with date, unit and timestamp.
- **Tests never touch your real data** — pytest runs in a temporary `ATLAS_DATA_DIR`, and no app code clears progress tables on seed/restart. (Lesson progress and plan ticks survive `init_db` re-seeding; covered by `test_progress.py`.)

### Flowchart builder — fullscreen endless sheet

The flowchart now behaves like a Visio-style sheet instead of a boxed canvas:

- **The sheet fills the workspace** below the compact Practice toolbar (about 1140 × 800 px at 1440 × 950) and has no right-hand sidebar. **Fullscreen** uses the browser Fullscreen API (falling back to a fixed overlay) for a true 100 vw × 100 vh sheet; **Esc** exits.
- **Endless pan & zoom** — drag any empty part of the sheet to pan (or hold Space / middle-mouse); two-finger scroll pans; **Ctrl/⌘ + scroll** zooms at the pointer; the zoom pill has −, %, +, **Fit** and clicking the % resets to 100%. Node coordinates are no longer clamped to a 980 × 660 box.
- **Everything else is a floating overlay** — no layout pushing:
  - top-left: scenario picker (opens scenarios + **New scenario**) and the shape palette; in review mode a compact review pill with **Review** back and reset;
  - top-right: **Brief**, **Checks** (live count), **Result** (saved score), **History**, **Inspect**, primary **Check my work**, and fullscreen;
  - right slide-over panel for Brief / Scenarios / Inspector / Checks / Result / History (glass, closes with X or Esc);
  - bottom-centre **quick edit pill** when a shape or line is selected (edit label inline, Yes/No/Blank for edges, link, inspect, delete);
  - bottom-right zoom controls; bottom-left hint.
- **All existing behaviour kept:** pointer-driven BCS shapes, port-drag or **Link to…** connections, decision exits auto-labelled Yes/No (no third exit), live checks, rubric scoring, attempt history, drafts auto-saved per scenario/review, generated scenarios, and **Review mode** (focus shapes highlighted, selected and centred).
- **Check my work** now also auto-ticks the matching daily-plan task on a 6+ score and dispatches `atlas:progress-updated`.
- **Review mode:** opening the Activity 1 review draft loads the 25-shape rebuild, highlights the 3 shapes for the chosen mistake, centres the camera at 88% (78% on phones) and selects the first; the result panel shows 4/10 with **Back to review**.

### Test Plan lab

Editable table (`Normal / Abnormal / Extreme`, purpose, test data, expected, actual, comments). The checker validates:

- 8+ filled tests and all three data types,
- each band with correct panel count and total (8→£5,060, 12→£5,840, 16→£8,520, 20→£9,300),
- abnormal length below 5 and above 15, width below 3 and above 5 (explicit `length …` / `width …` values only, so prices/areas don’t cause false positives),
- bad data-type test (`abc` etc.),
- boundary/extreme rows,
- specific purposes and expected results rather than “error”/“works”.

### Unit 3 workspaces

Four guided workspaces matching the real mark allocations:

- **Project Initiation Document** (22 marks): business case, SMART objectives, scope in/out, concrete deliverables, constraints with justification, scenario-specific risks with matrix + contingency, stakeholders & communication plan.
- **Gantt, resource & cost plan** (14 marks): 8+ dated tasks, lifecycle ordering with testing before go-live, resource allocated on every task, milestones, labour costs with hours × rate, hardware/software/training/contingency, and arithmetic check that itemised costs add to the TOTAL line.
- **Project Checkpoint Report** (8 marks): progress vs plan, issues log using the Part B issues, action/owner/date/status, quality review, lifecycle review, transferable lessons.
- **Sponsor email** (22 marks): subject/greeting, progress vs objectives, evaluated success criteria with evidence, supported performance judgements, lifecycle links, forward-looking recommendations, professional close.

### Examiner traps & flashcards

- **12 traps** drawn directly from examiner-report warnings (6 Unit 4, 6 Unit 3), one at a time with instant explanations.
- **22 flashcards** (14 Unit 4, 8 Unit 3) with Again / Hard / Good / Easy spaced repetition.

---

## Post-exam review

Sidebar → **Post-exam review** (`/review`) is now a calm, question-first workflow rather than a second dashboard.

### Landing grid → detail page with tabs

- **`/review`** is a grid per unit (Unit 4 · 31771H and Unit 3 · 31770H). Each reviewed question is a visual tile with a **real PDF thumbnail rendered by PDF.js** (fallback icon for non-PDFs), title, `x/y fixed`, marks at stake and a progress line. A dashed tile lets you upload a paper/script for that unit. Below is a thumbnail grid of **Past papers, scripts & examiner reports** grouped as before; every tile opens in the built-in viewer.
- **`/review/:id`** is a focused detail page with three tabs:
  - **Mistakes** — a callout to fix the real flowchart (for the flowchart review), a status filter, and clean collapsible cards.
  - **Your paper** — the PDF (or image/text fallback) opens **inline** in the PDF viewer, with download/new-tab actions.
  - **Add mistakes** — AI analysis card + the manual mistake form (hidden behind a toggle).
- Legacy `/review?review=rev-…` links redirect to the detail route.

### Seeded from your actual Unit 4 exam — in second person

The five flowchart cards are rebuilt from your real Activity 1 PDF and written directly to you (“You wrote…”, “Your diamond reads…”):

1. **Validation messages** — your length diamond reads `Number and 3 <= length <= 15 m?` and the No exit outputs “Enter a number from 3 to 15”; the brief allows **5–15 m**, so 3 m and 4 m roofs pass.
2. **Retry loops & dead ends** — both validation error outputs have no outgoing arrow, so invalid entries are never re-asked; “No matching band” also dead-ends.
3. **Connectors & clarity** — four columns start with ovals (“Enter customer details”, “Calculations for roof”, “Produce quote”) and finish with “RETURN” ovals; ovals are terminators, not connectors.
4. **Validation logic** — “Number and 3 <= length <= 15 m?” mixes data-type and range checks, so `abc` and `20` share the same message.
5. **Presence checks** — name and address go straight to the quote with no empty-input check.

Total marks targeted: **3.0** — exactly the 3 marks lost on Activity 1 (`7/10`, Band 2). The **Full exam (24/68 Near Pass)** review has five more second-person cards quoting your actual pseudocode, test plan, code, testing output and evaluation (41 marks targeted).

### Edit your real wrong flowchart in the editor

`GET /api/review/rev-u4-flowchart/editor` returns a 25-shape, 27-connection rebuild of your submitted flowchart — same mistakes: 3–15 length check and message, dead-end error outputs, mixed number/range diamonds, oval “connectors”, and no presence checks. Open it via **Open in Flowchart builder**, **Edit my flowchart**, or **Fix in flowchart editor** on any card:

- The lab switches into **Review mode**: a banner (“Your submitted Activity 1 flowchart · 7/10 · Band 2 · rebuilt from your PDF”), **Back to review** and **Reset to my submission**.
- Opening from a card highlights its matching shapes (`focus-target`) and scrolls the canvas to them (e.g. the error outputs for “Retry loops & dead ends”).
- Your edits auto-save under `atlas:flow:review:rev-u4-flowchart`; **Reset to my submission** restores the original flawed draft.
- **Check my work** runs the real scenario rubric. The unedited draft scores **4/10** (“dead ends” fails the structure check, length validation is partial, retry loops fail). Fixing the length limit to 5–15 and adding arrows from the error outputs back to the matching inputs takes it to **10/10** (covered by `pytest` and browser-tested to 4/10).
- Mistakes created by AI/manual entry do not have an editor draft and simply link to their chosen practice route.

### Upload your own past exams or marked scripts

**Upload paper or script** accepts PDF, DOCX, PPTX, images, TXT, ZIP and more. The file is copied into Library, confirmed under **Post-exam review**, attached to a new review and shown under **Post-exam review uploads**; duplicates are reused via SHA-256. Uploading from a unit opens that upload as a new review; removing an uploaded review keeps the file in Library. Existing Library files can be linked via `POST /api/review/link`.

### AI analysis + manual review

- **Add mistakes → Read my paper with AI**: with Online mode and a key, Atlas sends the uploaded text + notes to DeepSeek V4.1 Flash 1214 at your chosen effort and asks for up to 6 strict-JSON mistake cards **written in the second person**, quoting evidence. Routes/lesson IDs are sanitised server-side; failures fall back gracefully.
- **Offline mode** shows a clear note and an **AI settings** button; **Online without a key** explains how to add one. Manual mistake cards and all seeded content work fully either way.
- Each card shows **What you did → Why it cost marks → How to fix it** (collapsible cards; all start collapsed so the list is scannable). For the flowchart review, every card has **Fix in flowchart editor** plus a related practice route and **Relearn module**; other reviews show their practice route. Status buttons switch **Not fixed → Practising → Fixed**, updating `x of y fixed`, marks recovered, and the study streak. Uploaded reviews have **Remove review**.
- **Manual mistake form**: what you did, topic, marks lost, severity, linked practice, exact evidence, why marks were lost and how to fix it.

### Uploaded Unit 3 pack

Your uploaded `OneDrive_4_12-19-2026.zip` pack (Unit 3 Revision Guide, Main Student book, Pearson sample marked learner work) is kept in Library, indexed for Tutor and search, and was not touched by tests/cleanup.

---

## Library & file ingestion

### Supported inputs

- **ZIP archives** (including nested ZIPs, max depth 4), **whole folders**, and individual files via the Upload modal.
- Or drop files/folders into the **bulk inbox**: `atlas/data/materials/` (its `inbox/` subfolder is scanned too), then press **Scan inbox**.
- Limits: **5 GB total uploaded material**, **1 GB per upload request**; extracted storage guard, 4,000 entries per ZIP, 300 MB per ZIP entry.
- Safety: path traversal (`../`), absolute paths and `__MACOSX` / `.DS_Store` / `._*` junk are skipped; encrypted entries are skipped and reported. Original uploads are copied into the managed library — source files in your folders are never moved or modified.
- Duplicate content (SHA-256) is skipped and counted.

### Readable formats

| Format | How it is read |
|---|---|
| PDF | Text extraction per page via `pypdf`. Scanned/image-only PDFs are flagged and stored for download (no OCR bundled). |
| DOCX | Paragraphs + tables via `python-docx`. |
| PPTX | Slide shapes, tables and speaker notes via `python-pptx`. |
| XLSX / XLSM | Sheet values via `openpyxl` (capped for very large workbooks). |
| RTF | Converted to clean text via `striprtf`. |
| TXT / MD / CSV / JSON / code | Decoded UTF-8/UTF-16/CP1252. |
| XML | MS Project XML parsed into a structured task/resource list; other XML stripped to text. |
| MPP | Best-effort readable extract of task/resource strings (Microsoft Project binary format has no simple cross-platform reader). Export as XML for full structure. |
| Images | Stored and previewable; no OCR. |
| ZIP | Archive kept as a downloadable record; contents recursively extracted and indexed. |
| Other binaries | Inventoried, downloadable, no text preview. |

Text is cleaned, truncated to 240k characters, chunked into ~1,300-character passages (up to 160 chunks per file) and indexed in SQLite for search and Tutor retrieval. A top-level archive with no unit signal of its own inherits the dominant unit of the files extracted from it.

### Sorting — AI suggests, you confirm

Every uploaded file gets a suggested **Unit (Unit 3 / Unit 4 / Inbox) → Assignment → Topic → Document type → Confidence → Reason**.

- Heuristics run immediately (filename, folder path and first part of the content).
- If an OpenCode key is configured, **Finalize** asks the model to refine up to 40 pending/inbox files per pack (strict JSON, validated server-side) and falls back silently to heuristics on any error.
- New files sit in **Needs confirmation** until you press **Confirm into Unit …**, **Confirm all**, or edit the fields. Files with no Unit 3/4 signal go to **Inbox** instead of being force-sorted. Other units’ coursework is detected and parked in Inbox.
- **Folder view** groups the library by Unit → Assignment; **Flat** shows a plain list. Source packs are filter chips. Pending and inbox files are never auto-confirmed.

### Seeded materials (already in the library)

On first start, Atlas copies and indexes these from `atlas/seed_assets/` (kept in the repo; your originals are untouched):

- `Marks.pdf` — your Unit 4 breakdown: **24/68, Near Pass** (Flowchart 7/10, Pseudocode 3/10, Test plan 0/6, Program 8/24, Testing 2/6, Evaluation 4/12).
- Your Unit 4 activity files (flowchart, pseudocode, test plan, code, testing evidence, evaluation).
- `31771h-unit-4-pef-20260812.pdf` — Pearson **June 2026 Unit 4 examiner report**.
- `Unit3_Examiner_Report_June2022.pdf` and `Unit3_Examiner_Report_Jan2022.pdf` — Pearson Unit 3 examiner reports.
- `Unit3_Mock_Paper_Jan2023.zip` + `Unit3_Mock_Worked_Pack.zip` — Unit 3 Jan 2023 paper, templates, `ProjectInit.pdf`, `GanttDecExam.mpp`.
- `Unit4_Activity_Submissions.zip` — archived copy of your Unit 4 submissions (duplicates are deduped).

Coursework from other units was intentionally left out.

---

## Grades

Only Units 3 and 4 are modelled.

- **Unit 4** starts at the mark breakdown from `Marks.pdf` (24/68). Component rows have sliders + numeric inputs; changing them previews a what-if total, and **Save marks** persists it. **Load baseline 24** restores the original breakdown.
- **Unit 3** starts unset. Drag or type Part A (/36) and Part B (/30) to see your projected total and grade; **Save Unit 3 marks** persists it.
- Distinction targets use a safety buffer above recent boundaries: **55/68 Unit 4**, **46/66 Unit 3**. Grade badges use the latest June 2026 boundaries (Unit 4: D 55, M 41, P 27, N 13; Unit 3: D 41, M 30, P 20, N 10). Three recent series are shown in the boundary table.
- Unit 3 mark map: Part A = PID 22 + Gantt/resources/cost 14; Part B = Checkpoint report 8 + Sponsor email 22.
- “Where your marks are hiding” orders Unit 4 components by lost marks and links straight to the matching lab or lesson.

The BTEC-wide `.xlsm` grade calculator was inspected but parked, per your instruction to focus only on Units 3 and 4 and drop coursework units.

---

## Tutor

- Retrieval runs first over confirmed library chunks, lesson cards and examiner insights; sources are numbered `[S1]…` and shown as clickable chips.
- If **Web** is on and the machine is online, Atlas searches the web (DuckDuckGo HTML → Bing HTML → Wikipedia API fallback; explicit URLs in your question are fetched directly, with Jina Reader as fallback) and adds `[W1]…` citations.
- If offline, it uses **only** your units and tells you so.
- With an OpenCode key, the model receives the retrieved sources + recent chat and answers concisely with inline citations. If the provider errors, Tutor falls back to a source summary and shows the error badge — it never crashes the chat.
- Without a key, Tutor returns a clearly labelled offline source summary plus web results.
- Responses are tuned for ADHD-friendly revision: short paragraphs, bullets, bold key terms, UK English and £; no audio.

---

## Data, backup & homeserver

Everything lives in **`atlas/data/`**:

```
atlas/data/
  atlas.db          # SQLite: files, chunks, lessons, progress, attempts, grades, settings, chats
  library/          # managed copies of uploaded/extracted files
  materials/        # bulk inbox — drop ZIPs/folders here, then Scan inbox
    inbox/
```

Back up or move Atlas by copying that one folder.

### Docker / homeserver

A Dockerfile and `docker-compose.yml` are included:

```bash
cd atlas
docker compose up -d --build
```

- One container serves UI + API on port `8000`; `./data` is mounted at `/app/data`.
- Secrets come from `.env` via `env_file`.
- To reach it from other devices on your home network without Docker:
  ```bash
  ATLAS_HOST=0.0.0.0 ./scripts/start.sh
  ```
- **There is no login** (by design: single user, nobody else uses it). Do not expose port 8000 directly to the public internet — put it behind Tailscale / your homeserver's authenticated reverse proxy.

---

## Architecture

```
atlas/
  backend/                FastAPI + SQLite (stdlib sqlite3)
    app/
      main.py             API routes, uploads, static SPA serving
      db.py               schema + helpers
      seed.py             first-run seeding (content, sessions, marks, library)
      seed_content.py     lessons, insights, scenarios, tasks, traps, flashcards
      ingestion.py        ZIP/folder parsing, chunking, heuristics, inbox scanner
      graders.py          flowchart, test-plan and Unit 3 deterministic graders (scenario-parameterised)
      generators.py       infinite scenario generator + structured exam briefs (Units 3 & 4)
      review.py           post-exam review payload, papers, AI analysis of scripts, flowchart editor draft
      review_content.py   seeded second-person flowchart + full-exam cards and editable flowchart rebuild
      python_runner.py    sandboxed Python execution + scenario grading
      ai.py               dynamic AI runtime (DB settings/.env), offline/online mode, effort, key masking, OpenCode chat client, AI sorting, local RAG, web fallback
      planner.py          grades, countdowns, daily plan, streak
      config.py           .env loading, paths, limits (default model deepseek-v4.1-flash)
    tests/                pytest suite (graders, generators, review, AI settings/mode/effort, API, AI paths)
  frontend/               React 18 + TypeScript + Vite + Motion + CodeMirror 6 + PDF.js + lucide-react
    src/
      pages/              Dashboard, Library, Learn, Lesson, Practice, ReviewHome, ReviewDetail, Tutor, Grades, Settings
      practice/           FlowchartLab (incl. review mode), TestPlanLab, PythonLab, Unit3Lab, ExamQuestionsLab, TrapsLab, FlashcardsLab
      components/         Layout (collapsible sidebar, mode pill), UploadModal, PdfViewer, PdfThumb, PaperViewer, UploadReviewModal, ScenarioBrief, UI kit, toasts
      styles.css          design tokens + shell + dashboard + sidebar collapse + mode pill
      pages.css           page/lab/review/PDF/exam-question/settings styles + responsive rules
  seed_assets/            bundled seed files
  scripts/start.sh        run production build locally
  scripts/dev.sh          Vite + uvicorn dev mode
  Dockerfile, docker-compose.yml, .env.example
```

- **Design:** Two Apple design skills are installed side by side in `.agents/skills/`: `apple-design` (from **dickwu/apple-design-skill** — HIG review/audit, Liquid Glass discipline, accessibility, contrast, typography, content rules) and `emil-apple-design` (from **emilkowalski/skills** — fluid interfaces, springs, interruptibility, momentum, direct manipulation). They are different skills and both were used. The app follows Apple-inspired design: SF Pro/system stack, translucent glass only on the functional layer (sidebar, topbar, modals), opaque content cards, graphite light & dark themes, system-blue accent, press feedback, reduced-motion and reduced-transparency fallbacks, keyboard command palette, 44px touch targets on small layouts, and WCAG AA contrast-checked tokens (light secondary 6.26:1, tertiary 5.23:1, orange 5.5:1, green 5.81:1; dark secondary 8.4:1, tertiary 5.95:1 on surface).
- **Sidebar & navigation:** the sidebar collapses to a 78 px icon rail via the button beside the breadcrumb (state persists in `localStorage`); top bar shows a live **Offline / Online / Online · no key** pill and a one-click mode switch. On narrow screens the sidebar stays a drawer.
- **Layout scaling:** an automated Playwright audit checked 18 pages (adding Practice home, Review detail, Flowchart review mode) at 1440, 1280, 1024, 768 and 390 px — **90 page/viewport combinations** for document overflow, text spill and off-screen text — **0 issues**. Fixes included dashboard grid track shrinking (`minmax(0, 1fr)`), quick-action cards switching to a 2×2 layout with wrapping labels, clipped inbox paths, wrapped scenario chips, adaptive flowchart label font sizes, wrapping key-fact cards, scrollable detail/practice toolbars, responsive review/exam/PDF layouts, and text-safe grid cards for the new Review home/detail pages.
- **Single-user/no auth:** CORS is limited to localhost; the API key is either in `.env` or saved in the local SQLite settings table from the Settings page (masked in every response, never sent back to the browser). Intended to sit behind a private network/reverse proxy if moved to a homeserver.

### Tests

```bash
cd atlas/backend
.venv/bin/python -m pytest -q
# 43 passed
```

Covers: full-marks reference answers for every grader (flowchart, test plan, all five Python scenarios, all four Unit 3 workspaces), low-score broken/vague/empty inputs, ZIP extraction (nested ZIP, junk/traversal filtering, dedupe, inbox fallback), confirm/edit/preview/delete, grades and clamping, plan toggling/pausing/cap, lessons, traps, flashcards (spacing/lapses), Tutor RAG, AI sorting with mocked provider, Tutor AI success/failure fallback, offline web fallback, generated solar params across 20 seeds, 8 full generator seeds scoring 10/10 on flowchart + test plan + Python, generated bundle persistence/endpoints, seeded post-exam review payload, manual mistake CRUD + marks-recovered tracking, past-paper upload/review creation/duplicate handling, AI analysis with mocked provider (route sanitisation, failure fallback, second-person prompt), **AI settings round-trip (key save/mask/keep/clear, never leaked, model presets + custom, effort validation, offline PATCH toggle, offline chat with zero network calls, offline review analysis, online tutor returns), `reasoning_effort` payload resolution (omitted for Default, sent for Low/High/Max), mocked HTTP connection test for success/401/no-key/offline, **OpenCode billing-endpoint auto-switch tests (Go key on API endpoint → switches & persists Go; balance key on Go endpoint → switches to API; both failing → readable hint and no switch; `x-opencode-session` + User-Agent headers; normal chat call auto-fallback)**, multi-turn `reasoning_content` echo, review flowchart editor endpoint (25 nodes / 27 edges, focus mapping, 404s) and draft grading 4/10 → fixed 10/10, plus `test_progress.py`: partial + complete lesson progress saves immediately, completion returns to plan ticks, progress survives `init_db` re-seed and never moves backwards, flashcard ratings persist with counters and auto-tick the recall task at the exact target, weak checks are logged without ticking while 10/10 checks tick flowchart + Python tasks, traps auto-tick after 3 correct, and `/api/dashboard` + `/api/progress` expose the persistent log**.

Playwright end-to-end checks (temp copy of the real database, zero console errors): dashboard Study log with restored modules and auto-ticked plan; lesson u4-python resumes on Card 3 of 5, Next saves `cards_done: 3` and shows **Saved**, reload resumes on Card 4 (no off-by-one skip), Finish marks it complete and reload shows the completion screen; six flashcard ratings persist across reload with `6 rated today · 6 saved`, chips update live, and the **Recall: 6 Unit 4 flashcards** plan task auto-ticks with a toast; dashboard shows 6 flashcards today, 5/13 modules, 2/5 plan tasks ticked and the rated-card log rows; **server restart** retains all counters, reviews, lesson completion and plan ticks. Flowchart studio checks: full-bleed viewport 1140 × 800 with no `.flow-side`, palette/review pill and action bar do not overlap, add node + inline label edit, background drag pan changes the transform, zoom buttons 100% → 120% → Fit 100%, Checks/Brief/Result/Scenarios overlays, native fullscreen 1440 × 950 and Esc exits, review draft focus (25 nodes, 3 highlighted, selected node inside viewport at 88%), Check my work → result overlay 4/10, phone 390 px no horizontal overflow. Previous checks still pass (settings/AI key/offline tutor, sidebar collapse, review tabs/PDF viewer/upload, etc.).

Layout audit: **90 page/viewport combinations → 0 issues** (Practice home, Review detail, Flowchart studio + review mode included; Flowchart overlay action bars and palette are allowed horizontal-scroll containers). Audit checks document overflow, text spill and off-screen text.

---

## Known limits & notes

- **No OCR** for scanned PDFs or images; they are stored, viewable (images inline, PDFs in PDF.js if they are real PDFs) and downloadable, but scanned text is not extracted for Tutor/AI. Past papers in PDF form benefit from the inbuilt viewer even when they are image-only.
- **PDF viewer** is PDF.js 4.10 loaded locally with its worker bundled by Vite; no external CDN. Supports page navigation/jump, zoom 35–320%, fit-width, rotation, keyboard arrows/+/− and internal scrolling. Library PDFs default to the viewer with an Extracted text tab; PaperViewer modal in Post-exam review and generated/curated exam sheets use the same viewer or structured components.
- **Infinite generator** is deterministic given a seed and creates new data + answers from templates, not arbitrary new domains; all generated flow/testplan/Python scenarios are auto-graded with the fresh numbers, while generated Unit 3 scenarios are exam sheets linked to the Unit 3 workspaces (no automatic free-text grader for generated Unit 3 answers).
- **Offline vs online:** Offline mode blocks all AI and web requests in the backend (`web_search`, Tutor, AI sorting and review analysis all short-circuit). Online mode without a key still performs web search in Tutor (if `ATLAS_WEB_ENABLED=1`) and summarises local sources.
- **AI calls:** the Settings **Test connection** button was verified live with your saved OpenCode Go key on 2026-12-19 — it returned `OK` from **DeepSeek V4.1 Flash 1214** at **High** effort via `https://opencode.ai/inference/go/openai/v1`. Tutor, AI file sorting and review AI analysis were exercised with mocked providers/HTTP clients; a full live end-to-end run of those features (beyond Test connection) is still worth doing. The key is stored unencrypted in the local SQLite settings table (single-user Mac app); use `.env` instead if you prefer it outside the DB.
- **Editable flowchart draft** is a faithful rebuild from the extracted PDF text, not an original file round-trip: 25 shapes/27 connections reproduce all five flagged mistakes. The rubric check reaches 10/10 after fixing the length limit and adding the three loops; the off-page ovals and presence checks are guided by the review cards rather than penalised separately by the 10-point grader.
- **MPP** is a best-effort readable string extract; **Project XML** gets full task/resource parsing. `.pub` and legacy `.doc/.ppt` are inventoried/downloadable but not parsed.
- **Browser uploads** are sent one file at a time within a pack; for very large collections use the `materials/` inbox folder (scanner handles ZIPs and folders, dedupes, preserves originals).
- **AI quality** depends on your OpenCode key/model and credits; all practice grading works without it.
- **Timetable:** seeded from the attached schedule as 2027 dates (the proposed-session column's 2026 was treated as a typo). Adjust in Settings if needed.
- **No audio** anywhere, by choice.
- **Units 3 & 4 only** — other coursework units are deliberately ignored; files from other units that you upload are parked in Inbox.
