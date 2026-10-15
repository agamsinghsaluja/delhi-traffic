import type { OverviewData } from './load';
export type Filters = { camera: string; approach: string; partition: 'all' | 'train' | 'val' | 'test' };
export const initialFilters: Filters = { camera: 'all', approach: 'all', partition: 'all' };
export const number = (value: number | undefined | null) => value == null || !Number.isFinite(value) ? 'Not recorded in the source artifacts' : new Intl.NumberFormat('en-IN').format(value);
export const percent = (value: number | undefined | null, digits = 1) => value == null || !Number.isFinite(value) ? 'Not recorded in the source artifacts' : `${(value * 100).toFixed(digits)}%`;
export const dateLabel = (value?: string) => value ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(`${value.slice(0, 10)}T12:00:00+05:30`)) : 'Not recorded in the source artifacts';
export function selectOverview(data: OverviewData, filters: Filters) {
  const audit = data['cleaning_audit.json'];
  const eda = data['eda.json'];
  const split = data['split.json'];
  const cameras = eda?.camera_ids?.filter(camera => (filters.camera === 'all' || camera === Number(filters.camera)) && (filters.approach === 'all' || Math.ceil(camera / 2) === Number(filters.approach))) ?? [];
  const dates = filters.partition === 'all' ? eda?.dates : split?.partitions?.[filters.partition]?.dates;
  const coverage = eda?.coverage_per_day_camera?.filter(row => cameras.includes(row.camera_id) && dates?.includes(row.date));
  const daily = dates?.map(date => ({ date, minutes: coverage?.filter(row => row.date === date).reduce((sum, row) => sum + row.minutes, 0) ?? 0 }));
  const raw = audit?.input_files?.reduce((sum, file) => sum + file.wide_rows, 0);
  const observations = audit?.per_camera_file?.reduce((sum, row) => sum + row.rows_in, 0);
  const valid = audit?.per_camera_file?.reduce((sum, row) => sum + row.valid_observations, 0);
  const models = data['metrics.json']?.models;
  const modelRows = models ? Object.entries(models).map(([model, values]) => ({ model, ...values })) : [];
  const bestKnn = modelRows.filter(row => row.model.startsWith('KNN')).sort((a, b) => b.macro_f1 - a.macro_f1)[0];
  const persistence = modelRows.find(row => row.model === 'Persistence');
  const delta = bestKnn && persistence ? (bestKnn.macro_f1 - persistence.macro_f1) * 100 : undefined;
  const centroids = data['kmeans.json']?.centroids_original;
  const k = data['kmeans.json']?.selected_k;
  const silhouette = data['kmeans.json']?.candidates?.find(row => row.k === k)?.silhouette;
  return { cameras, dates, coverage, daily, raw, observations, valid, modelRows, bestKnn, persistence, delta, centroids, k, silhouette,
    minutes: coverage?.reduce((sum, row) => sum + row.minutes, 0),
    filtered: Object.values(filters).some(value => value !== 'all'),
  };
}
export function executiveSummary(data: OverviewData) {
  const view = selectOverview(data, initialFilters);
  const lines = [];
  if (view.raw != null && view.minutes != null && view.dates) lines.push(`${number(view.raw)} source timestamp rows become ${number(view.minutes)} usable camera-minutes across ${number(view.dates.length)} observed dates. Cameras remain separate throughout the pipeline.`);
  if (view.k != null) lines.push(`K-Means identifies ${number(view.k)} descriptive traffic regimes using training data. These describe current conditions; LOW, MEDIUM and HIGH are separate future stop-density classes.`);
  if (view.bestKnn && view.persistence && view.delta != null) lines.push(`${view.bestKnn.model} has the higher saved KNN test macro-F1 at ${percent(view.bestKnn.macro_f1, 2)}, compared with persistence at ${percent(view.persistence.macro_f1, 2)} (${view.delta.toFixed(2)} percentage points). ${view.delta < 0 ? 'Persistence remains the stronger baseline on this test set.' : 'The KNN variant improves on persistence on this test set.'} This is a descriptive test comparison, not a new model-selection step.`);
  return lines;
}
