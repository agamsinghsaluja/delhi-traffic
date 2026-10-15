import { useEffect, useState } from 'react';
import type { Filters } from './overview';
export type Row = Record<string, unknown>;
export type TableData = { columns: string[]; rows: unknown[][]; scope?: string };
export type DownloadFile = { title: string; description: string; format: string; bytes: number; path: string; name: string };
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const requests = new Map<string, Promise<unknown>>();
export async function resource<T>(name: string): Promise<T> {
  if (!requests.has(name)) requests.set(name, fetch(asset(`data/${name}`)).then(async r => {
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    return r.json();
  }).catch(error => { requests.delete(name); throw error; }));
  return requests.get(name)! as Promise<T>;
}
export function useResource<T>(name: string) {
  const [state, setState] = useState<{data?: T; error?: string}>({});
  useEffect(() => { let active = true; setState({}); resource<T>(name).then(data => { if (active) setState({data}); }).catch(error => { if (active) setState({error: String(error)}); }); return () => { active = false; }; }, [name]);
  return state;
}
export const unpack = (data: TableData): Row[] => data.rows.map(row => Object.fromEntries(data.columns.map((column, i) => [column, row[i]])));
export function scopeRows(rows: Row[], filters: Filters): Row[] {
  return rows.filter(row => (row.camera_id == null || filters.camera === 'all' || Number(row.camera_id) === Number(filters.camera)) &&
    (filters.approach === 'all' || (row.camera_id == null && row.approach == null) || Number(row.approach ?? Math.ceil(Number(row.camera_id) / 2)) === Number(filters.approach)) &&
    (row.partition == null || filters.partition === 'all' || row.partition === filters.partition));
}
export function rowsOf(value: unknown): Row[] {
  if (Array.isArray(value)) return value.map((v, i) => v !== null && typeof v === 'object' ? v as Row : {index: i, value: v});
  if (value && typeof value === 'object') return Object.entries(value).map(([key, v]) => ({key, value: v}));
  return [{value}];
}
