# Delhi Traffic Intelligence

Static React + Vite + TypeScript dashboard with Recharts, sql.js and JSZip. All sections are implemented using frozen pipeline outputs; no backend or runtime access outside `web/public/` is required. Existing layout and theme tokens are retained.

## Run and deploy

From `web/`, run `npm ci`, `npm run build`, then `npm run preview`. For development use `npm run dev`.

Vercel settings: **Root directory = web**, **Framework = Vite**, **Build command = npm run build**, **Output directory = dist**. `vercel.json` supplies the SPA rewrite for BrowserRouter deep links and refreshes. Assets use the Vite base URL. The SQLite WASM binary is served locally from `public/sql-wasm.wasm`.

## Presentation entry point

The root URL opens the project presentation landing page. Its chapter order is background and objectives → dataset and audit → technical method and evaluation → dashboard demonstration → testing and verification. The existing dashboard starts at `/overview`; its **Project Presentation** navigation item returns to `/presentation`, an alias of the landing page. Both pages share the theme preference. Presentation statistics and recorded checks load from the same artifact JSON as the dashboard. The optional rehearsal checklist and issue notes persist within the browser tab's session and export as explicitly manual checklist JSON.

## Refresh exports

From the repository root run `.venv/Scripts/python.exe src/export_web.py`. The script reads processed Parquet, saved models, SQL, charts and artifacts; it never fits a model, touches raw data, or changes artifacts/models. It verifies frozen-file hashes, runs warehouse integrity checks and prints every data-file size. Derived JSON is rounded to four decimals; copied source artifacts retain their exact precision. Total `public/data/` must stay below 25,000,000 bytes and its SQLite file below 15,000,000 bytes.

Charts live in `public/charts/`. The complete cleaned CSV is gzip compressed at `public/camera_minute.csv.gz`. `public/data/manifest.json` drives download cards and the complete ZIP. No academic PDF or pipeline execution timestamp was present; both omissions are disclosed in the UI.

## Verification

- `npm run check:data`: existing artifact/warehouse consistency checks.
- `npm run check:completion`: predictor agreement on 20 deterministic test rows, exact Overview metric reconciliation, file-format/size validation, all five SQL presets, and size budget. Writes `qa-evidence.json`.
- Start `npm run preview -- --port 4173`, then `npm run check:browser`: Playwright uses installed Microsoft Edge, checks all routes at 1440px and 768px in both themes, downloads panel CSV/JSON/PNG and library assets, validates ZIP contents, and exercises filters, SQL, inference, schema and search. Writes `qa-browser.json`, `qa-screenshots/` and ignored `qa-downloads/`.
- `COMPLETION_CHECKLIST.md` records the initial audit, section completion and final evidence.

The browser predictor uses a stratified 5,000-row TRAIN sample. JS matches the Python sample reference on all 20 verification rows for both variants. Agreement with the frozen full-training model is separately reported (KNN-A 85%; KNN-B 80%); this approximation must not be confused with test accuracy or full-model replication.

Global camera, approach and partition filters apply to observational data. Saved model scores, train-fit centroids, configuration selection and single-day source inspection keep their labelled scope. SQL executes the user's query on the sampled database; live inference has separate scenario inputs. Search/sort within evidence tables is preserved in panel data exports; charts retain their labelled context.

`REFERENCE_NOTES.md` preserves the original reference inspection and milestone history. `src/data/resources.ts` defines typed compact table exports; `artifacts.generated.ts` preserves the source-artifact contracts. Source captions identify each panel's evidence. Loading, filtered-empty and error states are explicit.
