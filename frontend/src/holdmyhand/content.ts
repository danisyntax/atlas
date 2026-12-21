export type TutorialBlock =
  | { kind: 'p'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'steps'; items: string[] }
  | { kind: 'callout'; tone?: 'tip' | 'warn' | 'key'; title: string; text: string }
  | { kind: 'frames'; title: string; items: { label: string; text: string }[] }
  | { kind: 'table'; headers: string[]; rows: string[][] }

export type VisualKey =
  | 'u4-map' | 'brief-mine-u4' | 'flowchart-build' | 'flowchart-check' | 'pseudocode-build' | 'testplan-build'
  | 'code-validate' | 'code-logic' | 'code-output' | 'testing-evidence' | 'evaluation-pillars' | 'u4-final'
  | 'u3-map' | 'brief-mine-u3' | 'pid-overview' | 'pid-smart' | 'pid-scope' | 'pid-risk'
  | 'gantt-build' | 'cost-build' | 'checkpoint-build' | 'email-build' | 'u3-final'

export interface TutorialStep {
  id: string
  chapter: string
  kicker: string
  title: string
  lead: string
  body: TutorialBlock[]
  visual: VisualKey
}

export interface TutorialUnit {
  id: 'unit4' | 'unit3'
  code: string
  title: string
  tagline: string
  marks: number
  duration: string
  chapters: string[]
  steps: TutorialStep[]
  practiceHref: string
  practiceLabel: string
}

