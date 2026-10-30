import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router';
import { Activity, Presentation, LayoutDashboard, Database, ScanLine, ChartNoAxesCombined, SlidersHorizontal, Waypoints, BrainCircuit, ChartLine, Zap, Network, SquareTerminal, FolderDown, BookOpen, CircleHelp, Search, Download, Sun, Moon, PanelLeftClose, PanelLeftOpen, Menu, X, ArrowUpRight } from 'lucide-react';
import { loadOverview, unavailable, type OverviewData } from './data/load';
import { initialFilters, type Filters } from './data/overview';
import { downloadBundle } from './data/downloads';
import Overview from './components/Overview';
import Sections from './components/Sections';
import Landing from './components/Landing';
const groups = [
  { title: 'Overview', items: [{ id: 'presentation', name: 'Project Presentation', icon: Presentation }, { id: 'overview', name: 'Overview', icon: LayoutDashboard }] },
  { title: 'Data', items: [{ id: 'dataset', name: 'Dataset & Schema', icon: Database }, { id: 'cleaning', name: 'Cleaning Audit', icon: ScanLine }, { id: 'patterns', name: 'Traffic Patterns', icon: ChartNoAxesCombined }] },
  { title: 'Mining', items: [{ id: 'features', name: 'Features & Labels', icon: SlidersHorizontal }, { id: 'regimes', name: 'Traffic Regimes', icon: Waypoints }, { id: 'models', name: 'Prediction Models', icon: BrainCircuit }, { id: 'timeline', name: 'Prediction Timeline', icon: ChartLine }, { id: 'predictor', name: 'Live Predictor', icon: Zap }] },
  { title: 'Warehouse', items: [{ id: 'schema', name: 'Star Schema', icon: Network }, { id: 'sql', name: 'SQL Explorer', icon: SquareTerminal }] },
  { title: 'Outputs', items: [{ id: 'exports', name: 'Exports & Downloads', icon: FolderDown }, { id: 'about', name: 'Methodology & About', icon: BookOpen }, { id: 'guide', name: 'How to read this dashboard', icon: CircleHelp }] },
];
const destinations = groups.flatMap(group => group.items);
const charts = [ { id: 'pipeline', name: 'Pipeline evidence' }, { id: 'summary', name: 'Executive summary' }, { id: 'regime-share', name: 'Traffic regime distribution' }, { id: 'model-performance', name: 'Test model performance' }, { id: 'key-findings', name: 'Key findings' }, { id: 'coverage', name: 'Observation coverage' }, { id: 'integrity', name: 'Leakage controls' } ];

