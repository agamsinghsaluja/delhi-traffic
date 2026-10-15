"""Export static dashboard data without fitting models or reevaluating test data."""
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3

import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'web/public/data'


def read(name):
    return json.loads((ROOT / 'artifacts' / name).read_text(encoding='utf-8'))


def write(path, value):
    def compact(v):
        if isinstance(v, (float, np.floating)):
            return round(float(v), 4) if np.isfinite(v) else None
        if isinstance(v, np.integer):
            return int(v)
        if isinstance(v, dict):
            return {str(k): compact(x) for k, x in v.items()}
        if isinstance(v, (list, tuple)):
            return [compact(x) for x in v]
        return v
    path.write_text(json.dumps(compact(value), separators=(',', ':'), allow_nan=False) + '\n', encoding='utf-8')


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def records(frame):
    frame = frame.copy()
    for col in frame:
        if isinstance(frame[col].dtype, pd.DatetimeTZDtype):
            frame[col] = frame[col].map(lambda t: t.isoformat())
    return frame.to_dict('records')


def export_sections(features, predictions, traffic, sample, bundle_a, bundle_b, km, km_scaler):
    """Derive presentation data from frozen outputs; never fit an estimator."""
    def table(name, frame, **meta):
        write(DEST / name, {'columns': list(frame.columns), 'rows': frame.values.tolist(), **meta})

    date_partition = {d: p for p, info in read('split.json')['partitions'].items() for d in info['dates']}
    traffic = traffic.copy()
    traffic['date'] = traffic.minute.dt.strftime('%Y-%m-%d')
    traffic['partition'] = traffic.date.map(date_partition)
    traffic['hour'] = traffic.minute.dt.hour
    traffic['approach'] = (traffic.camera_id + 1) // 2
    traffic['time'] = traffic.minute.dt.floor('5min').dt.strftime('%H:%M')
    keys = ['camera_id', 'date', 'partition', 'hour', 'time']
    series = traffic.groupby(keys, observed=True)[['queue_mean', 'stop_mean']].mean().reset_index()
    table('eda_timeseries.json', series, interval_minutes=5, source='camera_minute.parquet')
    hourly = traffic.groupby(['camera_id', 'partition', 'hour']).agg(queue_mean=('queue_mean', 'mean'), stop_mean=('stop_mean', 'mean'), minutes=('minute', 'size')).reset_index()
    table('hourly_profile.json', hourly)
    cleaning_rows = []
    for row in read('cleaning_audit.json')['per_camera_file']:
        # The audit records the day in its retained dropped-minute timestamp.
        dropped = row['dropped_minutes']
        date = dropped[0]['minute'][:10] if dropped else None
        cleaning_rows.append({k: v for k, v in row.items() if k not in ['flagged_by_reason', 'dropped_minutes']} | row['flagged_by_reason'] | {'date': date, 'partition': date_partition.get(date)})
    table('cleaning_rows.json', pd.DataFrame(cleaning_rows))
    table('heatmap_hour_date.json', traffic.groupby(['camera_id', 'approach', 'partition', 'date', 'hour'])[['queue_mean', 'stop_mean']].mean().reset_index())
    table('coverage_matrix.json', traffic.groupby(['camera_id', 'date', 'partition']).agg(minutes=('coverage', 'size'), coverage_mean=('coverage', 'mean')).reset_index())
    hist = []
    for (camera, partition), group in traffic.groupby(['camera_id', 'partition']):
        for field in ['queue_mean', 'stop_mean']:
            counts, edges = np.histogram(group[field], bins=np.linspace(0, 1, 21))
            hist.extend({'camera_id': int(camera), 'partition': partition, 'field': field, 'lower': edges[i], 'upper': edges[i+1], 'count': int(n)} for i, n in enumerate(counts))
    table('histograms.json', pd.DataFrame(hist))
    target = []
    for (camera, partition), group in features.groupby(['camera_id', 'partition']):
        counts, edges = np.histogram(group.target_stop, bins=np.linspace(0, 1, 21))
        target.extend({'camera_id': int(camera), 'partition': partition, 'lower': edges[i], 'upper': edges[i+1], 'count': int(n)} for i, n in enumerate(counts))
    table('target_histogram.json', pd.DataFrame(target))
    definitions = {
        'q_now': 'Current minute mean queue density', 's_now': 'Current minute mean stop density',
        'q_std': 'Within-minute queue standard deviation', 's_std': 'Within-minute stop standard deviation',
        'dq5': 'q_now − q_lag5', 'ds5': 's_now − s_lag5',
        'hour_sin': 'sin(2π × fractional IST hour / 24)', 'hour_cos': 'cos(2π × fractional IST hour / 24)',
        'is_weekend': '1 on Saturday or Sunday; otherwise 0',
    }
    for prefix, label in [('q', 'queue'), ('s', 'stop')]:
        for lag in [1, 5]:
            definitions[f'{prefix}_lag{lag}'] = f'{label.title()} mean exactly {lag} minutes earlier in the same continuous segment'
        definitions[f'{prefix}_roll5'] = f'Trailing five-minute {label} mean including the current minute'
    for camera in traffic.camera_id.unique():
        definitions[f'camera_{camera}'] = f'One-hot indicator for camera {camera}'
    table('feature_dictionary.json', pd.DataFrame([{'feature': name, 'definition': definitions[name], 'available_at': 'forecast issue time', 'order': i} for i, name in enumerate(bundle_a['features'])]))
    scaled = km_scaler.transform(features[read('kmeans.json')['features']])
    clusters = km.predict(scaled)
    regime = features[['camera_id', 'partition', 'q_now', 's_now']].copy()
    regime['cluster_id'] = clusters
    regime['hour'] = features.ts.dt.hour
    regime['approach'] = (regime.camera_id + 1) // 2
    idx, _ = train_test_split(np.arange(len(regime)), train_size=min(5000, len(regime)-1), random_state=42, stratify=regime.cluster_id.astype(str) + '_' + regime.camera_id.astype(str))
    table('kmeans_scatter_sample.json', regime.iloc[np.sort(idx)], sampling='Stratified camera × regime; all partitions; frozen cluster model')
    for dimension in ['hour', 'approach']:
        grouped = regime.groupby(['camera_id', 'partition', dimension, 'cluster_id']).size().rename('rows').reset_index()
        table(f'regime_by_{dimension}.json', grouped)
    # Wide, compact timeline: retain every saved test minute and all four models.
    wide = predictions.pivot(index=['camera_id', 'ts', 'target_ts', 'partition', 'target_stop', 'actual_class'], columns='model_name', values='predicted_class').reset_index()
    wide['date'] = wide.ts.dt.strftime('%Y-%m-%d')
    wide['time'] = wide.ts.dt.strftime('%H:%M')
    wide['target_time'] = wide.target_ts.dt.strftime('%H:%M')
    wide = wide.drop(columns=['ts', 'target_ts'])
    table('timeline.json', wide, scope='All saved TEST predictions; time is issue time in IST; target_time is five minutes later')
    models = read('metrics.json')['models']
    table('confusion_matrices.json', pd.DataFrame([{'model': name, 'actual': a, 'predicted': p, 'count': model['confusion_matrix'][i][j]} for name, model in models.items() for i, a in enumerate(model['class_order']) for j, p in enumerate(model['class_order'])]))
    table('per_class_metrics.json', pd.DataFrame([{'model': name, 'class': c, **values} for name, model in models.items() for c, values in model['per_class'].items()]))
    # Verify implementation on a deterministic, evenly spaced test slice, without selecting by outcome.
    test = features.loc[features.partition.eq('test')].reset_index(drop=True)
    test = test.iloc[np.linspace(0, len(test)-1, 20, dtype=int)]
    exported = json.loads((DEST / 'knn_sample.json').read_text())
    checks = []
    worked_knn = None
    for _, row in test.iterrows():
        raw = row[bundle_a['features']].to_numpy(dtype=float)
        z = (raw - bundle_a['scaler'].mean_) / bundle_a['scaler'].scale_
        zkm = (row[read('kmeans.json')['features']].to_numpy(dtype=float) - km_scaler.mean_) / km_scaler.scale_
        centroid_distances = np.linalg.norm(km.cluster_centers_ - zkm, axis=1)
        result = {'camera_id': int(row.camera_id), 'ts': row.ts.isoformat(), 'raw': raw.tolist(), 'actual': row.target_class}
        for variant in ['A', 'B']:
            x = z if variant == 'A' else np.r_[z, centroid_distances]
            distances = np.linalg.norm(np.asarray(exported[f'X_{variant}']) - x, axis=1)
            config = exported['model_configs'][f'KNN-{variant}']
            nearest = np.argsort(distances, kind='stable')[:config['n_neighbors']]
            zero = np.any(distances[nearest] == 0)
            weights = np.where(distances[nearest] == 0, 1., 0.) if zero else 1 / np.maximum(distances[nearest], 1e-300)
            classes = exported['voting']['class_order_for_ties']
            votes = {c: float(sum(w for i, w in zip(nearest, weights) if exported['y'][i] == c)) for c in classes}
            result[f'sample_{variant}'] = max(classes, key=lambda c: votes[c])
            match = predictions.loc[(predictions.camera_id == row.camera_id) & (predictions.ts == row.ts) & (predictions.model_name == f'KNN-{variant}')]
            result[f'full_{variant}'] = match.predicted_class.iloc[0]
            if worked_knn is None and variant == 'B':
                worked_knn = {'query': result.copy(), 'k': config['n_neighbors'], 'weights': config['weights'], 'votes': votes, 'prediction': result['sample_B'], 'neighbors': [{'index': int(i), 'distance': float(distances[i]), 'label': exported['y'][i], **exported['rows'][i]} for i in nearest]}
        checks.append(result)
    write(DEST / 'predictor_checks.json', {'rows': checks, 'selection': '20 evenly spaced TEST rows, independent of predictions', 'purpose': 'Compare browser with Python sample reference separately from frozen full-training predictions'})
    examples = []
    for i in np.linspace(0, len(sample)-1, 4, dtype=int):
        row = sample.iloc[i]
        z = km_scaler.transform(sample.iloc[[i]][read('kmeans.json')['features']])[0]
        distances = np.linalg.norm(km.cluster_centers_ - z, axis=1)
        examples.append({'camera_id': int(row.camera_id), 'ts': row.ts.isoformat(), 'raw': row[read('kmeans.json')['features']].tolist(), 'scaled': z.tolist(), 'distances': distances.tolist(), 'assignment': int(np.argmin(distances))})
    write(DEST / 'worked_examples.json', {'kmeans': examples, 'knn': worked_knn, 'formulas': ['zⱼ = (xⱼ − μⱼ) / σⱼ', 'd(x,c) = √Σⱼ(zⱼ − cⱼ)²', 'KNN-B = [scaled KNN-A inputs, distances to every centroid]', 'vote(c) = Σᵢ 1[yᵢ=c] / dᵢ; prediction = argmax vote(c)']})
    schema = []
    with sqlite3.connect((DEST / 'warehouse_small.db').as_uri() + '?mode=ro', uri=True) as conn:
        for (name,) in conn.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").fetchall():
            schema.append({'name': name, 'rows': conn.execute(f'SELECT COUNT(*) FROM "{name}"').fetchone()[0], 'full_rows': read('warehouse_audit.json')['row_counts'][name], 'columns': [{'name': r[1], 'type': r[2], 'not_null': bool(r[3]), 'primary_key': r[5]} for r in conn.execute(f'PRAGMA table_info("{name}")')], 'foreign_keys': [{'table': r[2], 'from': r[3], 'to': r[4]} for r in conn.execute(f'PRAGMA foreign_key_list("{name}")')]})
    write(DEST / 'schema_meta.json', {'tables': schema, 'scope': 'Both full-warehouse and downloadable sample row counts; FK links from SQLite'})
    chart_dir = ROOT / 'web/public/charts'
    chart_dir.mkdir(exist_ok=True)
    for chart in (ROOT / 'charts').glob('*.png'):
        shutil.copyfile(chart, chart_dir / chart.name)
    shutil.copyfile(ROOT / 'artifacts/sample_rows.csv', DEST / 'sample_rows.csv')
    # Full cleaned data is compressed for transport; clearly distinguish it from inspection samples.
    traffic.drop(columns=['date', 'partition', 'hour', 'approach', 'time']).to_csv(ROOT / 'web/public/camera_minute.csv.gz', index=False, float_format='%.4f', compression={'method': 'gzip', 'mtime': 0})
    metrics = read('metrics.json')
    summary = '# Delhi Traffic Intelligence\n\nFrozen results; one monitored intersection, not a city-wide forecast.\n\n'
    summary += '\n'.join(f'- {name}: macro-F1 {m["macro_f1"]}, accuracy {m["accuracy"]}, HIGH recall {m["high_recall"]}.' for name, m in models.items())
    summary += '\n\nPersistence outperforms both KNN variants. KNN-B does not improve on KNN-A on the saved test set.\n\n'
    summary += f'Train: {metrics["train_rows"]} eligible rows. Test: {metrics["test_rows"]} rows per model.\n\n'
    summary += 'Whole dates split chronologically; scalers, thresholds and clustering fit on train only. Lags and targets stay in continuous camera segments. Browser inference uses a 5,000-row training sample and is not the full evaluated model. The SQLite download is a systematic sample.\n\nSource: metrics.json, split.json, phase5_checks.json, thresholds.json, warehouse_small_metadata.json.\n'
    (DEST / 'summary.md').write_text(summary, encoding='utf-8')
    methodology = [
        {'title': 'Research question', 'text': 'Can recent camera-specific queue and stop density predict relative stop density five minutes ahead at one Delhi intersection?', 'source': 'dataset_profile.json'},
        {'title': 'Cleaning', 'text': 'Remove exact duplicates, flag invalid readings, aggregate each camera separately, and retain minutes meeting the recorded coverage threshold. Heavy-traffic outliers remain.', 'source': 'cleaning_audit.json'},
        {'title': 'Chronology and leakage', 'text': 'Split whole dates in order. Fit preprocessing, percentile thresholds and K-Means on train only. No lag, rolling window or target crosses a gap or partition.', 'source': 'split.json; phase5_checks.json'},
        {'title': 'Selection and evaluation', 'text': 'Choose KNN configurations by validation macro-F1. Saved test scores are frozen; filtering the dashboard does not refit or reselect a model.', 'source': 'validation_grid.json; metrics.json'},
        {'title': 'Limitations', 'text': 'One intersection, non-contiguous dates and relative classes limit generalisation. Browser KNN uses a training subset. SQL operates on a time sample. Pipeline execution time is not recorded; no academic PDF was supplied.', 'source': 'dataset_profile.json; warehouse_small_metadata.json'},
        {'title': 'Camera-minute', 'text': 'One camera observed over one minute. Queue and stop values are density measures, not vehicle counts.', 'source': 'eda.json'},
        {'title': 'Regimes versus labels', 'text': 'A regime describes current conditions via an unsupervised centroid. LOW, MEDIUM and HIGH label future stop density using train percentiles.', 'source': 'kmeans.json; thresholds.json'},
        {'title': 'Macro-F1 and HIGH recall', 'text': 'Macro-F1 averages the class F1 scores equally. HIGH recall is the fraction of actual HIGH rows classified HIGH. Compare both against persistence.', 'source': 'metrics.json'},
    ]
    write(DEST / 'methodology.json', {'sections': methodology, 'journey': [{'route': route, 'title': title} for route, title in [('dataset', 'Inspect the source'), ('cleaning', 'Check retention'), ('regimes', 'Understand current regimes'), ('models', 'Compare predictions'), ('timeline', 'Filter and inspect errors'), ('exports', 'Download the evidence')]]})
    manifest = []
    for folder in [DEST, chart_dir]:
        for path in sorted(folder.iterdir()):
            if path.is_file() and path.name != 'manifest.json':
                manifest.append({'title': path.stem.replace('_', ' ').title(), 'description': 'Frozen source artifact' if (ROOT / 'artifacts' / path.name).exists() else 'Derived static export; see section captions for scope', 'format': path.suffix[1:].upper(), 'bytes': path.stat().st_size, 'path': path.relative_to(ROOT / 'web/public').as_posix(), 'name': path.name})
    path = ROOT / 'web/public/camera_minute.csv.gz'
    manifest.append({'title': 'Complete cleaned camera-minutes', 'description': 'All retained camera-minutes, CSV compressed with gzip; density values rounded to four decimals', 'format': 'CSV.GZ', 'bytes': path.stat().st_size, 'path': path.name, 'name': path.name})
    write(DEST / 'manifest.json', {'files': manifest})


