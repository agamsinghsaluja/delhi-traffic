"""Training-only K-Means exploration; no KNN or test evaluation."""
import argparse
import json
import os
from pathlib import Path
import time

ROOT = Path(__file__).resolve().parents[1]
os.environ.setdefault('MPLCONFIGDIR', str(ROOT / 'artifacts' / '.matplotlib'))
os.environ.setdefault('OMP_NUM_THREADS', '4')
import joblib
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler
from sklearn import config_context
from threadpoolctl import threadpool_limits

FEATURES = ['q_now', 's_now', 'q_std', 's_std', 'dq5', 'ds5']


def render(report, train):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib.colors import ListedColormap

    model = joblib.load(ROOT / 'models/kmeans.joblib')
    scaler = joblib.load(ROOT / 'models/kmeans_scaler.joblib')
    assert model.n_clusters == report['selected_k']
    assert len(train) == report['train_rows']
    np.testing.assert_allclose(scaler.mean_, report['scaler']['mean'])
    np.testing.assert_allclose(scaler.inverse_transform(model.cluster_centers_),
                               [[c[f] for f in FEATURES] for c in report['centroids_original']])
    # Names assigned after inspection of this run's inverse-transformed centroids.
    if report['selected_k'] == 2:
        ranked = sorted(report['centroids_original'], key=lambda c: c['q_now'])
        names = {ranked[0]['cluster_id']: 'Lower density, easing', ranked[1]['cluster_id']: 'Higher density, building'}
        report['selection_reason'] = ('Recommend k=2: highest sampled training silhouette, simplest interpretation, '
            'and two substantial clusters. Higher density has positive five-minute changes; lower density has negative changes. '
            'k=4 is a useful descriptive alternative separating stable levels from stronger buildup/clearance, '
            'but has lower silhouette. Inertia falls monotonically without a decisive elbow; silhouette is modest, so regimes overlap.')
    else:
        names = {c['cluster_id']: f"Cluster {c['cluster_id']} (requires renewed interpretation)" for c in report['centroids_original']}
    report['regime_names'] = {str(k): v for k, v in names.items()}
    for c in report['centroids_original']:
        c['suggested_regime_name'] = names[c['cluster_id']]
    report['interpretation_note'] = 'Descriptive current traffic regimes, not the LOW/MEDIUM/HIGH five-minute target classes. Names describe centroids, not every member.'
    labels = model.predict(scaler.transform(train[FEATURES]))
    counts = np.bincount(labels, minlength=model.n_clusters)
    assert counts.tolist() == [c['train_rows'] for c in report['centroids_original']]
    hours = train.ts.dt.tz_convert('Asia/Kolkata').dt.hour
    hourly = pd.crosstab(hours, labels, normalize='index').reindex(columns=range(model.n_clusters), fill_value=0)
    report['train_regime_share_by_hour'] = [{'hour_ist': int(h), **{str(c): float(v) for c, v in row.items()}} for h, row in hourly.iterrows()]
    plt.rcParams.update({'font.size': 11, 'axes.spines.top': False, 'axes.spines.right': False})
    charts = []
    def save(fig, name):
        fig.savefig(ROOT / 'charts' / name, dpi=300, bbox_inches='tight', facecolor='white')
        plt.close(fig)
        charts.append('charts/' + name)
    ks = [r['k'] for r in report['candidates']]
    for metric, ylabel, title, filename in [
        ('inertia', 'Within-cluster sum of squared distances', 'K-Means inertia | standardized training features', 'model_kmeans_elbow.png'),
        ('silhouette', 'Mean silhouette (Euclidean distance)', 'K-Means silhouette | fixed training sample', 'model_kmeans_silhouette.png')]:
        fig, ax = plt.subplots(figsize=(8, 5), layout='constrained')
        vals = [r[metric] for r in report['candidates']]
        ax.plot(ks, vals, 'o-', color='#0072B2')
        ax.axvline(report['selected_k'], color='#D55E00', linestyle='--', label=f"Recommended k={report['selected_k']}")
        ax.set(xlabel='Number of clusters (k)', ylabel=ylabel, title=title, xticks=ks)
        if metric == 'silhouette':
            ax.set_ylim(0, max(vals) * 1.25)
        ax.grid(alpha=0.2); ax.legend()
        save(fig, filename)
    colors = ['#D55E00', '#0072B2', '#009E73', '#CC79A7', '#E69F00', '#56B4E9'][:model.n_clusters]
    sample = np.sort(np.random.default_rng(42).choice(len(train), size=min(20000, len(train)), replace=False))
    report['scatter_sample_rows'] = len(sample)
    fig, ax = plt.subplots(figsize=(9, 7), layout='constrained')
    for c in range(model.n_clusters):
        indices = sample[labels[sample] == c]
        ax.scatter(train.q_now.iloc[indices], train.s_now.iloc[indices], s=3, alpha=0.2, color=colors[c])
        ax.scatter([], [], s=35, color=colors[c], label=f'{c}: {names[c]}')
    for c in report['centroids_original']:
        ax.scatter(c['q_now'], c['s_now'], marker='X', s=180, c=colors[c['cluster_id']], edgecolors='black', linewidths=1)
    ax.plot([0, 1], [0, 1], '--', color='gray', lw=0.8)
    ax.set(xlim=(0, 1), ylim=(0, 1), xlabel='Queue density', ylabel='Stop density',
           title='Training traffic regimes | queue/stop projection\nClustering uses all six features; X marks centroids')
    ax.legend(loc='upper left'); ax.grid(alpha=0.2)
    save(fig, 'model_kmeans_queue_stop_scatter.png')
    fig, ax = plt.subplots(figsize=(10, 5), layout='constrained')
    ax.stackplot(hourly.index, *[hourly[c] * 100 for c in hourly], colors=colors,
                 labels=[f'{c}: {names[c]}' for c in hourly])
    ax.set(xlim=(hourly.index.min(), hourly.index.max()), ylim=(0, 100),
           xlabel='Hour starting (IST)', ylabel='Training camera-minutes (%)',
           title='Regime share by hour | training dates only', xticks=list(hourly.index))
    ax.legend(loc='upper center', bbox_to_anchor=(0.5, -0.17), ncol=2)
    save(fig, 'model_kmeans_regime_share_by_hour.png')
    report['charts'] = charts
    report['chart_dpi'] = 300
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--render-only', action='store_true', help='Reuse saved training fits to regenerate charts')
    args = parser.parse_args()
    data = pd.read_parquet(ROOT / 'data/processed/features.parquet', columns=['partition', 'camera_id', 'ts'] + FEATURES)
    train = data.loc[data.partition.eq('train')].reset_index(drop=True)
    split = json.loads((ROOT / 'artifacts/split.json').read_text())
    assert set(train.ts.dt.strftime('%Y-%m-%d')) == set(split['partitions']['train']['dates'])
    assert np.isfinite(train[FEATURES]).all().all()
    (ROOT / 'models').mkdir(exist_ok=True)
    path = ROOT / 'artifacts/kmeans.json'
    if not args.render_only:
        scaler = StandardScaler().fit(train[FEATURES])
        x = scaler.transform(train[FEATURES])
        rng = np.random.default_rng(42)
        sample = np.sort(rng.choice(len(train), size=min(20000, len(train)), replace=False))
        scores, models = [], {}
        with threadpool_limits(limits=4), config_context(working_memory=256):
            for k in range(2, 7):
                start = time.perf_counter()
                model = KMeans(n_clusters=k, n_init=10, random_state=42).fit(x)
                fit_seconds = time.perf_counter() - start
                score = silhouette_score(x[sample], model.labels_[sample], metric='euclidean')
                centers = scaler.inverse_transform(model.cluster_centers_)
                counts = np.bincount(model.labels_, minlength=k)
                scores.append({'k': k, 'inertia': float(model.inertia_), 'silhouette': float(score),
                               'fit_seconds': fit_seconds, 'iterations': int(model.n_iter_),
                               'centroids_original': [{'cluster_id': c, **dict(zip(FEATURES, map(float, centers[c]))),
                                                       'train_rows': int(counts[c]), 'train_share': float(counts[c]/len(train))} for c in range(k)]})
                models[k] = model
                # Persist before printing so every statistic comes from an artifact.
                path.write_text(json.dumps({'candidates': scores}, indent=2) + '\n')
                saved = json.loads(path.read_text())['candidates'][-1]
                print(json.dumps(saved), flush=True)
        best = max(scores, key=lambda r: r['silhouette'])
        model = models[best['k']]
        report = {'scope': 'Training partition only; no validation/test scoring, baselines, or KNN.',
                  'features': FEATURES, 'train_rows': len(train), 'train_dates': split['partitions']['train']['dates'],
                  'configuration': {'n_init': 10, 'random_state': 42, 'scaler': 'StandardScaler fitted on all training rows'},
                  'silhouette_sampling': {'rows': len(sample), 'random_state': 42,
                                         'method': 'Same uniform sample without replacement for every k, from training only. No training rows subsampled for fitting.'},
                  'scaler': {'mean': scaler.mean_.tolist(), 'scale': scaler.scale_.tolist()},
                  'candidates': scores, 'selected_k': best['k'],
                  'selection_reason': 'Highest sampled training silhouette; centroid interpretability to be reviewed before assigning regime names.',
                  'centroids_original': best['centroids_original'],
                  'checks': {'scaler_fit_train_only': int(scaler.n_samples_seen_) == len(train),
                             'kmeans_fit_train_only': True, 'all_training_rows_used': True,
                             'same_silhouette_sample_for_all_k': True,
                             'cluster_counts_sum_to_train_rows': sum(c['train_rows'] for c in best['centroids_original']) == len(train)}}
        joblib.dump(scaler, ROOT / 'models/kmeans_scaler.joblib')
        joblib.dump(model, ROOT / 'models/kmeans.joblib')
        np.testing.assert_array_equal(joblib.load(ROOT / 'models/kmeans.joblib').predict(x), model.labels_)
        np.testing.assert_allclose(joblib.load(ROOT / 'models/kmeans_scaler.joblib').transform(train[FEATURES]), x)
        report['checks']['model_and_scaler_roundtrip_matches'] = True
        path.write_text(json.dumps(report, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    report = json.loads(path.read_text(encoding='utf-8'))
    report = render(report, train)
    path.write_text(json.dumps(report, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    report = json.loads(path.read_text(encoding='utf-8'))
    print('K-MEANS CHECKS\n' + json.dumps(report['checks'], indent=2))
    print('SELECTED CENTROIDS\n' + json.dumps(report['centroids_original'], indent=2))
    print('FILES WROTE:\nartifacts/kmeans.json\nmodels/kmeans.joblib\nmodels/kmeans_scaler.joblib')
    print('\n'.join(report['charts']))


if __name__ == '__main__':
    main()
