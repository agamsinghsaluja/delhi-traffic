export type KMeansModel = {features:string[];scaler_mean:number[];scaler_scale:number[];centroids_scaled:number[][];regime_names:Record<string,string>};
export type SampleModel = {purpose:string;feature_names_A:string[];feature_names_B:string[];scaler_mean:number[];scaler_scale:number[];X_A:number[][];X_B:number[][];raw_X:number[][];y:string[];rows:{camera_id:number;ts:string}[];model_configs:Record<string,{n_neighbors:number;weights:string}>;voting:{class_order_for_ties:string[]}};
export type PredictorCheck = {camera_id:number;ts:string;raw:number[];actual:string;sample_A:string;sample_B:string;full_A:string;full_B:string};
export function predict(sample:SampleModel, km:KMeansModel, raw:number[], variant:'A'|'B', k:number, weights:string) {
  if (raw.length!==sample.feature_names_A.length || !raw.every(Number.isFinite)) throw new Error('Every training feature needs a finite input.');
  if (!Number.isInteger(k) || k<1 || k>sample.y.length) throw new Error('Neighbour count must be an integer within the training sample size.');
  const scaled=raw.map((x,i)=>(x-sample.scaler_mean[i])/sample.scaler_scale[i]);
  const kmScaled=km.features.map((name,i)=>(raw[sample.feature_names_A.indexOf(name)]-km.scaler_mean[i])/km.scaler_scale[i]);
  const centroidDistances=km.centroids_scaled.map(c=>Math.sqrt(c.reduce((sum,x,i)=>sum+(x-kmScaled[i])**2,0)));
  const x=variant==='A'?scaled:[...scaled,...centroidDistances];
  const neighbors=sample[`X_${variant}`].map((row,i)=>({index:i,distance:Math.sqrt(row.reduce((sum,n,j)=>sum+(n-x[j])**2,0)),label:sample.y[i],...sample.rows[i]})).sort((a,b)=>a.distance-b.distance||a.index-b.index).slice(0,k);
  const zero=neighbors.some(n=>n.distance===0);
  const votes=Object.fromEntries(sample.voting.class_order_for_ties.map(c=>[c,0]));
  for (const n of neighbors) votes[n.label]+=weights==='uniform'?1:zero?(n.distance===0?1:0):1/n.distance;
  const prediction=sample.voting.class_order_for_ties.reduce((best,c)=>votes[c]>votes[best]?c:best);
  return {prediction,votes,neighbors,scaled,centroidDistances,feature_vector:x,raw_inputs:[...raw],variant,k,weights};
}
