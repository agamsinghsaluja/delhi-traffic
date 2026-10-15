import type { ArtifactMap } from './artifacts.generated';
export type { ArtifactMap } from './artifacts.generated';
export const unavailable = 'Not available in artifacts';
export type ArtifactName = keyof ArtifactMap;
export type LoadResult<T> = { data: T; error?: never } | { data: null; error: string };
const cache = new Map<string, Promise<LoadResult<unknown>>>();
export function loadArtifact<K extends ArtifactName>(name: K): Promise<LoadResult<ArtifactMap[K]>> {
  if (!cache.has(name)) cache.set(name, (async () => {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/${name}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Expected a JSON object');
      return { data };
    } catch (error) { return { data: null, error: `${name}: ${error instanceof Error ? error.message : 'Unable to load'}` }; }
  })());
  return cache.get(name)! as Promise<LoadResult<ArtifactMap[K]>>;
}
export async function loadSQL(name: 'schema.sql' | 'queries.sql') {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${name}`);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return response.text();
}
export async function loadWarehouse() {
  const [{ default: initSqlJs }, { default: wasmUrl }] = await Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm.wasm?url')]);
  const response = await fetch(`${import.meta.env.BASE_URL}data/warehouse_small.db`);
  if (!response.ok) throw new Error(`warehouse_small.db: HTTP ${response.status}`);
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  return new SQL.Database(new Uint8Array(await response.arrayBuffer()));
}
export const overviewNames = ['dataset_profile.json', 'cleaning_audit.json', 'eda.json', 'split.json', 'phase5_checks.json', 'kmeans.json', 'metrics.json', 'warehouse_audit.json', 'class_balance.json', 'thresholds.json'] as const;
export type OverviewData = { [K in typeof overviewNames[number]]: ArtifactMap[K] | null };
export async function loadOverview(): Promise<{ data: OverviewData; errors: string[] }> {
  const entries = await Promise.all(overviewNames.map(async name => [name, await loadArtifact(name)] as const));
  return {
    data: Object.fromEntries(entries.map(([name, result]) => [name, result.data])) as OverviewData,
    errors: entries.flatMap(([, result]) => result.error ? [result.error] : []),
  };
}
