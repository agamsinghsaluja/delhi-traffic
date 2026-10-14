"""Clean camera observations and aggregate usable minutes; default: Phase 1 day."""
import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
EXPECTED_PER_MINUTE = 60  # Phase 1 verified one observation per second per camera.
MIN_COVERAGE = 0.8


def clean_camera(frame, camera):
    data = frame[['EpochTime', f'QueueDensity{camera}', f'StopDensity{camera}']].copy()
    data.columns = ['epoch', 'queue', 'stop']
    rows_in = len(data)
    exact = data.duplicated()
    exact_removed = int(exact.sum())
    data = data.loc[~exact].copy()
    for col in ['epoch', 'queue', 'stop']:
        data[col] = pd.to_numeric(data[col], errors='coerce')
    data['ts'] = pd.to_datetime(data.epoch, unit='s', utc=True, errors='coerce').dt.tz_convert('Asia/Kolkata')
    data = data.sort_values('ts', kind='stable')
    flags = pd.DataFrame(index=data.index)
    flags['invalid_timestamp'] = data.ts.isna() | data.epoch.mod(1).ne(0)
    flags['null_or_nonfinite_density'] = ~np.isfinite(data[['queue', 'stop']]).all(axis=1)
    flags['conflicting_duplicate'] = data.ts.notna() & data.duplicated('ts', keep=False)
    flags['out_of_range'] = ((data[['queue', 'stop']] < 0) | (data[['queue', 'stop']] > 1)).any(axis=1)
    flags['stop_gt_queue'] = data.stop > data.queue
    invalid = flags.any(axis=1)
    data['minute'] = data.ts.dt.floor('min')
    valid = data.loc[~invalid]
    stats = valid.groupby('minute').agg(
        queue_mean=('queue', 'mean'), stop_mean=('stop', 'mean'),
        queue_std=('queue', 'std'), stop_std=('stop', 'std'), n_valid=('queue', 'size'))
    # Include missing entire minutes between daily endpoints in the audit.
    timed = data.loc[~flags.invalid_timestamp, 'minute']
    if timed.empty:
        raise ValueError(f'Camera {camera}: no valid timestamps')
    grid = pd.date_range(timed.min(), timed.max(), freq='min', name='minute')
    stats = stats.reindex(grid)
    stats['n_valid'] = stats.n_valid.fillna(0).astype('int64')
    stats['coverage'] = stats.n_valid / EXPECTED_PER_MINUTE
    assert stats.coverage.between(0, 1).all(), 'Unexpected sampling frequency'
    usable = stats.coverage >= MIN_COVERAGE
    output = stats.loc[usable].reset_index()
    output.insert(0, 'camera_id', camera)
    dropped = stats.loc[~usable]
    audit = {
        'camera_id': camera, 'rows_in': rows_in,
        'exact_duplicates_removed': exact_removed,
        'flagged_by_reason': {col: int(flags[col].sum()) for col in flags},
        'flagged_rows_excluded_from_aggregation': int(invalid.sum()),
        'valid_observations': len(valid), 'statistical_outliers_removed': 0,
        'minutes_considered': len(stats), 'minutes_kept': int(usable.sum()),
        'minutes_dropped': int((~usable).sum()),
        'dropped_minutes': [{'minute': ts.isoformat(), 'n_valid': int(row.n_valid), 'coverage': float(row.coverage)}
                            for ts, row in dropped.iterrows()],
    }
    assert rows_in == exact_removed + int(invalid.sum()) + len(valid)
    return output, audit


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--all', action='store_true', help='Process all extracted daily CSV files')
    args = parser.parse_args()
    profile = json.loads((ROOT / 'artifacts/dataset_profile.json').read_text(encoding='utf-8'))
    selected = ROOT / profile['selected_file']
    paths = sorted(selected.parent.glob('*.csv')) if args.all else [selected]
    outputs, audits, inputs = [], [], []
    for path in paths:
        frame = pd.read_csv(path)
        cameras = sorted(int(c.removeprefix('QueueDensity')) for c in frame if c.startswith('QueueDensity'))
        if not cameras:
            raise ValueError(f'No camera columns: {path}')
        inputs.append({'path': path.relative_to(ROOT).as_posix(), 'wide_rows': len(frame)})
        for camera in cameras:
            output, audit = clean_camera(frame, camera)
            audit['source_file'] = path.relative_to(ROOT).as_posix()
            outputs.append(output)
            audits.append(audit)
    result = pd.concat(outputs, ignore_index=True).sort_values(['camera_id', 'minute']).reset_index(drop=True)
    result['minute'] = result.minute.astype('datetime64[ns, Asia/Kolkata]')
    duplicates = int(result.duplicated(['camera_id', 'minute']).sum())
    assert duplicates == 0, 'Duplicate camera-minute keys'
    assert result.coverage.ge(MIN_COVERAGE).all()
    assert result[['queue_mean', 'stop_mean', 'queue_std', 'stop_std']].notna().all().all()
    counts = result.assign(date=result.minute.dt.strftime('%Y-%m-%d')).groupby(['date', 'camera_id']).size()
    audit = {
        'scope': 'all extracted daily files' if args.all else 'same single daily file as Phase 1',
        'input_files': inputs,
        'policy': {'timezone': 'Asia/Kolkata', 'expected_per_minute': EXPECTED_PER_MINUTE,
                   'sampling_basis': 'Phase 1: one observation per second per camera',
                   'minimum_coverage': MIN_COVERAGE, 'valid_density_range_inclusive': [0, 1],
                   'range_basis': 'Density treated as a normalized fraction; no percentile or statistical outlier filtering.',
                   'invalid_rows': 'Drop exact camera-observation duplicates; exclude all flagged rows from aggregation. Conflicting timestamps are excluded in full, never averaged or arbitrarily selected.',
                   'flag_counts': 'After exact deduplication; reasons may overlap.',
                   'std': 'Sample standard deviation (ddof=1).',
                   'minute_grid': 'Inclusive first-to-last observed minute per camera/file, including missing interior minutes. Boundary minutes still require 48 of 60 observations.'},
        'per_camera_file': audits,
        'rows_per_camera_per_day': [{'date': day, 'camera_id': int(camera), 'rows': int(n)} for (day, camera), n in counts.items()],
        'checks': {'output_rows': len(result), 'duplicate_camera_minute_keys': duplicates,
                   'all_kept_minutes_meet_coverage': bool(result.coverage.ge(MIN_COVERAGE).all()),
                   'first_kept_minute': result.minute.min().isoformat() if len(result) else None,
                   'last_kept_minute': result.minute.max().isoformat() if len(result) else None},
    }
    destination = ROOT / 'data/processed/camera_minute.parquet'
    destination.parent.mkdir(parents=True, exist_ok=True)
    result.to_parquet(destination, index=False)
    restored = pd.read_parquet(destination)
    pd.testing.assert_frame_equal(result, restored)
    audit['checks']['parquet_roundtrip_matches'] = True
    audit_path = ROOT / 'artifacts/cleaning_audit.json'
    audit_path.write_text(json.dumps(audit, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    print('PHASE 2 CHECKS')
    print(audit_path.read_text(encoding='utf-8'))
    print('FILES WROTE:')
    print(destination.relative_to(ROOT).as_posix())
    print(audit_path.relative_to(ROOT).as_posix())


if __name__ == '__main__':
    main()
