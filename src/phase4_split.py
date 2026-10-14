"""Assign whole IST dates chronologically to train/validation/test (60/20/20)."""
import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]


def main():
    source = ROOT / 'data/processed/camera_minute.parquet'
    data = pd.read_parquet(source, columns=['camera_id', 'minute'])
    assert data.minute.notna().all(), 'Missing timestamps'
    assert data.minute.dt.tz is not None, 'Timezone-aware timestamps required'
    assert not data.duplicated(['camera_id', 'minute']).any(), 'Duplicate camera-minute keys'
    local_dates = data.minute.dt.tz_convert('Asia/Kolkata').dt.strftime('%Y-%m-%d')
    dates = sorted(local_dates.unique().tolist())
    train_end = len(dates) * 60 // 100
    val_end = train_end + len(dates) * 20 // 100
    assignments = {'train': dates[:train_end], 'val': dates[train_end:val_end], 'test': dates[val_end:]}
    assert all(assignments.values()), 'Not enough dates for nonempty partitions'
    groups = [set(values) for values in assignments.values()]
    assert not (groups[0] & groups[1] or groups[0] & groups[2] or groups[1] & groups[2]), 'Date overlap'
    assert set.union(*groups) == set(dates), 'Unassigned dates'
    assert assignments['train'][-1] < assignments['val'][0]
    assert assignments['val'][-1] < assignments['test'][0]
    partitions = {}
    for name, selected in assignments.items():
        subset = data.loc[local_dates.isin(selected)]
        partitions[name] = {
            'dates': selected, 'date_count': len(selected),
            'first_date': selected[0], 'last_date': selected[-1], 'row_count': len(subset),
            'rows_per_camera': {str(c): int(n) for c, n in subset.groupby('camera_id').size().items()},
        }
    assert sum(p['row_count'] for p in partitions.values()) == len(data), 'Row counts do not reconcile'
    report = {
        'source': source.relative_to(ROOT).as_posix(), 'timezone': 'Asia/Kolkata',
        'method': 'Sorted observed whole dates; first 60% train, next 20% val, remaining 20% test. No random split.',
        'rounding': 'Floor train and validation date counts; remainder assigned to test.',
        'partitions': partitions,
        'checks': {'total_dates': len(dates), 'total_rows': len(data),
                   'no_date_overlap': True, 'strict_chronological_order': True,
                   'all_dates_assigned': True, 'row_counts_reconcile': True},
    }
    path = ROOT / 'artifacts/split.json'
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print('PHASE 4 CHECKS')
    print(path.read_text(encoding='utf-8'))
    print('FILES WROTE: artifacts/split.json')


if __name__ == '__main__':
    main()
