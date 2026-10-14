# RUNBOOK — Delhi Traffic DMDW Project in One Day (Codex app)

Follow the steps in order. Each step tells you **what to do**, **what to paste into Codex**, and **what to check** before moving on.
Don't skip the checks. They're where you catch the mistakes that would otherwise end up in your report.

---

## 0. Words you will see

| Term | Meaning in this project |
|---|---|
| Raw data | The original files from the dataset. Never edited. |
| Camera-minute | One row = one camera's average density during one minute. This is the main table. |
| Feature | An input column for the model (for example, the density 5 minutes ago). |
| Target / label | What we predict: LOW / MEDIUM / HIGH stop density 5 minutes later. |
| Train / Val / Test | Earliest 60% of dates to learn from, the next 20% to tune settings, the last 20% for the final score (used once). |
| Leakage | When the model accidentally sees future information. It makes results look falsely good. |
| Artifact | A JSON file of results. The report and dashboard take their numbers only from these files. |
| Parquet | A compact, fast table file (like a CSV, but smaller and faster). |
| Commit | Saving a checkpoint of your files in git. |

---

## 1. Install the tools (≈20 min, once)

Install these, then restart your computer:

1. **Python 3.11 or 3.12**: python.org. On Windows, tick **"Add python.exe to PATH"** during install.
2. **Git**: git-scm.com (accept the defaults).
3. **Node.js LTS**: nodejs.org (needed for the dashboard).
4. **Codex app**: sign in with your ChatGPT account.
5. Accounts: **GitHub** (github.com), **Vercel** (vercel.com, sign up with GitHub), **Overleaf** (overleaf.com, for the report PDF).

Check them in a terminal (Windows: PowerShell; Mac: Terminal):
```
python --version
git --version
node --version
```
Each command should print a version number.

---

## 2. Create the project folder (≈10 min)

1. Unzip `delhi-traffic-starter.zip` somewhere simple, for example `C:\projects\delhi-traffic` or `~/projects/delhi-traffic`.
2. Download `DelhiTrafficDensityDataset.zip` from
   https://github.com/delhi-trafficdensity-dataset/delhi-trafficdensity-dataset.github.io
   (open the file in the repo → **Download raw file**).
3. Put that zip **inside `data/raw/`** without renaming or unzipping it.
4. Open a terminal **in the project folder** and run:
```
git init
git add .
git commit -m "Starter structure"
```
(If git asks for your name and email, run `git config --global user.name "Your Name"` and `git config --global user.email "you@example.com"`, then repeat the commit.)

5. In the **Codex app**, add or open the project and choose the `delhi-traffic` folder.

### Folder structure at the start
```
delhi-traffic/
├── AGENTS.md            ← rules Codex reads automatically
├── PROJECT_SPEC.md      ← full technical plan (phases, outputs, checks)
├── RUNBOOK.md           ← this file (for you)
├── README.md
├── requirements.txt     ← Python libraries
├── .gitignore           ← keeps big data out of git
├── data/
│   ├── raw/             ← put DelhiTrafficDensityDataset.zip here (never edited)
│   ├── interim/         ← unzipped / temporary files
│   └── processed/       ← clean tables (parquet)
├── src/                 ← Python scripts, one per phase
├── artifacts/           ← results as JSON (single source of truth)
├── charts/              ← PNG charts for the report
├── models/              ← saved trained models
├── sql/                 ← warehouse schema + queries
├── notebooks/           ← optional experiments
├── web/                 ← dashboard (React)
└── report/
    └── figures/
```
The `.gitkeep` files only make git keep the empty folders. You can ignore them.

### Folder structure at the end (what "done" looks like)
```
delhi-traffic/
├── AGENTS.md  PROJECT_SPEC.md  RUNBOOK.md  README.md  requirements.txt  .gitignore
├── warehouse.db
├── .venv/                              (Python environment, not committed)
├── data/
│   ├── raw/DelhiTrafficDensityDataset.zip
│   ├── interim/<unzipped daily files>
│   └── processed/
│       ├── camera_minute.parquet
│       ├── features.parquet
│       └── predictions.parquet
├── src/
│   ├── common.py                       (shared helpers, optional)
│   ├── phase1_inspect.py
│   ├── phase2_clean_aggregate.py
│   ├── phase3_eda.py
│   ├── phase4_split.py
│   ├── phase5_features.py
│   ├── phase6_models.py
│   ├── phase7_warehouse.py
│   └── export_web.py
├── artifacts/
│   ├── checksums.json  dataset_profile.json  sample_rows.csv
│   ├── cleaning_audit.json  eda.json  split.json
│   ├── thresholds.json  class_balance.json
│   ├── kmeans.json  validation_grid.json  metrics.json
│   └── query_results.json
├── charts/
│   ├── eda_*.png  (timeline, histograms, hourly, heatmaps, coverage)
│   ├── model_elbow.png  model_silhouette.png  model_cluster_scatter.png
│   ├── model_confusion_*.png  model_comparison.png  model_timeline.png
│   └── star_schema.png
├── models/  scaler.joblib  kmeans.joblib  knn_a.joblib  knn_b.joblib
├── sql/     schema.sql  queries.sql
├── web/
│   ├── package.json  vite.config.*  index.html
│   ├── public/data/   (exported JSON + warehouse_small.db)
│   └── src/           (React pages and components)
└── report/
    ├── report.tex
    └── figures/       (copies of charts/*.png)
```

