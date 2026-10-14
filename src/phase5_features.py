"""Build causal features and five-minute targets within continuous camera segments."""
import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]


def save(name, value):
    path = ROOT / 'artifacts' / name
    path.write_text(json.dumps(value, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    return json.loads(path.read_text(encoding='utf-8'))


def main():
    source = pd.read_parquet(ROOT / 'data/processed/camera_minute.parquet')
    split = json.loads((ROOT / 'artifacts/split.json').read_text(encoding='utf-8'))
    mapping = {}
    for name, part in split['partitions'].items():
        for date in part['dates']:
            assert date not in mapping, 'Overlapping split dates'
            mapping[date] = name
    data = source.rename(columns={'minute': 'ts', 'queue_mean': 'q_now', 'stop_mean': 's_now',
                                  'queue_std': 'q_std', 'stop_std': 's_std'}).sort_values(['camera_id', 'ts']).reset_index(drop=True)
    data['ts'] = data.ts.dt.tz_convert('Asia/Kolkata')
    assert not data.duplicated(['camera_id', 'ts']).any()
    data['partition'] = data.ts.dt.strftime('%Y-%m-%d').map(mapping)
    assert data.partition.notna().all(), 'Unassigned date'
    for name, part in split['partitions'].items():
        assert int(data.partition.eq(name).sum()) == part['row_count'], 'Stale split row counts'
    new_segment = data.camera_id.ne(data.camera_id.shift()) | data.ts.diff().ne(pd.Timedelta(minutes=1))
    data['segment_id'] = new_segment.cumsum()
    # Including partition prevents even adjacent partition boundaries from being crossed.
    grouped = data.groupby(['camera_id', 'segment_id', 'partition'], sort=False)
    for lag in [1, 5]:
        data[f'lag{lag}_ts'] = grouped.ts.shift(lag)
        for prefix in ['q', 's']:
            data[f'{prefix}_lag{lag}'] = grouped[f'{prefix}_now'].shift(lag)
    for prefix in ['q', 's']:
        data[f'{prefix}_roll5'] = grouped[f'{prefix}_now'].transform(lambda s: s.rolling(5, min_periods=5).mean())
        data[f'd{prefix}5'] = data[f'{prefix}_now'] - data[f'{prefix}_lag5']
    data['target_ts'] = grouped.ts.shift(-5)
    data['target_stop'] = grouped.s_now.shift(-5)
    # Fractional local hour preserves minute-level progression of the daily cycle.
    hour = data.ts.dt.hour + data.ts.dt.minute / 60
    data['hour_sin'] = np.sin(2 * np.pi * hour / 24)
    data['hour_cos'] = np.cos(2 * np.pi * hour / 24)
    data['is_weekend'] = data.ts.dt.dayofweek.ge(5).astype('int8')
    cameras = sorted(data.camera_id.unique().tolist())
    for camera in cameras:
        data[f'camera_{camera}'] = data.camera_id.eq(camera).astype('int8')
    features = ['q_now', 's_now', 'q_lag1', 's_lag1', 'q_lag5', 's_lag5', 'q_roll5', 's_roll5',
                'dq5', 'ds5', 'q_std', 's_std', 'hour_sin', 'hour_cos', 'is_weekend'] + [f'camera_{c}' for c in cameras]
    history_missing = data[features].isna().any(axis=1)
    target_missing = data[['target_ts', 'target_stop']].isna().any(axis=1)
    kept = data.loc[~history_missing & ~target_missing].copy()
    assert len(kept) > 0
    assert (kept.target_ts - kept.ts).eq(pd.Timedelta(minutes=5)).all()
    for lag in [1, 5]:
        assert (kept.ts - kept[f'lag{lag}_ts']).eq(pd.Timedelta(minutes=lag)).all()
    # Independently retrieve source observations by camera and actual timestamp.
    lookup = data.set_index(['camera_id', 'ts'])
    def fetch(timestamps):
        return lookup.reindex(pd.MultiIndex.from_arrays([kept.camera_id, timestamps]))
    for lag in [1, 5]:
        ref = fetch(kept.ts - pd.Timedelta(minutes=lag))
        for prefix in ['q', 's']:
            np.testing.assert_allclose(kept[f'{prefix}_lag{lag}'], ref[f'{prefix}_now'], rtol=0, atol=0)
        assert np.array_equal(ref.segment_id, kept.segment_id)
        assert np.array_equal(ref.partition, kept.partition)
    ref = fetch(kept.ts + pd.Timedelta(minutes=5))
    np.testing.assert_allclose(kept.target_stop, ref.s_now, rtol=0, atol=0)
    assert np.array_equal(ref.segment_id, kept.segment_id)
    assert np.array_equal(ref.partition, kept.partition)
    for prefix in ['q', 's']:
        trailing = np.column_stack([fetch(kept.ts - pd.Timedelta(minutes=k))[f'{prefix}_now'].to_numpy() for k in range(5)])
        np.testing.assert_allclose(kept[f'{prefix}_roll5'], trailing.mean(axis=1), rtol=1e-12, atol=1e-12)
    assert np.isfinite(kept[features + ['target_stop']].to_numpy()).all()
    assert kept[[f'camera_{c}' for c in cameras]].sum(axis=1).eq(1).all()
    training = kept.loc[kept.partition.eq('train'), 'target_stop']
    lower, upper = training.quantile([0.33, 0.67], interpolation='linear').tolist()
    assert lower < upper, 'Degenerate target thresholds'
    thresholds = save('thresholds.json', {
        'fit_partition': 'train', 'target': 'stop_mean at ts + 5 minutes',
        'fit_rows': len(training), 'percentiles': [33, 67], 'interpolation': 'linear',
        'lower': lower, 'upper': upper,
        'class_rules': {'LOW': 'target_stop <= lower', 'MEDIUM': 'lower < target_stop <= upper', 'HIGH': 'target_stop > upper'},
        'frozen_for': ['val', 'test'], 'scope': 'Global thresholds pooled across cameras, after feature/target eligibility filtering.'})
    kept['target_class'] = np.select([kept.target_stop <= thresholds['lower'], kept.target_stop <= thresholds['upper']], ['LOW', 'MEDIUM'], default='HIGH')
    balance = {}
    row_audit = {}
    for name in ['train', 'val', 'test']:
        subset = kept.loc[kept.partition.eq(name)]
        balance[name] = {'total': len(subset), 'classes': {label: {'count': int(subset.target_class.eq(label).sum()),
                            'percent': float(subset.target_class.eq(label).mean() * 100)} for label in ['LOW', 'MEDIUM', 'HIGH']}}
        mask = data.partition.eq(name)
        row_audit[name] = {'input_rows': int(mask.sum()), 'kept_rows': len(subset),
                           'missing_history': int((mask & history_missing).sum()),
                           'missing_target': int((mask & target_missing).sum()),
                           'both_missing': int((mask & history_missing & target_missing).sum()),
                           'dropped_rows': int(mask.sum()) - len(subset)}
    balance = save('class_balance.json', balance)
    output_columns = ['camera_id', 'ts', 'partition', 'segment_id', 'lag1_ts', 'lag5_ts', 'target_ts'] + features + ['target_stop', 'target_class']
    kept = kept[output_columns].reset_index(drop=True)
    path = ROOT / 'data/processed/features.parquet'
    kept.to_parquet(path, index=False)
    pd.testing.assert_frame_equal(kept, pd.read_parquet(path))
    samples = pd.concat([kept[kept.partition.eq('train')].head(2), kept[kept.partition.eq('val')].head(1), kept[kept.partition.eq('test')].head(2)])
    examples = json.loads(samples.to_json(orient='records', date_format='iso'))
    # Store local ISO timestamps rather than the UTC conversion used by to_json.
    for row, (_, original) in zip(examples, samples.iterrows()):
        for col in ['ts', 'lag1_ts', 'lag5_ts', 'target_ts']:
            row[col] = original[col].isoformat()
    checks = save('phase5_checks.json', {
        'input_rows': len(data), 'output_rows': len(kept), 'continuous_camera_segments': int(data.segment_id.nunique()),
        'feature_columns': features, 'time_encoding': 'sin/cos of fractional IST hour; period 24 hours',
        'row_audit': row_audit,
        'checks': {'target_exactly_five_minutes_ahead': True, 'lag_timestamps_exact': True,
                   'lag_and_target_values_match_source': True, 'same_camera_segment_partition': True,
                   'rolling_means_trailing_including_now': True, 'finite_features_and_targets': True,
                   'one_hot_exactly_one_camera': True, 'thresholds_fit_train_only': True,
                   'parquet_roundtrip_matches': True},
        'examples': examples})
    print('PHASE 5 CHECKS\n' + json.dumps(checks, indent=2))
    print('FROZEN THRESHOLDS\n' + json.dumps(thresholds, indent=2))
    print('CLASS BALANCE\n' + json.dumps(balance, indent=2))
    print('FILES WROTE:\ndata/processed/features.parquet\nartifacts/thresholds.json\nartifacts/class_balance.json\nartifacts/phase5_checks.json')


if __name__ == '__main__':
    main()
