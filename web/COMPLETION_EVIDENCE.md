# Deployment readiness evidence

All dashboard sections are complete. Existing theme and layout retained. No models retrained, no frozen artifacts modified, no commits created. The requested Overview footer text has been removed.

## Checks

- Final `npm run build`: PASS; zero TypeScript errors.
- `npm run check:data`: PASS.
- `npm run check:completion`: PASS.
- `npm run check:browser`: PASS; 56 route/viewport/theme checks, 193 download-button checks, 11 interaction checks, zero console errors or warnings.
- Screenshots: `qa-screenshots/`, all 14 routes at 1440px and 768px, dark and light. No page overflow; representative screenshots visually inspected.
- All 14 source-artifact JSON copies match their sources byte-for-byte.
- Total `web/public/data`: 19,191,774 bytes. SQLite sample: 8,605,696 bytes.

```powershell
rg -n -i "planned|coming soon|TODO|placeholder|lorem|Not implemented" web/src
```
Output: `0 matches` (rg exit code 1 means no matches).

## Predictor verification

| Model | Rows | JS vs Python same sample | JS vs frozen full model |
| --- | --- | --- | --- |
| KNN-A | 20 | 100% | 85% |
| KNN-B | 20 | 100% | 80% |

The browser searches 5,000 stratified TRAIN rows. Saved full-model predictions use all 128,160 training rows. Same-sample agreement verifies feature order, scaling, centroid distances and voting; full-model disagreement reflects the sample approximation. Verification rows are evenly spaced, not selected by outcome.

## Overview reconciliation

| Model | Overview macro-F1 | artifacts/metrics.json macro-F1 | Match |
| --- | --- | --- | --- |
| Majority | 0.15603447245430965 | 0.15603447245430965 | exact |
| Persistence | 0.7716537310785526 | 0.7716537310785526 | exact |
| KNN-A | 0.6321446928574428 | 0.6321446928574428 | exact |
| KNN-B | 0.6298574120628805 | 0.6298574120628805 | exact |

## SQL presets

| Query | Returned rows | Result |
| --- | --- | --- |
| average_density_by_hour | 15 | PASS |
| regime_frequency_by_approach_hour | 90 | PASS |
| weekday_vs_weekend | 12 | PASS |
| accuracy_errors_by_camera | 24 | PASS |
| high_class_misses_by_hour | 60 | PASS |

## Every download-button result

CSV/JSON panel downloads, PNG charts, scenario and stage exports, all manifest cards, Markdown report and both ZIP controls were exercised in the browser. ZIP contents were checked against the manifest.

