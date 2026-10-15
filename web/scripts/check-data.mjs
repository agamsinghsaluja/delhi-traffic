import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
const root = new URL('../public/data/', import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, root), 'utf8'));
const files = await readdir(root);
await Promise.all(files.filter(name => name.endsWith('.json')).map(read));
const [audit, eda, split, km, metrics] = await Promise.all(['cleaning_audit.json','eda.json','split.json','kmeans.json','metrics.json'].map(read));
assert.equal(audit.input_files.reduce((sum, row) => sum + row.wide_rows, 0) * eda.camera_ids.length, audit.per_camera_file.reduce((sum, row) => sum + row.rows_in, 0));
assert.equal(eda.coverage_per_day_camera.reduce((sum, row) => sum + row.minutes, 0), audit.checks.output_rows);
for (const part of Object.values(split.partitions)) {
  const subset = eda.coverage_per_day_camera.filter(row => part.dates.includes(row.date));
  assert.equal(subset.reduce((sum, row) => sum + row.minutes, 0), part.row_count);
  for (const camera of eda.camera_ids) assert.equal(subset.filter(row => row.camera_id === camera).reduce((sum, row) => sum + row.minutes, 0), part.rows_per_camera[camera]);
}
assert.ok(Math.abs(km.centroids_original.reduce((sum, row) => sum + row.train_share, 0) - 1) < 1e-9);
assert.equal(km.centroids_original.reduce((sum, row) => sum + row.train_rows, 0), km.train_rows);
for (const model of Object.values(metrics.models)) assert.equal(model.confusion_matrix.flat().reduce((sum, value) => sum + value, 0), metrics.test_rows);
const SQL = await initSqlJs();
const db = new SQL.Database(await readFile(new URL('warehouse_small.db', root)));
assert.equal(db.exec('PRAGMA integrity_check')[0].values[0][0], 'ok');
const mapping = db.exec('SELECT camera_id, approach FROM DimCamera')[0].values;
assert.ok(mapping.every(([camera, approach]) => Math.ceil(camera / 2) === approach));
db.close();
console.log('CHECKS: exported JSON parses; raw row units reconcile; coverage filters reconcile for every camera and partition; training regime shares sum to one; confusion matrices match test size; sql.js opens the sample database; camera/approach mapping verified against DimCamera.');
