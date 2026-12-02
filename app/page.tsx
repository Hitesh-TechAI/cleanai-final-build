'use client'

import { ChangeEvent, DragEvent, useMemo, useRef, useState } from 'react'
import {
  Activity, ArrowDownToLine, ArrowUpRight, Bell, Check, CheckCircle2, ChevronDown, CircleHelp, CloudUpload,
  Database, FileCheck2, FileText, Filter, GitBranch, History, LayoutDashboard, MoreHorizontal, Play, Plus,
  RefreshCw, Search, ShieldCheck, Sparkles, Table2, Upload, UserRound, WandSparkles, X, Zap,
} from 'lucide-react'
import {
  analyzeDataset, cleanDataset, createCleaningOptions, exportCsv, exportExcel, parseDataset,
  type Dataset, type DatasetMetrics, type CleaningOptions, type CleaningResult,
} from '@/lib/dataset'
import { CleaningControls } from '@/components/cleaning-controls'

const navItems = [
  { label: 'Overview', icon: LayoutDashboard }, { label: 'Datasets', icon: Database },
  { label: 'Explorer', icon: Table2 }, { label: 'AI Analysis', icon: Sparkles },
  { label: 'Cleaning plans', icon: WandSparkles }, { label: 'Versions', icon: GitBranch },
  { label: 'Reports', icon: FileCheck2 }, { label: 'Activity log', icon: History },
]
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
  const [cleanedColumns, setCleanedColumns] = useState<string[] | null>(null)
  const [cleaningStats, setCleaningStats] = useState<CleaningResult | null>(null)
  const [options, setOptions] = useState<CleaningOptions>(() => createCleaningOptions({ columns: [], rows: [] }))
  const [cleaningPreview, setCleaningPreview] = useState<CleaningResult | null>(null)
  const [versions, setVersions] = useState<Array<{ label: string; columns: string[]; rows: Dataset['rows']; source: boolean; result: CleaningResult | null; options: CleaningOptions; summary: string }>>([])
  const [activityLog, setActivityLog] = useState<string[]>([])
  const [uploadOpen, setUploadOpen] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [filter, setFilter] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const currentRows = cleanedRows ?? dataset?.rows ?? []
  const currentColumns = cleanedColumns ?? dataset?.columns ?? []
  const workingDataset = useMemo(() => dataset ? { ...dataset, columns: currentColumns, rows: currentRows } : null, [dataset, currentColumns, currentRows])
  const currentMetrics = useMemo(() => dataset ? analyzeDataset({ columns: currentColumns, rows: currentRows }) : null, [dataset, currentColumns, currentRows])
  const cleanable = Boolean(dataset)
  const shownRows = useMemo(() => {
    const query = filter.trim().toLowerCase()
    if (!query || !dataset) return currentRows.slice(0, 10)
    return currentRows.filter((row) => currentColumns.some((column) => String(row[column] ?? '').toLowerCase().includes(query))).slice(0, 10)
  }, [currentRows, currentColumns, dataset, filter])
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
      setCleanedColumns(null)
      setCleaningStats(null)
      setCleaningPreview(null)
      const recommendedOptions = createCleaningOptions(parsed, 'hybrid')
      setOptions(recommendedOptions)
      setVersions([{ label: 'v1 · Original', columns: [...parsed.columns], rows: parsed.rows.map((row) => ({ ...row })), source: true, result: null, options: recommendedOptions, summary: 'Immutable uploaded source' }])
      setActivityLog([`Loaded ${file.name} · ${formatNumber(metrics.rows)} rows profiled`])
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

  const previewCleaning = () => {
    if (!dataset) return
    const selected = Object.values(options.columns).some((column) => {
      const text = column.text
      return column.enabled && (column.missing !== 'leave' || column.outlierEnabled || column.convertTo !== 'keep' || column.numericTransform.enabled || Boolean(column.renameTo.trim()) || column.remove || Boolean(column.splitDelimiter) || text.trim || text.collapseSpaces || text.case !== 'none' || text.removeSpecialCharacters || Boolean(text.findText) || text.removeEmptyStrings)
    }) || options.duplicates.enabled || options.merge.columns.length > 1 || options.removeEmptyRows || options.removeEmptyColumns || options.missingColumnThreshold !== null || options.filter.enabled || Boolean(options.sort.column) || options.calculatedColumn.enabled || options.filter.conditions.length > 0 || Object.values(options.columns).some((column) => column.enabled && column.validation.action !== 'flag' && (column.validation.email || column.validation.phone || column.validation.date || column.validation.nonNegative || column.validation.consistentType || column.validation.minimum !== '' || column.validation.maximum !== '')) || options.columnOrder.some((column, index) => column !== currentColumns[index])
    if (!selected) {
      notify('Select at least one operation to preview')
      return
    }
    setCleaningPreview(cleanDataset({ columns: currentColumns, rows: currentRows }, options))
    setActiveNav('Cleaning plans')
    setActivityLog((current) => [`Prepared a ${options.mode} cleaning preview`, ...current].slice(0, 20))
  }
  const applyCleaning = () => {
    if (!dataset || !cleaningPreview) return
    const result = cleaningPreview
    const nextRows = result.rows.map((row) => ({ ...row }))
    const nextColumns = [...result.columns]
    setCleanedRows(nextRows)
    setCleanedColumns(nextColumns)
    setCleaningStats(result)
    setVersions((current) => [...current, { label: `v${current.length + 1} · Cleaned`, columns: nextColumns, rows: nextRows, source: false, result, options, summary: `${result.modifiedCells} cells changed · ${result.rowsRemoved} rows removed · ${result.columnsRemoved} columns removed` }])
    setOptions(createCleaningOptions({ columns: nextColumns, rows: nextRows }, options.mode))
    setActivityLog((current) => [`Applied ${options.mode} cleaning · ${result.modifiedCells} cells changed · ${result.rowsRemoved} rows removed`, ...current].slice(0, 20))
    setCleaningPreview(null)
    setActiveNav('Cleaning plans')
    notify(`Cleaning applied — ${formatNumber(result.rows.length)} rows remain`)
  }
  const updateCleaningOptions = (next: CleaningOptions) => {
    setOptions(next)
    setCleaningPreview(null)
  }
  const restoreVersion = (version: (typeof versions)[number]) => {
    setCleanedRows(version.source ? null : version.rows.map((row) => ({ ...row })))
    setCleanedColumns(version.source ? null : [...version.columns])
    setCleaningStats(version.result)
    setOptions(createCleaningOptions({ columns: version.columns, rows: version.rows }, version.options.mode))
    setCleaningPreview(null)
    setActivityLog((current) => [`Restored ${version.label}`, ...current].slice(0, 20))
    notify(`Restored ${version.label}`)
  }
  const resetDataset = () => {
    setDataset(null)
    setOriginalMetrics(null)
    setCleanedRows(null)
    setCleanedColumns(null)
    setCleaningStats(null)
    setCleaningPreview(null)
    setVersions([])
    setActivityLog([])
    setError('')
    setFilter('')
    setUploadOpen(true)
  }
  const exportDataset = (kind: 'csv' | 'xlsx') => {
    if (!dataset) return
    const name = `${dataset.fileName.replace(/\.[^.]+$/, '')}_cleaned`
    if (kind === 'csv') downloadFile(new Blob([exportCsv({ columns: currentColumns, rows: currentRows })], { type: 'text/csv;charset=utf-8' }), `${name}.csv`)
    else downloadFile(new Blob([exportExcel({ columns: currentColumns, rows: currentRows })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${name}.xlsx`)
    notify(`Downloaded cleaned ${kind.toUpperCase()} dataset`)
  }
  const exportReport = () => {
    if (!dataset || !originalMetrics || !currentMetrics) return
    const report = [
      'CLEANAI DATASET CLEANING REPORT',
      `Generated: ${new Date().toLocaleString()}`,
      `Dataset: ${dataset.fileName}`,
      '',
      'ORIGINAL DATASET',
      `Rows: ${formatNumber(originalMetrics.rows)}`,
      `Columns: ${formatNumber(originalMetrics.columns)}`,
      `Quality score: ${originalMetrics.score}/100`,
      `Missing cells: ${formatNumber(originalMetrics.missing)}`,
      `Duplicate rows: ${formatNumber(originalMetrics.duplicates)}`,
      `Outlier values: ${formatNumber(originalMetrics.outliers)}`,
      '',
      'CLEANING OPERATIONS',
      `Mode: ${options.mode}`,
      ...(cleanedRows ? [`Operations and settings: ${JSON.stringify(options, null, 2)}`] : ['No cleaning operations applied.']),
      '',
      'RESULTS',
      `Modified cells: ${formatNumber(cleaningStats?.modifiedCells ?? 0)}`,
      `Missing values resolved: ${formatNumber(cleaningStats?.missingResolved ?? 0)}`,
      `Duplicates removed: ${formatNumber(cleaningStats?.duplicatesRemoved ?? 0)}`,
      `Outliers treated: ${formatNumber(cleaningStats?.outliersTreated ?? 0)}`,
      `Rows removed: ${formatNumber(cleaningStats?.rowsRemoved ?? 0)}`,
      '',
      'FINAL DATASET',
      `Rows: ${formatNumber(currentMetrics.rows)}`,
      `Columns: ${formatNumber(currentMetrics.columns)}`,
      `Quality score: ${currentMetrics.score}/100`,
      `Missing cells: ${formatNumber(currentMetrics.missing)}`,
      `Duplicate rows: ${formatNumber(currentMetrics.duplicates)}`,
      `Outlier values: ${formatNumber(currentMetrics.outliers)}`,
      '',
      'VERSION HISTORY',
      ...(versions.length ? versions.map(({ label, summary }) => `- ${label}: ${summary}`) : ['No saved versions.']),
      '',
      'ACTIVITY LOG',
      ...(activityLog.length ? activityLog.map((entry) => `- ${entry}`) : ['No activity recorded.']),
      '',
      'Generated locally by CleanAI. Dataset contents are not included in this report.',
    ].join('\n')
    downloadFile(new Blob([report], { type: 'text/plain;charset=utf-8' }), `${dataset.fileName.replace(/\.[^.]+$/, '')}_cleaning_report.txt`)
    notify('Text report downloaded')
  }

  const activeMetrics = currentMetrics
  const isEmpty = !dataset
  const showOverview = ['Overview', 'Datasets', 'Explorer', 'AI Analysis', 'Cleaning plans', 'Versions', 'Reports', 'Activity log'].includes(activeNav)
  const sectionDescription: Record<string, string> = {
    Overview: dataset ? `Review the measured quality of ${dataset.fileName} and apply cleaning operations.` : 'Upload a dataset to calculate its real data quality and explore cleaning options.',
    Datasets: 'Inspect the active dataset and its actual dimensions.', Explorer: 'Search and inspect rows from the loaded dataset.',
    'AI Analysis': 'Rule-based profiling calculated locally from the uploaded data.', 'Cleaning plans': 'Choose explicit, reversible operations and apply them to a working copy.',
    Versions: 'The uploaded source remains unchanged; cleaning creates a separate in-memory result.',
    Reports: 'Download a plain-text summary of measured before-and-after metrics and applied operations.', 'Activity log': 'Current-session processing events for this browser workspace.',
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
            <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><div className="mb-3 flex items-center gap-2"><span className="eyebrow">{activeNav}</span><span className="status-pill"><span className={`size-1.5 rounded-full ${dataset ? 'bg-lime' : 'bg-muted-foreground'}`} />{dataset ? 'Dataset loaded locally' : 'Awaiting dataset'}</span></div><h1 className="text-balance text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">{dataset ? dataset.fileName : 'Make your data trustworthy'}<span className="text-cyan">.</span></h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{sectionDescription[activeNav]}</p></div><div className="flex flex-wrap items-center gap-2">{dataset && <><button className="button-secondary" onClick={resetDataset}><RefreshCw className="size-4" />Reset</button><button className="button-secondary" onClick={exportReport} disabled={!cleanedRows}><ArrowDownToLine className="size-4" />Export report</button></>}<button className="button-primary" onClick={() => dataset ? previewCleaning() : setUploadOpen(true)} disabled={dataset ? !cleanable : false}>{dataset ? <Play className="size-4" /> : <Upload className="size-4" />}{dataset ? 'Preview plan' : 'Upload dataset'}</button></div></div>

            {isEmpty ? <div className="panel mb-5 flex flex-col items-center px-6 py-12 text-center"><div className="brand-mark size-12"><CloudUpload className="size-5" /></div><h2 className="mt-5 text-xl font-semibold tracking-tight">Start with a real dataset</h2><p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Upload CSV, XLSX or XLS. CleanAI profiles the file in your browser, identifies quality issues and lets you export the cleaned result.</p><button className="button-primary mt-5" onClick={() => setUploadOpen(true)}><Plus className="size-4" />Choose a file</button><p className="mt-3 font-mono text-[10px] text-muted-foreground">CSV · XLSX · XLS · processed in memory only</p></div> : <>
              <div className="hero-grid mb-5">
                <div className="panel hero-panel"><div className="flex items-start justify-between"><div><div className="mb-2 flex items-center gap-2"><Database className="size-4 text-cyan" /><span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{cleanedRows ? 'Cleaned working copy' : 'Original dataset'}</span></div><h2 className="text-xl font-semibold tracking-tight">{dataset?.fileName}</h2><p className="mt-1 text-xs text-muted-foreground">{formatNumber(activeMetrics?.rows ?? 0)} rows · {formatNumber(activeMetrics?.columns ?? 0)} columns · {dataset ? formatBytes(dataset.fileSize) : ''}</p></div><button className="icon-button" onClick={() => setActiveNav('Datasets')} aria-label="Dataset details"><MoreHorizontal className="size-4" /></button></div><div className="mt-8 flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between"><div><p className="mb-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Measured quality score</p><div className="flex items-baseline gap-3"><span className="score-number">{activeMetrics?.score ?? 0}</span><span className="text-lg text-muted-foreground">/ 100</span></div><p className="mt-2 text-xs text-muted-foreground">Calculated from actual missing cells, duplicate rows and outliers</p></div><div className="score-ring" style={{ '--score': `${(activeMetrics?.score ?? 0) * 3.6}deg` } as React.CSSProperties}><div className="score-ring-inner"><span className="font-mono text-[10px] text-muted-foreground">SCORE</span><span className="text-2xl font-semibold">{activeMetrics?.score ?? 0}</span></div></div></div></div>
                <div className="panel flex flex-col justify-between"><div className="flex items-start justify-between"><div><p className="eyebrow">Dataset dimensions</p><p className="mt-2 text-lg font-semibold tracking-tight">{formatNumber(activeMetrics?.rows ?? 0)} rows</p></div><div className="metric-icon"><Activity className="size-4" /></div></div><div className="mt-6 grid grid-cols-2 gap-4"><Metric label="Columns" value={formatNumber(activeMetrics?.columns ?? 0)} /><Metric label="Missing cells" value={formatNumber(activeMetrics?.missing ?? 0)} /><Metric label="Duplicates" value={formatNumber(activeMetrics?.duplicates ?? 0)} /><Metric label="Outlier values" value={formatNumber(activeMetrics?.outliers ?? 0)} /></div></div>
              </div>

              <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
                <div className="panel overflow-hidden"><div className="panel-header"><div><p className="eyebrow">Quality signals</p><h3 className="mt-1 text-base font-semibold tracking-tight">Issues detected</h3></div><span className="font-mono text-xs text-muted-foreground">{formatNumber((activeMetrics?.missing ?? 0) + (activeMetrics?.duplicates ?? 0) + (activeMetrics?.outliers ?? 0))} findings</span></div><div className="p-5"><div className="mb-7 flex items-center gap-6"><div className="issue-donut" style={{ background: issueGradient(activeMetrics) }}><div className="issue-donut-inner"><span className="text-2xl font-semibold">{formatNumber((activeMetrics?.missing ?? 0) + (activeMetrics?.duplicates ?? 0) + (activeMetrics?.outliers ?? 0))}</span><span className="font-mono text-[10px] text-muted-foreground">FINDINGS</span></div></div><div className="flex flex-1 flex-col gap-3"><Issue label="Missing cells" count={activeMetrics?.missing ?? 0} color="bg-[#67e8f9]" total={(activeMetrics?.missing ?? 0) + (activeMetrics?.duplicates ?? 0) + (activeMetrics?.outliers ?? 0)} /><Issue label="Duplicate rows" count={activeMetrics?.duplicates ?? 0} color="bg-[#bef264]" total={(activeMetrics?.missing ?? 0) + (activeMetrics?.duplicates ?? 0) + (activeMetrics?.outliers ?? 0)} /><Issue label="Outlier values" count={activeMetrics?.outliers ?? 0} color="bg-[#fb7185]" total={(activeMetrics?.missing ?? 0) + (activeMetrics?.duplicates ?? 0) + (activeMetrics?.outliers ?? 0)} /></div></div><div className="rounded-lg border border-border bg-muted/30 p-3"><div className="flex items-start gap-3"><Sparkles className="mt-0.5 size-4 shrink-0 text-lime" /><div><p className="text-xs font-medium">Cleaning plan</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Review per-column recommendations for missing values, duplicates and outliers. Preview every change before applying it to a separate working copy.</p></div><button onClick={() => setActiveNav('Cleaning plans')} className="ml-auto shrink-0 rounded-md bg-lime px-2.5 py-1.5 text-[11px] font-semibold text-lime-foreground hover:opacity-90">Configure</button></div></div></div></div>
                <div className="panel"><div className="panel-header"><div><p className="eyebrow">Analysis</p><h3 className="mt-1 text-base font-semibold tracking-tight">Column profiles</h3></div><button className="button-ghost" onClick={() => setActiveNav('AI Analysis')}>Details <ArrowUpRight className="size-3.5" /></button></div><div className="p-5">{activeMetrics?.columnAnalysis.slice(0, 5).map((column) => <div key={column.name} className="timeline-item"><div className="timeline-dot text-cyan"><Database className="size-3" /></div><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{column.name}</p><p className="mt-1 text-[10px] text-muted-foreground">{column.type} · {formatNumber(column.distinct)} unique · {column.missing} missing</p></div><span className="font-mono text-[10px] text-muted-foreground">{column.type === 'number' ? `${column.outliers} outliers` : `${column.missing} null`}</span></div>)}</div></div>
              </div>

              <section className="panel mt-5 overflow-hidden" id="dataset-table"><div className="panel-header"><div><p className="eyebrow">Dataset preview · first 10 matches</p><h3 className="mt-1 text-base font-semibold tracking-tight">{cleanedRows ? 'Cleaned data' : 'Source data'} <span className="ml-2 rounded-md bg-accent px-1.5 py-1 font-mono text-[10px] font-normal text-muted-foreground">{cleanedRows ? 'WORKING COPY' : 'ORIGINAL'}</span></h3></div><div className="flex items-center gap-2"><input className="dataset-search" aria-label="Filter rows" placeholder="Search rows" value={filter} onChange={(event) => setFilter(event.target.value)} /><button className="button-secondary" onClick={() => exportDataset('csv')} disabled={!cleanable}><ArrowDownToLine className="size-3.5" /><span className="hidden sm:inline">CSV</span></button><button className="button-secondary" onClick={() => exportDataset('xlsx')} disabled={!cleanable}><ArrowDownToLine className="size-3.5" /><span className="hidden sm:inline">Excel</span></button></div></div><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left"><thead><tr>{currentColumns.map((column) => <th key={column} className="table-head">{column}</th>)}</tr></thead><tbody>{shownRows.map((row, rowIndex) => <tr key={rowIndex} className="table-row">{currentColumns.map((column) => <td key={`${rowIndex}-${column}`} className="table-cell">{formatCell(row[column])}</td>)}</tr>)}</tbody></table>{shownRows.length === 0 && <p className="p-6 text-center text-xs text-muted-foreground">No matching rows.</p>}</div><div className="flex items-center justify-between border-t border-border px-5 py-3"><span className="font-mono text-[10px] text-muted-foreground">Showing {shownRows.length} of {formatNumber(currentRows.length)} rows</span><span className="font-mono text-[10px] text-muted-foreground">{formatNumber(currentColumns.length)} columns</span></div></section>

              <CleaningControls dataset={workingDataset!} options={options} onChange={updateCleaningOptions} onPreview={previewCleaning} />
              {cleaningPreview && <section className="panel mt-5 overflow-hidden" aria-labelledby="cleaning-preview-title"><div className="panel-header"><div><p className="eyebrow">Approval required · no changes applied yet</p><h3 id="cleaning-preview-title" className="mt-1 text-base font-semibold tracking-tight">Proposed cleaning plan</h3></div><button className="button-ghost" onClick={() => setCleaningPreview(null)}><X className="size-3.5" />Discard preview</button></div><div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4"><Metric label="Cells to modify" value={formatNumber(cleaningPreview.modifiedCells)} /><Metric label="Missing values resolved" value={formatNumber(cleaningPreview.missingResolved)} /><Metric label="Duplicates removed" value={formatNumber(cleaningPreview.duplicatesRemoved)} /><Metric label="Outliers treated" value={formatNumber(cleaningPreview.outliersTreated)} /><Metric label="Rows removed" value={formatNumber(cleaningPreview.rowsRemoved)} /><Metric label="Rows filtered" value={formatNumber(cleaningPreview.rowsFiltered)} /><Metric label="Columns removed" value={formatNumber(cleaningPreview.columnsRemoved)} /><Metric label="Columns added" value={formatNumber(cleaningPreview.columnsAdded)} /><Metric label="Invalid values flagged" value={formatNumber(cleaningPreview.invalidValues)} /><Metric label="Expected final rows" value={formatNumber(cleaningPreview.rows.length)} /><Metric label="Expected final columns" value={formatNumber(cleaningPreview.columns.length)} /><Metric label="Cleaning mode" value={options.mode} /></div><div className="grid gap-4 border-t border-border p-5 md:grid-cols-2"><div className="rounded-lg border border-border p-4"><p className="eyebrow">Before · source sample</p><pre className="mt-3 overflow-auto text-[10px] leading-5 text-muted-foreground">{JSON.stringify({ columns: currentColumns, rows: currentRows.slice(0, 3) }, null, 2)}</pre></div><div className="rounded-lg border border-border p-4"><p className="eyebrow">After · proposed sample</p><pre className="mt-3 overflow-auto text-[10px] leading-5 text-muted-foreground">{JSON.stringify({ columns: cleaningPreview.columns, rows: cleaningPreview.rows.slice(0, 3) }, null, 2)}</pre></div></div><div className="flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-muted-foreground">The immutable source stays intact. Applying creates a new in-memory dataset version.</p><button className="button-primary" onClick={applyCleaning}><Check className="size-4" />Apply cleaning</button></div></section>}

              {cleanedRows && <section className="panel mt-5"><div className="panel-header"><div><p className="eyebrow">Before & after</p><h3 className="mt-1 text-base font-semibold tracking-tight">Cleaning results</h3></div><button className="button-secondary" onClick={exportReport}><ArrowDownToLine className="size-3.5" />Cleaning report</button></div><div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4"><Metric label="Rows before → after" value={`${formatNumber(originalMetrics?.rows ?? 0)} → ${formatNumber(currentMetrics?.rows ?? 0)}`} /><Metric label="Missing values resolved" value={formatNumber(cleaningStats?.missingResolved ?? 0)} /><Metric label="Duplicates removed" value={formatNumber(cleaningStats?.duplicatesRemoved ?? 0)} /><Metric label="Outliers treated" value={formatNumber(cleaningStats?.outliersTreated ?? 0)} /><Metric label="Modified cells" value={formatNumber(cleaningStats?.modifiedCells ?? 0)} /><Metric label="Rows removed" value={formatNumber(cleaningStats?.rowsRemoved ?? 0)} /></div><div className="border-t border-border px-5 py-4"><p className="text-xs text-muted-foreground">Final quality score: <strong className="text-foreground">{currentMetrics?.score ?? 0}/100</strong> · {formatNumber(currentMetrics?.rows ?? 0)} rows · {formatNumber(currentMetrics?.missing ?? 0)} missing cells remaining.</p><div className="mt-3 flex flex-wrap gap-2"><button className="button-secondary" onClick={() => exportDataset('csv')}><ArrowDownToLine className="size-3.5" />Download CSV</button><button className="button-secondary" onClick={() => exportDataset('xlsx')}><ArrowDownToLine className="size-3.5" />Download Excel</button></div></div></section>}

              {activeNav === 'AI Analysis' && <section className="panel mt-5"><div className="panel-header"><div><p className="eyebrow">Analysis details</p><h3 className="mt-1 text-base font-semibold">Measured column statistics</h3></div></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left"><thead><tr>{['Column','Type','Missing','Distinct','Mean','Median','Min / Max','IQR outliers'].map((head) => <th className="table-head" key={head}>{head}</th>)}</tr></thead><tbody>{activeMetrics?.columnAnalysis.map((column) => <tr className="table-row" key={column.name}><td className="table-cell text-foreground">{column.name}</td><td className="table-cell">{column.type}</td><td className="table-cell">{column.missing}</td><td className="table-cell">{column.distinct}</td><td className="table-cell">{column.mean ?? '—'}</td><td className="table-cell">{column.median ?? '—'}</td><td className="table-cell">{column.min === undefined ? '—' : `${column.min} / ${column.max}`}</td><td className="table-cell">{column.outliers ?? '—'}</td></tr>)}</tbody></table></div></section>}
              {activeNav === 'Versions' && <div className="panel mt-5 p-5"><div className="flex items-center justify-between"><div><p className="eyebrow">In-memory versions</p><p className="mt-1 text-xs text-muted-foreground">Restore the original or any approved cleaning result.</p></div><button className="button-secondary" disabled={versions.length < 2} onClick={() => versions.length > 1 && restoreVersion(versions[versions.length - 2])}><RefreshCw className="size-3.5" />Undo latest</button></div><div className="mt-4 grid gap-3">{versions.map((version, index) => <div key={`${version.label}-${index}`} className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><strong className="text-xs">{version.label}</strong>{(version.source ? !cleanedRows : cleanedRows === version.rows || index === versions.length - 1) && <span className="status-pill">Saved version</span>}</div><p className="mt-1 text-xs text-muted-foreground">{version.summary} · {formatNumber(version.rows.length)} rows</p></div><button className="button-secondary" onClick={() => restoreVersion(version)}><History className="size-3.5" />Restore</button></div>)}</div></div>}
              {activeNav === 'Reports' && <div className="panel mt-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="eyebrow">Cleaning report</p><p className="mt-2 text-sm">Export a plain-text report with original metrics, cleaning operations, results and final metrics.</p></div><button className="button-primary" onClick={exportReport} disabled={!cleanedRows}><ArrowDownToLine className="size-4" />Download report</button></div>}
              {activeNav === 'Activity log' && <div className="panel mt-5 p-5"><p className="eyebrow">This session</p><div className="mt-4">{activityLog.map((entry, index) => <div key={`${entry}-${index}`} className="timeline-item"><div className="timeline-dot text-cyan"><CheckCircle2 className="size-3" /></div><div><p className="text-xs font-medium">{entry}</p><p className="mt-1 text-[10px] text-muted-foreground">{dataset?.fileName} · browser-session event</p></div></div>)}</div></div>}
            </>}
          </div>
        </section>
      </div>

      {uploadOpen && <div className="modal-backdrop" role="presentation" onClick={() => !loading && setUploadOpen(false)}><div className="upload-modal" role="dialog" aria-modal="true" aria-labelledby="upload-title" onClick={(event) => event.stopPropagation()}><div className="flex items-start justify-between"><div><p className="eyebrow">New dataset</p><h2 id="upload-title" className="mt-1 text-xl font-semibold tracking-tight">Upload a data file</h2><p className="mt-2 text-xs leading-5 text-muted-foreground">CSV, Excel XLSX or legacy XLS files are parsed locally in your browser.</p></div><button className="icon-button" onClick={() => !loading && setUploadOpen(false)} aria-label="Close upload dialog" disabled={loading}><X className="size-4" /></button></div><input ref={fileInput} type="file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" className="sr-only" onChange={onFileChange} /><div onDragOver={(event) => { event.preventDefault(); setDragActive(true) }} onDragLeave={() => setDragActive(false)} onDrop={onDrop} className={`dropzone ${dragActive ? 'dropzone-active' : ''} ${loading ? 'pointer-events-none opacity-60' : ''}`}><CloudUpload className="size-7 text-cyan" />{loading ? <><span className="mt-3 text-sm font-medium">Reading and analyzing your file…</span><span className="mt-1 text-xs text-muted-foreground">The file stays in this browser session.</span></> : <><span className="mt-3 text-sm font-medium">Drop a file here</span><span className="mt-1 text-xs text-muted-foreground">or <button type="button" className="text-cyan underline" onClick={() => fileInput.current?.click()}>browse files</button> · CSV, XLSX, XLS</span></>}<button className="button-secondary mt-4" type="button" disabled={loading} onClick={() => fileInput.current?.click()}><Upload className="size-3.5" />Browse files</button></div>{error && <div role="alert" className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-rose-300">{error}</div>}<div className="mt-4 flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-3"><ShieldCheck className="size-4 shrink-0 text-lime" /><span className="text-[11px] leading-5 text-muted-foreground">Processing happens in browser memory. Files are not uploaded to a server or permanently stored.</span></div></div></div>}
      {toast && <div role="status" aria-live="polite" className="toast"><CheckCircle2 className="size-4 text-lime" />{toast}</div>}
    </main>
  )
}

function getOperationSummaries(options: CleaningOptions) {
  const summaries: string[] = []
  Object.entries(options.columns).forEach(([column, config]) => {
    if (!config.enabled) return
    if (config.missing !== 'leave') summaries.push(`${column}: ${config.missing} missing values`)
    if (config.outlierEnabled && config.outlierAction !== 'leave') summaries.push(`${column}: ${config.outlierMethod} outliers → ${config.outlierAction}`)
  })
  if (options.duplicates.enabled) summaries.push(`Duplicates: keep ${options.duplicates.keep} by ${options.duplicates.columns.join(', ') || 'no columns selected'}`)
  return summaries
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-mono text-lg font-semibold tracking-tight">{value}</p></div>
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
