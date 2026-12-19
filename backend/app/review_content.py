"""Post-exam review seed content, built from the student's real Unit 4 submissions.

Written in the second person with evidence from the actual files, so every card
tells the student what *they* wrote, why it lost marks and exactly how to fix it.
"""

REVIEW_SEEDS = [
    {
        "id": "rev-u4-flowchart",
        "title": "Unit 4 · Activity 1 — Flowchart",
        "unit_id": "unit4",
        "kind": "seeded",
        "file_name": "activity1flowchart_[Registration number]_Mensah_D.pdf",
        "summary": "You scored 7/10 (Band 2) on Activity 1. Your BCS shapes and four area bands are right, but your length check accepts 3–15 m instead of 5–15, your error outputs are dead ends, and oval “connectors” split the chart into columns. The five fixes below take the same flowchart to 10/10.",
        "mistakes": [
            {
                "topic": "Validation messages", "question": "Your length check says 3–15 m, not 5–15 m",
                "what_happened": "You wrote “Number and 3 <= length <= 15 m?” and sent No to OUTPUT “Enter a number from 3 to 15”. The brief allows roof lengths from 5 to 15 m, so your diamond would accept a 3 m or 4 m roof. You also used 3–15 in your pseudocode and in your Python prompt.",
                "why_lost": "Your validation checks the wrong lower boundary, so invalid roof lengths pass, and the message tells the customer the wrong range. That cost 1 mark on this flowchart.",
                "fix": "Change the diamond to `length ≥ 5 AND length ≤ 15?` and the error to `Enter a number from 5 to 15`. Use the same 5–15 wording in your pseudocode and Python prompt.",
                "marks_lost": 1.0, "severity": "medium", "practice_route": "/practice?tab=flowchart&scenario=solar-quote", "practice_label": "Practise length validation", "lesson_id": "u4-flowchart-logic", "source": "Activity 1 flowchart PDF",
            },
            {
                "topic": "Retry loops & dead ends", "question": "You stopped at the error instead of looping back to re-ask",
                "what_happened": "The No branch from your length diamond goes to OUTPUT “Enter a number from 3 to 15”, and the width error goes to OUTPUT “Enter a number from 3 to 5”. Neither error shape has an arrow leaving it, so a customer who types 20 is stuck. Your “No matching band” output is also a dead end.",
                "why_lost": "Invalid entries are never re-asked, so the flow can't recover from a mistake. The Band 3 descriptor rewards accurate handling of unexpected events; dead ends keep this chart in Band 2.",
                "fix": "Add an arrow from each error OUTPUT back to its matching INPUT (length error → INPUT roof length; width error → INPUT roof width) so the question repeats. Send “No matching band” back to the roof inputs or handle it before the quote.",
                "marks_lost": 1.0, "severity": "high", "practice_route": "/practice?tab=flowchart&scenario=solar-quote", "practice_label": "Build the retry loops", "lesson_id": "u4-flowchart-symbols", "source": "Activity 1 flowchart PDF · June 2026 examiner report",
            },
            {
                "topic": "Connectors & clarity", "question": "You drew ovals as off-page connectors and split the flow into columns",
                "what_happened": "You split the chart into four columns. Columns 2–4 start with ovals labelled “Enter customer details”, “Calculations for roof” and “Produce quote”, and the middle columns end with ovals marked “RETURN”. Ovals mean START/END, not connectors. Your first column also checks “Quote available?” before any input has been validated.",
                "why_lost": "Using terminators as connectors is inaccurate symbol use and breaks the single readable path from START to END. It makes the order hard to follow — a Band 2 rather than Band 3 answer.",
                "fix": "Delete the connector ovals and join the stages directly in one continuous flow: START → inputs → validation loops → area → bands → price → quote outputs → END. If a chart must span pages, use numbered circle connectors and repeat the same letter.",
                "marks_lost": 0.5, "severity": "medium", "practice_route": "/practice?tab=flowchart&scenario=solar-quote", "practice_label": "Rebuild the clean flow", "lesson_id": "u4-flowchart-symbols", "source": "Activity 1 flowchart PDF",
            },
            {
                "topic": "Validation logic", "question": "You asked “is it a number?” and “is it in range?” in one diamond",
                "what_happened": "Your length diamond reads “Number and 3 <= length <= 15 m?” and your width diamond reads “Number and 3 <= width <= 5 m?”. Type checks and range checks are combined, so typing “abc” and typing 20 take the same No exit to the same message — even though 20 is a number, just out of range.",
                "why_lost": "The customer isn't told what is actually wrong, and the data-type check never gets its own exit and re-prompt, so the validation is imprecise.",
                "fix": "Use two diamonds in a row for each field: (1) “Is length a number?” No → OUTPUT “Enter a number” → loop. (2) “length ≥ 5 AND length ≤ 15?” No → OUTPUT “Enter 5 to 15” → loop.",
                "marks_lost": 0.3, "severity": "medium", "practice_route": "/practice?tab=python&scenario=py-length", "practice_label": "Practise number validation", "lesson_id": "u4-flowchart-logic", "source": "Activity 1 flowchart PDF · June 2026 examiner report",
            },
            {
                "topic": "Presence checks", "question": "You never checked that name and address were filled in",
                "what_happened": "Your INPUT customer name and INPUT customer address go straight through to the quote outputs. If the customer presses Enter without typing anything, your chart would print a quote with a blank name or address.",
                "why_lost": "An empty entry is accepted. The June 2026 examiner report notes that stronger answers added presence checks for name inputs — this is the robustness gap.",
                "fix": "After each name/address INPUT, add a diamond “Is name empty?” / “Is address empty?”. Yes → OUTPUT “Please enter your name/address” → back to the matching INPUT; No → continue.",
                "marks_lost": 0.2, "severity": "low", "practice_route": "/practice?tab=flowchart&scenario=solar-quote", "practice_label": "Add presence checks", "lesson_id": "u4-flowchart-logic", "source": "June 2026 Unit 4 examiner report",
            },
        ],
    },
    {
        "id": "rev-u4-paper",
        "title": "Unit 4 · Full exam — 24/68 Near Pass",
        "unit_id": "unit4",
        "kind": "seeded",
        "file_name": "Marks.pdf",
        "summary": "Your marks (Flowchart 7/10, Pseudocode 3/10, Test plan 0/6, Program 8/24, Testing 2/6, Evaluation 4/12) left 41 marks on the table outside the flowchart. Each card quotes what you actually wrote in your files and how to win those marks back.",
        "mistakes": [
            {
                "topic": "Pseudocode", "question": "Your pseudocode reads like Python and checks incomplete conditions",
                "what_happened": "You wrote `IF RoofLength > 3 and <15`, `PRINT \"OK\"`, `elseif RoofArea > 22 and < 29` and left out END IF markers. After `and` there is no variable, the lower bounds are 3 and 22 instead of 5 and 22 inclusive, and gaps between bands (29–30, 39–40) are skipped. Your prompts still say 3–15.",
                "why_lost": "The logic is imprecise: missing operands and gaps mean it would not produce the right outcomes, and PRINT/elseif is not language-agnostic pseudocode. You scored 3/10.",
                "fix": "Rewrite in INPUT/OUTPUT, IF … THEN … ELSE … ENDIF and WHILE … ENDWHILE with indentation. Every condition needs both sides (`length ≥ 5 AND length ≤ 15`), bands must cover 15–21, 22–29, 30–39 and 40+ with no gaps, and you must show the quote output.",
                "marks_lost": 7.0, "severity": "high", "practice_route": "/learn/u4-pseudocode", "practice_label": "Relearn pseudocode", "lesson_id": "u4-pseudocode", "source": "Activity 2 pseudocode PDF · Marks.pdf",
            },
            {
                "topic": "Test plan", "question": "Your 3-row test plan has wrong expected results and no invalid tests",
                "what_happened": "You wrote three rows. Row 1 is titled “length is between 5 and 15” but the test data is `Width = 5`; row 2 expects “between 3 and 15”; row 3 enters `A = 15` and expects `panelCount = 12` and £2,340 — but 15 m² is the first band, so it should be 8 panels and £5,060. Row 3 has no actual result, and there are no abnormal, extreme or bad-data tests.",
                "why_lost": "Expected results are inaccurate and the plan covers only a fraction of the bands and validation rules — 0/6.",
                "fix": "Build 8+ rows: normal tests for each band with exact totals (£5,060 / £5,840 / £8,520 / £9,300); abnormal tests for length 4 and 16, width 2 and 6, and `abc`; extreme boundary tests at 5, 15, 3 and 5; then fill actual results and comments.",
                "marks_lost": 6.0, "severity": "high", "practice_route": "/practice?tab=testplan&scenario=solar-quote-testplan", "practice_label": "Build a Band 3 test plan", "lesson_id": "u4-testplans", "source": "Activity 3 test plan PDF · Marks.pdf",
            },
            {
                "topic": "Python program", "question": "Your width prompt sits outside the loop, the quote prints twice and nothing is saved",
                "what_happened": "In your code, `roofWidth = float(input(...))` sits before `while correctWidth == False`, so a bad width loops without ever asking again; `float(input())` has no try/except ValueError, so `abc` crashes; four separate `if` blocks can all fire; and you print the full quote twice — the first copy even charges £4,200 for 16–20 panels on a 12-panel order. Your prompt says 3–15 while the check uses 5–15, and nothing is written to quotation.txt.",
                "why_lost": "This breaks robustness, correctness and clear output: validation cannot recover from bad input and the customer sees duplicate, contradictory quotes — 8/24.",
                "fix": "Put each prompt inside its while loop, wrap it in try/except ValueError, use one if/elif/else chain, calculate and print the quote once, fix the 5–15 prompt, and append the same quote to quotation.txt.",
                "marks_lost": 16.0, "severity": "high", "practice_route": "/practice?tab=python&scenario=py-full", "practice_label": "Rebuild the program", "lesson_id": "u4-python", "source": "Activity 4 code TXT/PDF · Marks.pdf",
            },
            {
                "topic": "Testing evidence", "question": "Your testing shows the bugs but never explains or retests the fixes",
                "what_happened": "You included output for three tests. Test #1 prints the quote twice — once charging £4,200 for 16–20 panels on a 12-panel order. Test #2 shows 3.2 and 2.2 repeating the same error, then a crash because the code expected an integer, with only a one-line note about switching to float. There is no clean retest output or comment explaining why the duplicate quote disappeared.",
                "why_lost": "This scored 2/6: it shows limited evidence of finding errors, changing code and retesting with a clear explanation of why the fix works.",
                "fix": "Write 3–4 before → change → why → after entries with real output: width `abc` crash → try/except and prompt inside loop → clean re-prompt; duplicate quote → elif chain → one quote; prompt 3–15 → 5–15 → matches the check. Finish with one clean full run.",
                "marks_lost": 4.0, "severity": "medium", "practice_route": "/learn/u4-testing", "practice_label": "Relearn testing evidence", "lesson_id": "u4-testing", "source": "Activity 4 testing · Marks.pdf",
            },
            {
                "topic": "Evaluation", "question": "Your evaluation tells the story of the code but never judges it",
                "what_happened": "You wrote that the program is “entirely effective”, “robust” and “simple, yet effective”, then described your while loops and your choice of float. You never test those claims against your own code — the width prompt was outside its loop, there were no validation tests and the quote printed twice — and you suggest no concrete next improvement.",
                "why_lost": "It reads as description rather than supported judgement on quality, requirements, coding conventions and improvements — 4/12.",
                "fix": "Structure it in five parts: requirements met with evidence → quality and robustness (say what still fails, e.g. no empty name/address check) → justified changes → coding conventions and maintainability → overall judgement with two next improvements.",
                "marks_lost": 8.0, "severity": "medium", "practice_route": "/learn/u4-evaluation", "practice_label": "Relearn evaluation", "lesson_id": "u4-evaluation", "source": "Activity 5 evaluation PDF · Marks.pdf",
            },
        ],
    },
]

