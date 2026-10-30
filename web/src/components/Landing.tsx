import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Activity, ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Check, ChevronRight, Database, FileCheck2, Layers3, Moon, Play, ShieldCheck, SlidersHorizontal, SquareTerminal, Sun, Waypoints, Zap } from 'lucide-react';
import type { OverviewData } from '../data/load';
import { dateLabel, initialFilters, number, percent, selectOverview } from '../data/overview';
import { exportRows } from '../data/downloads';
import { Source } from './Panel';
import '../styles/landing.css';

const chapters = [
  { id: 'problem', label: 'The question' },
  { id: 'data', label: 'The evidence' },
  { id: 'method', label: 'The method' },
  { id: 'demo', label: 'Explore the dashboard' },
  { id: 'verification', label: 'Verify the work' },
];
const demonstrations = [
  { title: 'Trace the data', route: '/patterns', icon: Activity, tag: 'OBSERVATION', text: 'Choose a camera, approach or partition. Read density over time, compare hourly patterns and inspect the coverage behind the observations.', note: 'Use the source captions and data tables to connect each chart to its exported evidence.', action: 'Explore traffic patterns' },
  { title: 'Inspect the results', route: '/models', icon: Waypoints, tag: 'EVALUATION', text: 'Compare KNN-A and KNN-B with Majority and Persistence. Inspect macro-F1, HIGH recall and the confusion matrices before drawing a conclusion.', note: 'Saved model scores describe the labelled evaluation partition; display filters do not refit the models.', action: 'Compare the models' },
  { title: 'Try a prediction', route: '/predictor', icon: Zap, tag: 'LIVE TOOL', text: 'Start from an exported example, change the observed inputs, and choose the neighbour count and weighting. Run prediction, inspect neighbours, then save the scenario.', note: 'The browser uses a TRAIN sample. This demonstration is distinct from the full models behind the saved test scores.', action: 'Open live predictor' },
  { title: 'Query the warehouse', route: '/sql', icon: SquareTerminal, tag: 'SQL WORKSPACE', text: 'Run a preset or edit the SQL. Inspect the results, sort the table and export it. A two-column result can also become a simple chart.', note: 'The browser database is sampled. Full-warehouse query results remain separately available in the exports.', action: 'Open SQL explorer' },
];
const rehearsal = [
  { id: 'navigation', title: 'Navigation & appearance', text: 'Switch themes, open the mobile menu, jump to a section and check chart labels.', route: '/overview' },
  { id: 'inputs', title: 'Prediction inputs', text: 'Run an example, change an input, rerun, and try an invalid value. Confirm that old results are marked as out of date.', route: '/predictor' },
  { id: 'sql', title: 'SQL results & errors', text: 'Run a preset, try a custom query and verify that invalid SQL produces a clear error.', route: '/sql' },
  { id: 'downloads', title: 'Downloads & source files', text: 'Open a panel CSV/JSON, save a PNG and inspect the report bundle against its source files.', route: '/exports' },
  { id: 'numbers', title: 'Displayed values', text: 'Compare the model table and source JSON; confirm that filters preserve the stated evaluation scope.', route: '/models' },
];

