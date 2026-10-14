"""Tune KNN on validation, then evaluate locked models once on test.

Completed runs reuse persisted test predictions/metrics on rerun.
"""
import hashlib
import json
import os
from pathlib import Path
import time

ROOT = Path(__file__).resolve().parents[1]
os.environ.setdefault('MPLCONFIGDIR', str(ROOT / 'artifacts/.matplotlib'))
os.environ.setdefault('OMP_NUM_THREADS', '4')
import joblib
import numpy as np
import pandas as pd
from sklearn.dummy import DummyClassifier
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_recall_fscore_support
from sklearn.neighbors import KNeighborsClassifier, NearestNeighbors
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits

# Alphabetical class order matches sklearn's deterministic tie convention.
CLASSES = np.array(['HIGH', 'LOW', 'MEDIUM'])
DISPLAY = ['LOW', 'MEDIUM', 'HIGH']
KS = [3, 5, 7, 11, 15]


def save(name, obj):
    path = ROOT / 'artifacts' / name
    path.write_text(json.dumps(obj, indent=2, allow_nan=False) + '\n', encoding='utf-8')


def read(name):
    return json.loads((ROOT / 'artifacts' / name).read_text(encoding='utf-8'))


def classify(values, thresholds):
    return np.select([values <= thresholds['lower'], values <= thresholds['upper']], ['LOW', 'MEDIUM'], default='HIGH')


def metrics(actual, predicted):
    precision, recall, f1, support = precision_recall_fscore_support(actual, predicted, labels=DISPLAY, zero_division=0)
    return {'accuracy': float(accuracy_score(actual, predicted)), 'macro_f1': float(f1_score(actual, predicted, labels=DISPLAY, average='macro', zero_division=0)),
            'high_recall': float(recall[2]), 'class_order': DISPLAY,
            'per_class': {c: {'precision': float(precision[i]), 'recall': float(recall[i]), 'f1': float(f1[i]), 'support': int(support[i])} for i, c in enumerate(DISPLAY)},
            'confusion_matrix': confusion_matrix(actual, predicted, labels=DISPLAY).tolist()}


def vote(distances, indices, y, k, weighting):
    distances, indices = distances[:, :k], indices[:, :k]
    weights = np.ones_like(distances)
    if weighting == 'distance':
        zero = distances == 0
        with np.errstate(divide='ignore'):
            weights = 1 / distances
        rows = zero.any(axis=1)
        weights[rows] = zero[rows]
    scores = np.column_stack([(weights * (y[indices] == c)).sum(axis=1) for c in range(len(CLASSES))])
    return scores.argmax(axis=1)


def transform(frame, features, scaler, variant, km_scaler, km, km_features):
    base = scaler.transform(frame[features])
    if variant == 'KNN-B':
        distances = km.transform(km_scaler.transform(frame[km_features]))
        # Distances already use standardized K-Means coordinates; append unchanged.
        return np.column_stack([base, distances])
    return base


