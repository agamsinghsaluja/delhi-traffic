import { useRef, useState, type ReactNode } from 'react';
import { Download, ChevronDown } from 'lucide-react';
import { exportChart, exportRows, type ExportRow } from '../data/downloads';
export function Source({ children }: { children: ReactNode }) { return <div className="source">Source: {children}</div>; }
export function Empty() { return <div className="empty">Not recorded in the source artifacts</div>; }
export function Panel({ id, title, subtitle, source, rows, chart, className = '', children }: { id: string; title: string; subtitle?: string; source: string; rows: ExportRow[]; chart?: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null); const [error, setError] = useState('');
  return <section ref={ref} className={`panel ${className}`} id={id} tabIndex={-1}>
    <div className="panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
      <details className="export-menu"><summary aria-label={`Download ${title}`} title={`Download ${title}`}><Download size={15}/><ChevronDown size={11}/></summary>
        <div className="export-popover">{(['csv', 'json'] as const).map(format => <button key={format} disabled={!rows.length} onClick={e => { exportRows(id, rows, format); e.currentTarget.closest('details')?.removeAttribute('open'); }}><span className={`format ${format}`}>{format.toUpperCase()}</span> Panel data</button>)}
          {chart && <button onClick={async e => { e.currentTarget.closest('details')?.removeAttribute('open'); try { await exportChart(ref.current!, id); } catch (error) { setError(String(error)); } }}><span className="format png">PNG</span> Save chart</button>}
        </div>
      </details>
    </div>
    {children}{error && <p role="alert" className="error">{error}</p>}<Source>{source}</Source>
  </section>;
}