export const HOLD_MY_HAND: Record<'unit4' | 'unit3', TutorialUnit> = {
  unit4: {
    id: 'unit4',
    code: '31771H',
    title: 'Software Design and Development Project',
    tagline: '68 marks · 6 supervised hours across one week',
    marks: 68,
    duration: '6 hours · Part S',
    chapters: ['Before you start', 'Activity 1 · Flowchart', 'Activity 2 · Pseudocode', 'Activity 3 · Test plan', 'Activity 4 · Program & testing', 'Activity 5 · Evaluation', 'Finish'],
    practiceHref: '/practice?unit=unit4',
    practiceLabel: 'Open Unit 4 practice',
    steps: [
      {
        id: 'u4-map',
        chapter: 'Before you start',
        kicker: '31771H · Part S · 68 marks',
        title: 'The exam at a glance',
        lead: 'You have 6 supervised hours across one week to complete five activities for one scenario. Here is the whole paper on one screen.',
        visual: 'u4-map',
        body: [
          {
            kind: 'table',
            headers: ['Activity', 'What you produce', 'Marks', 'Advised time'],
            rows: [
              ['Activity 1', 'Flowchart (PDF)', '10', '1 hour 10 min'],
              ['Activity 2', 'Pseudocode (PDF)', '10', '1 hour 10 min'],
              ['Activity 3', 'Test plan (PDF)', '6', '35 min'],
              ['Activity 4', 'Program (.txt + PDF) + testing evidence (PDF)', '30', '2 hours 20 min'],
              ['Activity 5', 'Evaluation (PDF)', '12', '45 min'],
            ],
          },
          {
            kind: 'bullets',
            items: [
              'The program must be written in a C-family language or Python 3.4 or later. Internet access is not allowed; offline help files are allowed.',
              'You must have **Testplan.rtf**. Submit 6 PDF documents and 1 `.txt` file in a folder named `[CentreNumber]_[Registration number]_[surname]_[first letter of first name]`.',
              'Read the Set Task Brief and Information first. Every activity uses the same scenario and the same facts.',
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Plan your 6 hours', text: 'Brief and data card → Flowchart → Pseudocode → Test plan → Program and testing → Evaluation. Keep the last 10 minutes for file names, formats and the authentication sheet.' },
        ],
      },
      {
        id: 'u4-read-brief',
        chapter: 'Before you start',
        kicker: 'First 15 minutes',
        title: 'Read the brief like a detective',
        lead: 'Everything you need is in the Set Task Brief and Information. Do not start drawing or coding until you have turned it into a one-page data card.',
        visual: 'brief-mine-u4',
        body: [
          {
            kind: 'steps',
            items: [
              'Underline the client, the problem and exactly what the program must do.',
              'List every **input**: names, quantities, choices, formats and limits.',
              'List every **process**: formulas, bands, fees, discounts, VAT and totals.',
              'List every **output** and how it must be formatted — labels, currency to 2 decimal places, files.',
              'Copy every limit, table and boundary value from the Information page onto your data card.',
            ],
          },
          { kind: 'callout', tone: 'warn', title: 'Do not skip the Information page', text: 'Most lost marks come from missing a boundary, a band or an output line — not from not knowing how to code.' },
        ],
      },
      {
        id: 'u4-flowchart',
        chapter: 'Activity 1 · Flowchart',
        kicker: '10 marks · about 1 hour 10 minutes',
        title: 'Build the flowchart in six moves',
        lead: 'A BCS flowchart is a map of the program. Build it top to bottom in this order and every path will be easy to follow.',
        visual: 'flowchart-build',
        body: [
          {
            kind: 'steps',
            items: [
              'Add a **START** oval at the top.',
              'Add an **INPUT** parallelogram for every piece of data the program asks for.',
              'After each input, add a **validation diamond** (e.g. “Is length between 5 and 15?”). On **No**, OUTPUT a clear error and loop back to the same input.',
              'Add **process rectangles** for the calculations: area, band, price, totals.',
              'Use **decision diamonds** to choose a band or option — exactly two exits, labelled **Yes** and **No**.',
              'Add **OUTPUT** parallelograms for every required result, then finish at an **END** oval.',
            ],
          },
          {
            kind: 'bullets',
            items: [
              'Symbols: oval = Start/End · parallelogram = Input/Output · rectangle = Process · diamond = Decision · arrow = flow.',
              'Every decision diamond needs exactly two exits, labelled **Yes** and **No**. Never leave a dead end.',
              'Keep the flow in one direction (usually top to bottom). Every path from START must reach END.',
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Say it out loud', text: 'Read your chart from START to END as if you are the computer. If you cannot say which shape runs next, the examiner cannot either.' },
        ],
      },
      {
        id: 'u4-flowchart-check',
        chapter: 'Activity 1 · Flowchart',
        kicker: 'Before you move on',
        title: 'Check the flowchart before you leave it',
        lead: 'A 60-second check can pick up marks you would otherwise lose for structure.',
        visual: 'flowchart-check',
        body: [
          {
            kind: 'bullets',
            items: [
              'One START and at least one END; every branch reaches END.',
              'Every input has a validation check with a retry loop back to the matching INPUT.',
              'Every decision diamond has exactly two exits labelled Yes and No.',
              'Every calculation uses the correct formula, limits and units.',
              'Every output in the brief is shown — including error messages and any “no match” path.',
              'Save as `activity1flowchart_[Registration number]_[surname]_[first letter of first name]` as a PDF.',
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Use the Checks button', text: 'In the Atlas Flowchart builder, open **Checks** for a live structural check, then **Check my work** for scenario feedback and a score out of 10.' },
        ],
      },
      {
        id: 'u4-pseudocode',
        chapter: 'Activity 2 · Pseudocode',
        kicker: '10 marks · about 1 hour 10 minutes',
        title: 'Pseudocode: write it so someone else can code it',
        lead: 'Pseudocode is plain-English code. It does not need to run — it must be unambiguous, indented and complete.',
        visual: 'pseudocode-build',
        body: [
          {
            kind: 'bullets',
            items: [
              'Use standard keywords: `INPUT`, `OUTPUT`, `SET`, `IF … THEN … ELSE … ENDIF`, `WHILE … ENDWHILE`, `FOR … NEXT`.',
              'Indentation shows what happens inside a loop or an IF. Keep every block lined up.',
              'Validate every input inside a `WHILE` loop and send invalid data back to the matching input.',
              'Show every formula and every band choice. Do not hide calculations behind vague phrases like “calculate the total”.',
              'Use the same variable names throughout and make them meaningful (`roofLength`, `totalCost`).',
            ],
          },
          { kind: 'callout', tone: 'warn', title: 'Examiner trap', text: 'A flowchart and pseudocode that do not match each other lose marks. Write the pseudocode from the same steps.' },
        ],
      },
      {
        id: 'u4-testplan',
        chapter: 'Activity 3 · Test plan',
        kicker: '6 marks · about 35 minutes',
        title: 'Test plan: prove the program works',
        lead: 'Use Testplan.rtf. Each row needs one purpose, exact test data and a specific expected result.',
        visual: 'testplan-build',
        body: [
          {
            kind: 'bullets',
            items: [
              'Complete the columns: **Test number · Purpose of test · Test data · Expected result**. Leave Actual result and Comments for Activity 4.',
              '**Normal:** valid, typical data that should be accepted and calculated correctly.',
              '**Abnormal:** wrong data type (`abc`), out-of-range numbers, rejected choices or invalid options.',
              '**Extreme:** exact boundary values — minimum, maximum, just below and just above, plus every band edge.',
              'Expected results must be exact: “Total: £5,840.00” — not “works” or “error”.',
              'Aim for 8–12 rows so every band, validation rule and output is covered.',
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Boundaries earn marks', text: 'If a range is 5–15 inclusive, test 4, 5, 15 and 16. If quantities come in multiples of 5, test 4, 5 and 10.' },
        ],
      },
      {
        id: 'u4-code-validate',
        chapter: 'Activity 4 · Program & testing',
        kicker: '30 marks · about 2 hours 20 minutes',
        title: 'Code 1: inputs and validation that never crash',
        lead: 'Build the program in small pieces. First get every input safely into the right variable.',
        visual: 'code-validate',
        body: [
          {
            kind: 'steps',
            items: [
              'Read input with `input()`. Convert numbers with `int()` or `float()` inside a `try/except ValueError`.',
              'Check the range and allowed choices. On invalid input, print a clear message and ask again.',
              'Keep the prompt inside the loop so it repeats until the value is valid.',
              'Use meaningful names (`customer_name`, `roof_length`) and comment each block.',
            ],
          },
          { kind: 'callout', tone: 'warn', title: 'Never let bad data crash the program', text: 'Typing `abc`, `0` or `999` must produce a clear message and re-prompt — not a Python traceback.' },
        ],
      },
      {
        id: 'u4-code-logic',
        chapter: 'Activity 4 · Program & testing',
        kicker: 'Activity 4 · Program',
        title: 'Code 2: calculations, bands and choices',
        lead: 'Turn the brief’s tables into data your program can look up, then use one clean if/elif/else chain.',
        visual: 'code-logic',
        body: [
          {
            kind: 'bullets',
            items: [
              'Store repeated data — rates, bands, prices — in a dictionary or a list of dictionaries.',
              'Calculate in steps and name each value: `area = length * width`, `band = …`, `total = …`.',
              'Use one `if / elif / else` chain so exactly one band or price is chosen.',
              'Handle “no match” explicitly and show the required message.',
              'Round money only when you display it: `f"{total:.2f}"`.',
              'Keep validation separate from calculation so each part is easy to test.',
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Test one example by hand', text: 'Work out one quote on paper first, then compare the program’s output with your manual calculation.' },
        ],
      },
      {
        id: 'u4-code-output',
        chapter: 'Activity 4 · Program & testing',
        kicker: 'Activity 4 · Program',
        title: 'Code 3: clear output, files and evidence',
        lead: 'Marks come from outputs the examiner can read and from evidence that you tested the program.',
        visual: 'code-output',
        body: [
          {
            kind: 'bullets',
            items: [
              'Print every required item with labels and 2 decimal places, e.g. `Total: £5,840.00`.',
              'Save your code as both a `.txt` file and a PDF using the required file name.',
              'If the brief asks you to save or append each quote, use `open("quotation.txt", "a")`.',
              'Save the completed test plan as a PDF — it is your testing evidence for Activity 4.',
              'Record actual results, the changes you made and comments so another developer can follow your code.',
            ],
          },
          { kind: 'callout', tone: 'warn', title: 'Append vs write', text: 'Opening a file with `"w"` wipes the previous quote. If the brief says each quote must be kept, use `"a"` so earlier quotes stay.' },
        ],
      },
      {
        id: 'u4-testing',
        chapter: 'Activity 4 · Program & testing',
        kicker: 'Activity 4 · Testing evidence',
        title: 'Show the failure and the fix',
        lead: 'Examiners want evidence of iterative testing, not just one clean screenshot. Show what went wrong, what you changed and that the retest passed.',
        visual: 'testing-evidence',
        body: [
          {
            kind: 'steps',
            items: [
              'Pick a real test from your test plan that failed or exposed a problem.',
              'Show the **before**: the input, the actual output and what was wrong.',
              'Explain the **change**: what you changed in the code and why.',
              'Show the **after**: the same test rerun with the correct output.',
              'Update **Actual result** and **Comments** in the test plan.',
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Before → change → after', text: 'One clear before/after pair with real output is worth more than ten screenshots with no explanation.' },
        ],
      },
      {
        id: 'u4-evaluation',
        chapter: 'Activity 5 · Evaluation',
        kicker: '12 marks · about 45 minutes',
        title: 'Evaluation: judge with evidence',
        lead: 'An evaluation is not a diary. Make four judgements and back each one with evidence from your program.',
        visual: 'evaluation-pillars',
        body: [
          {
            kind: 'bullets',
            items: [
              '**Requirements:** how well does the program meet each requirement of the scenario?',
              '**Quality and performance:** robustness, validation, readability and efficiency.',
              '**Coding conventions:** naming, indentation, comments and structure.',
              '**Changes made:** what changed during development and why.',
            ],
          },
          {
            kind: 'frames',
            title: 'Sentence starters',
            items: [
              { label: 'Requirement', text: 'My program meets the requirement to … because it … .' },
              { label: 'Quality', text: 'The validation loop makes the program robust because … .' },
              { label: 'Conventions', text: 'I used … so another developer can … .' },
              { label: 'Change', text: 'I originally … then changed … because … .' },
            ],
          },
          { kind: 'callout', tone: 'warn', title: 'No unsupported opinions', text: '“The program is good” earns nothing. “The program handles invalid input with a retry loop, shown in test 4, so it is robust” earns the mark.' },
        ],
      },
      {
        id: 'u4-final',
        chapter: 'Finish',
        kicker: 'Last 10 minutes',
        title: 'Submission checklist',
        lead: 'Before you hand in, check every file name, format and activity. Missing files cannot be marked.',
        visual: 'u4-final',
        body: [
          {
            kind: 'bullets',
            items: [
              '`activity1flowchart_…` (PDF) · `activity2pseudocode_…` (PDF) · `activity3testplan_…` (PDF)',
              '`activity4code_…` (`.txt` and PDF) · `activity4testing_…` (PDF) · `activity5evaluation_…` (PDF)',
              'Folder named `[CentreNumber]_[Registration number]_[surname]_[first letter of first name]`.',
              'All five activities answered, test plan updated, evaluation proofread, authentication sheet ready.',
              'Every file opens correctly and uses the exact required name.',
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Name files exactly', text: 'Copy the pattern from the paper and replace the brackets: `activity1flowchart_[Registration number]_[surname]_[first letter of first name]`.' },
        ],
      },
    ],
  },
  unit3: {
    id: 'unit3',
    code: '31770H',
    title: 'Planning and Management of Computing Projects',
    tagline: '66 marks · Part A 36 + Part B 30',
    marks: 66,
    duration: '3 hours Part A · 2 hours Part B',
    chapters: ['Before you start', 'Part A · Activity 1 — PID', 'Part A · Activity 2 — Gantt, resources & costs', 'Part B · Activity 3 — Checkpoint report', 'Part B · Activity 4 — Sponsor email', 'Finish'],
    practiceHref: '/practice?unit=unit3',
    practiceLabel: 'Open Unit 3 practice',
    steps: [
      {
        id: 'u3-map',
        chapter: 'Before you start',
        kicker: '31770H · Parts A & B · 66 marks',
        title: 'The exam at a glance',
        lead: 'Unit 3 is a project management exam in two parts. Part A plans the project; Part B monitors and closes it. You must complete Part A before Part B.',
        visual: 'u3-map',
        body: [
          {
            kind: 'table',
            headers: ['Part', 'Activity', 'Marks', 'Time'],
            rows: [
              ['Part A', 'Activity 1 · Project Initiation Document (PID)', '22', '1 hour 30 min'],
              ['Part A', 'Activity 2 · Gantt chart, resource list & cost plan', '14', '1 hour'],
              ['Part B', 'Activity 3 · Project Checkpoint Report', '8', '45 min'],
              ['Part B', 'Activity 4 · Sponsor email', '22', '1 hour 15 min'],
            ],
          },
          {
            kind: 'bullets',
            items: [
              '**Part A = 36 marks**, 3 supervised hours, one week. **Part B = 30 marks**, 2 supervised hours over 3 days. Total 66.',
              'Templates: `Project_Initiation_Document.rtf` (Part A) and `Project_Checkpoint_Report.rtf` + `Email.rtf` (Part B).',
              'Part A is submitted in folder `…_U3A`; Part B in `…_U3B`. Every document is a PDF with the required activity file name.',
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Part A is the foundation', text: 'Every Part B answer refers back to your PID and plan. Use the same client, budget, dates, team and success criteria throughout.' },
        ],
      },
      {
        id: 'u3-read-brief',
        chapter: 'Before you start',
        kicker: 'Read the scenario first',
        title: 'Turn the brief into a data sheet',
        lead: 'Unit 3 answers are marked on how well they use the scenario. Before you write anything, list the facts you will reuse in every document.',
        visual: 'brief-mine-u3',
        body: [
          {
            kind: 'bullets',
            items: [
              'Client/sponsor, company and project title.',
              'Budget, go-live date, start date and any fixed deadlines.',
              'Number of users/staff and the system being replaced.',
              'Team roles, hourly rates and working hours (e.g. 5 days a week, 8 hours a day).',
              'Equipment/software costs and function points or work quantities.',
              'Success criteria and any quality expectations.',
              'Part B issues: delays, absences, faults, security problems or scope changes.',
            ],
          },
          { kind: 'callout', tone: 'warn', title: 'Generic answers score low', text: 'Names, dates, budgets and numbers from the brief must appear in your PID, plan, checkpoint report and email.' },
        ],
      },
      {
        id: 'u3-pid-overview',
        chapter: 'Part A · Activity 1 — PID',
        kicker: '22 marks · about 1 hour 30 minutes',
        title: 'What the PID is',
        lead: 'The Project Initiation Document is the project’s foundation. Use Project_Initiation_Document.rtf; the Business case section is already populated, and you add the rest.',
        visual: 'pid-overview',
        body: [
          {
            kind: 'bullets',
            items: [
              'Complete every section of the template: project title/sponsor, business case, SMART objectives, scope, deliverables, constraints & assumptions, risks and stakeholders/communication.',
              'Add extra lines if you need them — do not squeeze answers into one line.',
              'Write as the project manager for the named company. Keep every answer specific to this scenario.',
              'Use tables for risks and the communication plan so they are quick to mark.',
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Think like the project manager', text: 'You are the person responsible for delivering this project on time and within budget — not a student describing a project.' },
        ],
      },
      {
        id: 'u3-pid-smart',
        chapter: 'Part A · Activity 1 — PID',
        kicker: 'PID · Business case & SMART objectives',
        title: 'Write the business case and SMART objectives',
        lead: 'The business case explains why the project exists. The objectives turn it into measurable targets you can track.',
        visual: 'pid-smart',
        body: [
          {
            kind: 'frames',
            title: 'What to write',
            items: [
              { label: 'Business case', text: '2–3 sentences: the problem the client has now, why it matters, and the benefit the project will deliver. Use the scenario’s client, system and success criteria.' },
              { label: 'Objective 1 · Analysis', text: 'By [date], [team role] will complete [analysis deliverable] covering [scenario scope], signed off by [sponsor].' },
              { label: 'Objective 2 · Build', text: 'By [date], build [system] for [number] users, meeting [key requirement].' },
              { label: 'Objective 3 · Test', text: 'By [date], test all [number] requirements and fix all critical defects.' },
              { label: 'Objective 4 · Launch', text: 'By [go-live date], train at least [95%] of [number] staff and go live within [budget].' },
            ],
          },
          {
            kind: 'bullets',
            items: [
              'Write 4–6 objectives. Each one needs a measurable target (number, percentage or deliverable) and a date.',
              'Cover analysis, design, build, test and launch/training.',
              'Avoid vague aims such as “make a good system” — they are not measurable.',
            ],
          },
          { kind: 'callout', tone: 'warn', title: 'SMART check', text: 'If an objective has no number and no date, it is not SMART.' },
        ],
      },
      {
        id: 'u3-pid-scope',
        chapter: 'Part A · Activity 1 — PID',
        kicker: 'PID · Scope, deliverables, constraints & assumptions',
        title: 'Scope, deliverables, constraints and assumptions',
        lead: 'These four sections stop the project growing out of control and show the examiner you understand what is fixed.',
        visual: 'pid-scope',
        body: [
          {
            kind: 'frames',
            title: 'What to write',
            items: [
              { label: 'Scope · in', text: 'List what the project will deliver: the system, data migration, training, documentation, hardware/software.' },
              { label: 'Scope · out', text: 'Say explicitly what is NOT included (e.g. extra reports, mobile app, future phases) so the boundary is clear.' },
              { label: 'Deliverables', text: '3+ concrete outputs with a quality standard or deadline: PID, Gantt/cost plan, working system, test log, trained staff, user guide.' },
              { label: 'Constraints', text: 'Use real limits: budget £X, go-live date, exam window, team availability, legacy systems. Say why each matters.' },
              { label: 'Assumptions', text: 'State what you assume will be true (e.g. staff available for training) and justify it from the brief.' },
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Justify everything', text: 'A constraint without a consequence is just a fact. Add “because …” or “which means …” to show why it matters for the plan.' },
        ],
      },
      {
        id: 'u3-pid-risk',
        chapter: 'Part A · Activity 1 — PID',
        kicker: 'PID · Risks, stakeholders & communication',
        title: 'Risks, stakeholders and the communication plan',
        lead: 'Show that you have planned for things going wrong and that you will keep the right people informed.',
        visual: 'pid-risk',
        body: [
          {
            kind: 'frames',
            title: 'What to write',
            items: [
              { label: 'Risk row', text: 'Risk | Likelihood (High/Med/Low) | Impact (High/Med/Low) | Contingency. E.g. “Developer absence | Medium | High | Cross-train a backup developer and keep code in a shared repository.”' },
              { label: 'Risk choice', text: 'Use 2–3 real risks from the scenario: staff absence, supplier delay, hardware failure, security, scope creep or training room clash.' },
              { label: 'Stakeholder row', text: 'Stakeholder | Role/interest | Purpose of communication | Method | Frequency.' },
              { label: 'Communication mix', text: 'Use more than one method: email, face-to-face meeting, call, report or dashboard. Match frequency to need — daily for issues, weekly for progress, milestone for sponsor sign-off.' },
            ],
          },
          {
            kind: 'bullets',
            items: [
              'Do not just list risks — rate them and say what you will do if they happen.',
              'Include the sponsor, project team, end users and IT support/suppliers.',
              'Say why each stakeholder matters and what they need to know.',
            ],
          },
          { kind: 'callout', tone: 'warn', title: 'Contingency = action', text: '“Be more careful” is not a contingency. Say who does what if the risk happens.' },
        ],
      },
      {
        id: 'u3-gantt',
        chapter: 'Part A · Activity 2 — Gantt, resources & costs',
        kicker: '14 marks · about 1 hour',
        title: 'Build the Gantt chart',
        lead: 'The Gantt chart is the project timeline. It must follow the project lifecycle, show dependencies and fit the scenario dates.',
        visual: 'gantt-build',
        body: [
          {
            kind: 'bullets',
            items: [
              'Use at least 8 tasks in lifecycle order: analysis → design → build → test → install/train → review.',
              'Include milestones such as design sign-off, testing complete and go-live.',
              'Show duration and start/end dates from the brief, with dependencies so no task starts before its input is ready.',
              'Testing must finish before go-live. Add contingency time for Part B issues if the brief says so.',
              'Put a resource/owner on every task.',
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Lifecycle order', text: 'If a task cannot start until another finishes, show the dependency. The examiner should be able to follow the critical path from analysis to go-live.' },
        ],
      },
      {
        id: 'u3-cost',
        chapter: 'Part A · Activity 2 — Gantt, resources & costs',
        kicker: 'Part A · Resources & cost plan',
        title: 'Resources and cost plan',
        lead: 'The cost plan proves the project is affordable. Show your calculations and check the total against the budget.',
        visual: 'cost-build',
        body: [
          {
            kind: 'bullets',
            items: [
              'List people, hardware, software/licences, training, rooms and contingency.',
              'Calculate hours from the scenario: function points × hours per point, or tasks × days × hours per day.',
              'Multiply by the hourly rates in the brief and show every calculation, e.g. `Developer: 60 hrs × £35 = £2,100`.',
              'Add VAT only if the scenario asks for it. State assumptions such as “rates exclude VAT”.',
              'Total every line and compare the total with the budget.',
            ],
          },
          { kind: 'callout', tone: 'warn', title: 'Check your arithmetic', text: 'One wrong total undermines the whole plan. Recalculate in two passes and show the total clearly.' },
        ],
      },
      {
        id: 'u3-checkpoint',
        chapter: 'Part B · Activity 3 — Checkpoint report',
        kicker: '8 marks · about 45 minutes',
        title: 'Write the checkpoint report',
        lead: 'Part B gives you new information: delays, absences, faults or changes. The checkpoint report explains what happened and what you did about it.',
        visual: 'checkpoint-build',
        body: [
          {
            kind: 'bullets',
            items: [
              'Use `Project_Checkpoint_Report.rtf`. Start with progress against your plan: what is done, what slipped and by how much.',
              'Issues log: only the real issues from the Part B brief. For each one give impact, action taken, owner, date and status.',
              'Quality review: did the project meet its quality standards? Give evidence such as tests passed, sign-offs or defects.',
              'Lifecycle review: what went well or badly at each stage?',
              'Lessons learned: what you would do differently on a future project and why.',
            ],
          },
          { kind: 'callout', tone: 'warn', title: 'Do not invent issues', text: 'Only include problems that are actually in the Part B brief. Use the real names, dates and numbers.' },
        ],
      },
      {
        id: 'u3-email',
        chapter: 'Part B · Activity 4 — Sponsor email',
        kicker: '22 marks · about 1 hour 15 minutes',
        title: 'Write the sponsor email',
        lead: 'The sponsor email is your final report to the client. It must evaluate the project, not just describe it.',
        visual: 'email-build',
        body: [
          {
            kind: 'bullets',
            items: [
              'Use `Email.rtf`. Include a subject line naming the project and purpose, and greet the named sponsor.',
              'State the final cost and justify any overspend or underspend.',
              'Evaluate how the project performed against each success criterion, with evidence.',
              'Evaluate project management across the lifecycle: planning, monitoring, control and communication.',
              'Explain lessons learned and what you would transfer to future projects, then give clear recommendations and a professional sign-off.',
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Evidence beats adjectives', text: 'Use numbers and facts from the scenario: final cost, percentage of staff trained, defects, dates and test results.' },
        ],
      },
      {
        id: 'u3-final',
        chapter: 'Finish',
        kicker: 'Last 10 minutes',
        title: 'Submission checklist',
        lead: 'Check every file, format and name before you submit. Part A and Part B are submitted together.',
        visual: 'u3-final',
        body: [
          {
            kind: 'bullets',
            items: [
              'Part A files: `activity1PID_…`, `activity2gantt_…`, `activity2resource_…`, `activity2cost_…` (all PDF).',
              'Part B files: `activity3checkpoint_…`, `activity4email_…` (all PDF).',
              'Folder named with `_U3A` for Part A and `_U3B` for Part B, using the naming convention in the paper.',
              'Every template section filled, every table complete, totals checked, authentication sheet ready.',
            ],
          },
          { kind: 'callout', tone: 'tip', title: 'Use the same facts everywhere', text: 'If the budget or go-live date changed in Part B, update it consistently across the checkpoint report and email.' },
        ],
      },
    ],
  },
}
