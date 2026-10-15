import { resource, asset, type DownloadFile } from './resources';
import { executiveSummary } from './overview';
import type { OverviewData } from './load';
export type ExportRow = Record<string, unknown>;
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function csv(rows: ExportRow[]) {
  const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
  const cell = (value: unknown) => {
    let text = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  return [keys.map(cell).join(','), ...rows.map(row => keys.map(key => cell(row[key])).join(','))].join('\r\n');
}
export function exportRows(name: string, rows: ExportRow[], format: 'csv' | 'json') {
  saveBlob(new Blob([format === 'csv' ? '\ufeff' + csv(rows) : JSON.stringify(rows, null, 2)], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' }), `${name}.${format}`);
}
export async function exportChart(element: HTMLElement, name: string) {
  // Export the matching full-size coverage plot for the tiny KPI sparkline.
  const chartElement = element.id === 'clean-camera-minutes' ? document.getElementById('coverage') ?? element : element;
  const original = chartElement.querySelector('svg.recharts-surface');
  if (!original) throw new Error('No chart available for PNG export');
  const clone = original.cloneNode(true) as SVGElement;
  const originals = [original, ...original.querySelectorAll('*')];
  [clone, ...clone.querySelectorAll('*')].forEach((node, index) => {
    const style = getComputedStyle(originals[index]);
    for (const key of ['fill', 'stroke', 'font-family', 'font-size', 'font-weight', 'color']) (node as SVGElement).style.setProperty(key, style.getPropertyValue(key));
  });
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const box = original.getBoundingClientRect();
  clone.setAttribute('width', String(box.width)); clone.setAttribute('height', String(box.height));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
  try {
    const image = new Image(); image.src = url; await image.decode();
    const width = Math.max(480, box.width); const height = box.height * width / box.width;
    const canvas = document.createElement('canvas'); canvas.width = width * 3; canvas.height = (height + 80) * 3;
    const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Canvas unavailable');
    ctx.scale(3, 3); ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--page'); ctx.fillRect(0, 0, width, height + 80);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text'); ctx.font = '14px Inter, sans-serif'; ctx.fillText(name.replaceAll('-', ' '), 16, 24); ctx.drawImage(image, 0, 48, width, height);
    ctx.font = '10px Inter, sans-serif'; ctx.fillText(element.querySelector('.source')?.textContent ?? '', 16, height + 69, width - 32);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('PNG encoding failed')), 'image/png'));
    saveBlob(blob, `${name}.png`);
  } finally { URL.revokeObjectURL(url); }
}
export async function downloadBundle(data: OverviewData) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const { files: manifest } = await resource<{files:DownloadFile[]}>('manifest.json');
  // Fail the bundle rather than silently omitting a listed source file.
  await Promise.all(manifest.map(async file => {
    const response = await fetch(asset(file.path));
    if (!response.ok) throw new Error(`Could not include ${file.name}`);
    zip.file(file.path, await response.arrayBuffer());
  }));
  const summary = executiveSummary(data);
  zip.file('summary.md', '# Delhi Traffic Intelligence\n\n' + summary.join('\n\n') + '\n\nSource: cleaning_audit.json, eda.json, kmeans.json, metrics.json.\n\nThe bundle includes every file in the manifest. The complete cleaned CSV is gzip compressed; the SQLite database and browser training set are samples. No academic PDF was supplied. Pipeline run timestamp is not recorded in the source artifacts.');
  zip.file('summary.json', JSON.stringify({ summary, sources: ['cleaning_audit.json', 'eda.json', 'kmeans.json', 'metrics.json'] }, null, 2));
  saveBlob(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), 'delhi-traffic-report-bundle.zip');
}
