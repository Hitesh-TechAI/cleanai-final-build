'use client'

import { useMemo, useState } from 'react'
import {
  Activity,
  ArrowDownToLine,
  ArrowUpRight,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  CloudUpload,
  Database,
  FileCheck2,
  FileText,
  Filter,
  GitBranch,
  History,
  LayoutDashboard,
  MoreHorizontal,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Table2,
  Upload,
  UserRound,
  WandSparkles,
  X,
  Zap,
} from 'lucide-react'

const issues = [
  { label: 'Missing values', count: 126, color: 'bg-[#67e8f9]', percent: 42 },
  { label: 'Duplicate rows', count: 74, color: 'bg-[#bef264]', percent: 25 },
  { label: 'Format conflicts', count: 58, color: 'bg-[#818cf8]', percent: 19 },
  { label: 'Outliers', count: 41, color: 'bg-[#fb7185]', percent: 14 },
]

const navItems = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Datasets', icon: Database },
  { label: 'Explorer', icon: Table2 },
  { label: 'AI Analysis', icon: Sparkles },
  { label: 'Cleaning plans', icon: WandSparkles },
  { label: 'Versions', icon: GitBranch },
  { label: 'Reports', icon: FileCheck2 },
  { label: 'Activity log', icon: History },
]

const rows = [
  ['00124', 'Northwind Labs', 'northwind.io', 'Enterprise', 'Active', '2026-08-21'],
  ['00125', 'Morrow & Co.', 'morrow.co', 'Growth', 'Active', '2026-08-21'],
  ['00126', 'Aster Systems', 'astersystems.com', 'Enterprise', 'Review', '2026-08-20'],
  ['00127', 'Canyon Works', 'canyon.works', 'Starter', 'Active', '2026-08-20'],
]

