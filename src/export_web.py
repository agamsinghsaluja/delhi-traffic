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
    path.write_text(json.dumps(value, separators=(',', ':'), allow_nan=False) + '\n', encoding='utf-8')


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def records(frame):
    frame = frame.copy()
    for col in frame:
        if isinstance(frame[col].dtype, pd.DatetimeTZDtype):
            frame[col] = frame[col].map(lambda t: t.isoformat())
    return frame.to_dict('records')


def main():
    DEST.mkdir(parents=True, exist_ok=True)
    artifact_dir = ROOT / 'artifacts'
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
    # Include the audit itself among all artifact JSON exports. Iterate its size inventory
    # to a fixed point so the printed sizes include the exact final audit bytes.
    for _ in range(10):
        write(artifact_dir / 'export_audit.json', audit)
        for artifact in sorted(artifact_dir.glob('*.json')):
            json.loads(artifact.read_text(encoding='utf-8'))
            shutil.copyfile(artifact, DEST / artifact.name)
        files = [{'name': p.name, 'bytes': p.stat().st_size} for p in sorted(DEST.iterdir()) if p.is_file()]
        total = sum(p['bytes'] for p in files)
        if audit['files'] == files and audit['total_bytes'] == total:
            break
        audit['files'], audit['total_bytes'] = files, total
    else:
        raise RuntimeError('File-size inventory failed to converge')
    for artifact in artifact_dir.glob('*.json'):
        assert sha(artifact) == sha(DEST / artifact.name)
    for path in DEST.glob('*.json'):
        json.loads(path.read_text(encoding='utf-8'))
    saved = read('export_audit.json')
    print('PHASE 8 CHECKS\n' + json.dumps(saved['checks'], indent=2))
    print('EXPORT DETAILS\n' + json.dumps({k: saved[k] for k in ['knn_sample_rows', 'knn_sample_class_counts', 'timeline_prediction_rows', 'timeline_traffic_rows', 'warehouse_small']}, indent=2))
    print('FILES WROTE: artifacts/export_audit.json and web/public/data/:')
    for entry in saved['files']:
        print(f"{entry['name']:38s} {entry['bytes']:>12,d} bytes")
    print(f"TOTAL: {saved['total_bytes']:,} bytes")


if __name__ == '__main__':
    main()