def render(report, predictions):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    import seaborn as sns
    sns.set_theme(style='whitegrid')
    written = []
    def chart(fig, filename):
        fig.savefig(ROOT / 'charts' / filename, dpi=300, bbox_inches='tight', facecolor='white')
        plt.close(fig)
        written.append('charts/' + filename)
    fig, axes = plt.subplots(2, 2, figsize=(12, 10), layout='constrained')
    for ax, (name, result) in zip(axes.flat, report['models'].items()):
        matrix = np.array(result['confusion_matrix'])
        sns.heatmap(matrix, annot=True, fmt='d', cmap='Blues', ax=ax, xticklabels=DISPLAY, yticklabels=DISPLAY, cbar=False)
        ax.set(title=name, xlabel='Predicted class', ylabel='Actual class')
    fig.suptitle('One-time test evaluation | confusion matrices (counts)')
    chart(fig, 'model_test_confusion_matrices.png')
    fig, ax = plt.subplots(figsize=(10, 5), layout='constrained')
    names = list(report['models'])
    x = np.arange(len(names))
    for j, (metric, label) in enumerate([('accuracy', 'Accuracy'), ('macro_f1', 'Macro-F1'), ('high_recall', 'HIGH recall')]):
        ax.bar(x + (j-1)*0.25, [report['models'][n][metric] for n in names], width=0.25, label=label)
    ax.set(xticks=x, xticklabels=names, ylim=(0, 1), ylabel='Score', title='Final test comparison | configurations selected on validation')
    ax.legend(loc='upper center', bbox_to_anchor=(0.5, -0.12), ncol=3)
    chart(fig, 'model_test_comparison.png')
    day = report['timeline_example']['date']
    camera = report['timeline_example']['camera_id']
    example = predictions[(predictions.camera_id == camera) & (predictions.ts.dt.strftime('%Y-%m-%d') == day)]
    fig, axes = plt.subplots(4, 1, figsize=(13, 10), sharex=True, layout='constrained')
    coding = {'LOW': 0, 'MEDIUM': 1, 'HIGH': 2}
    for ax, name in zip(axes, names):
        part = example[example.model_name == name].sort_values('target_ts')
        time_of_day = part.target_ts.dt.hour + part.target_ts.dt.minute/60
        ax.step(time_of_day, part.actual_class.map(coding), where='post', color='black', lw=1.1, label='Actual')
        ax.step(time_of_day, part.predicted_class.map(coding), where='post', color='#D55E00', alpha=0.8, lw=0.8, label='Predicted')
        ax.set(title=name, yticks=[0, 1, 2], yticklabels=DISPLAY, ylim=(-0.2, 2.2))
    axes[0].legend(ncol=2, loc='upper right')
    axes[-1].set_xlabel('Target time (IST); prediction made five minutes earlier')
    fig.suptitle(f'Test timeline | {day}, camera {camera} | first test date and lowest camera ID')
    chart(fig, 'model_test_prediction_timeline.png')
    return written


