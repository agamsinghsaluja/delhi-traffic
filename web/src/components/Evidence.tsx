import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts';
import { Panel } from './Panel';
import { MeasuredChart } from './MeasuredChart';
import { rowsOf, scopeRows, unpack, useResource, type Row, type TableData } from '../data/resources';
import type { Filters } from '../data/overview';

export function LoadState({error}: {error?: string}) { return <div className={error ? 'error' : 'loading-state'} role={error ? 'alert' : 'status'}>{error ?? 'Loading source data…'}</div>; }
export function DataTable({rows,onViewChange}: {rows: Row[];onViewChange?:(rows:Row[])=>void}) {
  const [search, setSearch] = useState(''); const [sort, setSort] = useState(''); const [descending, setDescending] = useState(false); const [page, setPage] = useState(0);
  const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
  const filtered = rows.filter(row => JSON.stringify(row).toLowerCase().includes(search.toLowerCase())).sort((a,b) => {
    if (!sort) return 0;
    const x = a[sort], y = b[sort]; const result = typeof x === 'number' && typeof y === 'number' ? x-y : String(x).localeCompare(String(y));
    return descending ? -result : result;
  });
  const current = Math.min(page, Math.max(0, Math.ceil(filtered.length/15)-1));
  useEffect(()=>{onViewChange?.(filtered);},[rows,search,sort,descending,onViewChange]);
  return <><div className="section-controls"><label>Search table <input aria-label="Search table" value={search} onChange={e => {setSearch(e.target.value); setPage(0);}}/></label><span>{filtered.length.toLocaleString()} rows</span></div>
    {!filtered.length ? <div className="empty">No rows match this selection. Change the filters to broaden the view.</div> : <div className="table-scroll"><table><thead><tr>{keys.map(key => <th key={key}><button onClick={() => {setSort(key); setDescending(sort === key && !descending);}}>{key.replaceAll('_',' ')} {sort === key ? descending ? '↓' : '↑' : '↕'}</button></th>)}</tr></thead><tbody>{filtered.slice(current*15,(current+1)*15).map((row,i) => <tr key={i}>{keys.map(key => <td key={key}>{typeof row[key] === 'object' && row[key] !== null ? <details><summary>Inspect</summary><pre>{JSON.stringify(row[key], null, 2)}</pre></details> : String(row[key] ?? '—')}</td>)}</tr>)}</tbody></table></div>}
    {filtered.length > 15 && <div className="section-controls"><button className="secondary-button" disabled={current===0} onClick={()=>setPage(current-1)}>Previous</button><span>Page {current+1} of {Math.ceil(filtered.length/15)}</span><button className="secondary-button" disabled={(current+1)*15>=filtered.length} onClick={()=>setPage(current+1)}>Next</button></div>}</>;
}
export function Plot({rows, x, ys, kind='line'}: {rows: Row[]; x: string; ys: string[]; kind?: 'line'|'bar'|'scatter'}) {
  const axes = <><CartesianGrid stroke="var(--grid)"/><XAxis dataKey={x} type={kind==='scatter' ? 'number':'category'} tick={{fill:'var(--secondary)',fontSize:10}} minTickGap={35}/><YAxis dataKey={kind==='scatter'?ys[0]:undefined} type="number" tick={{fill:'var(--secondary)',fontSize:10}}/><Tooltip contentStyle={{background:'var(--raised)',borderColor:'var(--border)',color:'var(--text)'}}/>{kind!=='scatter'&&<Legend wrapperStyle={{fontSize:10}}/>}</>;
  return <div className="chart-wrap"><MeasuredChart>{kind === 'scatter' ? <ScatterChart>{axes}<Scatter data={rows} fill="var(--accent-end)" isAnimationActive={false}>{rows.map((r,i)=><Cell key={i} fill={`var(--regime-${r.cluster_id ?? 0})`}/>)}</Scatter></ScatterChart> : kind === 'bar' ? <BarChart data={rows}>{axes}{ys.map((y,i)=><Bar key={y} dataKey={y} fill={`var(--camera-${i+1})`} isAnimationActive={false}/>)}</BarChart> : <LineChart data={rows}>{axes}{ys.map((y,i)=><Line key={y} dataKey={y} stroke={`var(--camera-${i+1})`} dot={false} strokeWidth={2} type={x==='time'&&ys.includes('actual')?'stepAfter':'linear'} isAnimationActive={false}/>)}</LineChart>}</MeasuredChart></div>;
}
export function Evidence({title, subtitle, source, rows, plot}: {title:string; subtitle:string; source:string; rows:Row[]; plot?: {x:string; ys:string[]; kind?:'line'|'bar'|'scatter'}}) {
  const [view,setView]=useState<Row[]|null>(null);
  return <Panel id={title.toLowerCase().replace(/[^a-z0-9]+/g,'-')} title={title} subtitle={subtitle} source={source} rows={view??rows} chart={!!plot && rows.length>0}>
    {plot && rows.length>0 && <Plot rows={rows} {...plot}/>}<DataTable rows={rows} onViewChange={setView}/>
  </Panel>;
}
export function ArtifactEvidence({name, field, title, subtitle, filters}: {name:string; field?:string; title:string; subtitle:string; filters?:Filters}) {
  const {data,error} = useResource<Row>(name);
  if (!data) return <LoadState error={error}/>;
  const rows = rowsOf(field ? data[field] : data);
  return <Evidence title={title} subtitle={subtitle} source={name} rows={filters ? scopeRows(rows,filters):rows}/>;
}
export function TableEvidence({name, title, subtitle, filters, plot}: {name:string;title:string;subtitle:string;filters:Filters;plot?:{x:string;ys:string[];kind?:'line'|'bar'|'scatter'}}) {
  const {data,error} = useResource<TableData>(name);
  if (!data) return <LoadState error={error}/>;
  return <Evidence title={title} subtitle={subtitle} source={name} rows={scopeRows(unpack(data),filters)} plot={plot}/>;
}
