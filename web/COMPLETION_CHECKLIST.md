# Dashboard completion audit

Initial audit: all non-Overview destinations render one shared review gate in App.tsx. No fabricated sample arrays were found; manifest.ts is a stale generated inventory. Shared missing-value labels and command-search text also need replacement. Frozen artifacts and models must remain byte-identical.

| Section | Component/panel | Current state (stub/partial/done) | Data file + key needed | Data exists? (Y/N) |
| --- | --- | --- | --- | --- |
| Overview | Overview, KPI, pipeline, coverage | done | metrics.json/models; eda.json | Y |
| Dataset & Schema | columns, scope, licence, coverage | done | dataset_profile.json; coverage_matrix.json | Y |
| Cleaning Audit | policy, flags, retention | done | cleaning_audit.json/per_camera_file; cleaning_rows.json | Y |
| Traffic Patterns | time series, hourly, heatmap, histograms | done | eda_timeseries.json; hourly_profile.json; histograms.json | Y |
| Features & Labels | dictionary, split, thresholds, target | done | feature_dictionary.json; target_histogram.json | Y |
| Traffic Regimes (K-Means) | diagnostics, centroids, scatter, shares, worked example | done | kmeans_scatter_sample.json; regime_by_hour.json; worked_examples.json | Y |
| Prediction Models (KNN) | comparison, grid, confusion, class metrics, example | done | metrics.json; validation_grid.json; worked_examples.json | Y |
| Prediction Timeline | all test days/cameras, four models | done | timeline.json | Y |
| Live Predictor | sample inference, controls, neighbours, verification | done | knn_sample.json; kmeans_model.json; predictor_checks.json | Y |
| Star Schema | interactive tables, columns, relationships | done | schema_meta.json | Y |
| SQL Explorer | local WASM, presets, editor, results/chart | done | queries.sql; warehouse_small.db; sql-wasm.wasm | Y |
| Exports & Downloads | manifest, zip, Markdown report, charts | done | manifest.json; summary.md | Y |
| Methodology & About | methods, limitations, provenance | done | existing artifacts and reference notes | Y |
| How to read this dashboard | tutorial, glossary, FAQs | done | methodology.json | Y |
| Global controls | command search, filters, theme | done | route metadata; split.json | Y |

Unavailable source evidence: the artifacts do not record the pipeline execution timestamp; no existing academic PDF is assumed. These are disclosed explicitly, not fabricated.

## Implementation and build evidence

- Batch A: Overview, Dataset, Cleaning and Patterns implemented; TypeScript/Vite build passed.
- Batch B: Features, Regimes, Models and Timeline implemented; TypeScript/Vite build passed.
- Batch C: sample predictor, interactive schema and local SQL implemented; TypeScript/Vite build passed.
- Batch D: manifest downloads, ZIP, reader guide and global controls implemented; TypeScript/Vite build passed.
- Browser acceptance and per-download results are recorded in qa-browser.json; numerical reconciliation in qa-evidence.json.
- Every source artifact and model remains unchanged; export uses only processed/frozen outputs. No training runs.

## Final acceptance

All rows are done with data present. Final build and data checks passed. Browser verification passed 56 route/theme/viewport cases, 193 download controls and 11 interactions with zero console errors/warnings. See [COMPLETION_EVIDENCE.md](COMPLETION_EVIDENCE.md) for every download result, numerical reconciliation, size budget and deployment settings.
