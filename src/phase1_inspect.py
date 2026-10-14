"""Inspect only Sep12.csv; extract the archive if needed. No cleaning is performed."""
from pathlib import Path
import hashlib
import json
import zipfile

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def save(path, data):
    path.write_text(json.dumps(data, indent=2, allow_nan=False) + '\n', encoding='utf-8')


def main():
    raw = ROOT / 'data/raw'
    interim = ROOT / 'data/interim'
    artifacts = ROOT / 'artifacts'
    artifacts.mkdir(parents=True, exist_ok=True)
    interim.mkdir(parents=True, exist_ok=True)
    archive = raw / 'DelhiTrafficDensityDataset.zip'
    before = {p.relative_to(ROOT).as_posix(): {'bytes': p.stat().st_size, 'sha256': digest(p)}
              for p in sorted(raw.rglob('*')) if p.is_file()}
    extracted = []
    with zipfile.ZipFile(archive) as z:
        for item in z.infolist():
            dest = (interim / item.filename).resolve()
            if not dest.is_relative_to(interim.resolve()):
                raise ValueError('Unsafe archive path')
            if item.is_dir():
                continue
            # Extract every member, but parse only the selected daily CSV.
            z.extract(item, interim)
            extracted.append({'path': dest.relative_to(ROOT).as_posix(), 'bytes': dest.stat().st_size})
    selected = interim / 'DelhiTrafficDensityDataset/Sep12.csv'
    df = pd.read_csv(selected)
    cameras = sorted(int(c.removeprefix('QueueDensity')) for c in df if c.startswith('QueueDensity'))
    timestamps = pd.to_datetime(df.EpochTime, unit='s', utc=True).dt.tz_convert('Asia/Kolkata')
    seconds = df.EpochTime.value_counts().reindex(range(int(df.EpochTime.min()), int(df.EpochTime.max()) + 1), fill_value=0)
    distribution = {str(int(k)): int(v) for k, v in seconds.value_counts().sort_index().items()}
    per_camera = {}
    for camera in cameras:
        q, s = f'QueueDensity{camera}', f'StopDensity{camera}'
        values = df[['EpochTime', q, s]]
        distinct = values.drop_duplicates()
        conflict = distinct.groupby('EpochTime', dropna=False).size()
        ordered = timestamps.dropna().drop_duplicates().sort_values().reset_index(drop=True)
        gaps = pd.DataFrame({'from': ordered.shift(), 'to': ordered,
                             'seconds': ordered.diff().dt.total_seconds()}).dropna()
        largest = gaps.sort_values('seconds', ascending=False, kind='stable').head(10)
        per_camera[str(camera)] = {
            'queue': {k: float(v) for k, v in df[q].agg(['min', 'max', 'mean']).items()},
            'stop': {k: float(v) for k, v in df[s].agg(['min', 'max', 'mean']).items()},
            'null_count': {q: int(df[q].isna().sum()), s: int(df[s].isna().sum())},
            'exact_duplicate_extra_rows': int(values.duplicated().sum()),
            'conflicting_camera_timestamp_keys': int((conflict > 1).sum()),
            'rows_in_conflicting_keys': int(values.EpochTime.isin(conflict[conflict > 1].index).sum()),
            'stop_gt_queue': int((df[s] > df[q]).sum()),
            'rows_per_second_distribution': distribution,
            'gaps_over_one_second': int((gaps.seconds > 1).sum()),
            'largest_timestamp_gaps': [{'from': r['from'].isoformat(), 'to': r['to'].isoformat(), 'seconds': float(r['seconds'])}
                                       for r in largest.to_dict('records')],
        }
    profile = {
        'scope': 'Only Sep12.csv contents inspected; other daily files inventoried only. No cleaning or aggregation.',
        'selected_file': selected.relative_to(ROOT).as_posix(),
        'raw_files': before, 'extracted_files': extracted, 'daily_file_count': len(extracted),
        'columns_dtypes': {c: str(t) for c, t in df.dtypes.items()},
        'row_count': len(df), 'camera_ids': cameras,
        'layout': 'Wide: each row contains one epoch second and queue/stop densities for every camera.',
        'time': {'timezone': 'Asia/Kolkata', 'epoch_unit': 'seconds', 'min': timestamps.min().isoformat(),
                 'max': timestamps.max().isoformat(), 'unique_dates': sorted(timestamps.dt.strftime('%Y-%m-%d').unique().tolist()),
                 'missing_seconds_between_endpoints': int((seconds == 0).sum())},
        'rows_per_second_distribution': distribution,
        'null_counts': {c: int(n) for c, n in df.isna().sum().items()},
        'exact_duplicate_extra_rows': int(df.duplicated().sum()),
        'conflicting_camera_timestamp_keys': sum(p['conflicting_camera_timestamp_keys'] for p in per_camera.values()),
        'stop_gt_queue': sum(p['stop_gt_queue'] for p in per_camera.values()),
        'per_camera': per_camera,
        'sampling_interpretation': 'One wide row per observed second means six camera observations and twelve density values; twelve values is not twelve CSV rows.',
        'claim_limits': 'Full-day completeness and quality of other files are unverified. Filename inventory alone does not verify their dates or coverage.',
        'licence': {'status': 'No explicit licence found in repository root listing or README inspected on 2026-10-14; permission terms remain unspecified.',
                    'sources': ['https://github.com/delhi-trafficdensity-dataset/delhi-trafficdensity-dataset.github.io',
                                'https://delhi-trafficdensity-dataset.github.io/'],
                    'checked_on': '2026-10-14', 'method': 'Manual source inspection; retained finding, not a fresh network check on rerun.'},
        'sample_rows': min(20, len(df)),
    }
    after = {p.relative_to(ROOT).as_posix(): {'bytes': p.stat().st_size, 'sha256': digest(p)}
             for p in sorted(raw.rglob('*')) if p.is_file()}
    assert before == after, 'Raw files changed during inspection'
    save(artifacts / 'checksums.json', {'algorithm': 'SHA-256', 'raw_files': before, 'unchanged_during_run': True})
    df.head(20).to_csv(artifacts / 'sample_rows.csv', index=False)
    save(artifacts / 'dataset_profile.json', profile)
    # Print the persisted artifact: the single source of truth for all CHECKS.
    print('PHASE 1 CHECKS')
    print((artifacts / 'dataset_profile.json').read_text(encoding='utf-8'))
    print('RAW INTEGRITY CHECK')
    print((artifacts / 'checksums.json').read_text(encoding='utf-8'))
    print('FILES WROTE:')
    for entry in extracted:
        print(entry['path'])
    for name in ['dataset_profile.json', 'sample_rows.csv', 'checksums.json']:
        print((artifacts / name).relative_to(ROOT).as_posix())


if __name__ == '__main__':
    main()