def main():
    fingerprint_paths = ['data/processed/features.parquet', 'artifacts/thresholds.json', 'artifacts/split.json',
                         'models/kmeans.joblib', 'models/kmeans_scaler.joblib']
    fingerprints = {}
    for filename in fingerprint_paths:
        with (ROOT / filename).open('rb') as stream:
            fingerprints[filename] = hashlib.file_digest(stream, 'sha256').hexdigest()
    output = ROOT / 'data/processed/predictions.parquet'
    if (ROOT / 'artifacts/metrics.json').exists():
        report = read('metrics.json')
        assert report['input_sha256'] == fingerprints, 'Inputs changed; refuse to silently repeat test evaluation'
        assert output.exists(), 'Saved test predictions missing; refusing a second evaluation'
        predictions = pd.read_parquet(output)
        print('Reusing saved one-time test results; no refitting or reevaluation.', flush=True)
    else:
        assert not output.exists(), 'Existing predictions require review before any new test evaluation'
        data = pd.read_parquet(ROOT / 'data/processed/features.parquet')
        features = read('phase5_checks.json')['feature_columns']
        thresholds = read('thresholds.json')
        km_report = read('kmeans.json')
        assert km_report['selected_k'] == 2
        km = joblib.load(ROOT / 'models/kmeans.joblib')
        km_scaler = joblib.load(ROOT / 'models/kmeans_scaler.joblib')
        km_features = km_report['features']
        assert km.n_clusters == 2
        km_report['regime_names'] = {'0': 'Higher density, building', '1': 'Lower density, easing'}
        km_report['regime_names_status'] = 'Adopted for Phase 6 following user instruction to use the recommendation.'
        save('kmeans.json', km_report)
        train = data.loc[data.partition == 'train'].reset_index(drop=True)
        val = data.loc[data.partition == 'val'].reset_index(drop=True)
        assert len(train) <= 300000, 'This run expects full training data; larger data needs recorded stratified sampling'
        split = read('split.json')['partitions']
        for name, frame in [('train', train), ('val', val)]:
            assert set(frame.ts.dt.strftime('%Y-%m-%d')) == set(split[name]['dates'])
            assert np.array_equal(classify(frame.target_stop.to_numpy(), thresholds), frame.target_class.to_numpy())
        assert not any(c in features for c in ['target_stop', 'target_class', 'target_ts', 'partition', 'cluster_id'])
        y = np.searchsorted(CLASSES, train.target_class.to_numpy())
        yval = val.target_class.to_numpy()
        start = time.perf_counter()
        majority = DummyClassifier(strategy='most_frequent').fit(np.zeros((len(train), 1)), y)
        majority_fit = time.perf_counter() - start
        majority_label = str(CLASSES[majority.predict([[0]])[0]])
        grid = {'selection_metric': 'validation macro-F1', 'selection_tie_break': 'smaller n_neighbors, then uniform weighting',
                'train_rows': len(train), 'validation_rows': len(val), 'training_subsampled': False,
                'feature_columns_A': features, 'feature_columns_B': features + ['centroid_distance_0', 'centroid_distance_1'],
                'preprocessing': 'StandardScaler on all A features including time and camera one-hot, fitted on TRAIN. B appends unscaled Euclidean distances in the frozen standardized K-Means space.',
                'neighbor_search': 'Exact Euclidean brute force. Compute 15 neighbors once per variant and reuse prefixes for the validation grid.',
                'baselines': {'Majority': metrics(yval, np.repeat(majority_label, len(val))),
                              'Persistence': metrics(yval, classify(val.s_now.to_numpy(), thresholds))},
                'candidates': [], 'selected': {}}
        final = {}
        with threadpool_limits(limits=4):
            for variant in ['KNN-A', 'KNN-B']:
                scaler = StandardScaler().fit(train[features])
                x = transform(train, features, scaler, variant, km_scaler, km, km_features)
                xv = transform(val, features, scaler, variant, km_scaler, km, km_features)
                print(f'{variant}: finding validation neighbors.', flush=True)
                neighbors = NearestNeighbors(n_neighbors=15, algorithm='brute', metric='euclidean', n_jobs=4).fit(x)
                distances, indices = neighbors.kneighbors(xv)
                for k in KS:
                    for weights in ['uniform', 'distance']:
                        predicted_codes = vote(distances, indices, y, k, weights)
                        # Verify optimized grid voting against sklearn on a fixed validation slice.
                        reference = KNeighborsClassifier(n_neighbors=k, weights=weights, algorithm='brute', metric='euclidean', n_jobs=4).fit(x, y)
                        np.testing.assert_array_equal(predicted_codes[:128], reference.predict(xv[:128]))
                        result = metrics(yval, CLASSES[predicted_codes])
                        grid['candidates'].append({'model': variant, 'n_neighbors': k, 'weights': weights,
                                                   'accuracy': result['accuracy'], 'macro_f1': result['macro_f1'], 'high_recall': result['high_recall']})
                candidates = [r for r in grid['candidates'] if r['model'] == variant]
                selected = sorted(candidates, key=lambda r: (-r['macro_f1'], r['n_neighbors'], r['weights'] != 'uniform'))[0]
                grid['selected'][variant] = selected
                save('validation_grid.json', grid)
                print('Selected on validation: ' + json.dumps(read('validation_grid.json')['selected'][variant]), flush=True)
                # Refit selected preprocessing and model on TRAIN only, as specified.
                start = time.perf_counter()
                fitted_scaler = StandardScaler().fit(train[features])
                xf = transform(train, features, fitted_scaler, variant, km_scaler, km, km_features)
                fitted = KNeighborsClassifier(n_neighbors=selected['n_neighbors'], weights=selected['weights'],
                                              algorithm='brute', metric='euclidean', n_jobs=4).fit(xf, y)
                fit_time = time.perf_counter() - start
                bundle = {'model': fitted, 'scaler': fitted_scaler, 'features': features, 'class_order': CLASSES.tolist(),
                          'variant': variant, 'kmeans': km if variant == 'KNN-B' else None,
                          'kmeans_scaler': km_scaler if variant == 'KNN-B' else None, 'kmeans_features': km_features,
                          'distance_scaling': 'No further scaling of appended centroid distances'}
                filename = f'models/{variant.lower().replace("-", "_")}.joblib'
                joblib.dump(bundle, ROOT / filename)
                restored = joblib.load(ROOT / filename)
                np.testing.assert_array_equal(restored['model'].predict(xv[:128]), fitted.predict(xv[:128]))
                final[variant] = (fitted, fitted_scaler, fit_time)
        grid['checks'] = {'all_20_grid_combinations_scored': len(grid['candidates']) == 20,
                          'grid_votes_match_sklearn_on_validation_slice': True, 'selection_uses_validation_only': True,
                          'final_refit_train_only': True, 'model_serialization_predictions_match': True}
        save('validation_grid.json', grid)
        joblib.dump({'model': majority, 'class_order': CLASSES.tolist()}, ROOT / 'models/baseline_majority.joblib')
        joblib.dump({'rule': 'Classify s_now using frozen TRAIN thresholds', 'thresholds': thresholds}, ROOT / 'models/baseline_persistence.joblib')
        # Configurations are now locked. Test is used only below, once per model.
        test = data.loc[data.partition == 'test'].reset_index(drop=True)
        assert set(test.ts.dt.strftime('%Y-%m-%d')) == set(split['test']['dates'])
        assert np.array_equal(classify(test.target_stop.to_numpy(), thresholds), test.target_class.to_numpy())
        report = {'input_sha256': fingerprints, 'test_evaluation': 'One prediction pass per locked model; reruns reuse stored results.',
                  'train_rows': len(train), 'test_rows': len(test), 'majority_class': majority_label,
                  'selected_configs': grid['selected'], 'models': {},
                  'timing_method': 'Wall clock. KNN fit includes final scaler fit, training transform and classifier fit; excludes existing K-Means fit. Test predict includes feature transform and prediction. Four computation threads. Times are machine-specific.',
                  'timeline_example': {'date': min(split['test']['dates']), 'camera_id': int(test.camera_id.min())}}
        prediction_frames = []
        with threadpool_limits(limits=4):
            clusters = km.predict(km_scaler.transform(test[km_features]))
            for name in ['Majority', 'Persistence', 'KNN-A', 'KNN-B']:
                print(f'One-time test prediction: {name}', flush=True)
                start = time.perf_counter()
                if name == 'Majority':
                    predicted = CLASSES[majority.predict(np.zeros((len(test), 1)))]
                    fit_seconds = majority_fit
                elif name == 'Persistence':
                    predicted = classify(test.s_now.to_numpy(), thresholds)
                    fit_seconds = 0.0
                else:
                    fitted, scaler, fit_seconds = final[name]
                    xt = transform(test, features, scaler, name, km_scaler, km, km_features)
                    predicted = CLASSES[fitted.predict(xt)]
                seconds = time.perf_counter() - start
                result = metrics(test.target_class.to_numpy(), predicted)
                result.update({'fit_seconds': fit_seconds, 'predict_seconds': seconds,
                               'predict_seconds_per_1000': seconds * 1000 / len(test), 'train_size': len(train),
                               'fit_note': 'No classifier fit; reuses frozen TRAIN thresholds.' if name == 'Persistence' else 'TRAIN only'})
                report['models'][name] = result
                frame = test[['camera_id', 'ts', 'target_ts', 'partition', 'target_stop']].copy()
                frame['model_name'] = name
                frame['actual_class'] = test.target_class
                frame['predicted_class'] = predicted
                frame['correct'] = frame.actual_class == frame.predicted_class
                frame['cluster_id'] = clusters
                frame['regime_name'] = [km_report['regime_names'][str(c)] for c in clusters]
                prediction_frames.append(frame)
        predictions = pd.concat(prediction_frames, ignore_index=True)
        assert not predictions.duplicated(['model_name', 'camera_id', 'ts']).any()
        assert predictions.groupby('model_name').size().eq(len(test)).all()
        predictions.to_parquet(output, index=False)
        pd.testing.assert_frame_equal(predictions, pd.read_parquet(output))
        report['checks'] = {**grid['checks'], 'frozen_kmeans_and_thresholds_reused': True,
                            'no_duplicate_model_camera_timestamp': True, 'all_models_same_test_rows': True,
                            'test_predicted_once_per_model': True, 'predictions_roundtrip_matches': True}
        report['prediction_rows'] = len(predictions)
        save('metrics.json', report)
    report['charts'] = render(report, predictions)
    report['chart_dpi'] = 300
    save('metrics.json', report)
    report = read('metrics.json')
    print('PHASE 6 CHECKS\n' + json.dumps(report['checks'], indent=2))
    print('FINAL TEST COMPARISON\n' + json.dumps(report['models'], indent=2))
    print('FILES WROTE:\nartifacts/validation_grid.json\nartifacts/metrics.json\ndata/processed/predictions.parquet\nmodels/knn_a.joblib\nmodels/knn_b.joblib\nmodels/baseline_majority.joblib\nmodels/baseline_persistence.joblib\n' + '\n'.join(report['charts']))


if __name__ == '__main__':
    main()
