import {readFile,writeFile,readdir,stat} from 'node:fs/promises';
import assert from 'node:assert/strict';
import ts from 'typescript';
import initSqlJs from 'sql.js';
import {gunzipSync} from 'node:zlib';
const root=new URL('../',import.meta.url), publicRoot=new URL('public/',root);
const read=async name=>JSON.parse(await readFile(new URL(`data/${name}`,publicRoot),'utf8'));
async function moduleFrom(path){const source=await readFile(new URL(path,root),'utf8');const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));}
const {predict}=await moduleFrom('src/data/predictor.ts');
const {selectOverview,initialFilters}=await moduleFrom('src/data/overview.ts');
const sample=await read('knn_sample.json'),km=await read('kmeans_model.json'),checks=await read('predictor_checks.json');
const agreement=[];
for(const variant of ['A','B']){
  const config=sample.model_configs[`KNN-${variant}`];
  const predictions=checks.rows.map(row=>predict(sample,km,row.raw,variant,config.n_neighbors,config.weights).prediction);
  const same=predictions.filter((p,i)=>p===checks.rows[i][`sample_${variant}`]).length;
  const full=predictions.filter((p,i)=>p===checks.rows[i][`full_${variant}`]).length;
  const row={model:`KNN-${variant}`,rows:checks.rows.length,python_sample_agreement_percent:100*same/checks.rows.length,frozen_full_model_agreement_percent:100*full/checks.rows.length};
  agreement.push(row); console.log('PREDICTOR AGREEMENT',JSON.stringify(row));
  assert.equal(same,checks.rows.length,'JS must match Python sample reference on all verification rows');
}
// Exercise exact-distance voting and deterministic ties with a real training row.
const exact=predict(sample,km,sample.raw_X[0],'A',1,'distance');assert.equal(exact.prediction,sample.y[0]);
const overviewData=Object.fromEntries(await Promise.all(['dataset_profile','cleaning_audit','eda','split','phase5_checks','kmeans','metrics','warehouse_audit','class_balance','thresholds'].map(async name=>[`${name}.json`,await read(`${name}.json`)])));
const overview=selectOverview(overviewData,initialFilters); const metrics=JSON.parse(await readFile(new URL('../artifacts/metrics.json',root),'utf8'));
const comparison=overview.modelRows.map(row=>({model:row.model,overview_macro_f1:row.macro_f1,artifact_macro_f1:metrics.models[row.model].macro_f1,overview_accuracy:row.accuracy,artifact_accuracy:metrics.models[row.model].accuracy}));
for(const row of comparison){assert.equal(row.overview_macro_f1,row.artifact_macro_f1);assert.equal(row.overview_accuracy,row.artifact_accuracy);}
console.log('OVERVIEW vs artifacts/metrics.json');console.table(comparison);
const manifest=await read('manifest.json');const downloads=[];
for(const file of manifest.files){const bytes=await readFile(new URL(file.path,publicRoot));assert.equal(bytes.length,file.bytes,file.path);assert.ok(bytes.length>0);
  if(file.format==='JSON')JSON.parse(bytes.toString());
  if(file.format==='PNG')assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  if(file.format==='CSV.GZ')assert.ok(gunzipSync(bytes).toString().startsWith('camera_id,minute,'));
  if(file.format==='DB')assert.equal(bytes.subarray(0,15).toString(),'SQLite format 3');
  downloads.push({path:file.path,bytes:bytes.length,result:'PASS'});
}
const SQL=await initSqlJs();const db=new SQL.Database(await readFile(new URL('data/warehouse_small.db',publicRoot)));
const queries=(await readFile(new URL('data/queries.sql',publicRoot),'utf8')).split('-- query: ').slice(1);
const queryChecks=queries.map(block=>{const i=block.indexOf('\n'),result=db.exec(block.slice(i+1));assert.ok(result[0]?.values.length);return {name:block.slice(0,i).trim(),rows:result[0].values.length,result:'PASS'};});
db.close();assert.equal(queryChecks.length,5);console.table(queryChecks);
let total=0;for(const name of await readdir(new URL('data/',publicRoot)))total+=(await stat(new URL(`data/${name}`,publicRoot))).size;
assert.ok(total<25_000_000);console.log('TOTAL web/public/data',total,'bytes');
const report={agreement,overview_comparison:comparison,downloads,sql_presets:queryChecks,total_data_bytes:total,missing_evidence:['Pipeline execution timestamp is not recorded.','No academic report PDF exists in the source outputs.'],sample_limitation:'Browser KNN uses 5,000 train rows versus 128,160 full training rows. Full-model disagreement is not a feature-order bug.'};
await writeFile(new URL('qa-evidence.json',root),JSON.stringify(report,null,2));console.table(downloads);