| Control | Downloaded file | Bytes | Result |
| --- | --- | --- | --- |
| overview/raw-records/0 | raw-records.csv | 127 | PASS |
| overview/raw-records/1 | raw-records.json | 158 | PASS |
| overview/clean-camera-minutes/0 | clean-camera-minutes.csv | 859 | PASS |
| overview/clean-camera-minutes/1 | clean-camera-minutes.json | 2202 | PASS |
| overview/clean-camera-minutes/2 | clean-camera-minutes.png | 94942 | PASS |
| overview/observed-days/0 | observed-days.csv | 111 | PASS |
| overview/observed-days/1 | observed-days.json | 142 | PASS |
| overview/traffic-regimes/0 | traffic-regimes.csv | 106 | PASS |
| overview/traffic-regimes/1 | traffic-regimes.json | 137 | PASS |
| overview/best-knn-test-macro-f1/0 | best-knn-test-macro-f1.csv | 129 | PASS |
| overview/best-knn-test-macro-f1/1 | best-knn-test-macro-f1.json | 160 | PASS |
| overview/persistence-macro-f1/0 | persistence-macro-f1.csv | 112 | PASS |
| overview/persistence-macro-f1/1 | persistence-macro-f1.json | 143 | PASS |
| overview/pipeline/0 | pipeline.csv | 503 | PASS |
| overview/pipeline/1 | pipeline.json | 898 | PASS |
| overview/summary/0 | summary.csv | 585 | PASS |
| overview/summary/1 | summary.json | 644 | PASS |
| overview/regime-share/0 | regime-share.csv | 491 | PASS |
| overview/regime-share/1 | regime-share.json | 697 | PASS |
| overview/regime-share/2 | regime-share.png | 113414 | PASS |
| overview/model-performance/0 | model-performance.csv | 327 | PASS |
| overview/model-performance/1 | model-performance.json | 559 | PASS |
| overview/model-performance/2 | model-performance.png | 79434 | PASS |
| overview/key-findings/0 | key-findings.csv | 189 | PASS |
| overview/key-findings/1 | key-findings.json | 276 | PASS |
| overview/coverage/0 | coverage.csv | 859 | PASS |
| overview/coverage/1 | coverage.json | 2202 | PASS |
| overview/coverage/2 | coverage.png | 97902 | PASS |
| overview/integrity/0 | integrity.csv | 185 | PASS |
| overview/integrity/1 | integrity.json | 292 | PASS |
| dataset/source-column-schema/0 | source-column-schema.csv | 355 | PASS |
| dataset/source-column-schema/1 | source-column-schema.json | 770 | PASS |
| dataset/inspection-and-source-provenance/0 | inspection-and-source-provenance.csv | 13973 | PASS |
| dataset/inspection-and-source-provenance/1 | inspection-and-source-provenance.json | 20675 | PASS |
| dataset/coverage-matrix/0 | coverage-matrix.csv | 8555 | PASS |
| dataset/coverage-matrix/1 | coverage-matrix.json | 29618 | PASS |
| dataset/coverage-matrix/2 | coverage-matrix.png | 450542 | PASS |
| cleaning/cleaning-policy/0 | cleaning-policy.csv | 774 | PASS |
| cleaning/cleaning-policy/1 | cleaning-policy.json | 1103 | PASS |
| cleaning/before-and-after-cleaning/0 | before-and-after-cleaning.csv | 34210 | PASS |
| cleaning/before-and-after-cleaning/1 | before-and-after-cleaning.json | 132998 | PASS |
| cleaning/recorded-integrity-checks/0 | recorded-integrity-checks.csv | 250 | PASS |
| cleaning/recorded-integrity-checks/1 | recorded-integrity-checks.json | 426 | PASS |
| patterns/queue-and-stop-through-the-day/0 | queue-and-stop-through-the-day.csv | 10250 | PASS |
| patterns/queue-and-stop-through-the-day/1 | queue-and-stop-through-the-day.json | 30160 | PASS |
| patterns/queue-and-stop-through-the-day/2 | queue-and-stop-through-the-day.png | 102315 | PASS |
| patterns/hourly-density-profile/0 | hourly-density-profile.csv | 389 | PASS |
| patterns/hourly-density-profile/1 | hourly-density-profile.json | 1122 | PASS |
| patterns/hourly-density-profile/2 | hourly-density-profile.png | 93276 | PASS |
| patterns/density-heatmap/0 | density-heatmap.csv | 31263 | PASS |
| patterns/density-heatmap/1 | density-heatmap.json | 98989 | PASS |
| patterns/density-heatmap/2 | density-heatmap.png | 518632 | PASS |
| patterns/density-distributions/0 | density-distributions.csv | 304 | PASS |
| patterns/density-distributions/1 | density-distributions.json | 908 | PASS |
| patterns/density-distributions/2 | density-distributions.png | 70853 | PASS |
| patterns/peak-hours/0 | peak-hours.csv | 679 | PASS |
| patterns/peak-hours/1 | peak-hours.json | 1182 | PASS |
| features/chronological-date-split/0 | chronological-date-split.csv | 1248 | PASS |
| features/chronological-date-split/1 | chronological-date-split.json | 1904 | PASS |
| features/feature-dictionary-and-training-order/0 | feature-dictionary-and-training-order.csv | 1735 | PASS |
| features/feature-dictionary-and-training-order/1 | feature-dictionary-and-training-order.json | 3264 | PASS |
| features/frozen-target-thresholds/0 | frozen-target-thresholds.csv | 468 | PASS |
| features/frozen-target-thresholds/1 | frozen-target-thresholds.json | 823 | PASS |
| features/label-balance/0 | label-balance.csv | 662 | PASS |
| features/label-balance/1 | label-balance.json | 1146 | PASS |
| features/future-stop-density-distribution/0 | future-stop-density-distribution.csv | 303 | PASS |
| features/future-stop-density-distribution/1 | future-stop-density-distribution.json | 907 | PASS |
| features/future-stop-density-distribution/2 | future-stop-density-distribution.png | 76262 | PASS |
| features/temporal-eligibility-and-leakage-checks/0 | temporal-eligibility-and-leakage-checks.csv | 4803 | PASS |
| features/temporal-eligibility-and-leakage-checks/1 | temporal-eligibility-and-leakage-checks.json | 6611 | PASS |
| regimes/choosing-the-number-of-regimes/0 | choosing-the-number-of-regimes.csv | 5480 | PASS |
| regimes/choosing-the-number-of-regimes/1 | choosing-the-number-of-regimes.json | 7680 | PASS |
| regimes/choosing-the-number-of-regimes/2 | choosing-the-number-of-regimes.png | 99930 | PASS |
| regimes/elbow-diagnostic/0 | elbow-diagnostic.csv | 5480 | PASS |
| regimes/elbow-diagnostic/1 | elbow-diagnostic.json | 7680 | PASS |
| regimes/elbow-diagnostic/2 | elbow-diagnostic.png | 96639 | PASS |
| regimes/centroids-in-original-units/0 | centroids-in-original-units.csv | 491 | PASS |
| regimes/centroids-in-original-units/1 | centroids-in-original-units.json | 697 | PASS |
| regimes/queue-versus-stop-density/0 | queue-versus-stop-density.csv | 214829 | PASS |
| regimes/queue-versus-stop-density/1 | queue-versus-stop-density.json | 754758 | PASS |
| regimes/queue-versus-stop-density/2 | queue-versus-stop-density.png | 264306 | PASS |
| regimes/regime-share-by-hour/0 | regime-share-by-hour.csv | 754 | PASS |
| regimes/regime-share-by-hour/1 | regime-share-by-hour.json | 1445 | PASS |
| regimes/regime-share-by-hour/2 | regime-share-by-hour.png | 71516 | PASS |
| regimes/regime-share-by-approach/0 | regime-share-by-approach.csv | 175 | PASS |
| regimes/regime-share-by-approach/1 | regime-share-by-approach.json | 298 | PASS |
| regimes/regime-share-by-approach/2 | regime-share-by-approach.png | 76466 | PASS |
| regimes/kmeans-worked-example/0 | kmeans-worked-example.csv | 659 | PASS |
| regimes/kmeans-worked-example/1 | kmeans-worked-example.json | 1414 | PASS |
| models/frozen-test-comparison/0 | frozen-test-comparison.csv | 582 | PASS |
| models/frozen-test-comparison/1 | frozen-test-comparison.json | 1024 | PASS |
| models/frozen-test-comparison/2 | frozen-test-comparison.png | 71712 | PASS |
| models/all-validation-configurations/0 | all-validation-configurations.csv | 1804 | PASS |
| models/all-validation-configurations/1 | all-validation-configurations.json | 3796 | PASS |
| models/confusion-matrix/0 | confusion-matrix.csv | 121 | PASS |
| models/confusion-matrix/1 | confusion-matrix.json | 258 | PASS |
| models/per-class-metrics/0 | per-class-metrics.csv | 285 | PASS |
| models/per-class-metrics/1 | per-class-metrics.json | 460 | PASS |
| models/knn-worked-example/0 | knn-worked-example.csv | 858 | PASS |
| models/knn-worked-example/1 | knn-worked-example.json | 1939 | PASS |
| timeline/prediction-timeline/0 | prediction-timeline.csv | 79429 | PASS |
| timeline/prediction-timeline/1 | prediction-timeline.json | 249297 | PASS |
| timeline/prediction-timeline/2 | prediction-timeline.png | 94690 | PASS |
| Predictor scenario | prediction-scenario.json | 5051 | PASS |
| predictor/live-inputs/0 | live-inputs.csv | 394 | PASS |
| predictor/live-inputs/1 | live-inputs.json | 1111 | PASS |
| predictor/live-result/0 | live-result.csv | 3048 | PASS |
| predictor/live-result/1 | live-result.json | 4368 | PASS |
| predictor/predictor-verification/0 | predictor-verification.csv | 141 | PASS |
| predictor/predictor-verification/1 | predictor-verification.json | 280 | PASS |
| schema/star-schema/0 | star-schema.csv | 3216 | PASS |
| schema/star-schema/1 | star-schema.json | 5136 | PASS |
| schema/star-schema/2 | star-schema.png | 279399 | PASS |
| schema/table-columns/0 | table-columns.csv | 398 | PASS |
| schema/table-columns/1 | table-columns.json | 1085 | PASS |
| sql/sql-editor/0 | sql-editor.csv | 2576 | PASS |
| sql/sql-editor/1 | sql-editor.json | 2768 | PASS |
| sql/sql-results/0 | sql-results.csv | 428 | PASS |
| sql/sql-results/1 | sql-results.json | 891 | PASS |
| sql/sql-results/2 | sql-results.png | 71194 | PASS |
| exports/export-library/0 | export-library.csv | 7885 | PASS |
| exports/export-library/1 | export-library.json | 13190 | PASS |
| about/methodology/0 | methodology.csv | 1643 | PASS |
| about/methodology/1 | methodology.json | 2011 | PASS |
| about/dataset-licence-and-provenance/0 | dataset-licence-and-provenance.csv | 430 | PASS |
| about/dataset-licence-and-provenance/1 | dataset-licence-and-provenance.json | 561 | PASS |
| about/references/0 | references.csv | 150 | PASS |
| about/references/1 | references.json | 203 | PASS |
| guide/guided-tour/0 | guided-tour.csv | 227 | PASS |
| guide/guided-tour/1 | guided-tour.json | 421 | PASS |
| guide/reader-guide/0 | reader-guide.csv | 1643 | PASS |
| guide/reader-guide/1 | reader-guide.json | 2011 | PASS |
| /data/checksums.json | checksums.json | 396 | PASS |
| /data/class_balance.json | class_balance.json | 1014 | PASS |
| /data/cleaning_audit.json | cleaning_audit.json | 213883 | PASS |
| /data/cleaning_rows.json | cleaning_rows.json | 27752 | PASS |
| /data/confusion_matrices.json | confusion_matrices.json | 1195 | PASS |
| /data/coverage_matrix.json | coverage_matrix.json | 7857 | PASS |
| /data/dataset_profile.json | dataset_profile.json | 19535 | PASS |
| /data/eda.json | eda.json | 349590 | PASS |
| /data/eda_timeseries.json | eda_timeseries.json | 2115979 | PASS |
| /data/export_audit.json | export_audit.json | 2957 | PASS |
| /data/feature_dictionary.json | feature_dictionary.json | 1758 | PASS |
| /data/heatmap_hour_date.json | heatmap_hour_date.json | 154802 | PASS |
| /data/histograms.json | histograms.json | 26100 | PASS |
| /data/hourly_profile.json | hourly_profile.json | 8710 | PASS |
| /data/kmeans.json | kmeans.json | 13651 | PASS |
| /data/kmeans_model.json | kmeans_model.json | 507 | PASS |
| /data/kmeans_scatter_sample.json | kmeans_scatter_sample.json | 159934 | PASS |
| /data/knn_sample.json | knn_sample.json | 2598272 | PASS |
| /data/methodology.json | methodology.json | 2156 | PASS |
| /data/metrics.json | metrics.json | 7209 | PASS |
| /data/per_class_metrics.json | per_class_metrics.json | 613 | PASS |
| /data/phase5_checks.json | phase5_checks.json | 6164 | PASS |
| /data/predictor_checks.json | predictor_checks.json | 5536 | PASS |
| /data/queries.sql | queries.sql | 2587 | PASS |
| /data/query_results.json | query_results.json | 44707 | PASS |
| /data/regime_by_approach.json | regime_by_approach.json | 805 | PASS |
| /data/regime_by_hour.json | regime_by_hour.json | 10699 | PASS |
| /data/sample_rows.csv | sample_rows.csv | 2877 | PASS |
| /data/schema.sql | schema.sql | 2871 | PASS |
| /data/schema_meta.json | schema_meta.json | 3028 | PASS |
| /data/split.json | split.json | 2428 | PASS |
| /data/summary.md | summary.md | 1043 | PASS |
| /data/target_histogram.json | target_histogram.json | 8553 | PASS |
| /data/thresholds.json | thresholds.json | 526 | PASS |
| /data/timeline.json | timeline.json | 3648583 | PASS |
| /data/timeline_sample.json | timeline_sample.json | 1107385 | PASS |
| /data/validation_grid.json | validation_grid.json | 8355 | PASS |
| /data/warehouse_audit.json | warehouse_audit.json | 1849 | PASS |
| /data/warehouse_small.db | warehouse_small.db | 8605696 | PASS |
| /data/warehouse_small_metadata.json | warehouse_small_metadata.json | 544 | PASS |
| /data/worked_examples.json | worked_examples.json | 2861 | PASS |
| /charts/eda_approach_1_hour_date_heatmap.png | eda_approach_1_hour_date_heatmap.png | 321071 | PASS |
| /charts/eda_approach_2_hour_date_heatmap.png | eda_approach_2_hour_date_heatmap.png | 320772 | PASS |
| /charts/eda_approach_3_hour_date_heatmap.png | eda_approach_3_hour_date_heatmap.png | 323564 | PASS |
| /charts/eda_coverage_per_day_camera.png | eda_coverage_per_day_camera.png | 868293 | PASS |
| /charts/eda_hourly_mean_by_camera.png | eda_hourly_mean_by_camera.png | 382927 | PASS |
| /charts/eda_one_day_camera_densities.png | eda_one_day_camera_densities.png | 1457031 | PASS |
| /charts/eda_queue_stop_histograms.png | eda_queue_stop_histograms.png | 183343 | PASS |
| /charts/model_kmeans_elbow.png | model_kmeans_elbow.png | 136596 | PASS |
| /charts/model_kmeans_queue_stop_scatter.png | model_kmeans_queue_stop_scatter.png | 1644323 | PASS |
| /charts/model_kmeans_regime_share_by_hour.png | model_kmeans_regime_share_by_hour.png | 121601 | PASS |
| /charts/model_kmeans_silhouette.png | model_kmeans_silhouette.png | 106509 | PASS |
| /charts/model_test_comparison.png | model_test_comparison.png | 73844 | PASS |
| /charts/model_test_confusion_matrices.png | model_test_confusion_matrices.png | 295725 | PASS |
| /charts/model_test_prediction_timeline.png | model_test_prediction_timeline.png | 230044 | PASS |
| /charts/star_schema.png | star_schema.png | 359904 | PASS |
| /camera_minute.csv.gz | camera_minute.csv.gz | 14472075 | PASS |
| Summary report | summary.md | 1043 | PASS |
| Complete ZIP | delhi-traffic-report-bundle.zip | 13610918 | PASS |
| Global report bundle | delhi-traffic-report-bundle.zip | 13610918 | PASS |
| Pipeline stage | pipeline-stage.json | 245 | PASS |

## Source limitations

No academic report PDF exists in the supplied outputs, and no artifact records pipeline execution time. The interface discloses these omissions; the generated Markdown report is available. Full cleaned data is supplied as CSV.GZ. SQL uses a labelled systematic sample.

## Deploy settings

- Vercel root directory: `web`
- Framework: `Vite`
- Build command: `npm run build`
- Output directory: `dist`
- SPA rewrite: `web/vercel.json`
- All runtime data, charts and WASM are within `web/public/`; asset fetches use the Vite base URL.
