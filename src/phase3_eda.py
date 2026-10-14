"""Descriptive EDA only: save statistics and 300 dpi charts, without fitting models."""
import json
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns

ROOT = Path(__file__).resolve().parents[1]


def main():
    data = pd.read_parquet(ROOT / 'data/processed/camera_minute.parquet')
    audit = json.loads((ROOT / 'artifacts/cleaning_audit.json').read_text())
    data['date'] = data.minute.dt.strftime('%Y-%m-%d')
    data['hour'] = data.minute.dt.hour
    data['approach'] = (data.camera_id + 1) // 2
    cameras = sorted(data.camera_id.unique().tolist())
    dates = sorted(data.date.unique().tolist())
    metrics = ['queue_mean', 'stop_mean']
    hourly = data.groupby(['camera_id', 'hour'])[metrics].mean().reset_index()
    summary = data.groupby('camera_id')[metrics].agg(['min', 'max', 'mean', 'median', 'std'])
    peaks = []
    for camera in cameras:
        subset = hourly[hourly.camera_id == camera]
        peaks.append({'camera_id': camera, **{m: {'hour_ist': int(subset.loc[subset[m].idxmax(), 'hour']),
                                                'density': float(subset[m].max())} for m in metrics}})
    approach = data.groupby(['approach', 'date', 'hour'])[metrics].mean().reset_index()
    coverage = data.groupby(['date', 'camera_id']).agg(minutes=('minute', 'size'),
                    coverage_mean=('coverage', 'mean'), coverage_min=('coverage', 'min')).reset_index()
    report = {
        'scope': 'Descriptive statistics of all available retained camera-minutes; no split or model fitting.',
        'aggregation': 'Hourly means weight camera-minutes equally. Approach heatmaps average both cameras for visualization only. Histogram values are minute means.',
        'dates': dates, 'example_day': dates[0], 'camera_ids': cameras,
        'hourly_means': hourly.to_dict('records'), 'peak_hours_per_camera': peaks,
        'summary_stats': {str(c): {m: {s: float(summary.loc[c, (m, s)]) for s in ['min', 'max', 'mean', 'median', 'std']} for m in metrics} for c in cameras},
        'approach_hour_date_means': approach.to_dict('records'),
        'coverage_per_day_camera': coverage.to_dict('records'),
        'data_quality': {'null_cells': int(data.isna().sum().sum()),
                         'stop_gt_queue_minutes': int((data.stop_mean > data.queue_mean).sum()),
                         'flagged_source_rows': sum(r['flagged_rows_excluded_from_aggregation'] for r in audit['per_camera_file']),
                         'exact_duplicates_removed': sum(r['exact_duplicates_removed'] for r in audit['per_camera_file']),
                         'dropped_minutes': sum(r['minutes_dropped'] for r in audit['per_camera_file']),
                         'dropped_minute_times': sorted({r['minute'][11:] for a in audit['per_camera_file'] for r in a['dropped_minutes']}),
                         'missing_calendar_dates_between_endpoints': len(pd.date_range(dates[0], dates[-1])) - len(dates)},
        'checks': {'camera_minute_rows': len(data), 'days': len(dates), 'cameras': len(cameras),
                   'duplicate_camera_minute_keys': int(data.duplicated(['camera_id', 'minute']).sum()),
                   'minimum_retained_coverage': float(data.coverage.min()),
                   'maximum_retained_coverage': float(data.coverage.max()),
                   'min_minutes_per_camera_day': int(coverage.minutes.min()),
                   'max_minutes_per_camera_day': int(coverage.minutes.max())},
    }
    assert report['checks']['duplicate_camera_minute_keys'] == 0
    assert report['data_quality']['null_cells'] == 0
    assert data.coverage.ge(audit['policy']['minimum_coverage']).all()
    chart_dir = ROOT / 'charts'
    chart_dir.mkdir(exist_ok=True)
    sns.set_theme(style='whitegrid', context='notebook')
    colors = sns.color_palette('colorblind', len(cameras))
    written = []

    def save(fig, name):
        path = chart_dir / name
        fig.savefig(path, dpi=300, bbox_inches='tight', facecolor='white')
        plt.close(fig)
        written.append(path.relative_to(ROOT).as_posix())

    fig, axes = plt.subplots(3, 2, figsize=(13, 9), sharex=True, sharey=True, layout='constrained')
    sample = data[data.date == dates[0]]
    for ax, camera in zip(axes.flat, cameras):
        part = sample[sample.camera_id == camera]
        x = part.hour + part.minute.dt.minute / 60
        ax.plot(x, part.queue_mean, lw=0.8, label='Queue', color='#0072B2')
        ax.plot(x, part.stop_mean, lw=0.8, label='Stop', color='#D55E00')
        ax.set(title=f'Camera {camera}', ylim=(0, 1), xticks=range(7, 23, 2))
    axes[0, 0].legend(loc='upper left', ncol=2)
    fig.suptitle(f'Minute densities on {dates[0]} | cameras kept separate')
    fig.supxlabel('Time of day (IST)'); fig.supylabel('Density')
    save(fig, 'eda_one_day_camera_densities.png')

    fig, axes = plt.subplots(3, 2, figsize=(13, 9), sharex=True, sharey=True, layout='constrained')
    for ax, camera in zip(axes.flat, cameras):
        part = data[data.camera_id == camera]
        ax.hist(part.queue_mean, bins=np.linspace(0, 1, 41), density=True, histtype='step', lw=1.5, label='Queue', color='#0072B2')
        ax.hist(part.stop_mean, bins=np.linspace(0, 1, 41), density=True, histtype='step', lw=1.5, label='Stop', color='#D55E00')
        ax.set(title=f'Camera {camera}', xlim=(0, 1))
    axes[0, 0].legend()
    fig.suptitle('Distribution of minute densities | all available days')
    fig.supxlabel('Traffic density'); fig.supylabel('Probability density')
    save(fig, 'eda_queue_stop_histograms.png')

    fig, axes = plt.subplots(1, 2, figsize=(13, 5), sharey=True, layout='constrained')
    for ax, metric, title in zip(axes, metrics, ['Queue', 'Stop']):
        for color, camera in zip(colors, cameras):
            part = hourly[hourly.camera_id == camera]
            ax.plot(part.hour, part[metric], marker='o', ms=3, color=color, label=f'Cam {camera}')
        ax.set(title=title, xlabel='Hour starting (IST)', xticks=range(7, 22, 2), ylim=(0, 1))
    axes[0].set_ylabel('Mean density'); axes[1].legend(ncol=2)
    fig.suptitle('Hourly mean densities by camera | all available days')
    save(fig, 'eda_hourly_mean_by_camera.png')

    for number in sorted(approach.approach.unique()):
        fig, axes = plt.subplots(1, 2, figsize=(13, 12), layout='constrained')
        for ax, metric, title in zip(axes, metrics, ['Queue', 'Stop']):
            pivot = approach[approach.approach == number].pivot(index='date', columns='hour', values=metric).reindex(dates)
            sns.heatmap(pivot, ax=ax, vmin=0, vmax=1, cmap='viridis', yticklabels=True, cbar_kws={'label': 'Mean density'})
            ax.set(title=title, xlabel='Hour starting (IST)', ylabel='Recorded date (unobserved dates omitted)')
            ax.tick_params(axis='y', labelsize=8)
        fig.suptitle(f'Approach {number}: cameras {2*number-1} and {2*number} averaged for display')
        save(fig, f'eda_approach_{number}_hour_date_heatmap.png')

    fig, ax = plt.subplots(figsize=(9, 12), layout='constrained')
    pivot = coverage.pivot(index='date', columns='camera_id', values='coverage_mean').reindex(dates)
    sns.heatmap(pivot, ax=ax, vmin=0, vmax=1, cmap='viridis', annot=True, fmt='.0%', yticklabels=True,
                cbar_kws={'label': 'Mean retained-minute coverage'})
    ax.set(title='Coverage per day and camera | retained minutes only\nDropped boundary minutes are recorded in the cleaning audit', xlabel='Camera', ylabel='Recorded date')
    ax.tick_params(axis='y', labelsize=8)
    save(fig, 'eda_coverage_per_day_camera.png')
    report['charts'] = written
    report['checks']['charts_written'] = len(written)
    report['checks']['chart_dpi'] = 300
    output = ROOT / 'artifacts/eda.json'
    output.write_text(json.dumps(report, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    saved = json.loads(output.read_text(encoding='utf-8'))
    print('PHASE 3 CHECKS')
    for key in ['checks', 'data_quality', 'peak_hours_per_camera', 'summary_stats']:
        print(key + ': ' + json.dumps(saved[key], indent=2))
    print('FILES WROTE:\n' + '\n'.join(written + ['artifacts/eda.json']))


if __name__ == '__main__':
    main()