export default function Page() {
  const [activeNav, setActiveNav] = useState('Overview')
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [isDemo, setIsDemo] = useState(false)
  const [planApplied, setPlanApplied] = useState(false)
  const [selectedRows, setSelectedRows] = useState<string[]>([])
  const [toast, setToast] = useState('')

  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2600)
  }

  const score = isDemo ? (planApplied ? 91 : 43) : (planApplied ? 98 : 94)
  const selectedAll = selectedRows.length === rows.length
  const selectedLabel = useMemo(() => selectedRows.length ? `${selectedRows.length} selected` : 'Select rows', [selectedRows.length])

  const runAnalysis = () => {
    setIsAnalyzing(true)
    notify('Analysis queued — CleanAI is scanning your dataset')
    window.setTimeout(() => {
      setIsAnalyzing(false)
      notify('Analysis complete — 299 issues found')
    }, 1800)
  }

  const loadDemo = () => {
    setIsDemo(true)
    setPlanApplied(false)
    notify('Demo dataset loaded — 9 issues ready to explore')
  }

  const toggleAll = () => setSelectedRows(selectedAll ? [] : rows.map((row) => row[0]))
  const toggleRow = (id: string) => setSelectedRows((current) => current.includes(id) ? current.filter((row) => row !== id) : [...current, id])

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="noise" aria-hidden="true" />
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-border bg-sidebar px-4 py-5 lg:flex lg:flex-col">
          <div className="flex items-center gap-3 px-3 pb-8">
            <div className="brand-mark"><Sparkles className="size-4" /></div>
            <div><p className="text-sm font-semibold tracking-tight">Clean<span className="text-cyan">AI</span></p><p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Data quality, decoded</p></div>
          </div>
          <div className="mb-3 px-3 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Workspace</div>
          <nav className="flex flex-col gap-1" aria-label="Primary navigation">
            {navItems.map(({ label, icon: Icon }) => <button key={label} onClick={() => setActiveNav(label)} className={`nav-item ${activeNav === label ? 'nav-item-active' : ''}`}><Icon className="size-4" /><span>{label}</span>{label === 'Datasets' && <span className="ml-auto rounded-md bg-accent px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">4</span>}</button>)}
          </nav>
          <div className="my-7 border-t border-border" />
          <div className="mb-3 px-3 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Recent datasets</div>
          <div className="flex flex-col gap-1">{['customers_q3.csv', 'product_catalog.csv', 'support_tickets.csv'].map((name, index) => <button key={name} onClick={() => notify(`${name} selected`)} className="flex items-center gap-3 rounded-lg px-3 py-2 text-left text-xs text-muted-foreground transition hover:bg-accent hover:text-foreground"><FileText className="size-3.5" /><span className="truncate">{name}</span><span className="ml-auto size-1.5 rounded-full bg-lime" /></button>)}</div>
          <div className="mt-auto rounded-xl border border-border bg-card p-3"><div className="mb-2 flex items-center justify-between"><span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Monthly usage</span><Zap className="size-3.5 text-lime" /></div><div className="mb-2 flex items-end justify-between"><span className="text-xl font-semibold tracking-tight">68%</span><span className="font-mono text-[10px] text-muted-foreground">34 / 50 runs</span></div><div className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full w-[68%] rounded-full bg-lime" /></div><button className="mt-3 text-xs text-cyan hover:underline" onClick={() => notify('Upgrade options opened')}>Upgrade workspace <ArrowUpRight className="ml-1 inline size-3" /></button></div>
          <button onClick={() => notify('Profile menu opened')} className="mt-4 flex items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-accent"><div className="avatar">JD</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">Jordan Davis</p><p className="truncate text-[10px] text-muted-foreground">Acme Analytics</p></div><ChevronDown className="size-3.5 text-muted-foreground" /></button>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="flex h-16 items-center justify-between border-b border-border bg-background/80 px-5 backdrop-blur-xl lg:px-8"><div className="flex items-center gap-3"><div className="brand-mark lg:hidden"><Sparkles className="size-4" /></div><span className="font-mono text-xs text-muted-foreground">Workspace /</span><span className="text-xs font-medium">{activeNav}</span></div><div className="flex items-center gap-2"><button className="icon-button hidden sm:inline-flex" onClick={() => notify('Search is ready')} aria-label="Search"><Search className="size-4" /></button><button className="icon-button" onClick={() => notify('No new notifications')} aria-label="Notifications"><Bell className="size-4" /></button><button className="button-primary" onClick={() => setIsUploadOpen(true)}><Plus className="size-4" /> <span className="hidden sm:inline">New dataset</span></button></div></header>

          <div className="mx-auto max-w-[1440px] px-5 py-7 lg:px-8 lg:py-9">
            <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><div className="mb-3 flex items-center gap-2"><span className="eyebrow">Overview</span><span className="status-pill"><span className="size-1.5 rounded-full bg-lime" />All systems operational</span></div><h1 className="text-balance text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Good morning, Jordan<span className="text-cyan">.</span></h1><p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Your data workspace is looking healthy. Review the latest quality report or keep refining your customer dataset.</p></div><div className="flex items-center gap-2"><button className="button-secondary" onClick={loadDemo}><Sparkles className="size-4" />Try demo dataset</button><button className="button-secondary" onClick={() => notify('Report exported as PDF')}><ArrowDownToLine className="size-4" />Export report</button><button className="button-primary" onClick={runAnalysis} disabled={isAnalyzing}>{isAnalyzing ? <RefreshCw className="size-4 animate-spin" /> : <Play className="size-4" />}{isAnalyzing ? 'Analyzing' : 'Run analysis'}</button></div></div>

            <div className="hero-grid mb-5"><div className="panel hero-panel"><div className="flex items-start justify-between"><div><div className="mb-2 flex items-center gap-2"><Database className="size-4 text-cyan" /><span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Active dataset</span></div><h2 className="text-xl font-semibold tracking-tight">customers_q3.csv</h2><p className="mt-1 text-xs text-muted-foreground">Uploaded Aug 21, 2026 · 18.4 MB · 24,891 rows</p></div><button className="icon-button" onClick={() => notify('Dataset actions opened')} aria-label="More dataset actions"><MoreHorizontal className="size-4" /></button></div><div className="mt-8 flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between"><div><p className="mb-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Quality score</p><div className="flex items-baseline gap-3"><span className="score-number">{score}</span><span className="text-lg text-muted-foreground">/ 100</span><span className="score-change"><ArrowUpRight className="size-3" /> +6.2%</span></div><p className="mt-2 text-xs text-muted-foreground">Excellent — ready for production use</p></div><div className="score-ring" style={{ '--score': `${score * 3.6}deg` } as React.CSSProperties}><div className="score-ring-inner"><span className="font-mono text-[10px] text-muted-foreground">SCORE</span><span className="text-2xl font-semibold">{score}</span></div></div></div></div><div className="panel flex flex-col justify-between"><div className="flex items-start justify-between"><div><p className="eyebrow">Last analysis</p><p className="mt-2 text-lg font-semibold tracking-tight">18 min ago</p></div><div className="metric-icon"><Activity className="size-4" /></div></div><div className="mt-6"><div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Rows analyzed</span><span className="font-mono">24,891</span></div><div className="mt-2 h-1 overflow-hidden rounded-full bg-muted"><div className="h-full w-full rounded-full bg-cyan" /></div><div className="mt-2 flex justify-between font-mono text-[10px] text-muted-foreground"><span>Processing time</span><span>2m 14s</span></div></div></div></div>

            <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]"><div className="panel overflow-hidden"><div className="panel-header"><div><p className="eyebrow">Quality signals</p><h3 className="mt-1 text-base font-semibold tracking-tight">Issues detected</h3></div><button className="button-ghost" onClick={() => notify('All issues are shown')}>View all <ArrowUpRight className="size-3.5" /></button></div><div className="p-5"><div className="mb-7 flex items-center gap-6"><div className="issue-donut"><div className="issue-donut-inner"><span className="text-2xl font-semibold">299</span><span className="font-mono text-[10px] text-muted-foreground">TOTAL</span></div></div><div className="flex flex-1 flex-col gap-3">{issues.map((issue) => <div key={issue.label} className="flex items-center gap-3 text-xs"><span className={`size-2 rounded-full ${issue.color}`} /><span className="flex-1 text-muted-foreground">{issue.label}</span><span className="font-mono font-medium">{issue.count}</span><span className="w-9 text-right font-mono text-muted-foreground">{issue.percent}%</span></div>)}</div></div><div className="rounded-lg border border-border bg-muted/30 p-3"><div className="flex items-start gap-3"><Sparkles className="mt-0.5 size-4 shrink-0 text-lime" /><div><p className="text-xs font-medium">CleanAI recommendation</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Apply the suggested cleaning plan to resolve 284 issues and improve your score to <span className="text-foreground">98</span>.</p></div><button onClick={() => { setPlanApplied(true); notify('Cleaning plan applied successfully') }} className="ml-auto shrink-0 rounded-md bg-lime px-2.5 py-1.5 text-[11px] font-semibold text-lime-foreground hover:opacity-90">{planApplied ? 'Applied' : 'Apply plan'}</button></div></div></div></div><div className="panel"><div className="panel-header"><div><p className="eyebrow">Activity</p><h3 className="mt-1 text-base font-semibold tracking-tight">Recent events</h3></div><button className="icon-button" onClick={() => notify('Activity log opened')} aria-label="Open activity log"><ArrowUpRight className="size-4" /></button></div><div className="flex flex-col px-5">{[['Analysis completed', 'customers_q3.csv', '18m', 'text-lime'], ['Cleaning plan generated', '299 issues mapped', '21m', 'text-cyan'], ['Dataset uploaded', 'customers_q3.csv', '2d', 'text-indigo-300'], ['Version v2.3 created', 'By Jordan Davis', '2d', 'text-rose-300']].map(([title, detail, time, color], index) => <div key={title} className="timeline-item"><div className={`timeline-dot ${color}`}><CheckCircle2 className="size-3" /></div><div className="min-w-0 flex-1"><p className="text-xs font-medium">{title}</p><p className="mt-1 truncate text-[11px] text-muted-foreground">{detail}</p></div><span className="font-mono text-[10px] text-muted-foreground">{time}</span></div>)}</div></div></div>

            <div className="panel mt-5 overflow-hidden"><div className="panel-header"><div><p className="eyebrow">Dataset preview</p><h3 className="mt-1 text-base font-semibold tracking-tight">customers_q3.csv <span className="ml-2 rounded-md bg-accent px-1.5 py-1 font-mono text-[10px] font-normal text-muted-foreground">v2.3</span></h3></div><div className="flex items-center gap-2"><span className="hidden text-xs text-muted-foreground sm:inline">{selectedLabel}</span><button className="button-secondary" onClick={() => notify('Filter panel opened')}><Filter className="size-3.5" />Filter</button><button className="button-secondary" onClick={() => notify('Download started')}><ArrowDownToLine className="size-3.5" /><span className="hidden sm:inline">Download</span></button></div></div><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left"><thead><tr>{['', 'ID', 'Company', 'Domain', 'Plan', 'Status', 'Updated'].map((head, index) => <th key={head || 'select'} className="table-head">{index === 0 ? <button className={`checkbox ${selectedAll ? 'checkbox-on' : ''}`} onClick={toggleAll} aria-label="Select all rows">{selectedAll && <Check className="size-3" />}</button> : head}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row[0]} className="table-row"> <td className="table-cell"><button className={`checkbox ${selectedRows.includes(row[0]) ? 'checkbox-on' : ''}`} onClick={() => toggleRow(row[0])} aria-label={`Select row ${row[0]}`}>{selectedRows.includes(row[0]) && <Check className="size-3" />}</button></td>{row.map((cell, index) => <td key={`${row[0]}-${index}`} className="table-cell">{index === 4 ? <span className={`table-status ${cell === 'Review' ? 'table-status-review' : ''}`}><span className="size-1.5 rounded-full bg-current" />{cell}</span> : cell}</td>)}</tr>)}</tbody></table></div><div className="flex items-center justify-between border-t border-border px-5 py-3"><span className="font-mono text-[10px] text-muted-foreground">Showing 4 of 24,891 rows</span><div className="flex items-center gap-2"><button className="button-ghost" onClick={() => notify('Previous page')} disabled>Previous</button><span className="rounded-md bg-accent px-2.5 py-1 text-xs">1</span><button className="button-ghost" onClick={() => notify('Next page')}>Next</button></div></div></div>
          </div>
        </section>
      </div>

      {isUploadOpen && <div className="modal-backdrop" role="presentation" onClick={() => setIsUploadOpen(false)}><div className="upload-modal" role="dialog" aria-modal="true" aria-labelledby="upload-title" onClick={(event) => event.stopPropagation()}><div className="flex items-start justify-between"><div><p className="eyebrow">New dataset</p><h2 id="upload-title" className="mt-1 text-xl font-semibold tracking-tight">Bring your data to life</h2><p className="mt-2 text-xs leading-5 text-muted-foreground">Upload a CSV or Excel file and CleanAI will profile it automatically.</p></div><button className="icon-button" onClick={() => setIsUploadOpen(false)} aria-label="Close upload dialog"><X className="size-4" /></button></div><button onClick={() => { setIsUploadOpen(false); notify('File picker opened') }} className="dropzone"><CloudUpload className="size-7 text-cyan" /><span className="mt-3 text-sm font-medium">Drop your file here</span><span className="mt-1 text-xs text-muted-foreground">or click to browse · CSV, XLSX up to 100 MB</span></button><div className="mt-4 flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-3"><ShieldCheck className="size-4 text-lime" /><span className="text-[11px] leading-5 text-muted-foreground">Your data is encrypted in transit and at rest.</span></div></div></div>}
      {toast && <div className="toast"><CheckCircle2 className="size-4 text-lime" />{toast}</div>}
    </main>
  )
}
