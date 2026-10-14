# AGENTS.md (Codex reads this automatically)
Project: Delhi traffic — K-Means traffic regimes + KNN 5-minute stop-density prediction + SQLite warehouse.
Full spec: PROJECT_SPEC.md — read it before every task.

## Environment
- Python venv at .venv (if missing: `python -m venv .venv`, then install requirements.txt). Always use the venv interpreter.
- Raw data: data/raw/ — READ-ONLY. Never edit, move, or delete anything inside it.

## Where outputs go
- data/interim/   : unzipped / per-day intermediate files
- data/processed/ : camera_minute.parquet, features.parquet, predictions.parquet
- artifacts/      : ALL metrics as JSON (single source of truth for numbers)
- charts/         : PNG charts, 300 dpi, descriptive names
- models/         : joblib files
- sql/            : schema.sql, queries.sql   |  warehouse.db at repo root
- src/            : one script per phase (phase1_inspect.py … phase7_warehouse.py, export_web.py)
- web/            : React + Vite dashboard (static, no backend)
- report/         : report.tex + figures/

## Rules
1. ONE phase per task. Run the script, print that phase's CHECKS, stop and summarise in plain language.
2. Never invent numbers; all stats come from artifacts/*.json.
3. Split by whole DATES in time order (60/20/20). Never random split.
4. Fit scaler, K-Means and percentile thresholds on TRAIN only.
5. Lags/targets only inside continuous camera segments (consecutive minutes, no gaps).
6. Never use future values as features. Never drop heavy-traffic outliers.
7. Scripts must re-run from scratch with `python src/<script>.py` and print the files they wrote.
8. Do not commit; leave changes for review.