export default function App() {
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('delhi-theme') === 'light' ? 'light' : 'dark'; } catch { return 'dark'; } });
  const [data, setData] = useState<OverviewData | null>(null); const [errors, setErrors] = useState<string[]>([]);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [collapsed, setCollapsed] = useState(false); const [drawer, setDrawer] = useState(false);
  const [command, setCommand] = useState(false); const [query, setQuery] = useState('');
  const [bundling, setBundling] = useState(false); const [message, setMessage] = useState('');
  const navigate = useNavigate(); const location = useLocation(); const searchRef = useRef<HTMLInputElement>(null);
  const page = location.pathname.slice(1) || 'presentation'; const pageInfo = destinations.find(item => item.id === page);
  useEffect(() => { let mounted = true; loadOverview().then(result => { if (mounted) { setData(result.data); setErrors(result.errors); } }).catch(error => { if (mounted) setErrors([String(error)]); }); return () => { mounted = false; }; }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; try { localStorage.setItem('delhi-theme', theme); } catch { /* Preferences can be blocked without blocking the dashboard. */ } }, [theme]);
  useEffect(() => { const handler = (event: KeyboardEvent) => { if (page !== 'presentation' && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setCommand(value => !value); } if (event.key === 'Escape') { setCommand(false); setDrawer(false); } }; window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler); }, [page]);
  useEffect(() => { if (command) searchRef.current?.focus(); }, [command]);
  useEffect(() => { setDrawer(false); setCommand(false); const target = location.hash ? document.getElementById(location.hash.slice(1)) : null; if (target) target.scrollIntoView(); else window.scrollTo(0, 0); }, [page]);
  const toggleTheme = () => setTheme(value => value === 'dark' ? 'light' : 'dark');
  const cameras = data?.['eda.json']?.camera_ids ?? [];
  const approaches = [...new Set(cameras.map(camera => Math.ceil(camera / 2)))];
  const results = [...destinations.map(item => ({ ...item, chart: false })), ...charts.map(item => ({ ...item, icon: ChartLine, chart: true }))].filter(item => item.name.toLowerCase().includes(query.toLowerCase()));
  function jump(id: string, chart: boolean) { setCommand(false); setQuery(''); navigate(chart ? '/overview' : `/${id}`); if (chart) requestAnimationFrame(() => { const element = document.getElementById(id); element?.scrollIntoView({ block: 'center' }); element?.focus(); }); }
  if (page === 'presentation') return <Landing data={data} theme={theme} toggleTheme={toggleTheme} errors={errors}/>;
  return <><div className="background-orbs" aria-hidden="true"><i/><i/><i/></div><a href="#main-content" className="skip-link" onClick={e => { e.preventDefault(); document.getElementById("main-content")?.focus(); document.getElementById("main-content")?.scrollIntoView(); }}>Skip to content</a>
    <div className={`app-frame ${collapsed ? 'is-collapsed' : ''}`}>
      {drawer && <button className="drawer-backdrop" aria-label="Close navigation" onClick={() => setDrawer(false)}/>}
      <aside className={`sidebar ${drawer ? 'is-open' : ''}`} aria-label="Primary navigation">
        <NavLink to="/overview" className="brand" aria-label="Delhi Traffic Intelligence overview"><span className="logo-mark"><Activity size={25}/></span><span className="brand-text">Delhi Traffic<span>Intelligence</span></span></NavLink>
        <div className="sidebar-caption">TRAFFIC MINING WORKSPACE</div>
        <nav>{groups.map(group => <div className="nav-group" key={group.title}><h2>{group.title}</h2>{group.items.map(({ id, name, icon: Icon }) => <NavLink key={id} to={`/${id}`} onClick={() => setDrawer(false)} title={name} className={({ isActive }) => isActive || (id === 'overview' && page === 'overview') ? 'nav-item active' : 'nav-item'}><Icon size={17}/><span>{name}</span>{id === 'predictor' && <span className="nav-dot"/>}</NavLink>)}</div>)}</nav>
        <div className="sidebar-footer"><span className="eyebrow">DATASET</span><p>Delhi Traffic Density Dataset</p><span>Last pipeline run</span><small>{unavailable}</small><button className="sidebar-theme" onClick={toggleTheme} title={`Use ${theme === 'dark' ? 'light' : 'dark'} theme`}>{theme === 'dark' ? <Sun size={16}/> : <Moon size={16}/>}<span>{theme === 'dark' ? 'Light appearance' : 'Dark appearance'}</span></button><button className="collapse-button" onClick={() => setCollapsed(value => !value)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>}<span>Collapse navigation</span></button></div>
      </aside>
      <div className="workspace">
        <header className="topbar"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setDrawer(true)}><Menu size={20}/></button><button className="command-trigger" onClick={() => setCommand(true)}><Search size={16}/><span>Search sections & charts</span><kbd>⌘ K</kbd></button>
          <div className="toolbar-actions"><button className="icon-button theme-toggle" onClick={toggleTheme} aria-label={`Use ${theme === 'dark' ? 'light' : 'dark'} theme`}>{theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button><button className="primary-button" disabled={!data || bundling} onClick={async () => { if (!data) return; setBundling(true); setMessage(''); try { await downloadBundle(data); setMessage('Report bundle downloaded. Includes exported data and generated Markdown/JSON summaries.'); } catch (error) { setMessage(`Download failed: ${String(error)}`); } finally { setBundling(false); } }}><Download size={16}/><span>{bundling ? 'Preparing bundle…' : 'Download report bundle'}</span></button></div>
        </header>
        <div className="filterbar"><span className="filter-label"><SlidersHorizontal size={14}/> VIEW SCOPE</span><label>Camera<select value={filters.camera} onChange={e => setFilters(value => ({ ...value, camera: e.target.value }))}><option value="all">All cameras</option>{cameras.filter(camera => filters.approach === 'all' || Math.ceil(camera / 2) === Number(filters.approach)).map(camera => <option key={camera} value={camera}>Camera {camera}</option>)}</select></label><label>Approach<select value={filters.approach} onChange={e => setFilters(value => ({ ...value, approach: e.target.value, camera: 'all' }))}><option value="all">All approaches</option>{approaches.map(approach => <option key={approach} value={approach}>Approach {approach}</option>)}</select></label><label>Partition<select value={filters.partition} onChange={e => setFilters(value => ({ ...value, partition: e.target.value as Filters['partition'] }))}><option value="all">All partitions</option><option value="train">Train</option><option value="val">Val</option><option value="test">Test</option></select></label>{Object.values(filters).some(value => value !== 'all') && <button className="text-button" onClick={() => setFilters(initialFilters)}>Reset</button>}<span className="filter-scope">Coverage scope · model panels stay labelled</span></div>
        <main id="main-content" tabIndex={-1}>
          {message && <div className="status-message" role="status">{message}<button className="icon-button" aria-label="Dismiss download status" onClick={() => setMessage('')}><X size={15}/></button></div>}
          {errors.length > 0 && <div className="error" role="alert">Some exports could not be loaded. {errors.join(' · ')}</div>}
          {!data ? <div className="loading-state">{errors.length ? unavailable : 'Loading the exported evidence…'}</div> : page === 'overview' ? <Overview data={data} filters={filters}/> : <Sections key={page} page={page} title={pageInfo?.name ?? "Section not found"} filters={filters}/>}
        </main>
      </div>
    </div>
    {command && <div className="modal-backdrop" onClick={() => setCommand(false)}><section className="modal command-modal" role="dialog" aria-modal="true" aria-label="Jump to a section or chart" onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Tab') { const nodes = e.currentTarget.querySelectorAll<HTMLElement>('button, input'); const first = nodes[0]; const last = nodes[nodes.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } } }}><div className="command-input"><Search size={20}/><input ref={searchRef} aria-label="Search sections and charts" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && results[0]) jump(results[0].id, results[0].chart); }}/><button className="icon-button" aria-label="Close search" onClick={() => setCommand(false)}><X size={18}/></button></div><div className="command-results">{results.map(({ id, name, icon: Icon, chart }) => <button key={id} onClick={() => jump(id, chart)}><Icon size={18}/><span>{name}<small>{chart ? 'Overview panel' : 'Open section'}</small></span><ArrowUpRight size={15}/></button>)}{!results.length && <p>No matching section or chart.</p>}</div><div className="command-footer">Enter to open the first result · Esc to close</div></section></div>}
  </>;
}
