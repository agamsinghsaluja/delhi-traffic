# Delhi Traffic Intelligence

Frozen results; one monitored intersection, not a city-wide forecast.

- Majority: macro-F1 0.15603447245430965, accuracy 0.30557116104868914, HIGH recall 0.0.
- Persistence: macro-F1 0.7716537310785526, accuracy 0.7758426966292135, HIGH recall 0.822289328243405.
- KNN-A: macro-F1 0.6321446928574428, accuracy 0.6280196629213484, HIGH recall 0.6153495527320381.
- KNN-B: macro-F1 0.6298574120628805, accuracy 0.6259129213483146, HIGH recall 0.6179135092017549.

Persistence outperforms both KNN variants. KNN-B does not improve on KNN-A on the saved test set.

Train: 128160 eligible rows. Test: 42720 rows per model.

Whole dates split chronologically; scalers, thresholds and clustering fit on train only. Lags and targets stay in continuous camera segments. Browser inference uses a 5,000-row training sample and is not the full evaluated model. The SQLite download is a systematic sample.

Source: metrics.json, split.json, phase5_checks.json, thresholds.json, warehouse_small_metadata.json.
