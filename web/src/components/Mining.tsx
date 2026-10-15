import { useState } from 'react';
import { Link } from 'react-router';
import { ArtifactEvidence, DataTable, Evidence, LoadState, Plot, TableEvidence } from './Evidence';
import { Distribution, RegimeShares } from './Distributions';
import { Panel } from './Panel';
import { scopeRows, unpack, useResource, type Row, type TableData } from '../data/resources';
import type { Filters } from '../data/overview';
import type { ArtifactMap } from '../data/load';

export type Worked = {formulas:string[];kmeans:Row[];knn:{query:Row;k:number;weights:string;votes:Record<string,number>;prediction:string;neighbors:Row[]}};
export function WorkedExample({kind}: {kind:'kmeans'|'knn'}) {
  const {data,error} = useResource<Worked>('worked_examples.json');
  if (!data) return <LoadState error={error}/>;
  const rows = kind==='kmeans' ? data.kmeans : data.knn.neighbors;
  return <Panel id={`${kind}-worked-example`} title={kind==='kmeans' ? 'K-Means: four real observations' : 'KNN: one real test query'} subtitle="Reproduce the transformation, distance calculation and decision from frozen exports." source="worked_examples.json; kmeans_model.json; knn_sample.json" rows={rows}>
    {data.formulas.slice(0,kind==='kmeans'?2:4).map((formula,i)=><div className="step-card" key={formula}><strong>Step {i+1}</strong><div className="formula">{formula}</div></div>)}
    {kind==='kmeans' ? <><p>Scale each observation with train means and scales, calculate its distance to every centroid, then choose the smallest distance. The table contains all four input vectors, standardized vectors and assignments.</p><DataTable rows={rows}/></> : <><p>Use the exported training sample and the selected {data.knn.k} nearest neighbours with {data.knn.weights} weighting. All neighbours used in the vote are shown in the table. This is a sample-model explanation.</p><DataTable rows={[data.knn.query]}/><DataTable rows={rows}/><DataTable rows={Object.entries(data.knn.votes).map(([label,vote])=>({label,vote}))}/><p>Winning prediction: <strong>{data.knn.prediction}</strong>. Ties follow the saved class order; exact zero-distance neighbours alone vote if present.</p><Link className="secondary-button" to="/predictor">Try this in the live predictor</Link></>}
  </Panel>;
}
export function Features({filters}: {filters:Filters}) {
  return <><ArtifactEvidence name="split.json" field="partitions" title="Chronological date split" subtitle="Whole dates, in time order; counts here precede feature eligibility filtering."/><TableEvidence name="feature_dictionary.json" title="Feature dictionary and training order" subtitle="Every feature is known at the issue minute. Camera indicators are included in the saved training order." filters={filters}/><ArtifactEvidence name="thresholds.json" title="Frozen target thresholds" subtitle="The target is stop density exactly five minutes ahead; percentile thresholds were fitted on train only."/><ArtifactEvidence name="class_balance.json" title="Label balance" subtitle="Saved eligible-row class balance per partition; global camera filters do not recompute these frozen totals."/><Distribution name="target_histogram.json" title="Future stop-density distribution" filters={filters} group="lower" measures={["count"]}/><ArtifactEvidence name="phase5_checks.json" title="Temporal eligibility and leakage checks" subtitle="Exact lags, trailing windows, target timing, continuous segments and row removal evidence."/></>;
}
export function Regimes({filters}: {filters:Filters}) {
  const {data,error} = useResource<ArtifactMap['kmeans.json']>('kmeans.json');
  if (!data) return <LoadState error={error}/>;
  return <><Evidence title="Choosing the number of regimes" subtitle={data.selection_reason} source="kmeans.json / candidates" rows={data.candidates} plot={{x:'k',ys:['silhouette']}}/><Evidence title="Elbow diagnostic" subtitle="Within-cluster inertia on training features; lower values alone do not determine k." source="kmeans.json / candidates" rows={data.candidates} plot={{x:'k',ys:['inertia']}}/><Evidence title="Centroids in original units" subtitle={data.interpretation_note} source="kmeans.json / centroids_original" rows={data.centroids_original}/><RegimeScatter filters={filters}/><RegimeShares filters={filters} dimension="hour"/><RegimeShares filters={filters} dimension="approach"/><WorkedExample kind="kmeans"/></>;
}
function RegimeScatter({filters}: {filters:Filters}) {
  const {data,error} = useResource<TableData>('kmeans_scatter_sample.json');
  const [regime,setRegime] = useState('all');
  if (!data) return <LoadState error={error}/>;
  const all = unpack(data); const rows = scopeRows(all,filters).filter(r=>regime==='all'||String(r.cluster_id)===regime);
  return <><div className="section-controls"><label>Regime <select value={regime} onChange={e=>setRegime(e.target.value)}><option value="all">All regimes</option>{[...new Set(all.map(r=>String(r.cluster_id)))].map(c=><option key={c}>{c}</option>)}</select></label></div><Evidence title="Queue versus stop density" subtitle="Stratified camera × regime sample, capped at 5,000 observations. Filter a regime to inspect its overlap." source="kmeans_scatter_sample.json" rows={rows} plot={{x:'q_now',ys:['s_now'],kind:'scatter'}}/></>;
}
export function Models() {
  const {data,error} = useResource<ArtifactMap['metrics.json']>('metrics.json');
  const [model,setModel] = useState('KNN-B');
  if (!data) return <LoadState error={error}/>;
  const chosen = data.models[model as keyof typeof data.models];
  const comparison = Object.entries(data.models).map(([name,m])=>({model:name,accuracy:m.accuracy,macro_f1:m.macro_f1,high_recall:m.high_recall,train_size:m.train_size,predict_seconds_per_1000:m.predict_seconds_per_1000,fit_seconds:m.fit_seconds}));
  return <><Evidence title="Frozen test comparison" subtitle="Full test set, all cameras; global filters do not change saved metrics. Persistence wins; KNN-B does not outperform KNN-A." source="metrics.json / models" rows={comparison} plot={{x:'model',ys:['macro_f1','accuracy','high_recall'],kind:'bar'}}/><ArtifactEvidence name="validation_grid.json" field="candidates" title="All validation configurations" subtitle="Search and sort by model, neighbours, weighting or macro-F1. Configurations were selected on validation only."/><div className="section-controls"><label>Inspect model <select value={model} onChange={e=>setModel(e.target.value)}>{Object.keys(data.models).map(name=><option key={name}>{name}</option>)}</select></label></div><Evidence title="Confusion matrix" subtitle="Rows are actual classes; columns are predicted classes. Diagonal entries are correct classifications." source="metrics.json / confusion_matrix" rows={chosen.class_order.map((label,i)=>({actual:label,...Object.fromEntries(chosen.class_order.map((c,j)=>[c,chosen.confusion_matrix[i][j]]))}))}/><Evidence title="Per-class metrics" subtitle="HIGH recall measures how many actual high-density targets were identified; support is the number of actual rows." source="metrics.json / per_class" rows={Object.entries(chosen.per_class).map(([label,values])=>({class:label,...values}))}/><WorkedExample kind="knn"/></>;
}
export function Timeline({filters}: {filters:Filters}) {
  const {data,error} = useResource<TableData>('timeline.json'); const [date,setDate] = useState(''); const [camera,setCamera] = useState(''); const [model,setModel] = useState('KNN-B'); const [errorsOnly,setErrorsOnly] = useState(false);
  if (!data) return <LoadState error={error}/>;
  const scoped = scopeRows(unpack(data),filters); const dates=[...new Set(scoped.map(r=>String(r.date)))]; const cameras=[...new Set(scoped.map(r=>String(r.camera_id)))];
  const day=dates.includes(date)?date:dates[0], cam=cameras.includes(camera)?camera:cameras[0];
  const selected=scoped.filter(r=>r.date===day&&String(r.camera_id)===cam);
  const labels=['LOW','MEDIUM','HIGH'];
  const rows=selected.filter(r=>!errorsOnly||r.actual_class!==r[model]);
  const bands=selected.map(r=>({...r,actual:labels.indexOf(String(r.actual_class)),predicted:labels.indexOf(String(r[model]))}));
  return <><div className="section-controls"><label>Test date <select value={day??''} onChange={e=>setDate(e.target.value)}>{dates.map(d=><option key={d}>{d}</option>)}</select></label><label>Camera <select value={cam??''} onChange={e=>setCamera(e.target.value)}>{cameras.map(c=><option key={c}>{c}</option>)}</select></label><label>Model <select value={model} onChange={e=>setModel(e.target.value)}>{data.columns.filter(c=>['KNN-A','KNN-B','Persistence','Majority'].includes(c)).map(m=><option key={m}>{m}</option>)}</select></label><label><input type="checkbox" checked={errorsOnly} onChange={e=>setErrorsOnly(e.target.checked)}/>Errors only in table</label></div>
    <Panel id="prediction-timeline" title="Aligned actual and predicted classes" subtitle="Issue time in IST. Target is five minutes later. 0 = LOW, 1 = MEDIUM, 2 = HIGH. Full charts retain chronological context." source="timeline.json ← predictions.parquet" rows={rows} chart={bands.length>0}>{bands.length ? <><Plot rows={bands} x="time" ys={['actual','predicted']}/><Plot rows={bands} x="time" ys={['target_stop']}/></>:<div className="empty">Only test predictions exist. Select Test or All partitions and a matching camera.</div>}<DataTable rows={rows}/></Panel></>;
}
