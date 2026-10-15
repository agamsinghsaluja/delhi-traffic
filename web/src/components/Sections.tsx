import { useState } from 'react';
import { ArtifactEvidence, Evidence, LoadState, TableEvidence } from './Evidence';
import { scopeRows, unpack, useResource, type TableData } from '../data/resources';
import type { Filters } from '../data/overview';
import { Features, Regimes, Models, Timeline } from './Mining';
import Predictor from './Predictor';
import { StarSchema, SQLExplorer } from './Warehouse';
import { Distribution, Heatmap } from './Distributions';
import { Exports, About } from './Outputs';
export function Patterns({filters}: {filters:Filters}) {
  const {data,error} = useResource<TableData>('eda_timeseries.json');
  const [date,setDate] = useState(''); const [camera,setCamera] = useState('');
  if (!data) return <LoadState error={error}/>;
  const rows = scopeRows(unpack(data),filters); const dates = [...new Set(rows.map(r=>String(r.date)))]; const cameras = [...new Set(rows.map(r=>String(r.camera_id)))];
  const selectedDate = dates.includes(date) ? date : dates[0]; const selectedCamera = cameras.includes(camera) ? camera : cameras[0];
  return <><div className="section-controls"><label>Observed date <select value={selectedDate ?? ''} onChange={e=>setDate(e.target.value)}>{dates.map(d=><option key={d}>{d}</option>)}</select></label><label>Series camera <select value={selectedCamera ?? ''} onChange={e=>setCamera(e.target.value)}>{cameras.map(c=><option key={c}>{c}</option>)}</select></label></div>
    <Evidence title="Queue and stop through the day" subtitle="Five-minute means; local time in Asia/Kolkata. Each mark aggregates five retained camera-minutes." source="eda_timeseries.json ← camera_minute.parquet" rows={rows.filter(r=>r.date===selectedDate && String(r.camera_id)===selectedCamera)} plot={{x:'time',ys:['queue_mean','stop_mean']}}/>
    <Distribution name="hourly_profile.json" title="Hourly density profile" filters={filters} group="hour" measures={["queue_mean","stop_mean"]} average/>
    <Heatmap filters={filters}/>
    <Distribution name="histograms.json" title="Density distributions" filters={filters} group="lower" measures={["count"]}/>
    <ArtifactEvidence name="eda.json" field="peak_hours_per_camera" title="Peak hours" subtitle="Saved full-dataset peak hours per camera." filters={filters}/>
  </>;
}
export default function Sections({page,title,filters}: {page:string;title:string;filters:Filters}) {
  return <div className="section-stack"><div className="page-heading"><div><span className="eyebrow">EXPORTED EVIDENCE</span><h1>{title}</h1><p>Explore the saved study. All density values use the source dataset’s units.</p></div></div>
    {page==='dataset' && <><ArtifactEvidence name="dataset_profile.json" field="columns_dtypes" title="Source column schema" subtitle="Single inspected daily file; wide camera columns share an epoch timestamp."/><ArtifactEvidence name="dataset_profile.json" title="Inspection and source provenance" subtitle="Inspection scope, licence finding, sampling claims, gaps, missingness and real source rows."/><Heatmap filters={filters} coverage/></>}
    {page==='cleaning' && <><ArtifactEvidence name="cleaning_audit.json" field="policy" title="Cleaning policy" subtitle="Flags can overlap. Extreme valid traffic readings remain in the study."/><TableEvidence name="cleaning_rows.json" title="Before and after cleaning" subtitle="Per-file camera counts, excluded readings and retained minutes. Flags can overlap; global filters apply." filters={filters}/><ArtifactEvidence name="cleaning_audit.json" field="checks" title="Recorded integrity checks" subtitle="Saved assertions from the aggregation pipeline."/></>}
    {page==='patterns' && <Patterns filters={filters}/>}
    {page==='features' && <Features filters={filters}/>}
    {page==='regimes' && <Regimes filters={filters}/>}
    {page==='models' && <Models/>}
    {page==='timeline' && <Timeline filters={filters}/>}
    {page==='predictor' && <Predictor/>}
    {page==='schema' && <StarSchema/>}
    {page==='sql' && <SQLExplorer/>}
    {page==='exports' && <Exports/>}
    {page==='about' && <About/>}
    {page==='guide' && <About guide/>}
  </div>;
}
