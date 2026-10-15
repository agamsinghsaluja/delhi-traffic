import { useState } from 'react';
import { ArrowUpRight, ArrowRight, Database, Layers3, CalendarDays, Waypoints, TrendingDown, ShieldCheck, Info, Check, X } from 'lucide-react';
import { Area, AreaChart, BarChart, Bar, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from 'recharts';
import type { OverviewData } from '../data/load';
import { unavailable } from '../data/load';
import { selectOverview, number, percent, dateLabel, executiveSummary, type Filters } from '../data/overview';
import { Empty, Panel, Source } from './Panel';
import { MeasuredChart } from './MeasuredChart';
import { exportRows } from '../data/downloads';

export default function Overview({ data, filters }: { data: OverviewData; filters: Filters }) {
  const view = selectOverview(data, filters);
  const [stage, setStage] = useState<number | null>(null);
  const audit = data['cleaning_audit.json']; const km = data['kmeans.json']; const warehouse = data['warehouse_audit.json'];
  const summary = executiveSummary(data);
  const stages = [
    { label: 'Raw', count: view.raw, unit: 'wide timestamp rows', source: 'cleaning_audit.json', detail: `Each source row contains all cameras. The same input contains ${number(view.observations)} separate camera observations.` },
    { label: 'Clean', count: view.valid, unit: 'valid camera observations', source: 'cleaning_audit.json', detail: audit?.policy.invalid_rows ?? unavailable },
    { label: 'Minute aggregation', count: audit?.checks.output_rows, unit: 'usable camera-minutes', source: 'cleaning_audit.json', detail: audit ? `Keep minutes with coverage ≥ ${percent(audit.policy.minimum_coverage, 0)} of ${number(audit.policy.expected_per_minute)} expected observations. Heavy-traffic outliers are retained.` : unavailable },
    { label: 'Features', count: data['phase5_checks.json']?.output_rows, unit: 'eligible feature rows', source: 'phase5_checks.json', detail: data['phase5_checks.json'] ? `History and exact future targets stay within a continuous camera segment and partition. ${number(data['phase5_checks.json'].feature_columns.length)} input features are exported.` : unavailable },
    { label: 'Regimes', count: km?.train_rows, unit: 'training rows clustered', source: 'kmeans.json', detail: km?.selection_reason ?? unavailable },
    { label: '5-min prediction', count: data['metrics.json']?.test_rows, unit: 'test rows per model', source: 'metrics.json', detail: data['metrics.json']?.test_evaluation ?? unavailable },
    { label: 'Warehouse', count: warehouse ? warehouse.row_counts.FactTrafficMinute + warehouse.row_counts.FactPrediction : undefined, unit: 'rows across both facts', source: 'warehouse_audit.json', detail: warehouse ? `${number(warehouse.row_counts.FactTrafficMinute)} traffic rows and ${number(warehouse.row_counts.FactPrediction)} prediction rows. The downloadable database is a smaller systematic sample.` : unavailable },
  ];
  const modelRows = view.modelRows.map(row => ({ model: row.model, macro_f1: row.macro_f1, accuracy: row.accuracy, high_recall: row.high_recall }));
  const best = view.bestKnn; const persistence = view.persistence;
  const checkpoints = [
    { label: 'Dates split chronologically', ok: data['split.json']?.checks.strict_chronological_order },
    { label: 'Scaler and clusters fitted on train', ok: km?.checks.scaler_fit_train_only && km?.checks.kmeans_fit_train_only },
    { label: 'Lags and targets stay in segment', ok: data['phase5_checks.json']?.checks.same_camera_segment_partition },
    { label: 'Test predictions reused on rerun', ok: data['metrics.json']?.checks.test_predicted_once_per_model },
  ];
  const kpis = [
    { label: 'Raw records', value: number(view.raw), hint: 'Wide timestamp rows · complete dataset', icon: Database, source: 'cleaning_audit.json' },
    { label: 'Clean camera-minutes', value: number(view.minutes), hint: view.filtered ? 'Retained minutes · selected scope' : 'Retained minutes · all cameras', icon: Layers3, source: 'eda.json', spark: view.daily },
    { label: 'Observed days', value: number(view.dates?.length), hint: data['eda.json'] ? `${number(view.cameras.length)} ${view.cameras.length === 1 ? 'camera' : 'cameras'} in selected scope` : unavailable, icon: CalendarDays, source: 'eda.json, split.json' },
    { label: 'Traffic regimes', value: number(view.k), hint: `Selected k · silhouette ${view.silhouette?.toFixed(3) ?? unavailable}`, icon: Waypoints, source: 'kmeans.json' },
    { label: 'Best KNN test macro-F1', value: percent(best?.macro_f1, 2), hint: best ? `${best.model} · higher of saved KNN test scores` : unavailable, icon: ArrowUpRight, source: 'metrics.json' },
    { label: 'Persistence macro-F1', value: percent(persistence?.macro_f1, 2), hint: view.delta == null ? unavailable : `KNN difference: ${view.delta > 0 ? '+' : ''}${view.delta.toFixed(2)} pp`, icon: TrendingDown, source: 'metrics.json' },
  ];
  return <>
    <div className="page-heading"><div><span className="eyebrow">THE STUDY AT A GLANCE</span><h1>Overview</h1><p>From observed traffic to regimes and the next five minutes.</p></div><div className="snapshot-tag"><span/> Artifact snapshot</div></div>
    <div className="kpi-grid">{kpis.map(({ label, value, hint, source, spark }) => <Panel className="kpi" key={label} id={label.toLowerCase().replaceAll(' ', '-')} title={label} source={source} rows={spark ?? [{ metric: label, value, scope: hint, source }]} chart={!!spark}>
      <div className={`kpi-value ${value === unavailable ? 'is-missing' : ''}`}>{value}
        {spark && spark.length > 1 && <div className="spark" title="Retained camera-minutes by observed date"><MeasuredChart><AreaChart data={spark}><Area dataKey="minutes" stroke="var(--accent-end)" fill="var(--accent-soft)" strokeWidth={2} isAnimationActive={false}/></AreaChart></MeasuredChart></div>}
      </div><p>{hint}</p>
    </Panel>)}</div>

    <Panel id="pipeline" title="A traceable path from data to prediction" subtitle="Open a stage to inspect its count and processing rule. Counts below cover the complete pipeline." source="cleaning_audit.json · phase5_checks.json · kmeans.json · metrics.json · warehouse_audit.json" rows={stages.map(({ label, count, unit, source }) => ({ stage: label, count, unit, source }))} className="pipeline-panel">
      <div className="pipeline">{stages.map((step, index) => <button key={step.label} onClick={() => setStage(index)}><span className="stage-dot"><Check size={13}/></span><strong>{step.label}</strong><span>{number(step.count)}</span>{index < stages.length - 1 && <ArrowRight className="stage-arrow" size={14}/>}</button>)}</div>
    </Panel>

    <div className="content-grid">
      <Panel id="summary" title="What the evidence says" subtitle="Executive summary · complete dataset" source="cleaning_audit.json · eda.json · kmeans.json · metrics.json" rows={summary.map(text => ({ finding: text }))} className="summary-panel span-7">
        <div className="summary-intro"><span className="icon-tile"><TrendingDown size={22}/></span><h3>{view.delta == null ? unavailable : view.delta < 0 ? 'Persistence sets the bar.' : 'KNN improves on persistence.'}</h3></div>
        {summary.length ? summary.map((text, index) => <p className={index === summary.length - 1 ? 'summary-verdict' : ''} key={text}>{text}</p>) : <Empty/>}
        <div className="subtle-note"><Info size={15}/><span>A study of one monitored intersection. Regimes describe current traffic; predictions concern relative future stop density.</span></div>
      </Panel>
      <Panel id="regime-share" title="Traffic regime distribution" subtitle="Share of eligible training rows · all cameras" source="kmeans.json" rows={view.centroids ?? []} chart className="span-5">
        {view.centroids?.length ? <><div className="regime-mosaic"><svg className="recharts-surface" viewBox="0 0 440 220" role="img" aria-label={view.centroids.map(row => `${row.suggested_regime_name}: ${percent(row.train_share)}`).join('; ')}>
          {view.centroids.map((row, index, rows) => { const start = rows.slice(0, index).reduce((sum, item) => sum + item.train_share, 0) * 440; const width = row.train_share * 440; const name = row.suggested_regime_name.split(','); return <g key={row.cluster_id}><rect x={start + 3} y={3} width={width - 6} height={214} rx={10} fill={`var(--regime-${row.cluster_id})`}/><text x={start + 19} y={39} fill="white" fontSize={11} fontWeight={500}>REGIME {row.cluster_id}</text><text x={start + 19} y={105} fill="white" fontSize={34} fontWeight={600}>{percent(row.train_share)}</text><text x={start + 19} y={148} fill="white" fontSize={14} fontWeight={600}>{name[0]}</text><text x={start + 19} y={169} fill="white" fontSize={14}>{name[1]?.trim()}</text><text x={start + 19} y={198} fill="white" fontSize={11}>{number(row.train_rows)} training rows</text></g>; })}
        </svg></div><p className="panel-note">Current regimes are distinct from the <span className="class-pill low">LOW</span> <span className="class-pill medium">MEDIUM</span> <span className="class-pill high">HIGH</span> forecast classes.</p></> : <Empty/>}
      </Panel>

      <Panel id="model-performance" title="Does KNN beat a simple baseline?" subtitle="Saved test macro-F1 · all cameras · higher is better" source="metrics.json" rows={modelRows} chart className="span-7">
        {modelRows.length ? <><div className="chart-wrap"><MeasuredChart><BarChart data={modelRows} margin={{ top: 16, right: 16, left: -16, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--grid)"/><XAxis dataKey="model" axisLine={false} tickLine={false} tick={{ fill: 'var(--secondary)', fontSize: 11 }} dy={8}/><YAxis domain={[0, 1]} tickFormatter={value => `${Math.round(value * 100)}%`} axisLine={false} tickLine={false} tick={{ fill: 'var(--secondary)', fontSize: 11 }}/><Tooltip cursor={{ fill: 'var(--accent-soft)' }} content={({ active, payload }) => active && payload?.length ? <div className="glass-tooltip"><strong>{payload[0].payload.model}</strong><span>Macro-F1: {percent(Number(payload[0].value), 2)}</span></div> : null}/><Bar dataKey="macro_f1" radius={[5, 5, 0, 0]} maxBarSize={48} isAnimationActive={false}>{modelRows.map(row => <Cell key={row.model} fill={row.model === 'Persistence' ? 'var(--regime-1)' : row.model === 'Majority' ? '#596681' : row.model === 'KNN-A' ? 'var(--regime-0)' : 'var(--regime-2)'}/>)}</Bar></BarChart></MeasuredChart></div>
          <details className="chart-table"><summary>View exact values</summary><div className="table-scroll"><table><thead><tr><th>Model</th><th>Macro-F1</th><th>Accuracy</th><th>HIGH recall</th></tr></thead><tbody>{modelRows.map(row => <tr key={row.model}><td>{row.model}</td><td>{percent(row.macro_f1, 2)}</td><td>{percent(row.accuracy, 2)}</td><td>{percent(row.high_recall, 2)}</td></tr>)}</tbody></table></div></details></> : <Empty/>}
      </Panel>
      <Panel id="key-findings" title="Key findings" subtitle="Interpretation with the limits kept visible" source="metrics.json · kmeans.json · eda.json" rows={[
        ...(view.delta == null ? [] : [{ finding: 'KNN minus persistence, macro-F1 percentage points', value: view.delta }]),
        ...(view.silhouette == null ? [] : [{ finding: 'Chosen silhouette', value: view.silhouette }]),
        ...(data['eda.json'] ? [{ finding: 'Unobserved calendar dates between endpoints', value: data['eda.json'].data_quality.missing_calendar_dates_between_endpoints }] : []),
      ]} className="span-5">
        <ul className="findings"><li><span className="finding-dot violet"/><div><strong>{view.delta == null ? unavailable : `${Math.abs(view.delta).toFixed(2)} pp ${view.delta < 0 ? 'behind' : 'ahead of'} persistence`}</strong><p>Difference in saved test macro-F1 for the higher-scoring KNN variant.</p></div></li>
          <li><span className="finding-dot teal"/><div><strong>Useful descriptions, overlapping regimes</strong><p>{view.silhouette == null ? unavailable : `The selected silhouette is ${view.silhouette.toFixed(3)}. Cluster names describe centroids, not every observation.`}</p></div></li>
          <li><span className="finding-dot amber"/><div><strong>Observed dates are not continuous</strong><p>{data['eda.json'] ? `${number(data['eda.json'].data_quality.missing_calendar_dates_between_endpoints)} calendar dates between the first and last observation are absent.` : unavailable}</p></div></li></ul>
      </Panel>

      <Panel id="coverage" title="Observation coverage" subtitle={view.filtered ? 'Retained camera-minutes per date · selected scope' : 'Retained camera-minutes per date · complete dataset'} source="eda.json · split.json" rows={view.daily ?? []} chart className="span-7">
        {view.daily?.length && view.cameras.length ? <><div className="coverage-head"><strong>{number(view.minutes)} <small>camera-minutes</small></strong><span>{dateLabel(view.dates?.[0])} — {dateLabel(view.dates?.at(-1))}</span></div><div className="chart-wrap short"><MeasuredChart><AreaChart data={view.daily} margin={{ top: 16, right: 12, left: -14, bottom: 0 }}><defs><linearGradient id="coverage-gradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--accent-end)" stopOpacity={0.3}/><stop offset="100%" stopColor="var(--accent-end)" stopOpacity={0.02}/></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--grid)"/><XAxis dataKey="date" tickFormatter={value => dateLabel(value).replace(/ \d{4}$/, '')} minTickGap={60} axisLine={false} tickLine={false} tick={{ fill: 'var(--secondary)', fontSize: 10 }}/><YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--secondary)', fontSize: 10 }}/><Tooltip content={({ active, payload }) => active && payload?.length ? <div className="glass-tooltip"><strong>{dateLabel(payload[0].payload.date)}</strong><span>{number(Number(payload[0].value))} camera-minutes</span></div> : null}/><Area dataKey="minutes" stroke="var(--accent-end)" strokeWidth={2} fill="url(#coverage-gradient)" isAnimationActive={false}/></AreaChart></MeasuredChart></div><p className="panel-note">Each position is an observed date; calendar gaps are not interpolated.</p></> : <Empty/>}
      </Panel>
      <Panel id="integrity" title="Built to keep time honest" subtitle="Recorded pipeline checks" source="split.json · phase5_checks.json · kmeans.json · metrics.json" rows={checkpoints} className="span-5">
        <div className="integrity-icon"><ShieldCheck size={24}/><span>Leakage controls</span></div><ul className="checks">{checkpoints.map(item => <li key={item.label}>{item.ok === undefined ? <Info size={15}/> : item.ok ? <Check size={15}/> : <X size={15}/>}<span>{item.ok === undefined ? unavailable : item.label}</span></li>)}</ul>
        <p className="panel-note">All timestamps use Asia/Kolkata. Global filtering changes the coverage view; saved training and test results keep their stated scope.</p>
      </Panel>
    </div>
    <footer className="page-footer"><span>Delhi Traffic Density Dataset · artifact-backed analysis</span><span>Static dashboard / no backend</span></footer>
    {stage !== null && <div className="modal-backdrop" onClick={() => setStage(null)}><section className="modal stage-modal" role="dialog" aria-modal="true" aria-labelledby="stage-title" onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Escape') setStage(null); if (e.key === 'Tab') { const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('button'); const first = buttons[0]; const last = buttons[buttons.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } } }}><button autoFocus className="icon-button modal-close" onClick={() => setStage(null)} aria-label="Close stage details"><X size={20}/></button><span className="eyebrow">PIPELINE EVIDENCE</span><h2 id="stage-title">{stages[stage].label}</h2><strong className="stage-count">{number(stages[stage].count)}</strong><p>{stages[stage].unit}</p><p>{stages[stage].detail}</p><button className="secondary-button" onClick={() => exportRows('pipeline-stage', [stages[stage]], 'json')}>Save stage as JSON</button><Source>{stages[stage].source}</Source></section></div>}
  </>;
}
