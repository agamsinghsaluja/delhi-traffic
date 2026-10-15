import { useState } from 'react';
import { useResource } from '../data/resources';
import { predict, type KMeansModel, type SampleModel, type PredictorCheck } from '../data/predictor';
import { DataTable, LoadState } from './Evidence';
import { Panel } from './Panel';
import { exportRows } from '../data/downloads';
export default function Predictor() {
  const sample=useResource<SampleModel>('knn_sample.json'), km=useResource<KMeansModel>('kmeans_model.json'), checks=useResource<{rows:PredictorCheck[]}>('predictor_checks.json');
  if (!sample.data||!km.data||!checks.data) return <LoadState error={sample.error??km.error??checks.error}/>;
  return <PredictorForm sample={sample.data} km={km.data} checks={checks.data.rows}/>;
}
function PredictorForm({sample,km,checks}:{sample:SampleModel;km:KMeansModel;checks:PredictorCheck[]}) {
  const [raw,setRaw]=useState(checks[0].raw); const [variant,setVariant]=useState<'A'|'B'>('B');
  const [k,setK]=useState(sample.model_configs['KNN-B'].n_neighbors), [weights,setWeights]=useState(sample.model_configs['KNN-B'].weights);
  const [result,setResult]=useState<ReturnType<typeof predict>>(); const [error,setError]=useState(''); const [preset,setPreset]=useState(0); const [verification,setVerification]=useState<Record<string,unknown>[]>([]);
  const [dirty,setDirty]=useState(false);
  const change=(i:number,value:number)=>{setRaw(values=>values.map((v,j)=>i===j?value:v));setDirty(true);};
  const run=()=>{try{setResult(predict(sample,km,raw,variant,k,weights));setError('');setDirty(false);}catch(e){setError(String(e));}};
  const verify=()=>setVerification((['A','B'] as const).map(v=>{
    const config=sample.model_configs[`KNN-${v}`];
    const predictions=checks.map(row=>predict(sample,km,row.raw,v,config.n_neighbors,config.weights).prediction);
    return {variant:`KNN-${v}`,rows:checks.length,python_sample_agreement_percent:100*predictions.filter((p,i)=>p===checks[i][`sample_${v}`]).length/checks.length,frozen_full_model_agreement_percent:100*predictions.filter((p,i)=>p===checks[i][`full_${v}`]).length/checks.length};
  }));
  return <><Panel id="live-inputs" title="Predict five-minute stop-density class" subtitle="Browser demonstration using the exported TRAIN sample. Global display filters do not change this model; choose camera indicators in the scenario." source="knn_sample.json; kmeans_model.json; predictor_checks.json" rows={sample.feature_names_A.map((feature,i)=>({feature,value:raw[i]}))}>
    <p>{sample.purpose}</p><div className="section-controls"><label>Real test example <select value={preset} onChange={e=>{const i=Number(e.target.value);setPreset(i);setRaw(checks[i].raw);setDirty(true);}}>{checks.map((row,i)=><option key={i} value={i}>{row.ts.slice(0,10)} {row.ts.slice(11,16)} · C{row.camera_id}</option>)}</select></label><label>Variant <select value={variant} onChange={e=>{const v=e.target.value as 'A'|'B';setVariant(v);setK(sample.model_configs[`KNN-${v}`].n_neighbors);setWeights(sample.model_configs[`KNN-${v}`].weights);setDirty(true);}}><option value="A">KNN-A</option><option value="B">KNN-B</option></select></label><label>Neighbours <input aria-label="Neighbours" type="number" min="1" max={sample.y.length} value={k} onChange={e=>{setK(Number(e.target.value));setDirty(true);}}/></label><label>Weights <select value={weights} onChange={e=>{setWeights(e.target.value);setDirty(true);}}><option>distance</option><option>uniform</option></select></label></div>
    <p>Inputs follow the exact saved feature order. Density lags and rolling means describe the observed history. dq5 and ds5 are derived from current and lag-five values. Camera indicators are mutually exclusive.</p><div className="input-grid">{sample.feature_names_A.map((name,i)=><label key={name}>{name}<input aria-label={name} type="number" step="any" value={Number.isNaN(raw[i])?'':raw[i]} readOnly={name==='dq5'||name==='ds5'} onChange={e=>{const value=e.target.value===''?NaN:Number(e.target.value);if(name.startsWith('camera_')){setRaw(values=>values.map((v,j)=>sample.feature_names_A[j].startsWith('camera_')?(i===j?1:0):v));setDirty(true);}else{change(i,value); const prefix=name.startsWith('q_')?'q':name.startsWith('s_')?'s':null;if(prefix&&(name.endsWith('now')||name.endsWith('lag5'))){setRaw(values=>values.map((v,j)=>sample.feature_names_A[j]===`d${prefix}5`?values[sample.feature_names_A.indexOf(`${prefix}_now`)]-values[sample.feature_names_A.indexOf(`${prefix}_lag5`)]:v));}}}}/></label>)}</div>
    <div className="section-controls"><button className="primary-button" onClick={run}>Run prediction</button><button className="secondary-button" onClick={()=>{setRaw(checks[0].raw);setPreset(0);setVariant('B');setK(sample.model_configs['KNN-B'].n_neighbors);setWeights(sample.model_configs['KNN-B'].weights);setResult(undefined);setDirty(false);}}>Reset defaults</button><button className="secondary-button" onClick={verify}>Verify 20 test rows</button></div>{error&&<div className="error" role="alert">{error}</div>}
    {dirty&&result&&<p role="status">Inputs changed. Run prediction to update the result.</p>}
  </Panel>
  {result&&<Panel id="live-result" title={`Predicted class: ${result.prediction}`} subtitle="Votes use all selected neighbours; the five closest observations appear below. This does not replace frozen test metrics." source="knn_sample.json; in-browser Euclidean KNN" rows={[result]}><DataTable rows={Object.entries(result.votes).map(([label,vote])=>({label,vote}))}/><DataTable rows={result.neighbors.slice(0,5)}/><details><summary>Inspect exact KNN feature vector and centroid distances</summary><DataTable rows={result.feature_vector.map((value,i)=>({feature:(result.variant==='A'?sample.feature_names_A:sample.feature_names_B)[i],value}))}/></details><button className="secondary-button" onClick={()=>exportRows('prediction-scenario',[{inputs:result.raw_inputs,result}], 'json')}>Download scenario JSON</button></Panel>}
  {verification.length>0&&<Panel id="predictor-verification" title="JavaScript versus Python" subtitle="Same-sample agreement tests feature order, scaling and voting. Full-model agreement also reflects training-sample approximation." source="predictor_checks.json; frozen predictions.parquet" rows={verification}><DataTable rows={verification}/></Panel>}</>;
}