# ---------------------------------------------------------------------------
# Editable flowchart draft rebuilt from the submitted Activity 1 PDF.
# Same mistakes as the real submission: 3–15 length limit, missing retry loops,
# mixed number/range checks, oval "connectors", no presence checks. The student
# can open it in the Flowchart builder, edit it and check it against the rubric.
# ---------------------------------------------------------------------------

FLOWCHART_DRAFTS = {
    "rev-u4-flowchart": {
        "scenario_id": "solar-quote",
        "title": "Your submitted Activity 1 flowchart",
        "subtitle": "7/10 · Band 2 · rebuilt from your PDF, ready to edit",
        "note": "This is your real chart rebuilt with its five mistakes. Fix what the review cards describe, then press Check my work — the same rubric scores it out of 10.",
        "nodes": [
            # Main vertical spine centered exactly at cx = 320; right branch column centered exactly at cx = 700.
            # Pixel coordinates match FlowchartLab NODE_SIZES (start/end 136x46, io 196x54, process 186x54, decision 204x104).
            {"id": "n_start", "type": "start", "label": "START", "x": 252, "y": 20},
            {"id": "n_enter", "type": "start", "label": "Enter customer details", "x": 252, "y": 110},
            {"id": "n_name", "type": "io", "label": "INPUT customer name", "x": 222, "y": 200},
            {"id": "n_address", "type": "io", "label": "INPUT customer address", "x": 222, "y": 290},
            {"id": "n_length", "type": "io", "label": "INPUT roof length (m)", "x": 222, "y": 380},
            {"id": "n_dec_len", "type": "decision", "label": "Number and 3 <= length <= 15 m?", "x": 218, "y": 480},
            {"id": "n_err_len", "type": "io", "label": "OUTPUT Enter a number from 3 to 15", "x": 602, "y": 505},
            {"id": "n_width", "type": "io", "label": "INPUT roof width (m)", "x": 222, "y": 630},
            {"id": "n_dec_wid", "type": "decision", "label": "Number and 3 <= width <= 5 m?", "x": 218, "y": 730},
            {"id": "n_err_wid", "type": "io", "label": "OUTPUT Enter a number from 3 to 5", "x": 602, "y": 755},
            {"id": "n_calc", "type": "start", "label": "Calculations for roof", "x": 252, "y": 880},
            {"id": "n_area", "type": "process", "label": "A = roofLength × roofWidth (area in m²)", "x": 227, "y": 970},
            {"id": "n_dec_b1", "type": "decision", "label": "15 <= A AND A <= 21?", "x": 218, "y": 1075},
            {"id": "n_band1", "type": "process", "label": "8 panels · 3 kW · install £2300", "x": 607, "y": 1100},
            {"id": "n_dec_b2", "type": "decision", "label": "22 <= A AND A <= 29?", "x": 218, "y": 1225},
            {"id": "n_band2", "type": "process", "label": "12 panels · 4.5 kW · install £2300", "x": 607, "y": 1250},
            {"id": "n_dec_b3", "type": "decision", "label": "30 <= A AND A <= 39?", "x": 218, "y": 1375},
            {"id": "n_band3", "type": "process", "label": "16 panels · 6.4 kW · install £4200", "x": 607, "y": 1400},
            {"id": "n_dec_b4", "type": "decision", "label": "A >= 40?", "x": 218, "y": 1525},
            {"id": "n_band4", "type": "process", "label": "20 panels · 8 kW · install £4200", "x": 607, "y": 1550},
            {"id": "n_no_match", "type": "io", "label": "OUTPUT No matching band", "x": 222, "y": 1685},
            {"id": "n_price", "type": "process", "label": "totalCost = panelCount × 195 + 1200 + fixedCostB", "x": 607, "y": 1685},
            {"id": "n_quote_at", "type": "start", "label": "Produce quote", "x": 632, "y": 1785},
            {"id": "n_quote", "type": "io", "label": "OUTPUT quote: name, address, panels, kW, total & breakdown", "x": 602, "y": 1885},
            {"id": "n_end", "type": "end", "label": "END", "x": 632, "y": 1990},
        ],
        "edges": [
            {"id": "e_start_enter", "from": "n_start", "to": "n_enter", "label": ""},
            {"id": "e_enter_name", "from": "n_enter", "to": "n_name", "label": ""},
            {"id": "e_name_address", "from": "n_name", "to": "n_address", "label": ""},
            {"id": "e_address_length", "from": "n_address", "to": "n_length", "label": ""},
            {"id": "e_length_declen", "from": "n_length", "to": "n_dec_len", "label": ""},
            {"id": "e_declen_width", "from": "n_dec_len", "to": "n_width", "label": "Yes"},
            {"id": "e_declen_err", "from": "n_dec_len", "to": "n_err_len", "label": "No"},
            {"id": "e_width_decwid", "from": "n_width", "to": "n_dec_wid", "label": ""},
            {"id": "e_decwid_calc", "from": "n_dec_wid", "to": "n_calc", "label": "Yes"},
            {"id": "e_decwid_err", "from": "n_dec_wid", "to": "n_err_wid", "label": "No"},
            {"id": "e_calc_area", "from": "n_calc", "to": "n_area", "label": ""},
            {"id": "e_area_decb1", "from": "n_area", "to": "n_dec_b1", "label": ""},
            {"id": "e_decb1_band1", "from": "n_dec_b1", "to": "n_band1", "label": "Yes"},
            {"id": "e_decb1_decb2", "from": "n_dec_b1", "to": "n_dec_b2", "label": "No"},
            {"id": "e_decb2_band2", "from": "n_dec_b2", "to": "n_band2", "label": "Yes"},
            {"id": "e_decb2_decb3", "from": "n_dec_b2", "to": "n_dec_b3", "label": "No"},
            {"id": "e_decb3_band3", "from": "n_dec_b3", "to": "n_band3", "label": "Yes"},
            {"id": "e_decb3_decb4", "from": "n_dec_b3", "to": "n_dec_b4", "label": "No"},
            {"id": "e_decb4_band4", "from": "n_dec_b4", "to": "n_band4", "label": "Yes"},
            {"id": "e_decb4_nomatch", "from": "n_dec_b4", "to": "n_no_match", "label": "No"},
            {"id": "e_band1_price", "from": "n_band1", "to": "n_price", "label": ""},
            {"id": "e_band2_price", "from": "n_band2", "to": "n_price", "label": ""},
            {"id": "e_band3_price", "from": "n_band3", "to": "n_price", "label": ""},
            {"id": "e_band4_price", "from": "n_band4", "to": "n_price", "label": ""},
            {"id": "e_price_quoteat", "from": "n_price", "to": "n_quote_at", "label": ""},
            {"id": "e_quoteat_quote", "from": "n_quote_at", "to": "n_quote", "label": ""},
            {"id": "e_quote_end", "from": "n_quote", "to": "n_end", "label": ""},
        ],
        "focus_map": {
            "Validation messages": ["n_dec_len", "n_err_len"],
            "Retry loops & dead ends": ["n_err_len", "n_err_wid", "n_no_match"],
            "Connectors & clarity": ["n_enter", "n_calc", "n_quote_at"],
            "Validation logic": ["n_dec_len", "n_dec_wid"],
            "Presence checks": ["n_name", "n_address"],
        },
    },
}
