# Presentation landing page checks

Scope: the new presentation entry page and its integration with the existing dashboard. This is not a rerun of the complete dashboard QA suite.

- PASS — `/` opens the presentation; `/overview` opens the dashboard; the sidebar returns to `/presentation`.
- PASS — content follows background/objectives, dataset/audit, engineering/mining/evaluation, dashboard demonstration, then verification. No team-member assignments are displayed.
- PASS — TypeScript and production build: `npm run build`.
- PASS — artifact consistency: `npm run check:data` (JSON, row units, coverage, training shares, confusion matrices, SQLite and camera mapping).
- PASS — dark/light layout visually inspected at 1440px and 768px; additional dark checks at 1024px and 390px. No document horizontal overflow at these widths.
- PASS — chapter navigation, direct chapter URL, theme switching, dashboard round-trip and keyboard-operated demonstration tabs.
- PASS — checklist selection and notes survive the dashboard round-trip within the tab session. JSON download inspected: manual status, route and entered notes are preserved. Reset clears the checklist.
- PASS — no browser console warnings or errors during the landing-page checks.
- PASS — `git diff --check`.

Visual evidence is saved locally under ignored `web/qa/landing-{dark,light}-{1440,768}.png`.

Displayed figures and recorded check statuses come from the existing source artifacts. Browser inference and SQL sample limitations remain explicit. Manual checklist selections are not presented as automated test results. Raw data, models and pipeline outputs were not modified. No commit or deployment was made.

The existing dashboard browser-QA script now starts at `/overview`, since the root is the presentation. That full suite was not rerun for this landing-page change.
