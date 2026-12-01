'use client'

import { ChangeEvent, DragEvent, useMemo, useRef, useState } from 'react'
import {
  Activity, ArrowDownToLine, ArrowUpRight, Bell, Check, CheckCircle2, ChevronDown, CircleHelp, CloudUpload,
  Database, FileCheck2, FileText, Filter, GitBranch, History, LayoutDashboard, MoreHorizontal, Play, Plus,
  RefreshCw, Search, ShieldCheck, Sparkles, Table2, Upload, UserRound, WandSparkles, X, Zap,
} from 'lucide-react'
import {
  analyzeDataset, cleanDataset, exportCsv, exportExcel, parseDataset,
  type Dataset, type DatasetMetrics, type CleaningOptions,
} from '@/lib/dataset'

const navItems = [
  { label: 'Overview', icon: LayoutDashboard }, { label: 'Datasets', icon: Database },
  { label: 'Explorer', icon: Table2 }, { label: 'AI Analysis', icon: Sparkles },
  { label: 'Cleaning plans', icon: WandSparkles }, { label: 'Versions', icon: GitBranch },
  { label: 'Reports', icon: FileCheck2 }, { label: 'Activity log', icon: History },
]
const defaultOptions: CleaningOptions = { fillMissing: true, removeDuplicates: true, outlierMode: 'cap' }
const formatNumber = (value: number) => new Intl.NumberFormat().format(value)
const formatBytes = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
const downloadFile = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export default function Page() {
  const [activeNav, setActiveNav] = useState('Overview')
  const [dataset, setDataset] = useState<Dataset | null>(null)
  const [originalMetrics, setOriginalMetrics] = useState<DatasetMetrics | null>(null)
  const [cleanedRows, setCleanedRows] = useState<Dataset['rows'] | null>(null)
  const [cleaningStats, setCleaningStats] = useState<{ missingResolved: number; duplicatesRemoved: number; outliersTreated: number } | null>(null)
  const [options, setOptions] = useState<CleaningOptions>(defaultOptions)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [filter, setFilter] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const currentRows = cleanedRows ?? dataset?.rows ?? []
  const currentMetrics = useMemo(() => dataset ? analyzeDataset({ columns: dataset.columns, rows: currentRows }) : null, [dataset, currentRows])
  const cleanable = Boolean(dataset)
  const shownRows = useMemo(() => {
    const query = filter.trim().toLowerCase()
    if (!query || !dataset) return currentRows.slice(0, 10)
    return currentRows.filter((row) => dataset.columns.some((column) => String(row[column] ?? '').toLowerCase().includes(query))).slice(0, 10)
  }, [currentRows, dataset, filter])
  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 3000)
  }

  const loadFile = async (file?: File) => {
    if (!file) return
    setError('')
    setLoading(true)
    try {
      const parsed = await parseDataset(file)
      const metrics = analyzeDataset(parsed)
      setDataset(parsed)
      setOriginalMetrics(metrics)
      setCleanedRows(null)
      setCleaningStats(null)
      setOptions(defaultOptions)
      setUploadOpen(false)
      setActiveNav('Overview')
      setFilter('')
      notify(`Loaded ${file.name} — ${formatNumber(metrics.rows)} rows analyzed`)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The file could not be read.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }
  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    void loadFile(event.target.files?.[0])
    event.target.value = ''
  }
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragActive(false)
    void loadFile(event.dataTransfer.files?.[0])
  }

  const runCleaning = () => {
    if (!dataset) return
    if (!options.fillMissing && !options.removeDuplicates && options.outlierMode === 'none') {
      notify('Choose at least one cleaning operation first')
      return
    }
    const result = cleanDataset(dataset, options)
    setCleanedRows(result.rows)
    setCleaningStats({ missingResolved: result.missingResolved, duplicatesRemoved: result.duplicatesRemoved, outliersTreated: result.outliersTreated })
    setActiveNav('Cleaning plans')
    notify(`Cleaning complete — ${formatNumber(result.rows.length)} rows remain`)
  }
  const resetDataset = () => {
    setDataset(null)
    setOriginalMetrics(null)
    setCleanedRows(null)
    setCleaningStats(null)
    setError('')
    setFilter('')
    setUploadOpen(true)
  }
  const exportDataset = (kind: 'csv' | 'xlsx') => {
    if (!dataset) return
    const name = `${dataset.fileName.replace(/\.[^.]+$/, '')}_cleaned`
    if (kind === 'csv') downloadFile(new Blob([exportCsv({ columns: dataset.columns, rows: currentRows })], { type: 'text/csv;charset=utf-8' }), `${name}.csv`)
    else downloadFile(new Blob([exportExcel({ columns: dataset.columns, rows: currentRows })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${name}.xlsx`)
    notify(`Downloaded cleaned ${kind.toUpperCase()} dataset`)
  }
  const exportReport = () => {
    if (!dataset || !originalMetrics || !currentMetrics) return
    const report = {
      report: 'CleanAI dataset cleaning report', generatedAt: new Date().toISOString(), fileName: dataset.fileName,
      originalMetrics, cleaningOperations: cleanedRows ? options : null,
      results: cleaningStats, finalMetrics: currentMetrics,
    }
    downloadFile(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }), `${dataset.fileName.replace(/\.[^.]+$/, '')}_cleaning_report.json`)
    notify('Cleaning report downloaded')
  }

  const activeMetrics = currentMetrics
  const isEmpty = !dataset
  const showOverview = ['Overview', 'Datasets', 'Explorer', 'AI Analysis', 'Cleaning plans', 'Versions', 'Reports', 'Activity log'].includes(activeNav)
  const sectionDescription: Record<string, string> = {
    Overview: dataset ? `Review the measured quality of ${dataset.fileName} and apply cleaning operations.` : 'Upload a dataset to calculate its real data quality and explore cleaning options.',
    Datasets: 'Inspect the active dataset and its actual dimensions.', Explorer: 'Search and inspect rows from the loaded dataset.',
    'AI Analysis': 'Rule-based profiling calculated locally from the uploaded data.', 'Cleaning plans': 'Choose explicit, reversible operations and apply them to a working copy.',
    Versions: 'The uploaded source remains unchanged; cleaning creates a separate in-memory result.',
    Reports: 'Download measured before-and-after metrics and applied operations.', 'Activity log': 'Current-session processing events for this browser workspace.',
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="noise" aria-hidden="true" />
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-border bg-sidebar px-4 py-5 lg:flex lg:flex-col">
          <div className="flex items-center gap-3 px-3 pb-8"><div className="brand-mark"><Sparkles className="size-4" /></div><div><p className="text-sm font-semibold tracking-tight">Clean<span className="text-cyan">AI</span></p><p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Data quality, decoded</p></div></div>
          <div className="mb-3 px-3 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Workspace</div>
          <nav className="flex flex-col gap-1" aria-label="Primary navigation">{navItems.map(({ label, icon: Icon }) => <button key={label} onClick={() => setActiveNav(label)} className={`nav-item ${activeNav === label ? 'nav-item-active' : ''}`} aria-current={activeNav === label ? 'page' : undefined}><Icon className="size-4" /><span>{label}</span>{label === 'Datasets' && dataset && <span className="ml-auto rounded-md bg-accent px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">1</span>}</button>)}</nav>
          <div className="my-7 border-t border-border" /><div className="mb-3 px-3 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Current dataset</div>
          {dataset ? <button onClick={() => setActiveNav('Datasets')} className="flex items-center gap-3 rounded-lg px-3 py-2 text-left text-xs text-foreground hover:bg-accent"><FileText className="size-3.5 text-cyan" /><span className="truncate">{dataset.fileName}</span></button> : <p className="px-3 text-xs text-muted-foreground">No dataset loaded</p>}
          <div className="mt-auto rounded-xl border border-border bg-card p-3"><div className="mb-2 flex items-center justify-between"><span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Processing</span><Zap className="size-3.5 text-lime" /></div><p className="text-xs leading-5 text-muted-foreground">Files are processed in this browser session and are not permanently stored.</p></div>
          <button className="mt-4 flex items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-accent"><div className="avatar"><UserRound className="size-3.5" /></div><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">Local workspace</p><p className="truncate text-[10px] text-muted-foreground">Private to this session</p></div><ChevronDown className="size-3.5 text-muted-foreground" /></button>
        </aside>
        <section className="min-w-0 flex-1">
          <header className="flex h-16 items-center justify-between border-b border-border bg-background/80 px-5 backdrop-blur-xl lg:px-8"><div className="flex items-center gap-3"><div className="brand-mark lg:hidden"><Sparkles className="size-4" /></div><span className="font-mono text-xs text-muted-foreground">Workspace /</span><span className="text-xs font-medium">{activeNav}</span></div><div className="flex items-center gap-2"><button className="icon-button hidden sm:inline-flex" onClick={() => { setActiveNav('Explorer'); document.getElementById('dataset-table')?.scrollIntoView({ behavior: 'smooth' }) }} aria-label="Search dataset"><Search className="size-4" /></button><button className="icon-button" onClick={() => notify(dataset ? 'This session has no pending notifications' : 'Upload a file to get started')} aria-label="Notifications"><Bell className="size-4" /></button><button className="button-primary" onClick={() => { setError(''); setUploadOpen(true) }}><Plus className="size-4" /> <span className="hidden sm:inline">New dataset</span></button></div></header>

          <div className="mx-auto max-w-[1440px] px-5 py-7 lg:px-8 lg:py-9">
            <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><div className="mb-3 flex items-center gap-2"><span className="eyebrow">{activeNav}</span><span className="status-pill"><span className={`size-1.5 rounded-full ${dataset ? 'bg-lime' : 'bg-muted-foreground'}`} />{dataset ? 'Dataset loaded locally' : 'Awaiting dataset'}</span></div><h1 className="text-balance text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">{dataset ? dataset.fileName : 'Make your data trustworthy'}<span className="text-cyan">.</span></h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{sectionDescription[activeNav]}</p></div><div className="flex flex-wrap items-center gap-2">{dataset && <><button className="button-secondary" onClick={resetDataset}><RefreshCw className="size-4" />Reset</button><button className="button-secondary" onClick={exportReport} disabled={!cleanedRows}><ArrowDownToLine className="size-4" />Export report</button></>}<button className="button-primary" onClick={() => dataset ? runCleaning() : setUploadOpen(true)} disabled={dataset ? !cleanable : false}>{dataset ? <Play className="size-4" /> : <Upload className="size-4" />}{dataset ? 'Run cleaning' : 'Upload dataset'}</button></div></div>

            {isEmpty ? <div className="panel mb-5 flex flex-col items-center px-6 py-12 text-center"><div className="brand-mark size-12"><CloudUpload className="size-5" /></div><h2 className="mt-5 text-xl font-semibold tracking-tight">Start with a real dataset</h2><p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Upload CSV, XLSX or XLS. CleanAI profiles the file in your browser, identifies quality issues and lets you export the cleaned result.</p><button className="button-primary mt-5" onClick={() => setUploadOpen(true)}><Plus className="size-4" />Choose a file</button><p className="mt-3 font-mono text-[10px] text-muted-foreground">CSV · XLSX · XLS · processed in memory only</p></div> : <>
              <div className="hero-grid mb-5">
                <div className="panel hero-panel"><div className="flex items-start justify-between"><div><div className="mb-2 flex items-center gap-2"><Database className="size-4 text-cyan" /><span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{cleanedRows ? 'Cleaned working copy' : 'Original dataset'}</span></div><h2 className="text-xl font-semibold tracking-tight">{dataset?.fileName}</h2><p className="mt-1 text-xs text-muted-foreground">{formatNumber(activeMetrics?.rows ?? 0)} rows · {formatNumber(activeMetrics?.columns ?? 0)} columns · {dataset ? formatBytes(dataset.fileSize) : ''}</p></div><button className="icon-button" onClick={() => setActiveNav('Datasets')} aria-label="Dataset details"><MoreHorizontal className="size-4" /></button></div><div className="mt-8 flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between"><div><p className="mb-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Measured quality score</p><div className="flex items-baseline gap-3"><span className="score-number">{activeMetrics?.score ?? 0}</span><span className="text-lg text-muted-foreground">/ 100</span></div><p className="mt-2 text-xs text-muted-foreground">Calculated from actual missing cells, duplicate rows and outliers</p></div><div className="score-ring" style={{ '--score': `${(activeMetrics?.score ?? 0) * 3.6}deg` } as React.CSSProperties}><div className="score-ring-inner"><span className="font-mono text-[10px] text-muted-foreground">SCORE</span><span className="text-2xl font-semibold">{activeMetrics?.score ?? 0}</span></div></div></div></div>
                <div className="panel flex flex-col justify-between"><div className="flex items-start justify-between"><div><p className="eyebrow">Dataset dimensions</p><p className="mt-2 text-lg font-semibold tracking-tight">{formatNumber(activeMetrics?.rows ?? 0)} rows</p></div><div className="metric-icon"><Activity className="size-4" /></div></div><div className="mt-6 grid grid-cols-2 gap-4"><Metric label="Columns" value={formatNumber(activeMetrics?.columns ?? 0)} /><Metric label="Missing cells" value={formatNumber(activeMetrics?.missing ?? 0)} /><Metric label="Duplicates" value={formatNumber(activeMetrics?.duplicates ?? 0)} /><Metric label="Outlier values" value={formatNumber(activeMetrics?.outliers ?? 0)} /></div></div>
              </div>

              <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
                <div className="panel overflow-hidden"><div className="panel-header"><div><p className="eyebrow">Quality signals</p><h3 className="mt-1 text-base font-semibold tracking-tight">Issues detected</h3></div><span className="font-mono text-xs text-muted-foreground">{formatNumber((activeMetrics?.missing ?? 0) + (activeMetrics?.duplicates ?? 0) + (activeMetrics?.outliers ?? 0))} findings</span></div><div className="p-5"><div className="mb-7 flex items-center gap-6"><div className="issue-donut" style={{ background: issueGradient(activeMetrics) }}><div className="issue-donut-inner"><span className="text-2xl font-semibold">{formatNumber((activeMetrics?.missing ?? 0) + (activeMetrics?.duplicates ?? 0) + (activeMetrics?.outliers ?? 0))}</span><span className="font-mono text-[10px] text-muted-foreground">FINDINGS</span></div></div><div className="flex flex-1 flex-col gap-3"><Issue label="Missing cells" count={activeMetrics?.missing ?? 0} color="bg-[#67e8f9]" total={(activeMetrics?.missing ?? 0) + (activeMetrics?.duplicates ?? 0) + (activeMetrics?.outliers ?? 0)} /><Issue label="Duplicate rows" count={activeMetrics?.duplicates ?? 0} color="bg-[#bef264]" total={(activeMetrics?.missing ?? 0) + (activeMetrics?.duplicates ?? 0) + (activeMetrics?.outliers ?? 0)} /><Issue label="Outlier values" count={activeMetrics?.outliers ?? 0} color="bg-[#fb7185]" total={(activeMetrics?.missing ?? 0) + (activeMetrics?.duplicates ?? 0) + (activeMetrics?.outliers ?? 0)} /></div></div><div className="rounded-lg border border-border bg-muted/30 p-3"><div className="flex items-start gap-3"><Sparkles className="mt-0.5 size-4 shrink-0 text-lime" /><div><p className="text-xs font-medium">Cleaning plan</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Select missing-value imputation, exact duplicate removal, and an IQR outlier strategy. Operations apply to a copy; your uploaded source stays unchanged.</p></div><button onClick={() => setActiveNav('Cleaning plans')} className="ml-auto shrink-0 rounded-md bg-lime px-2.5 py-1.5 text-[11px] font-semibold text-lime-foreground hover:opacity-90">Configure</button></div></div></div></div>
                <div className="panel"><div className="panel-header"><div><p className="eyebrow">Analysis</p><h3 className="mt-1 text-base font-semibold tracking-tight">Column profiles</h3></div><button className="button-ghost" onClick={() => setActiveNav('AI Analysis')}>Details <ArrowUpRight className="size-3.5" /></button></div><div className="p-5">{activeMetrics?.columnAnalysis.slice(0, 5).map((column) => <div key={column.name} className="timeline-item"><div className="timeline-dot text-cyan"><Database className="size-3" /></div><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{column.name}</p><p className="mt-1 text-[10px] text-muted-foreground">{column.type} · {formatNumber(column.distinct)} unique · {column.missing} missing</p></div><span className="font-mono text-[10px] text-muted-foreground">{column.type === 'number' ? `${column.outliers} outliers` : `${column.missing} null`}</span></div>)}</div></div>
              </div>

              <section className="panel mt-5 overflow-hidden" id="dataset-table"><div className="panel-header"><div><p className="eyebrow">Dataset preview · first 10 matches</p><h3 className="mt-1 text-base font-semibold tracking-tight">{cleanedRows ? 'Cleaned data' : 'Source data'} <span className="ml-2 rounded-md bg-accent px-1.5 py-1 font-mono text-[10px] font-normal text-muted-foreground">{cleanedRows ? 'WORKING COPY' : 'ORIGINAL'}</span></h3></div><div className="flex items-center gap-2"><input className="dataset-search" aria-label="Filter rows" placeholder="Search rows" value={filter} onChange={(event) => setFilter(event.target.value)} /><button className="button-secondary" onClick={() => exportDataset('csv')} disabled={!cleanable}><ArrowDownToLine className="size-3.5" /><span className="hidden sm:inline">CSV</span></button><button className="button-secondary" onClick={() => exportDataset('xlsx')} disabled={!cleanable}><ArrowDownToLine className="size-3.5" /><span className="hidden sm:inline">Excel</span></button></div></div><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left"><thead><tr>{dataset?.columns.map((column) => <th key={column} className="table-head">{column}</th>)}</tr></thead><tbody>{shownRows.map((row, rowIndex) => <tr key={rowIndex} className="table-row">{dataset?.columns.map((column) => <td key={`${rowIndex}-${column}`} className="table-cell">{formatCell(row[column])}</td>)}</tr>)}</tbody></table>{shownRows.length === 0 && <p className="p-6 text-center text-xs text-muted-foreground">No matching rows.</p>}</div><div className="flex items-center justify-between border-t border-border px-5 py-3"><span className="font-mono text-[10px] text-muted-foreground">Showing {shownRows.length} of {formatNumber(currentRows.length)} rows</span><span className="font-mono text-[10px] text-muted-foreground">{formatNumber(dataset?.columns.length ?? 0)} columns</span></div></section>

              <section className="panel mt-5"><div className="panel-header"><div><p className="eyebrow">Cleaning controls</p><h3 className="mt-1 text-base font-semibold tracking-tight">Choose operations</h3></div><span className="font-mono text-[10px] text-muted-foreground">Browser memory only</span></div><div className="grid gap-3 p-5 md:grid-cols-3"><label className="operation-card"><input type="checkbox" checked={options.fillMissing} onChange={(event) => setOptions((current) => ({ ...current, fillMissing: event.target.checked }))} /><span><strong>Impute missing values</strong><small>Numerical columns: median. Categorical columns: most frequent value.</small></span></label><label className="operation-card"><input type="checkbox" checked={options.removeDuplicates} onChange={(event) => setOptions((current) => ({ ...current, removeDuplicates: event.target.checked }))} /><span><strong>Remove exact duplicates</strong><small>Keep the first occurrence of each identical row.</small></span></label><label className="operation-card"><span className="sr-only">Outlier treatment</span><span><strong>Outlier treatment</strong><small>IQR fences, calculated per numeric column.</small><select aria-label="Outlier treatment" value={options.outlierMode} onChange={(event) => setOptions((current) => ({ ...current, outlierMode: event.target.value as CleaningOptions['outlierMode'] }))}><option value="none">Leave unchanged</option><option value="cap">Cap at IQR bounds</option><option value="remove">Remove rows with outliers</option></select></span></label></div><div className="flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-muted-foreground">Original uploaded rows are retained until reset; cleaning creates a separate result.</p><button className="button-primary" onClick={runCleaning} disabled={!cleanable}><Play className="size-4" />Apply selected operations</button></div></section>

              {cleanedRows && <section className="panel mt-5"><div className="panel-header"><div><p className="eyebrow">Before & after</p><h3 className="mt-1 text-base font-semibold tracking-tight">Cleaning results</h3></div><button className="button-secondary" onClick={exportReport}><ArrowDownToLine className="size-3.5" />Cleaning report</button></div><div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4"><Metric label="Rows before → after" value={`${formatNumber(originalMetrics?.rows ?? 0)} → ${formatNumber(currentMetrics?.rows ?? 0)}`} /><Metric label="Missing values resolved" value={formatNumber(cleaningStats?.missingResolved ?? 0)} /><Metric label="Duplicates removed" value={formatNumber(cleaningStats?.duplicatesRemoved ?? 0)} /><Metric label="Outliers treated" value={formatNumber(cleaningStats?.outliersTreated ?? 0)} /></div><div className="border-t border-border px-5 py-4"><p className="text-xs text-muted-foreground">Final quality score: <strong className="text-foreground">{currentMetrics?.score ?? 0}/100</strong> · {formatNumber(currentMetrics?.rows ?? 0)} rows · {formatNumber(currentMetrics?.missing ?? 0)} missing cells remaining.</p><div className="mt-3 flex flex-wrap gap-2"><button className="button-secondary" onClick={() => exportDataset('csv')}><ArrowDownToLine className="size-3.5" />Download CSV</button><button className="button-secondary" onClick={() => exportDataset('xlsx')}><ArrowDownToLine className="size-3.5" />Download Excel</button></div></div></section>}

              {activeNav === 'AI Analysis' && <section className="panel mt-5"><div className="panel-header"><div><p className="eyebrow">Analysis details</p><h3 className="mt-1 text-base font-semibold">Measured column statistics</h3></div></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left"><thead><tr>{['Column','Type','Missing','Distinct','Mean','Median','Min / Max','IQR outliers'].map((head) => <th className="table-head" key={head}>{head}</th>)}</tr></thead><tbody>{activeMetrics?.columnAnalysis.map((column) => <tr className="table-row" key={column.name}><td className="table-cell text-foreground">{column.name}</td><td className="table-cell">{column.type}</td><td className="table-cell">{column.missing}</td><td className="table-cell">{column.distinct}</td><td className="table-cell">{column.mean ?? '—'}</td><td className="table-cell">{column.median ?? '—'}</td><td className="table-cell">{column.min === undefined ? '—' : `${column.min} / ${column.max}`}</td><td className="table-cell">{column.outliers ?? '—'}</td></tr>)}</tbody></table></div></section>}
              {activeNav === 'Versions' && <div className="panel mt-5 p-5"><p className="eyebrow">In-memory versions</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><VersionCard title="Source dataset" details={`${formatNumber(originalMetrics?.rows ?? 0)} rows · immutable uploaded copy`} active={!cleanedRows} /><VersionCard title="Cleaned working copy" details={cleanedRows ? `${formatNumber(cleanedRows.length)} rows · current session` : 'Not created yet'} active={Boolean(cleanedRows)} /></div></div>}
              {activeNav === 'Reports' && <div className="panel mt-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="eyebrow">Cleaning report</p><p className="mt-2 text-sm">Export JSON with original metrics, enabled operations, cleaning counts and final metrics.</p></div><button className="button-primary" onClick={exportReport} disabled={!cleanedRows}><ArrowDownToLine className="size-4" />Download report</button></div>}
              {activeNav === 'Activity log' && <div className="panel mt-5 p-5"><p className="eyebrow">This session</p><div className="mt-4 timeline-item"><div className="timeline-dot text-cyan"><CheckCircle2 className="size-3" /></div><div><p className="text-xs font-medium">{cleanedRows ? 'Cleaning operations applied' : 'Dataset profiled'}</p><p className="mt-1 text-[10px] text-muted-foreground">{dataset?.fileName} · {formatNumber(currentMetrics?.rows ?? 0)} rows currently in the working view</p></div></div></div>}
            </>}
          </div>
        </section>
      </div>

      {uploadOpen && <div className="modal-backdrop" role="presentation" onClick={() => !loading && setUploadOpen(false)}><div className="upload-modal" role="dialog" aria-modal="true" aria-labelledby="upload-title" onClick={(event) => event.stopPropagation()}><div className="flex items-start justify-between"><div><p className="eyebrow">New dataset</p><h2 id="upload-title" className="mt-1 text-xl font-semibold tracking-tight">Upload a data file</h2><p className="mt-2 text-xs leading-5 text-muted-foreground">CSV, Excel XLSX or legacy XLS files are parsed locally in your browser.</p></div><button className="icon-button" onClick={() => !loading && setUploadOpen(false)} aria-label="Close upload dialog" disabled={loading}><X className="size-4" /></button></div><input ref={fileInput} type="file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" className="sr-only" onChange={onFileChange} /><div onDragOver={(event) => { event.preventDefault(); setDragActive(true) }} onDragLeave={() => setDragActive(false)} onDrop={onDrop} className={`dropzone ${dragActive ? 'dropzone-active' : ''} ${loading ? 'pointer-events-none opacity-60' : ''}`}><CloudUpload className="size-7 text-cyan" />{loading ? <><span className="mt-3 text-sm font-medium">Reading and analyzing your file…</span><span className="mt-1 text-xs text-muted-foreground">The file stays in this browser session.</span></> : <><span className="mt-3 text-sm font-medium">Drop a file here</span><span className="mt-1 text-xs text-muted-foreground">or <button type="button" className="text-cyan underline" onClick={() => fileInput.current?.click()}>browse files</button> · CSV, XLSX, XLS</span></>}<button className="button-secondary mt-4" type="button" disabled={loading} onClick={() => fileInput.current?.click()}><Upload className="size-3.5" />Browse files</button></div>{error && <div role="alert" className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-rose-300">{error}</div>}<div className="mt-4 flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-3"><ShieldCheck className="size-4 shrink-0 text-lime" /><span className="text-[11px] leading-5 text-muted-foreground">Processing happens in browser memory. Files are not uploaded to a server or permanently stored.</span></div></div></div>}
      {toast && <div role="status" aria-live="polite" className="toast"><CheckCircle2 className="size-4 text-lime" />{toast}</div>}
    </main>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-mono text-lg font-semibold tracking-tight">{value}</p></div>
}
function VersionCard({ title, details, active }: { title: string; details: string; active: boolean }) {
  return <div className="rounded-lg border border-border bg-muted/20 p-4"><div className="flex items-center justify-between"><strong className="text-xs">{title}</strong>{active && <span className="status-pill">Current</span>}</div><p className="mt-2 text-xs text-muted-foreground">{details}</p></div>
}
function Issue({ label, count, color, total }: { label: string; count: number; color: string; total: number }) {
  const percent = total ? Math.round((count / total) * 100) : 0
  return <div className="flex items-center gap-3 text-xs"><span className={`size-2 rounded-full ${color}`} /><span className="flex-1 text-muted-foreground">{label}</span><span className="font-mono font-medium">{formatNumber(count)}</span><span className="w-9 text-right font-mono text-muted-foreground">{percent}%</span></div>
}
function formatCell(value: Dataset['rows'][number][string]) {
  if (value === null || value === undefined || value === '') return <span className="text-rose-300" aria-label="Missing value" title="Missing value">—</span>
  if (value instanceof Date) return value.toISOString()
  return String(value)
}
function issueGradient(metrics: DatasetMetrics | null) {
  const missing = metrics?.missing ?? 0
  const duplicates = metrics?.duplicates ?? 0
  const outliers = metrics?.outliers ?? 0
  const total = missing + duplicates + outliers
  if (!total) return 'conic-gradient(#bef264 0 100%)'
  const a = missing / total * 100
  const b = a + duplicates / total * 100
  return `conic-gradient(#67e8f9 0 ${a}%, #bef264 ${a}% ${b}%, #fb7185 ${b}% 100%)`
}
