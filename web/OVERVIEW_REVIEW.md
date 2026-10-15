# Overview review checkpoint

The requested initial milestone is complete. The remaining pages must follow the user's review of this Overview design.

## Delivered

- Rendered-reference study in `REFERENCE_NOTES.md`, including every sidebar section and export format.
- Complete file/key inventory in `DATA_MAP.md`; generated TypeScript contracts and typed JSON, SQL-text and sql.js database loaders.
- Dark-default navy glass and frosted pastel themes, shared tokens, fixed semantic/regime/camera palettes.
- Responsive grouped navigation, compact sidebar, mobile drawer, command search, camera/approach/partition controls, persisted appearance preference.
- Overview KPIs, clickable pipeline with count/unit explanations, artifact-derived executive summary, proportional training-regime mosaic, test macro-F1 chart, key findings, scoped coverage chart and recorded leakage controls.
- Source caption and CSV/JSON export on every panel, PNG chart exports, client-side ZIP containing all existing public/data exports and generated Markdown/JSON summaries.
- Vite build and Vercel configuration with `web/` as deployment root. No publication or commits.

## CHECKS

- `npm run build`: passed, including strict TypeScript compilation; no build warnings after chunk splitting.
- `npm run check:data`: passed. Reconciles source row units, each camera/partition coverage total, training shares/counts, test confusion-matrix totals, SQLite integrity and camera/approach mapping.
- Both themes visually inspected at 1440, 1024 and 768 CSS pixels. Production DOM checks found no horizontal overflow or clipped panel boxes.
- Production browser console: no errors or warnings after chart container sizing fix.
- Every panel CSV and JSON download exercised in the browser and parsed locally. Every chart PNG validated. Production PNG and ZIP download paths rechecked after final changes.
- Downloaded ZIP passes CRC verification and contains byte-identical copies of each file in `public/data/`, plus the generated summaries.
- Camera 3 / approach 2 / test selection reconciled with source data; global test metrics remained labelled and unchanged. Reset, drawer navigation, desktop collapse, command jump and pipeline detail interactions exercised.
- All rendered Overview panels have source captions. Screenshot and download QA evidence is saved in ignored `qa/`.
- Changes are confined to new dashboard files in `web/`; raw data and existing exported artifacts remain untouched.

## Deliberate limits

- Sidebar destinations beyond Overview show a review-gate message. They are not implemented yet.
- No artifact contains a last-pipeline-run timestamp; the sidebar says “Not available in artifacts”.
- There is no `public/report.pdf`. Existing repository chart PNGs and sample CSV are not yet copied into public exports. The current ZIP clearly describes its contents. Full export-library/report-format parity is a later milestone.
- Coverage filters operate on exported camera/date coverage. Training regime shares, pipeline totals and saved test metrics remain global, with their scopes stated next to them.
- The optional camera-to-approach convention used for filtering was verified against DimCamera in the exported database.
- The reference includes a reader guide and tutorial beyond the requested section list. Their counterpart is included as the planned “How to read this dashboard” destination.

## Review assets

Local development preview: http://127.0.0.1:5173/#/overview

Screenshots: `qa/overview-dark-1440.png`, `qa/overview-light-1440.png`, and corresponding `1024` / `768` files. The local development server is left running for the review checkpoint; the separate production QA server is stopped.