function NextChapter({ id, children }: { id: string; children: ReactNode }) {
  return <a className="lp-next" href={`#${id}`}>{children}<ArrowDown size={15}/></a>;
}
function ChapterHeading({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  return <div className="lp-chapter-heading"><span className="eyebrow">{label}</span><h2>{title}</h2><p>{children}</p></div>;
}

export default function Landing({ data, theme, toggleTheme, errors }: { data: OverviewData | null; theme: string; toggleTheme: () => void; errors: string[] }) {
  const [active, setActive] = useState('problem');
  const [demo, setDemo] = useState(0);
  const [checked, setChecked] = useState<string[]>(() => { try { const value: unknown = JSON.parse(sessionStorage.getItem('delhi-presentation-checks') ?? '[]'); return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && rehearsal.some(item => item.id === id)) : []; } catch { return []; } });
  const [notes, setNotes] = useState(() => { try { return sessionStorage.getItem('delhi-presentation-notes') ?? ''; } catch { return ''; } });
  useEffect(() => { try { sessionStorage.setItem('delhi-presentation-notes', notes); } catch { /* Optional session persistence. */ } }, [notes]);
  useEffect(() => { try { sessionStorage.setItem('delhi-presentation-checks', JSON.stringify(checked)); } catch { /* Optional session persistence. */ } }, [checked]);
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a,b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setActive(visible[0].target.id);
    }, { rootMargin: '-15% 0px -65% 0px' });
    chapters.forEach(chapter => { const node = document.getElementById(chapter.id); if (node) observer.observe(node); });
    return () => observer.disconnect();
  }, []);
  const view = data ? selectOverview(data, initialFilters) : null;
  const eda = data?.['eda.json'], audit = data?.['cleaning_audit.json'], profile = data?.['dataset_profile.json'];
  const split = data?.['split.json'], features = data?.['phase5_checks.json'], km = data?.['kmeans.json'];
  const thresholds = data?.['thresholds.json'], metrics = data?.['metrics.json'], warehouse = data?.['warehouse_audit.json'];
  const missing = 'Not available in artifacts';
  const fmt = (value: number | null | undefined) => value == null ? missing : number(value);
  const recordedChecks = [
    { name: 'Whole dates, in chronological order', value: split?.checks.strict_chronological_order, source: 'split.json' },
    { name: 'Exact future target, no segment crossing', value: features?.checks.target_exactly_five_minutes_ahead && features?.checks.same_camera_segment_partition, source: 'phase5_checks.json' },
    { name: 'Scaling and clustering fitted on TRAIN', value: km?.checks.scaler_fit_train_only && km?.checks.kmeans_fit_train_only, source: 'kmeans.json' },
    { name: 'Configuration selected using validation only', value: metrics?.checks.selection_uses_validation_only, source: 'metrics.json' },
    { name: 'Warehouse reconciles to saved evaluation', value: warehouse?.checks.test_accuracy_and_confusion_matrices_match_saved_metrics, source: 'warehouse_audit.json' },
  ];
  const example = demonstrations[demo]; const DemoIcon = example.icon;
  return <>
    <div className="background-orbs" aria-hidden="true"><i/><i/><i/></div>
    <a className="skip-link" href="#presentation-main">Skip to presentation</a>
    <div className="lp-frame">
      <header className="lp-header">
        <Link className="brand" to="/" aria-label="Delhi Traffic Intelligence presentation"><span className="logo-mark"><Activity size={25}/></span><span className="brand-text">Delhi Traffic<span>Intelligence</span></span></Link>
        <span className="lp-header-label">DATA MINING & DATA WAREHOUSING</span>
        <div className="lp-header-actions"><button className="icon-button" aria-label={`Use ${theme === 'dark' ? 'light' : 'dark'} theme`} onClick={toggleTheme}>{theme === 'dark' ? <Sun size={19}/> : <Moon size={19}/>}</button><Link className="primary-button" to="/overview">Open dashboard<ArrowUpRight size={16}/></Link></div>
      </header>
      <nav className="lp-chapter-nav" aria-label="Presentation chapters">{chapters.map(chapter => <a key={chapter.id} className={active === chapter.id ? 'selected' : ''} aria-current={active === chapter.id ? 'location' : undefined} href={`#${chapter.id}`} onClick={() => setActive(chapter.id)}>{chapter.label}</a>)}</nav>
      <main id="presentation-main" className="lp-main" tabIndex={-1}>
        <section className="lp-hero" aria-labelledby="presentation-title">
          <div className="lp-hero-copy"><span className="eyebrow"><span className="lp-live-dot"/> DELHI TRAFFIC INTELLIGENCE</span><h1 id="presentation-title">Understand the traffic.<br/><em>Look five minutes ahead.</em></h1><p>A reproducible study of traffic density: discover current regimes, predict what follows, and trace every result back to the evidence.</p><div className="lp-hero-actions"><a className="primary-button" href="#problem"><Play size={15}/>Start the presentation</a><Link className="lp-text-link" to="/overview">Explore the analysis<ArrowRight size={16}/></Link></div><div className="lp-hero-tags"><span>K-Means</span><span>KNN</span><span>SQLite</span><span>Delhi Traffic Density Dataset</span></div></div>
          <div className="lp-hero-visual" aria-label="Study workflow: observe density, discover regimes, predict future class">
            <div className="lp-visual-top"><span className="eyebrow">FROM OBSERVATION TO INSIGHT</span><span className="lp-schematic-label">Study schematic</span></div>
            <div className="lp-road" aria-hidden="true"><div className="lp-road-horizontal"/><div className="lp-road-vertical"/><div className="lp-road-centre"><Activity size={35}/></div><span className="lp-road-label">QUEUE DENSITY</span><span className="lp-road-label second">STOP DENSITY</span></div>
            <div className="lp-visual-flow"><div><Database size={18}/><strong>Observe</strong><span>Camera-specific history</span></div><ChevronRight size={16}/><div><Waypoints size={18}/><strong>Describe</strong><span>Current traffic regimes</span></div><ChevronRight size={16}/><div><Zap size={18}/><strong>Predict</strong><span>Future stop-density class</span></div></div>
            <div className="lp-visual-bottom"><span>Relative target classes</span><div><span className="class-pill low">LOW</span><span className="class-pill medium">MEDIUM</span><span className="class-pill high">HIGH</span></div></div>
          </div>
        </section>
        {errors.length > 0 && <div role="alert" className="error">Some evidence could not be loaded. Missing values are not substituted. {errors.join(' · ')}</div>}
        {!data && !errors.length && <p role="status" className="lp-loading">Loading the saved study evidence…</p>}

        <section id="problem" className="lp-chapter">
          <ChapterHeading label="BACKGROUND & OBJECTIVES" title="A short horizon. A testable question.">Can recent camera-specific queue and stop density predict relative stop density five minutes ahead at a monitored Delhi intersection?</ChapterHeading>
          <div className="lp-question-grid"><div className="lp-prose"><p>Traffic observations describe what is happening now. This project asks whether their recent history contains enough information to anticipate what happens next.</p><p>The task is deliberately specific: predict a relative stop-density class for each camera. It is a study of density measurements, not a vehicle-counting system or a city-wide traffic forecast.</p><div className="lp-objective"><span className="eyebrow">THE OBJECTIVE</span><p>Describe recurring conditions, test short-term predictability, and make the complete analysis inspectable.</p></div></div><div className="lp-algorithms"><article><span className="lp-icon"><Waypoints size={20}/></span><div><h3>K-Means describes the present</h3><p>Groups similar, scaled traffic states around centroids. The resulting regimes give the data an interpretable structure without needing regime labels.</p><a href="https://scikit-learn.org/stable/modules/clustering.html#k-means" target="_blank" rel="noreferrer">Algorithm foundation<ArrowUpRight size={13}/></a></div></article><article><span className="lp-icon"><Layers3 size={20}/></span><div><h3>KNN tests what comes next</h3><p>Finds similar historical feature vectors and votes on the future class. Its neighbours provide concrete examples for explaining an individual prediction.</p><a href="https://scikit-learn.org/stable/modules/neighbors.html" target="_blank" rel="noreferrer">Neighbour-based learning<ArrowUpRight size={13}/></a></div></article></div></div>
          <details className="lp-disclosure"><summary><BookOpen size={17}/>Research context, limitations & future scope</summary><div className="lp-disclosure-body"><p><a href="https://www.microsoft.com/en-us/research/publication/accurate-speed-and-density-measurement-for-road-traffic-in-india/" target="_blank" rel="noreferrer">Accurate speed and density measurement for road traffic in India</a> studies measurement in unlaned traffic. It motivates the density-based setting; it does not establish the performance of this project's forecaster.</p><p><strong>Our contribution:</strong> an auditable experiment combining camera-minute aggregation, descriptive clustering, neighbour-based prediction and a queryable warehouse. K-Means and KNN are interpretable starting points, not assumed winners.</p><p><strong>Limits:</strong> one monitored intersection, non-contiguous observation dates, relative target classes and distance-based model assumptions constrain generalisation.</p><p><strong>Future work:</strong> test additional intersections and seasons, compare stronger temporal baselines, examine camera-specific thresholds and evaluate whether richer traffic context improves held-out performance. These are proposed extensions, not completed results.</p></div></details>
          <NextChapter id="data">Start with the evidence</NextChapter>
        </section>

        <section id="data" className="lp-chapter">
          <ChapterHeading label="DATASET & DOCUMENTATION" title="Know what each observation means.">The source, its claims and the cleaning audit form the foundation of the study.</ChapterHeading>
          <div className="lp-stat-strip">{[
            ['Observed dates', fmt(eda?.checks.days)], ['Cameras', fmt(eda?.checks.cameras)], ['Usable camera-minutes', fmt(audit?.checks.output_rows)], ['Minimum coverage', audit ? percent(audit.policy.minimum_coverage, 0) : missing],
          ].map(([label,value]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div><Source>eda.json · cleaning_audit.json</Source>
          <div className="lp-two-col"><article className="lp-surface"><div className="lp-card-heading"><Database size={20}/><h3>From source columns to camera-minutes</h3></div><dl className="lp-definition-list"><div><dt>Queue density</dt><dd>Density accounting for vehicles in the observed road area.</dd></div><div><dt>Stop density</dt><dd>Density accounting for stopped vehicles in that area.</dd></div><div><dt>Epoch timestamps</dt><dd>Parsed as seconds and interpreted in Asia/Kolkata.</dd></div><div><dt>Camera structure</dt><dd>Paired cameras observe each approach. Views remain separate throughout the model pipeline.</dd></div></dl><p className="lp-small">The raw layout is wide: one timestamp row contains queue and stop measurements for every camera. Aggregation produces one row per camera per usable minute.</p><a className="lp-text-link" href="https://delhi-trafficdensity-dataset.github.io/" target="_blank" rel="noreferrer">Original dataset and measurement definitions<ArrowUpRight size={14}/></a><Source>dataset_profile.json · warehouse_audit.json · dataset publisher</Source></article>
          <article className="lp-surface"><div className="lp-card-heading"><FileCheck2 size={20}/><h3>Verify claims before using them</h3></div><ul className="lp-audit-list"><li><span>Observation window</span><strong>{eda?.dates ? `${dateLabel(eda.dates[0])} — ${dateLabel(eda.dates.at(-1))}` : missing}</strong></li><li><span>Missing calendar dates between endpoints</span><strong>{fmt(eda?.data_quality.missing_calendar_dates_between_endpoints)}</strong></li><li><span>Retained minutes where stop exceeds queue</span><strong>{fmt(eda?.data_quality.stop_gt_queue_minutes)}</strong></li><li><span>Minutes excluded by coverage</span><strong>{fmt(eda?.data_quality.dropped_minutes)}</strong></li></ul><p className="lp-small">The detailed source inspection covers a single daily file. The all-day cleaning and EDA artifacts provide the wider coverage evidence; a source claim is not automatically an audit finding.</p><Source>dataset_profile.json · eda.json</Source></article></div>
          <div className="lp-cleaning-rule"><ShieldCheck size={22}/><div><h3>Clean invalid observations, retain real congestion.</h3><p>Remove exact duplicates; flag conflicts, invalid ranges and stop greater than queue. Aggregate valid observations per camera and apply the recorded coverage rule. Do not remove heavy traffic merely because it is statistically unusual.</p></div><Link className="lp-text-link" to="/cleaning">Inspect the audit<ArrowRight size={15}/></Link></div>
          <details className="lp-disclosure"><summary>Source licence & reproducibility</summary><div className="lp-disclosure-body"><p>{profile?.licence.status ?? missing}</p><p>The saved licence finding describes the inspection recorded in the artifact; it is not a new licence determination. SHA-256 checksums identify the raw inputs used by the pipeline.</p><div className="lp-inline-links"><a href={`${import.meta.env.BASE_URL}data/dataset_profile.json`} download>Source profile JSON</a><a href={`${import.meta.env.BASE_URL}data/checksums.json`} download>Checksums JSON</a><Link to="/dataset">Dataset & schema</Link></div></div></details>
          <NextChapter id="method">Follow the technical method</NextChapter>
        </section>

        <section id="method" className="lp-chapter">
          <ChapterHeading label="ENGINEERING, MINING & EVALUATION" title="A pipeline that respects time.">Keep future information out of the inputs, select on validation, and judge the result against a simple baseline.</ChapterHeading>
          <div className="lp-method-grid"><div className="lp-method-steps">{[
            ['Prepare the observations', 'Clean readings, aggregate each camera independently, and retain minutes that meet the coverage rule.'],
            ['Build history and the target', 'Current density, exact lags, trailing means, variability, changes, time and camera indicators describe the observed history. The target is stop density at exactly t + 5 minutes.'],
            ['Learn the traffic regimes', 'Fit scaling and K-Means on TRAIN only. Inspect silhouette, inertia and centroids in original units before naming the regimes.'],
            ['Compare the predictors', 'KNN-A uses traffic, time and camera features. KNN-B adds distances to the frozen centroids. Select neighbour count and weighting by validation macro-F1.'],
            ['Preserve the evidence', 'Store saved traffic and prediction records in SQLite fact tables, joined to date, time and camera dimensions. Static exports power the dashboard.'],
          ].map(([title,text]) => <article key={title}><span className="lp-method-node"/><div><h3>{title}</h3><p>{text}</p></div></article>)}</div>
          <div className="lp-method-aside"><article className="lp-surface"><span className="eyebrow">CHRONOLOGICAL SPLIT</span><h3>Whole dates. No random shuffle.</h3><div className="lp-split" aria-label="Partition shares by observed dates">{split && Object.entries(split.partitions).map(([key,part]) => <div className={key} key={key} style={{flex:part.date_count}}><strong>{percent(part.date_count / split.checks.total_dates,0)}</strong><span>{key === 'val' ? 'Validation' : key === 'train' ? 'Train' : 'Test'}</span></div>)}</div>{split ? <ul className="lp-split-dates">{Object.entries(split.partitions).map(([key,part]) => <li key={key}><strong>{key === 'val' ? 'Validation' : key === 'train' ? 'Train' : 'Test'} · {fmt(part.date_count)} dates</strong><span>{dateLabel(part.first_date)} — {dateLabel(part.last_date)}</span></li>)}</ul> : <p>{missing}</p>}<Source>split.json</Source></article><article className="lp-surface"><span className="eyebrow">FROZEN TARGET LABELS</span><h3>Relative future stop density</h3><p className="lp-small">Percentile boundaries are fitted on eligible training targets, then reused unchanged.</p><div className="lp-thresholds"><div><span className="class-pill low">LOW</span><span>≤ {thresholds?.lower.toFixed(4) ?? missing}</span></div><div><span className="class-pill medium">MEDIUM</span><span>{thresholds ? `${thresholds.lower.toFixed(4)} < target ≤ ${thresholds.upper.toFixed(4)}` : missing}</span></div><div><span className="class-pill high">HIGH</span><span>&gt; {thresholds?.upper.toFixed(4) ?? missing}</span></div></div><Source>thresholds.json</Source></article></div></div>
          <div className="lp-results lp-surface"><div><span className="eyebrow">THE HELD-OUT RESULT</span><h3>{view?.delta == null ? missing : view.delta < 0 ? 'Persistence remains the stronger baseline.' : 'KNN improves on persistence.'}</h3><p>{view?.bestKnn && view.delta != null ? `${view.bestKnn.model} has the higher saved KNN test macro-F1, ${Math.abs(view.delta).toFixed(2)} percentage points ${view.delta < 0 ? 'below' : 'above'} persistence. This comparison describes the saved results; it does not select a new model on the test set.` : missing}</p><p className="lp-small">Macro-F1 gives each target class equal weight. Regimes describe current conditions; they are not the future LOW, MEDIUM and HIGH labels.</p><Link className="lp-text-link" to="/models">Read the full evaluation<ArrowRight size={16}/></Link></div><div className="lp-score-list" aria-label="Saved test macro-F1 scores">{view?.modelRows.map(model => <div key={model.model}><div><span>{model.model}</span><strong>{percent(model.macro_f1,2)}</strong></div><div className="lp-score-track"><span style={{width:`${model.macro_f1*100}%`,background:model.model === 'Persistence' ? 'var(--regime-1)' : 'var(--regime-0)'}}/></div></div>)}</div><Source>metrics.json · all test cameras · frozen evaluation</Source></div>
          <div className="lp-warehouse"><Database size={25}/><div><h3>A warehouse behind the explanation</h3><p>{warehouse ? `${fmt(warehouse.row_counts.FactTrafficMinute)} traffic fact rows and ${fmt(warehouse.row_counts.FactPrediction)} saved prediction fact rows in the full warehouse.` : missing} The browser SQL tool uses a smaller systematic time sample.</p><Source>warehouse_audit.json</Source></div><Link className="lp-text-link" to="/schema">See the star schema<ArrowRight size={15}/></Link></div>
          <NextChapter id="demo">Bring the evidence onto the screen</NextChapter>
        </section>

        <section id="demo" className="lp-chapter">
          <ChapterHeading label="DASHBOARD & DEMONSTRATION" title="Move from explanation to exploration.">Use the dashboard to inspect a claim, change a scenario or query the saved evidence.</ChapterHeading>
          <div className="lp-demo"><div className="lp-demo-menu" role="tablist" aria-label="Dashboard demonstration">{demonstrations.map((item,index) => { const Icon=item.icon; return <button type="button" key={item.route} id={`demo-tab-${index}`} role="tab" aria-controls="demo-panel" aria-selected={demo === index} tabIndex={demo === index ? 0 : -1} onClick={() => setDemo(index)} onKeyDown={event => { const next = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? (index+1)%demonstrations.length : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? (index+demonstrations.length-1)%demonstrations.length : event.key === 'Home' ? 0 : event.key === 'End' ? demonstrations.length-1 : null; if(next!==null){event.preventDefault();setDemo(next);document.getElementById(`demo-tab-${next}`)?.focus();} }}><Icon size={19}/><span>{item.title}</span><ArrowUpRight size={15}/></button>; })}</div><article className="lp-demo-panel" id="demo-panel" role="tabpanel" aria-labelledby={`demo-tab-${demo}`} tabIndex={0}><span className="lp-demo-icon"><DemoIcon size={35}/></span><span className="eyebrow">{example.tag}</span><h3>{example.title}</h3><p>{example.text}</p><div className="lp-demo-note"><ShieldCheck size={17}/><span>{example.note}</span></div><Link className="primary-button" to={example.route}>{example.action}<ArrowRight size={16}/></Link></article></div>
          <div className="lp-demo-caption"><span>Consistent colours. Explicit sources. Downloadable evidence.</span><Link to="/exports">Open the export library<ArrowUpRight size={15}/></Link></div>
          <NextChapter id="verification">Finish by verifying the work</NextChapter>
        </section>

        <section id="verification" className="lp-chapter">
          <ChapterHeading label="TESTING & VERIFICATION" title="Make every claim checkable.">Separate recorded pipeline results from the interactions you verify during the demonstration.</ChapterHeading>
          <div className="lp-two-col"><article className="lp-surface"><div className="lp-card-heading"><ShieldCheck size={22}/><h3>Recorded pipeline checks</h3></div><ul className="lp-recorded-checks">{recordedChecks.map(check => <li key={check.name}><div><strong>{check.name}</strong><a href={`${import.meta.env.BASE_URL}data/${check.source}`} target="_blank" rel="noreferrer">{check.source}<ArrowUpRight size={11}/></a></div><span className={`lp-check-status ${check.value === true ? 'passed' : ''}`}>{check.value === true ? <><Check size={13}/>Passed</> : check.value === false ? 'Failed' : missing}</span></li>)}</ul><p className="lp-small">These statuses come from the saved audit JSON. They do not claim that every possible input or browser has been tested.</p></article>
          <article className="lp-surface"><div className="lp-card-heading"><SlidersHorizontal size={21}/><h3>Demonstration checklist</h3></div><p className="lp-small">Mark an item only after checking it. Selections stay in this browser tab's session and are not automatic test results.</p><ul className="lp-rehearsal">{rehearsal.map(item => <li key={item.id}><label><input type="checkbox" checked={checked.includes(item.id)} onChange={event => setChecked(values => event.target.checked ? [...values,item.id] : values.filter(id=>id!==item.id))}/><span><strong>{item.title}</strong><small>{item.text}</small></span></label><Link to={item.route} aria-label={`Check ${item.title}`}><ArrowUpRight size={17}/></Link></li>)}</ul><details className="lp-rehearsal-notes"><summary>Record an issue or save the checklist</summary><label htmlFor="presentation-notes">Reproduction steps, expected result, observed result and retest notes</label><textarea id="presentation-notes" value={notes} onChange={event=>setNotes(event.target.value)} rows={4}/><div className="lp-inline-links"><button className="secondary-button" onClick={()=>exportRows('presentation-checklist',rehearsal.map(item=>({check:item.title,manually_checked:checked.includes(item.id),route:item.route,notes,scope:'Manual presentation checklist; not automated QA evidence'})),'json')}>Save checklist JSON</button><button className="text-button" onClick={()=>{setChecked([]);setNotes('');}}>Reset checklist</button></div></details></article></div>
          <div className="lp-closing"><span className="eyebrow">THE TAKEAWAY</span><h2>A result worth explaining.<br/>An analysis you can inspect.</h2><p>The project connects a documented dataset, leakage-aware mining, an honest baseline comparison and a working warehouse-backed dashboard.</p><div className="lp-hero-actions"><Link className="primary-button" to="/overview">Open the dashboard<ArrowRight size={17}/></Link><Link className="lp-text-link" to="/exports">Download the evidence<ArrowUpRight size={16}/></Link></div></div>
        </section>
      </main>
      <footer className="lp-footer"><span>Delhi Traffic Intelligence</span><span>K-Means · KNN · SQLite</span><a href="#presentation-main">Back to the beginning<ArrowUpRight size={13}/></a></footer>
    </div>
  </>;
}
