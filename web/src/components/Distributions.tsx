import { useState } from 'react';
import type { Filters } from '../data/overview';
import { scopeRows, unpack, useResource, type TableData, type Row } from '../data/resources';
import { DataTable, Evidence, LoadState } from './Evidence';
import { Panel } from './Panel';
export function Distribution({name,title,filters,group,measures,average=false}:{name:string;title:string;filters:Filters;group:string;measures:string[];average?:boolean}) {
  const {data,error}=useResource<TableData>(name);const [field,setField]=useState('stop_mean');
  if(!data)return <LoadState error={error}/>;
  const source=scopeRows(unpack(data),filters).filter(r=>!r.field||r.field===field);
  const groups=new Map<string,Row[]>(); for(const row of source){const key=String(row[group]);groups.set(key,[...(groups.get(key)??[]),row]);}
  const rows=[...groups].map(([key,list])=>({[group]:Number.isNaN(Number(key))?key:Number(key),...Object.fromEntries(measures.map(m=>[m,Number((list.reduce((sum,r)=>sum+Number(r[m])*(average?Number(r.minutes??1):1),0)/(average?list.reduce((sum,r)=>sum+Number(r.minutes??1),0):1)).toFixed(4))]))})).sort((a,b)=>Number(a[group])-Number(b[group]));
  return <>{data.columns.includes('field')&&<div className="section-controls"><label>Density <select value={field} onChange={e=>setField(e.target.value)}><option value="stop_mean">Stop</option><option value="queue_mean">Queue</option></select></label></div>}<Evidence title={title} subtitle={average?'Mean density weighted by retained camera-minutes across the selected scope.':'Summed counts across the selected cameras and partitions. Bin labels are lower edges.'} source={name} rows={rows} plot={{x:group,ys:measures,kind:average?'line':'bar'}}/></>;
}
export function Heatmap({filters,coverage=false}:{filters:Filters;coverage?:boolean}) {
  const name=coverage?'coverage_matrix.json':'heatmap_hour_date.json';const {data,error}=useResource<TableData>(name);const [camera,setCamera]=useState('');
  if(!data)return <LoadState error={error}/>;
  const scoped=scopeRows(unpack(data),filters), cameras=[...new Set(scoped.map(r=>String(r.camera_id)))];const cam=cameras.includes(camera)?camera:cameras[0];
  const rows=coverage?scoped:scoped.filter(r=>String(r.camera_id)===cam);const dates=[...new Set(rows.map(r=>String(r.date)))].sort();const dimension=coverage?'camera_id':'hour';const xs=[...new Set(rows.map(r=>Number(r[dimension])))].sort((a,b)=>a-b);const field=coverage?'coverage_mean':'stop_mean';
  return <Panel id={coverage?'coverage-matrix':'density-heatmap'} title={coverage?'Camera × date coverage matrix':'Hour × date heatmap'} subtitle={coverage?'Cell intensity is mean recording coverage. Hover to inspect exact values.':'Stop density in each hour; dates are observed days only. Higher intensity means higher density.'} source={name} rows={rows} chart={!!rows.length}>
    {!coverage&&<div className="section-controls"><label>Heatmap camera <select value={cam??''} onChange={e=>setCamera(e.target.value)}>{cameras.map(c=><option key={c}>{c}</option>)}</select></label></div>}
    {rows.length?<div className="heatmap-scroll"><svg className="recharts-surface" viewBox={`0 0 ${125+xs.length*38} ${35+dates.length*20}`} width={125+xs.length*38} height={35+dates.length*20} role="img" aria-label={coverage?'Coverage per camera and observed date':'Stop density per hour and observed date'}>{xs.map((x,i)=><text key={x} x={120+i*38} y={14} fontSize="10" fill="var(--text)">{coverage?'C':''}{x}</text>)}{dates.map((date,j)=><text key={date} x="0" y={36+j*20} fontSize="10" fill="var(--text)">{date}</text>)}{rows.map((r,i)=><rect key={i} x={110+xs.indexOf(Number(r[dimension]))*38} y={23+dates.indexOf(String(r.date))*20} width="35" height="17" rx="3" fill="var(--accent-end)" opacity={0.12+0.88*Number(r[field])}><title>{String(r.date)} · {dimension} {String(r[dimension])}: {String(r[field])}</title></rect>)}</svg></div>:<div className="empty">No observations match these filters.</div>}<details className="chart-table"><summary>Inspect and search the heatmap values</summary><DataTable rows={rows}/></details>
  </Panel>;
}
export function RegimeShares({filters,dimension}:{filters:Filters;dimension:'hour'|'approach'}) {
  const name=`regime_by_${dimension}.json`;const {data,error}=useResource<TableData>(name);
  if(!data)return <LoadState error={error}/>;
  const scoped=scopeRows(unpack(data),filters), clusters=[...new Set(scoped.map(r=>Number(r.cluster_id)))].sort();
  const rows=[...new Set(scoped.map(r=>Number(r[dimension])))].sort((a,b)=>a-b).map(value=>{const group=scoped.filter(r=>r[dimension]===value);const total=group.reduce((s,r)=>s+Number(r.rows),0);return {[dimension]:value,...Object.fromEntries(clusters.map(c=>[`regime_${c}`,group.filter(r=>r.cluster_id===c).reduce((s,r)=>s+Number(r.rows),0)/total]))};});
  return <Evidence title={`Regime share by ${dimension}`} subtitle="Shares sum to one within each selected group. Frozen centroids assign regimes; global scope filters apply." source={name} rows={rows} plot={{x:dimension,ys:clusters.map(c=>`regime_${c}`),kind:'bar'}}/>;
}