---

## 3. How to work in the Codex app

- Use **one thread called "Pipeline"** for Phases 1–8. Set it to **Local** mode, because it needs your data files.
- Send **one prompt per phase**. Wait until it finishes.
- Read its summary and the printed CHECKS against the table below.
- Look at the diff in the app to see which files it created.
- If everything looks right, **commit** from a terminal:
  ```
  git add .
  git commit -m "Phase N done"
  ```
  The `.gitignore` file keeps the big data files out automatically.
- If something is wrong, reply in the same thread:
  `Check X looks wrong: <paste what you saw>. Investigate from the data, fix, and rerun this phase only.`
- If a thread gets very long or confused, start a new Local thread. Everything it needs is in the files.

---

## 4. The phases: prompts and what to check

### Phase 1: Inspect one daily file (≈30 min)
**Paste:**
> Read AGENTS.md and PROJECT_SPEC.md. Create the .venv and install requirements.txt. Unzip data/raw/DelhiTrafficDensityDataset.zip into data/interim/ (keep the zip untouched). List what was extracted. Then execute Phase 1 on ONE daily file only. Print the CHECKS and explain in plain language what the data looks like. Stop.

**Check:**
- [ ] The column names make sense: a timestamp, a camera ID, a queue density and a stop density (or similar).
- [ ] Times converted to India time run about **07:00 to 22:00**. If they show 01:30 to 16:30, the timezone is wrong.
- [ ] Rows per second: write down the number. It decides how big everything is.
- [ ] Stop > queue count: the source claims 0. Write down the real number.
- [ ] Missing values and duplicates: write down the numbers.
- [ ] `artifacts/dataset_profile.json` and `sample_rows.csv` exist. The sample becomes the "sample table" in your report.

### Phase 2: Clean and aggregate (≈45 min)
**Paste:**
> Execute Phase 2 on the SAME single day first. Print the CHECKS. Stop.

Check the result, then **paste:**
> Looks correct. Now run Phase 2 on ALL days (--all). Print the CHECKS. Stop.

**Check:**
- [ ] The audit shows rows in, rows removed and rows flagged, each with a reason.
- [ ] Minutes per camera per day: about **900** for a full 07:00–22:00 day (15 h × 60).
- [ ] The number of days matches what the source says (about 40), or note the difference.
- [ ] No heavy-traffic rows were removed just for being extreme.

### Phase 3: Explore the data (≈30 min)
**Paste:**
> Execute Phase 3. Save the charts, then describe in 5–8 bullet points what patterns they show (peak hours, camera differences, data quality). Stop.

**Check:**
- [ ] Open the PNGs in `charts/`. They should be readable, with labelled axes and titles.
- [ ] The source says approaches 1 and 2 peak in the morning and evening, and approach 3 (cameras 5 and 6) rises through the day. Do your charts agree?

### Phase 4: Split by date (≈10 min)
**Paste:**
> Execute Phase 4. Print the boundary dates and row counts. Stop.

**Check:**
- [ ] Train dates all come **before** val dates, which all come **before** test dates.
- [ ] No date appears in two partitions.

### Phase 5: Features and labels (≈30 min)
**Paste:**
> Execute Phase 5. Print the CHECKS, the frozen thresholds, and the class balance per partition. Show 5 example rows with their timestamps, lag timestamps and target timestamp. Stop.

**Check:**
- [ ] In the example rows, the target time = current time **+ 5 min** and the lag-5 time = current time **− 5 min**.
- [ ] The thresholds came from **train only**.
- [ ] LOW, MEDIUM and HIGH are each about one-third of train. Val and test can differ, which is fine and worth reporting.

### Phase 6: K-Means and KNN (≈1.5 h)
Send this as two prompts so each part is easier to review.

**Paste (6a):**
> Execute the K-Means part of Phase 6 only. Show inertia and silhouette for k=2..6, recommend k with reasons, and show centroids in original density units. Suggest regime names. Stop.

Read the centroids. If the names make sense (for example, low density for "free-flow"), **paste (6b):**
> Use k=<chosen>. Name the regimes <names>. Execute the rest of Phase 6: baselines, KNN-A, KNN-B, validation grid, then the one-time test evaluation. Print the final comparison table. Stop.

**Check:**
- [ ] The validation table covers all 10 settings (5 neighbour counts × 2 weightings) for both KNN models.
- [ ] The test table compares **Majority, Persistence, KNN-A and KNN-B** on accuracy, macro-F1 and HIGH recall.
- [ ] If persistence wins or KNN-B doesn't help, that's a valid result. Keep it and report it honestly.
- [ ] The confusion matrix and timeline charts exist.

