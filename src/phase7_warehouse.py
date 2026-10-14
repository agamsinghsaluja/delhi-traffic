"""Build the SQLite star schema from saved data; execute SQL and render its diagram."""
import json
import os
from pathlib import Path
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[1]
os.environ.setdefault('MPLCONFIGDIR', str(ROOT / 'artifacts/.matplotlib'))
os.environ.setdefault('OMP_NUM_THREADS', '4')
import joblib
import numpy as np
import pandas as pd
from threadpoolctl import threadpool_limits


def read(name):
    return json.loads((ROOT / 'artifacts' / name).read_text(encoding='utf-8'))


def save(name, value):
    path = ROOT / 'artifacts' / name
    path.write_text(json.dumps(value, indent=2, allow_nan=False) + '\n', encoding='utf-8')


def keys(frame, timestamp):
    result = frame.copy()
    local = result[timestamp].dt.tz_convert('Asia/Kolkata')
    result['date_key'] = local.dt.strftime('%Y%m%d').astype('int64')
    result['time_key'] = local.dt.hour * 60 + local.dt.minute
    result['camera_key'] = result.camera_id
    return result


def insert(conn, table, frame):
    columns = ', '.join('"' + c + '"' for c in frame.columns)
    placeholders = ', '.join('?' for _ in frame.columns)
    rows = [tuple(None if pd.isna(v) else v.item() if isinstance(v, np.generic) else v for v in row)
            for row in frame.itertuples(index=False, name=None)]
    conn.executemany(f'INSERT INTO "{table}" ({columns}) VALUES ({placeholders})', rows)


def diagram():
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib.patches import FancyBboxPatch
    fig, ax = plt.subplots(figsize=(16, 10))
    ax.set(xlim=(0, 1), ylim=(0, 1)); ax.axis('off')
    boxes = [
        ('FactTrafficMinute', .015, .27, .29, .59, ['PK/FK date_key', 'PK/FK time_key', 'PK/FK camera_key', 'queue_mean, stop_mean', 'queue_std, stop_std', 'n_valid, coverage', 'cluster_id (nullable)', 'regime_name (nullable)'], '#0072B2'),
        ('FactPrediction', .695, .27, .29, .59, ['PK/FK date_key', 'PK/FK time_key', 'PK/FK camera_key', 'PK model_name', 'predicted_class', 'actual_class', 'correct'], '#0072B2'),
        ('DimDate', .37, .67, .26, .23, ['PK date_key | date', 'day_of_week, is_weekend', 'month, partition'], '#007F73'),
        ('DimTime', .37, .38, .26, .23, ['PK time_key', 'hour, minute', 'time_band'], '#007F73'),
        ('DimCamera', .37, .09, .26, .23, ['PK camera_key', 'camera_id', 'approach, view'], '#007F73'),
    ]
    for title, x, y, w, h, lines, color in boxes:
        ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle='round,pad=0.006', facecolor='#f5f8fa', edgecolor=color, linewidth=2))
        ax.text(x+w/2, y+h-.035, title, ha='center', va='top', fontsize=15, weight='bold', color=color)
        ax.plot([x+.01, x+w-.01], [y+h-.082]*2, color=color, lw=1)
        spacing = .047 if title.startswith('Fact') else .044
        for i, line in enumerate(lines):
            ax.text(x+.018, y+h-.11-i*spacing, line, ha='left', va='top', fontsize=11)
    for i, dimension_y in enumerate([.785, .495, .205]):
        fact_y = [.74, .55, .35][i]
        for start_x, end_x in [(.37, .305), (.63, .695)]:
            ax.annotate('', xy=(end_x, fact_y), xytext=(start_x, dimension_y),
                        arrowprops={'arrowstyle': '-|>', 'color': '#556575', 'lw': 1.6})
            ax.text(start_x + (-.013 if start_x < .5 else .013), dimension_y+.018, '1', ha='center', fontsize=11)
            ax.text(end_x + (.014 if end_x < .5 else -.014), fact_y+.018, 'N', ha='center', fontsize=11)
    fig.suptitle('Delhi traffic warehouse | two fact tables, three shared dimensions', fontsize=20, weight='bold', y=.96)
    ax.text(.015, .15, 'Traffic grain: one camera per minute\nNULL regime: insufficient continuous history', fontsize=11, va='top')
    ax.text(.695, .15, 'Prediction grain: one model per camera\nper issue minute; target is five minutes later', fontsize=11, va='top')
    ax.text(.5, .015, 'All times: Asia/Kolkata  |  Foreign keys enforced  |  Prediction facts: saved test results only', ha='center', fontsize=11)
    path = ROOT / 'charts/star_schema.png'
    fig.savefig(path, dpi=300, bbox_inches='tight', facecolor='white')
    plt.close(fig)


