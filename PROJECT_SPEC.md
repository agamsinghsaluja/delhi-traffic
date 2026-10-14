# PROJECT_SPEC.md — Delhi Traffic: K-Means Regimes + KNN 5-Minute Prediction + Warehouse

RULE 0: Never invent numbers. Every statistic must come from a file in artifacts/.
RULE 1: One phase per prompt. Run it, print its CHECKS, stop.
RULE 2: Never modify data/raw/.

## Objective
Analyse traffic patterns at one monitored Delhi intersection (6 cameras, 3 approaches) and predict
relative LOW / MEDIUM / HIGH stop density 5 minutes ahead, per camera.
Unit of observation: one camera during one minute. Cameras kept separate.

## Dataset
- Source: Delhi Traffic Density Dataset — https://delhi-trafficdensity-dataset.github.io/
  (DelhiTrafficDensityDataset.zip in the GitHub repo)
- Claimed by source (MUST VERIFY in Phase 1): Sep–Dec 2020, 40 full days, 07:00–22:00,
  6 cameras (approach1 = cam1,2; approach2 = cam3,4; approach3 = cam5,6), epoch timestamps,
  "no missing data", "stop <= queue always"; sampling described as per-second and as "12 recordings per second".
- Licence: check repo; record finding in dataset_profile.json.

## Phases

### Phase 1 — Inspect ONE daily file
Outputs: artifacts/dataset_profile.json, artifacts/sample_rows.csv (20 rows), artifacts/checksums.json (SHA-256 of raw files).
CHECKS: file list + sizes; columns + dtypes; row count; rows-per-second distribution;
epoch → Asia/Kolkata min/max time (expect ~07:00–22:00); camera IDs; queue/stop min/max/mean;
null count; exact duplicates; conflicting duplicates (same camera+timestamp, different values);
count of stop > queue; 10 largest timestamp gaps per camera.

### Phase 2 — Clean + aggregate (ONE day first; then rerun with --all for all days)
Steps: parse ts (IST) → sort camera,ts → drop exact dups → flag conflicting dups → flag out-of-range
values → flag stop>queue → aggregate to minute.
Per camera-minute: queue_mean, stop_mean, queue_std, stop_std, n_valid, coverage = n_valid / expected_per_minute.
Usable minute: coverage >= 0.8 (record in audit).
DO NOT drop heavy-traffic statistical outliers.
Outputs: data/processed/camera_minute.parquet, artifacts/cleaning_audit.json.
CHECKS: audit table (rows in, removed/flagged per reason, minutes kept/dropped per camera);
rows per camera per day; assert no duplicate (camera, minute).

### Phase 3 — EDA
Charts: densities over one day (all cams); histograms queue/stop; mean density by hour × camera;
hour × date heatmap per approach; coverage per day/camera.
Outputs: charts/eda_*.png, artifacts/eda.json (hourly means, peak hours per camera, summary stats).

### Phase 4 — Chronological split
Sort unique dates; first 60% train, next 20% val, last 20% test (whole dates only).
Outputs: artifacts/split.json (date lists, row counts).
CHECKS: assert no date in two partitions; print boundary dates.

### Phase 5 — Features + target
Segments: per camera, a new segment starts whenever consecutive minutes differ by != 1 minute.
Features: q_now, s_now, q_lag1, s_lag1, q_lag5, s_lag5, q_roll5, s_roll5 (trailing incl. now),
dq5 = q_now - q_lag5, ds5 = s_now - s_lag5, q_std, s_std, hour_sin, hour_cos, is_weekend, camera one-hot.
Target: stop_mean at exactly t+5 min (same camera, same segment, same partition); otherwise drop the row.
Thresholds: 33rd/67th percentiles of TRAIN target → frozen → applied to val/test.
Outputs: data/processed/features.parquet, artifacts/thresholds.json, artifacts/class_balance.json.
CHECKS: assert target_ts - ts == 5 min; assert lag ts == ts - k min; class balance per partition.

### Phase 6 — Models
K-Means: features [q_now, s_now, q_std, s_std, dq5, ds5]; StandardScaler fit on TRAIN only;
k = 2..6, n_init=10, random_state=42; inertia + silhouette (sample 20k rows if slow);
choose k by silhouette + interpretability; centroids inverse-transformed to original units;
regime names given AFTER inspecting centroids.
Charts: elbow, silhouette vs k, queue-vs-stop scatter coloured by cluster, regime share by hour.
Baselines: majority (train mode); persistence (class of s_now under frozen thresholds).
KNN-A: scaled traffic + time features. KNN-B: KNN-A + distances to each centroid (NOT cluster id).
Grid: n_neighbors ∈ {3,5,7,11,15} × weights ∈ {uniform, distance}; select by VAL macro-F1.
(If training rows > 300k, use a stratified train sample and record its size.)
Final: refit chosen configs on TRAIN, evaluate ONCE on TEST.
Metrics: accuracy, macro-F1, per-class precision/recall, confusion matrix, HIGH recall,
fit time, predict time per 1k rows, train size.
Outputs: artifacts/kmeans.json, artifacts/validation_grid.json, artifacts/metrics.json,
data/processed/predictions.parquet, models/*.joblib, charts/model_*.png
(confusion matrices, model comparison bar, predicted-vs-actual timeline for one test day/camera).
Report honestly if KNN-B <= KNN-A or if persistence wins.

### Phase 7 — Warehouse (SQLite star schema) → warehouse.db
DimDate(date_key, date, day_of_week, is_weekend, month, partition)
DimTime(time_key, hour, minute, time_band)
DimCamera(camera_key, camera_id, approach, view)
FactTrafficMinute(date_key, time_key, camera_key, queue_mean, stop_mean, queue_std, stop_std, n_valid, coverage, cluster_id, regime_name)
FactPrediction(date_key, time_key, camera_key, model_name, predicted_class, actual_class, correct)
Queries in sql/queries.sql: avg density by hour; regime frequency by approach/hour; weekday vs weekend;
accuracy/errors by camera; HIGH-class misses by hour.
Outputs: warehouse.db, sql/schema.sql, sql/queries.sql, artifacts/query_results.json, charts/star_schema.png.

### Phase 8 — Web export
src/export_web.py → web/public/data/: all artifacts JSON, kmeans centroids + scaler mean/scale,
knn_sample.json (~5k stratified train rows, scaled features + labels), timeline sample,
warehouse_small.db (< 15 MB; aggregate/subsample if needed).

## Dashboard (React + Vite + Recharts + sql.js, static, Vercel)
1 Overview & data audit (pipeline arrow) · 2 EDA · 3 Cluster explorer · 4 Live predictor (JS KNN, shows 5 neighbours)
· 5 Model comparison · 6 Prediction timeline · 7 SQL explorer (sql.js) · 8 Downloads (CSV/JSON)

## Report outline (LaTeX, same style as the reference report)
Title, certificate, contents, executive-summary number strip, abstract; 1 Introduction; 2 Problem; 3 Objectives;
4 Dataset (verified stats, licence, checksum); 5 Pipeline; 6 Cleaning policy + audit; 7 EDA; 8 Features & target
(leakage controls); 9 K-Means + worked example; 10 KNN + worked example; 11 Baselines & test results;
12 Warehouse + star schema + queries; 13 Dashboard; 14 Discussion; 15 Threats to validity; 16 Conclusion & future scope; References.
Worked examples use REAL rows from artifacts.