def main():
    DEST.mkdir(parents=True, exist_ok=True)
    wasm = ROOT / 'web/node_modules/sql.js/dist/sql-wasm.wasm'
    if wasm.exists():
        shutil.copyfile(wasm, ROOT / 'web/public/sql-wasm.wasm')
    artifact_dir = ROOT / 'artifacts'
    frozen = {str(p): sha(p) for folder in ['artifacts', 'models'] for p in (ROOT / folder).glob('*') if p.is_file()}
    source_db = ROOT / 'warehouse.db'
    original_hash = sha(source_db)
    features = pd.read_parquet(ROOT / 'data/processed/features.parquet')
    train = features.loc[features.partition.eq('train')].reset_index(drop=True)
    n_sample = min(5000, len(train))
    if n_sample < len(train):
        selected, _ = train_test_split(np.arange(len(train)), train_size=n_sample, random_state=42,
                                       stratify=train.target_class.astype(str) + '_' + train.camera_id.astype(str))
    else:
        selected = np.arange(len(train))
    sample = train.iloc[np.sort(selected)].copy()
    assert sample.partition.eq('train').all()
    assert not sample.duplicated(['camera_id', 'ts']).any()
    bundle_a = joblib.load(ROOT / 'models/knn_a.joblib')
    bundle_b = joblib.load(ROOT / 'models/knn_b.joblib')
    km = joblib.load(ROOT / 'models/kmeans.joblib')
    km_scaler = joblib.load(ROOT / 'models/kmeans_scaler.joblib')
    km_info = read('kmeans.json')
    names = bundle_a['features']
    assert names == bundle_b['features']
    scaled_a = bundle_a['scaler'].transform(sample[names])
    scaled_b_base = bundle_b['scaler'].transform(sample[names])
    np.testing.assert_allclose(scaled_a, scaled_b_base)
    distances = km.transform(km_scaler.transform(sample[km_info['features']]))
    scaled_b = np.column_stack([scaled_b_base, distances])
    assert np.isfinite(scaled_b).all()
    # Validate the exact preprocessing formula a JavaScript client must implement.
    np.testing.assert_allclose((sample[names].to_numpy() - bundle_a['scaler'].mean_) / bundle_a['scaler'].scale_, scaled_a)
    km_x = (sample[km_info['features']].to_numpy() - km_scaler.mean_) / km_scaler.scale_
    manual_distances = np.sqrt(((km_x[:, None, :] - km.cluster_centers_[None, :, :]) ** 2).sum(axis=2))
    np.testing.assert_allclose(manual_distances, distances, rtol=1e-10, atol=1e-10)
    model_export = {'features': km_info['features'], 'k': int(km.n_clusters),
                    'scaler_mean': km_scaler.mean_.tolist(), 'scaler_scale': km_scaler.scale_.tolist(),
                    'centroids_scaled': km.cluster_centers_.tolist(),
                    'centroids_original': km_scaler.inverse_transform(km.cluster_centers_).tolist(),
                    'regime_names': km_info['regime_names'], 'fit_partition': 'train'}
    write(DEST / 'kmeans_model.json', model_export)
    write(DEST / 'knn_sample.json', {
        'purpose': 'Browser demonstration using a stratified TRAIN subset; not the full evaluated KNN models. Saved metrics apply to full training models only.',
        'partition': 'train', 'sampling': {'random_state': 42, 'strata': ['target_class', 'camera_id'], 'rows': len(sample)},
        'feature_names_A': names, 'feature_names_B': names + [f'centroid_distance_{i}' for i in range(km.n_clusters)],
        'scaler_mean': bundle_a['scaler'].mean_.tolist(), 'scaler_scale': bundle_a['scaler'].scale_.tolist(),
        'centroid_distances': 'Append Euclidean distances in standardized K-Means space without further scaling; see kmeans_model.json.',
        'model_configs': read('metrics.json')['selected_configs'],
        'voting': {'class_order_for_ties': bundle_a['class_order'], 'distance_weights': '1/distance; if any zero-distance neighbors exist, only those neighbors vote equally.',
                   'neighbors_to_display': 5, 'note': 'Display five nearest neighbors; classification still uses the selected n_neighbors.'},
        'raw_X': sample[names].to_numpy().tolist(), 'X_A': scaled_a.tolist(), 'X_B': scaled_b.tolist(),
        'y': sample.target_class.tolist(), 'rows': records(sample[['camera_id', 'ts']])})
    example = read('metrics.json')['timeline_example']
    predictions = pd.read_parquet(ROOT / 'data/processed/predictions.parquet')
    timeline = predictions.loc[(predictions.ts.dt.strftime('%Y-%m-%d') == example['date']) & (predictions.camera_id == example['camera_id'])]
    traffic = pd.read_parquet(ROOT / 'data/processed/camera_minute.parquet')
    day_traffic = traffic.loc[(traffic.minute.dt.strftime('%Y-%m-%d') == example['date']) & (traffic.camera_id == example['camera_id'])]
    write(DEST / 'timeline_sample.json', {'timezone': 'Asia/Kolkata', **example,
          'scope': 'Saved test predictions on first test date / lowest camera ID; no fresh evaluation.',
          'timestamp_semantics': 'ts is issue time, target_ts is five minutes later.',
          'traffic': records(day_traffic), 'predictions': records(timeline)})
    small_path = DEST / 'warehouse_small.db'
    # Backup reads the original warehouse through a read-only connection.
    with sqlite3.connect(source_db.as_uri() + '?mode=ro', uri=True) as source:
        with sqlite3.connect(small_path) as small:
            source.backup(small)
    stride = 1
    with sqlite3.connect(small_path) as conn:
        conn.execute('PRAGMA foreign_keys=ON')
        for candidate in [5, 10, 30, 60]:
            if small_path.stat().st_size < 15000000:
                break
            stride = candidate
            with conn:
                for table in ['FactTrafficMinute', 'FactPrediction']:
                    conn.execute(f'DELETE FROM {table} WHERE time_key % ? <> 0', (stride,))
            conn.execute('VACUUM')
        assert small_path.stat().st_size < 15000000, 'SQLite export exceeds 15 MB'
        assert conn.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
        assert not conn.execute('PRAGMA foreign_key_check').fetchall()
        small_counts = {table: conn.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0]
                        for table in ['DimDate', 'DimTime', 'DimCamera', 'FactTrafficMinute', 'FactPrediction']}
        queries = (ROOT / 'sql/queries.sql').read_text(encoding='utf-8')
        query_rows = {}
        for block in queries.split('-- query: ')[1:]:
            name, sql = block.split('\n', 1)
            query_rows[name.strip()] = len(conn.execute(sql).fetchall())
    assert sha(source_db) == original_hash, 'Original warehouse changed'
    for name in ['queries.sql', 'schema.sql']:
        shutil.copyfile(ROOT / 'sql' / name, DEST / name)
    metadata = {'sampling_interval_minutes': stride, 'predicate': f'time_key % {stride} = 0',
                'method': 'Systematic time sample of both fact tables; all dimensions retained.',
                'warning': 'SQL results on this sample can differ from the full warehouse. query_results.json contains full-warehouse results.',
                'rows': small_counts, 'source_warehouse_sha256': original_hash,
                'time_semantics': 'All times IST; prediction keys identify forecast issue time.'}
    write(DEST / 'warehouse_small_metadata.json', metadata)
    audit = {'checks': {'train_only_knn_sample': True, 'sample_keys_unique': True,
                         'scaling_matches_saved_models': True, 'javascript_distance_formula_matches': True,
                         'small_db_integrity': 'ok', 'small_db_foreign_key_violations': 0,
                         'small_db_under_15000000_bytes': True, 'source_warehouse_unchanged': True,
                         'queries_run_on_small_db': len(query_rows), 'no_models_refitted_or_test_reevaluated': True},
             'knn_sample_rows': len(sample), 'knn_sample_class_counts': {str(k): int(v) for k, v in sample.target_class.value_counts().items()},
             'knn_sample_camera_class_counts': [{'camera_id': int(c), 'class': label, 'rows': int(n)} for (c, label), n in sample.groupby(['camera_id', 'target_class']).size().items()],
             'timeline_prediction_rows': len(timeline), 'timeline_traffic_rows': len(day_traffic),
             'warehouse_small': metadata, 'small_db_query_result_counts': query_rows,
             'files': [], 'total_bytes': 0}
    for artifact in sorted(artifact_dir.glob('*.json')):
        shutil.copyfile(artifact, DEST / artifact.name)
    export_sections(features, predictions, traffic, sample, bundle_a, bundle_b, km, km_scaler)
    assert all(sha(Path(p)) == digest for p, digest in frozen.items()), 'Frozen files changed'
    for artifact in artifact_dir.glob('*.json'):
        assert sha(artifact) == sha(DEST / artifact.name)
    for path in DEST.glob('*.json'):
        json.loads(path.read_text(encoding='utf-8'))
    print('PHASE 8 CHECKS\n' + json.dumps({**audit['checks'], 'frozen_artifacts_and_models_unchanged': True}, indent=2))
    print('FILES WROTE: web/public/data/:')
    for path in sorted(DEST.rglob('*')):
        if path.is_file():
            print(f'{str(path.relative_to(DEST)):48s} {path.stat().st_size:>12,d} bytes')
    total = sum(p.stat().st_size for p in DEST.rglob('*') if p.is_file())
    assert total < 25000000, f'Export exceeds 25 MB: {total}'
    print(f'TOTAL: {total:,} bytes')


if __name__ == '__main__':
    main()