### Phase 7: Data warehouse (≈30 min)
**Paste:**
> Execute Phase 7. Build warehouse.db, run all queries in sql/queries.sql, and print each query with its first 10 result rows. Create the star schema diagram. Stop.

**Check:**
- [ ] There are 5 tables and the row counts look reasonable. FactTrafficMinute should match your camera-minute count.
- [ ] Each query returns sensible numbers.

### Phase 8: Export for the website (≈15 min)
**Paste:**
> Execute Phase 8 (export_web.py). Print the file sizes in web/public/data/. Stop.

**Check:**
- [ ] The total size is under about 20 MB.

**Then commit:**
```
git add .
git commit -m "Pipeline complete"
```
**Freeze the numbers from here on. Don't rerun Phases 1–7.**

---

## 5. Dashboard and report (in parallel, ≈3 h)

Run these as two separate **Worktree** threads in the Codex app. Each one gets its own copy of the committed files, so they don't clash.

### Thread "Dashboard" (Worktree)
**Paste:**
> Read AGENTS.md and the "Dashboard" section of PROJECT_SPEC.md. Build a static React + Vite + Recharts app in web/ with the 8 modules. Read ALL numbers from web/public/data/*. Implement the live predictor as KNN in JavaScript using the exported scaler and knn_sample.json, and show the 5 nearest neighbours. Add a SQL explorer with sql.js on warehouse_small.db, with preset queries. Use a clean, professional design. Run `npm install` and `npm run build` and fix all errors. Stop.

Then tell it to run `npm run dev` and open the local link it gives you to try the dashboard.

### Thread "Report" (Worktree)
**Paste:**
> Read AGENTS.md and the "Report outline" in PROJECT_SPEC.md. Write report/report.tex in a formal academic style with: title page (KIIT, DMDW6, team names placeholder), certificate page, table of contents, executive-summary number strip, and all sections. Copy charts/*.png into report/figures/. Use ONLY numbers from artifacts/*.json. If a number is missing, write \textbf{TODO} instead of guessing. Include a worked K-Means example and a worked KNN example using real rows. Stop.

### Merge both threads
Use the app's option to bring each worktree's changes back to your main folder, then commit:
```
git add .
git commit -m "Dashboard and report"
```

---

## 6. Deploy the dashboard publicly (≈20 min)

1. On GitHub, create a **new empty repository** (no README).
2. In a terminal in the project folder, run (replace the URL with your repository's):
```
git remote add origin https://github.com/<you>/delhi-traffic.git
git branch -M main
git push -u origin main
```
3. On vercel.com: **Add New → Project → Import** your repository.
   - **Root Directory:** `web`
   - Framework: **Vite** (detected automatically)
   - Click **Deploy**.
4. You'll get a link like `https://delhi-traffic-xxx.vercel.app`. Put it in the report and on the dashboard's footer.

Every later `git push` redeploys the site automatically.

---

## 7. Build the report PDF (≈30 min)

1. Overleaf → **New Project → Upload Project** → upload a zip of the `report/` folder.
2. Click **Recompile**.
3. Search the PDF for **TODO** and fill each one from `artifacts/*.json`, or ask the Report thread to do it.
4. Add the Vercel link, team names, roll numbers and supervisor.
5. Download the PDF.

**Final audit prompt (new Local thread):**
> Do not edit anything. List every number in report/report.tex and the artifacts JSON key it came from. Flag any number without a source, any mismatch, and any sign of data leakage in src/. Stop.

---

## 8. Suggested timeline

| Time | Step |
|---|---|
| 0:00–0:40 | Sections 1–2 (install and set up) |
| 0:40–1:10 | Phase 1 |
| 1:10–2:00 | Phase 2 |
| 2:00–2:30 | Phase 3 |
| 2:30–3:15 | Phases 4–5 |
| 3:15–4:45 | Phase 6 |
| 4:45–5:30 | Phases 7–8, commit, freeze |
| 5:30–8:30 | Dashboard and report threads in parallel |
| 8:30–9:00 | Deploy to Vercel |
| 9:00–10:00 | PDF, TODOs, final audit |

---

## 9. When something breaks

| Problem | Fix |
|---|---|
| `python` not found (Windows) | Reinstall Python with "Add to PATH" ticked, or use `py` instead of `python`. |
| Codex runs out of memory on all days | Tell it: "Process the files day by day and append to the parquet; never load all raw files at once." |
| KNN is very slow | Tell it: "Use a stratified training sample of 200k rows and record the size in metrics.json." |
| Worktree thread can't find data | That's expected. Worktree threads use only committed files (artifacts, charts, web data). Run data steps in the Local thread. |
| Vercel build fails | Copy the error from the Vercel build log into the Dashboard thread: "Fix this build error". |
| Numbers in the report differ from the dashboard | Both must read the same artifacts. Run the final audit prompt. |