def main():
    traffic = pd.read_parquet(ROOT / 'data/processed/camera_minute.parquet').sort_values(['camera_id', 'minute']).reset_index(drop=True)
    predictions = pd.read_parquet(ROOT / 'data/processed/predictions.parquet')
    split = read('split.json')['partitions']
    partition = {d: name for name, p in split.items() for d in p['dates']}
    report = read('kmeans.json')
    final_metrics = read('metrics.json')
    assert len(partition) == sum(len(p['dates']) for p in split.values())
    assert len(traffic) == sum(p['row_count'] for p in split.values())
    assert (predictions.target_ts - predictions.ts).eq(pd.Timedelta(minutes=5)).all()
    assert predictions.partition.eq('test').all()
    assert predictions.correct.eq(predictions.actual_class == predictions.predicted_class).all()
    # Assign frozen regimes to all usable minutes with five-minute history.
    segment = (traffic.camera_id.ne(traffic.camera_id.shift()) | traffic.minute.diff().ne(pd.Timedelta(minutes=1))).cumsum()
    grouped = traffic.groupby(segment, sort=False)
    clustering = traffic.rename(columns={'queue_mean': 'q_now', 'stop_mean': 's_now', 'queue_std': 'q_std', 'stop_std': 's_std'}).copy()
    clustering['dq5'] = traffic.queue_mean - grouped.queue_mean.shift(5)
    clustering['ds5'] = traffic.stop_mean - grouped.stop_mean.shift(5)
    eligible = clustering[report['features']].notna().all(axis=1)
    assert (traffic.minute - grouped.minute.shift(5)).loc[eligible].eq(pd.Timedelta(minutes=5)).all()
    scaler = joblib.load(ROOT / 'models/kmeans_scaler.joblib')
    model = joblib.load(ROOT / 'models/kmeans.joblib')
    with threadpool_limits(limits=4):
        labels = model.predict(scaler.transform(clustering.loc[eligible, report['features']]))
    traffic['cluster_id'] = pd.Series(pd.NA, index=traffic.index, dtype='Int64')
    traffic.loc[eligible, 'cluster_id'] = labels
    names = {int(c): name for c, name in report['regime_names'].items()}
    traffic['regime_name'] = traffic.cluster_id.map(names)
    # Existing saved predictions must retain their original regime assignments.
    matched = predictions.merge(traffic[['camera_id', 'minute', 'cluster_id', 'regime_name']],
                                left_on=['camera_id', 'ts'], right_on=['camera_id', 'minute'],
                                how='left', validate='many_to_one', suffixes=('_saved', '_warehouse'))
    assert matched.cluster_id_saved.eq(matched.cluster_id_warehouse).all()
    assert matched.regime_name_saved.eq(matched.regime_name_warehouse).all()
    days = sorted(traffic.minute.dt.strftime('%Y-%m-%d').unique())
    assert set(days) == set(partition)
    dates = []
    for date in days:
        ts = pd.Timestamp(date)
        dates.append({'date_key': int(ts.strftime('%Y%m%d')), 'date': date, 'day_of_week': ts.day_name(),
                      'is_weekend': int(ts.dayofweek >= 5), 'month': ts.month, 'partition': partition[date]})
    times = pd.DataFrame([{'time_key': m, 'hour': m//60, 'minute': m%60,
                           'time_band': 'morning' if 7 <= m//60 < 12 else 'afternoon' if 12 <= m//60 < 17 else
                           'evening' if 17 <= m//60 < 22 else 'overnight'} for m in range(1440)])
    cameras = pd.DataFrame([{'camera_key': c, 'camera_id': c, 'approach': (c+1)//2,
                             'view': 'front' if c%2 else 'rear'} for c in sorted(traffic.camera_id.unique())])
    traffic = keys(traffic, 'minute')
    pred = keys(predictions, 'ts')
    pred['correct'] = pred.correct.astype(int)
    frames = {'DimDate': pd.DataFrame(dates), 'DimTime': times, 'DimCamera': cameras,
              'FactTrafficMinute': traffic[['date_key', 'time_key', 'camera_key', 'queue_mean', 'stop_mean', 'queue_std', 'stop_std', 'n_valid', 'coverage', 'cluster_id', 'regime_name']],
              'FactPrediction': pred[['date_key', 'time_key', 'camera_key', 'model_name', 'predicted_class', 'actual_class', 'correct']]}
    # Build separately, validate, then replace the generated warehouse atomically.
    descriptor, temp_path = tempfile.mkstemp(prefix='warehouse_build_', suffix='.db', dir=ROOT)
    os.close(descriptor)
    conn = sqlite3.connect(temp_path)
    conn.row_factory = sqlite3.Row
    try:
        conn.executescript((ROOT / 'sql/schema.sql').read_text(encoding='utf-8'))
        with conn:
            for name, frame in frames.items():
                insert(conn, name, frame)
        counts = {name: conn.execute(f'SELECT COUNT(*) FROM {name}').fetchone()[0] for name in frames}
        assert all(counts[name] == len(frame) for name, frame in frames.items())
        assert conn.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
        assert not conn.execute('PRAGMA foreign_key_check').fetchall()
        assert conn.execute("SELECT COUNT(*) FROM FactPrediction p JOIN DimDate d USING(date_key) WHERE d.partition <> 'test'").fetchone()[0] == 0
        accuracy = {}
        for row in conn.execute('SELECT model_name, COUNT(*) n, SUM(correct) correct, AVG(correct) accuracy FROM FactPrediction GROUP BY model_name'):
            accuracy[row['model_name']] = dict(row)
            assert row['n'] == final_metrics['test_rows']
            assert abs(row['accuracy'] - final_metrics['models'][row['model_name']]['accuracy']) < 1e-12
        # Reconcile SQL confusion matrices to saved metrics without new model evaluation.
        for name, metric in final_metrics['models'].items():
            observed = {(r[0], r[1]): r[2] for r in conn.execute('SELECT actual_class, predicted_class, COUNT(*) FROM FactPrediction WHERE model_name=? GROUP BY actual_class, predicted_class', (name,))}
            assert [[observed.get((a, p), 0) for p in metric['class_order']] for a in metric['class_order']] == metric['confusion_matrix']
        results = []
        text = (ROOT / 'sql/queries.sql').read_text(encoding='utf-8')
        for block in text.split('-- query: ')[1:]:
            name, sql = block.split('\n', 1)
            cursor = conn.execute(sql)
            rows = [dict(row) for row in cursor.fetchall()]
            results.append({'name': name.strip(), 'sql': sql.strip(), 'columns': [c[0] for c in cursor.description],
                            'row_count': len(rows), 'rows': rows})
        assert len(results) == 5
        audit = {'row_counts': counts, 'traffic_minutes_with_regimes': int(eligible.sum()),
                 'traffic_minutes_without_regimes': int((~eligible).sum()),
                 'regime_policy': 'Frozen TRAIN scaler/K-Means applied to all usable minutes with continuous five-minute history. No future target required. First five minutes per segment retain NULL regime.',
                 'prediction_time_semantics': 'date_key/time_key identify forecast issue time in Asia/Kolkata. Fixed target horizon is +5 minutes; only saved Phase 6 test predictions loaded.',
                 'camera_view_mapping': 'Odd cameras front, even cameras rear, following the paired-camera convention; a descriptive metadata mapping.',
                 'time_bands': {'morning': '07:00-11:59', 'afternoon': '12:00-16:59', 'evening': '17:00-21:59', 'overnight': '22:00-06:59'},
                 'checks': {'integrity_check': 'ok', 'foreign_key_violations': 0, 'source_row_counts_match': True,
                            'saved_regime_assignments_match': True, 'test_accuracy_and_confusion_matrices_match_saved_metrics': True,
                            'predictions_only_in_test': True, 'queries_executed': len(results)},
                 'prediction_accuracy_reconciliation': accuracy, 'diagram_dpi': 300}
    finally:
        conn.close()
    os.replace(temp_path, ROOT / 'warehouse.db')
    save('warehouse_audit.json', audit)
    save('query_results.json', {'timezone': 'Asia/Kolkata', 'queries': results})
    diagram()
    print('PHASE 7 CHECKS\n' + json.dumps(read('warehouse_audit.json'), indent=2))
    for query in read('query_results.json')['queries']:
        print('\nQUERY: ' + query['name'])
        print(query['sql'])
        print(f"FIRST 10 OF {query['row_count']} RESULT ROWS")
        print(pd.DataFrame(query['rows'][:10]).to_string(index=False))
    print('\nFILES WROTE:\nwarehouse.db\nartifacts/warehouse_audit.json\nartifacts/query_results.json\ncharts/star_schema.png')
    print('SQL SOURCES: sql/schema.sql, sql/queries.sql')


if __name__ == '__main__':
    main()
