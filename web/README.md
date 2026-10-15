# Delhi Traffic Intelligence — Overview review

React + Vite + TypeScript, Recharts, sql.js and JSZip. Static files only; no backend. No UI kit.

## Run

From `web/`: `npm ci`, then `npm run dev`. Build with `npm run build`; check exported-data consistency with `npm run check:data`.

Vercel: select **web** as the root directory, Vite as the framework, `npm run build` as the build command and `dist` as the output. Hash routing allows direct section URLs without an SPA rewrite that could mask missing data files.

## Current milestone

Only Overview and its shared shell are implemented pending design approval. Navigation to later sections shows an explicit review gate. Both themes, responsive sidebar/drawer, command search, scoped coverage filters, source captions, panel CSV/JSON, chart PNG, pipeline details and a client-side report bundle are available. The bundle contains existing exported data plus generated Markdown/JSON summaries. No model fitting or pipeline phases are rerun.

`REFERENCE_NOTES.md` records the rendered reference study and future parity plan. `DATA_MAP.md` lists every source file and nested key. To refresh the inventory/contracts after exports change, run `../.venv/Scripts/python.exe scripts/inventory.py` from this directory. The generated TypeScript contracts describe the current JSON; the loader checks HTTP/JSON failures and renders missing-file states. They are not a general-purpose runtime schema validator.

## Scope and interpretation

- Source records count wide epoch rows. Cleaning separately counts camera observations.
- Camera/approach/partition filters affect clean camera-minutes, observed days/cameras and coverage. Raw totals, train regimes, pipeline totals and saved test scores stay global and say so.
- “Best KNN” compares already-saved test scores descriptively. It does not retune or select a model on test.
- Regime mosaic areas represent training shares. Forecast classes have separate fixed semantic colours.
- Artifact run timestamp is absent. Filesystem modification dates are deliberately not substituted.
- The browser database is systematically sampled. Full-warehouse totals come from warehouse audit/query artifacts.
- The source profile inspects one day. It cannot establish all-day validity by itself.
- Fonts load from Google Fonts with a system fallback. All data, computation and chart exports stay local to the browser.

## Remaining after review

Implement the remaining analysis pages, reader guide, full artifact library, live KNN and SQL UI; add available CSV/chart/report assets to the export library; complete reference parity and final responsive/download checks. No PDF is currently exported.
