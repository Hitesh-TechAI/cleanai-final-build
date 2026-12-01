'use client'

import { useMemo, useState } from 'react'
import { RotateCcw, Search, WandSparkles } from 'lucide-react'
import {
  analyzeDataset,
  createCleaningOptions,
  type CleaningMode,
  type CleaningOptions,
  type ColumnCleaningConfig,
  type Dataset,
} from '@/lib/dataset'

type Props = {
  dataset: Dataset
  options: CleaningOptions
  onChange: (options: CleaningOptions) => void
  onPreview: () => void
}

const missingLabels: Record<ColumnCleaningConfig['missing'], string> = {
  median: 'Median', mean: 'Mean', mode: 'Most frequent value', custom: 'Custom constant',
  forward: 'Forward fill', backward: 'Backward fill', interpolate: 'Linear interpolation',
  'drop-rows': 'Remove rows with missing values', leave: 'Leave unchanged',
}

export function CleaningControls({ dataset, options, onChange, onPreview }: Props) {
  const [search, setSearch] = useState('')
  const metrics = useMemo(() => analyzeDataset(dataset), [dataset])
  const recommendations = metrics.missing + metrics.duplicates + metrics.outliers
  const automatic = options.mode === 'automatic'
  const patchColumn = (name: string, patch: Partial<ColumnCleaningConfig>) => {
    onChange({ ...options, columns: { ...options.columns, [name]: { ...options.columns[name], ...patch } } })
  }
  const resetAll = () => onChange(createCleaningOptions(dataset, options.mode))
  const filtered = dataset.columns.filter((name) => {
    const column = metrics.columnAnalysis.find((item) => item.name === name)
    return `${name} ${column?.type ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())
  })

  return (
    <section className="panel mt-5 overflow-hidden" aria-labelledby="cleaning-controls-title">
      <div className="panel-header flex-wrap gap-4">
        <div>
          <p className="eyebrow">Cleaning controls · browser memory only</p>
          <h3 id="cleaning-controls-title" className="mt-1 text-base font-semibold tracking-tight">Review your cleaning plan</h3>
          <p className="mt-1 text-xs text-muted-foreground">Hybrid mode is active. Recommendations are rule-based and need your approval before they change the working copy.</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">Mode
          <select aria-label="Cleaning mode" className="rounded-md border border-border bg-background px-2.5 py-2 text-xs text-foreground" value={options.mode} onChange={(event) => onChange(createCleaningOptions(dataset, event.target.value as CleaningMode))}>
            <option value="automatic">Automatic</option><option value="hybrid">Hybrid · recommended</option><option value="manual">Manual</option>
          </select>
        </label>
      </div>
      <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs"><span className="rounded-full bg-lime/10 px-2 py-1 text-lime">{recommendations} signals</span><span className="text-muted-foreground">{metrics.missing} missing · {metrics.duplicates} duplicate rows · {metrics.outliers} IQR outliers</span></div>
        <label className="relative block"><span className="sr-only">Search cleaning columns</span><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><input className="dataset-search w-full pl-8 sm:w-56" placeholder="Find a column" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      </div>
      <div className="grid gap-4 p-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-3">
          {filtered.map((name) => {
            const analysis = metrics.columnAnalysis.find((item) => item.name === name)!
            const config = options.columns[name]
            const numeric = analysis.type === 'number'
            return <details key={name} className="rounded-xl border border-border bg-muted/15" open={filtered.length <= 4}>
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
                <input type="checkbox" aria-label={`Enable cleaning for ${name}`} checked={config.enabled} disabled={automatic} onChange={(event) => patchColumn(name, { enabled: event.target.checked })} className="size-4 accent-cyan-300" onClick={(event) => event.stopPropagation()} />
                <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{name}</span><span className="mt-1 block text-[10px] text-muted-foreground">{analysis.type} · {analysis.missing} missing · {numeric ? `${analysis.outliers ?? 0} IQR outliers` : `${analysis.distinct} unique values`}</span></span>
                <span className="status-pill">{config.enabled ? 'Enabled' : 'Skipped'}</span>
              </summary>
              <div className="grid gap-4 border-t border-border p-4 md:grid-cols-2">
                <label className="flex flex-col gap-2 text-xs text-muted-foreground">Missing values
                  <select aria-label={`${name} missing-value strategy`} className="rounded-md border border-border bg-background px-2.5 py-2 text-xs text-foreground" value={config.missing} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { missing: event.target.value as ColumnCleaningConfig['missing'] })}>
                    {numeric && <><option value="median">Median imputation</option><option value="mean">Mean imputation</option><option value="interpolate">Linear interpolation</option></>}
                    <option value="mode">Mode imputation</option><option value="custom">Custom constant</option><option value="forward">Forward fill</option><option value="backward">Backward fill</option><option value="drop-rows">Remove rows missing this value</option><option value="leave">Leave unchanged</option>
                  </select>
                </label>
                {config.missing === 'custom' && <label className="flex flex-col gap-2 text-xs text-muted-foreground">Replacement constant<input aria-label={`${name} custom replacement`} className="dataset-search w-full" value={config.customValue} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { customValue: event.target.value })} placeholder="Enter a value" /></label>}
                {numeric && <div className="md:col-span-2 rounded-lg border border-border bg-background/50 p-3">
                  <label className="flex items-center gap-2 text-xs font-medium"><input type="checkbox" checked={config.outlierEnabled} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { outlierEnabled: event.target.checked })} className="size-4 accent-cyan-300" />Treat numeric outliers in {name}</label>
                  {config.outlierEnabled && <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Detection<select aria-label={`${name} outlier detection`} value={config.outlierMethod} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { outlierMethod: event.target.value as ColumnCleaningConfig['outlierMethod'] })} className="rounded-md border border-border bg-background px-2 py-2 text-xs text-foreground"><option value="iqr">IQR fences</option><option value="zscore">Z-score</option></select></label>
                    {config.outlierMethod === 'iqr' ? <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">IQR multiplier<input aria-label={`${name} IQR multiplier`} type="number" min="0" step="0.1" value={config.iqrMultiplier} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { iqrMultiplier: Math.max(0, Number(event.target.value)) })} className="rounded-md border border-border bg-background px-2 py-2 text-xs text-foreground" /></label> : <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Z-score threshold<input aria-label={`${name} Z-score threshold`} type="number" min="0" step="0.1" value={config.zscoreThreshold} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { zscoreThreshold: Math.max(0, Number(event.target.value)) })} className="rounded-md border border-border bg-background px-2 py-2 text-xs text-foreground" /></label>}
                    <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Treatment<select aria-label={`${name} outlier treatment`} value={config.outlierAction} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { outlierAction: event.target.value as ColumnCleaningConfig['outlierAction'] })} className="rounded-md border border-border bg-background px-2 py-2 text-xs text-foreground"><option value="cap">Cap at boundaries</option><option value="median">Replace with median</option><option value="remove">Remove affected rows</option><option value="leave">Leave unchanged</option></select></label>
                  </div>}
                </div>}
                <button type="button" disabled={automatic} className="button-ghost justify-self-start" onClick={() => patchColumn(name, createCleaningOptions(dataset, options.mode).columns[name])}><RotateCcw className="size-3.5" />Reset this column</button>
              </div>
            </details>
          })}
          {filtered.length === 0 && <p className="rounded-lg border border-border p-4 text-xs text-muted-foreground">No columns match this search.</p>}
          <details className="rounded-xl border border-border bg-muted/15">
            <summary className="cursor-pointer list-none px-4 py-3 text-xs font-medium">Duplicate rows · {metrics.duplicates} detected</summary>
            <div className="grid gap-3 border-t border-border p-4 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={options.duplicates.enabled} disabled={automatic} onChange={(event) => onChange({ ...options, duplicates: { ...options.duplicates, enabled: event.target.checked } })} className="size-4 accent-cyan-300" />Remove duplicates</label>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">Keep<select aria-label="Duplicate row to retain" value={options.duplicates.keep} disabled={automatic || !options.duplicates.enabled} onChange={(event) => onChange({ ...options, duplicates: { ...options.duplicates, keep: event.target.value as 'first' | 'last' } })} className="rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground"><option value="first">First occurrence</option><option value="last">Last occurrence</option></select></label>
              <div className="sm:col-span-2"><p className="mb-2 text-[10px] text-muted-foreground">Compare rows using selected columns</p><div className="flex flex-wrap gap-2">{dataset.columns.map((column) => <label key={column} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1.5 text-[10px]"><input type="checkbox" checked={options.duplicates.columns.includes(column)} disabled={automatic || !options.duplicates.enabled} onChange={(event) => onChange({ ...options, duplicates: { ...options.duplicates, columns: event.target.checked ? [...options.duplicates.columns, column] : options.duplicates.columns.filter((item) => item !== column) } })} className="size-3 accent-cyan-300" />{column}</label>)}</div></div>
            </div>
          </details>
        </div>
        <aside className="h-fit rounded-xl border border-border bg-background/70 p-4">
          <div className="flex items-center gap-2"><WandSparkles className="size-4 text-lime" /><p className="text-xs font-semibold">Plan review</p></div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{options.mode === 'hybrid' ? 'Review and adjust each recommendation. Nothing is changed until you preview and approve it.' : options.mode === 'automatic' ? 'Recommended settings are locked in automatic mode. Preview the expected changes before applying.' : 'Configure each column and duplicate rule. Preview the expected changes before applying.'}</p>
          <div className="my-4 border-t border-border" />
          <p className="text-xs text-muted-foreground">Source data remains unchanged. A new working version is created only after approval.</p>
          <button type="button" className="button-primary mt-4 w-full" onClick={onPreview}><WandSparkles className="size-4" />Preview cleaning plan</button>
          <button type="button" className="button-ghost mt-2 w-full justify-center" onClick={resetAll}><RotateCcw className="size-3.5" />Reset all settings</button>
        </aside>
      </div>
    </section>
  )
}
