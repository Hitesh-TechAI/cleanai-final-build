'use client'

import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, RotateCcw, Search, WandSparkles } from 'lucide-react'
import {
  analyzeDataset,
  createCleaningOptions,
  validateDataset,
  type CleaningMode,
  type CleaningOptions,
  type ColumnCleaningConfig,
  type Dataset,
  type DataFilterOperator,
  type TextCase,
  type TransformType,
} from '@/lib/dataset'

type Props = {
  dataset: Dataset
  options: CleaningOptions
  onChange: (options: CleaningOptions) => void
  onPreview: () => void
}

const filterOperators: Array<{ value: DataFilterOperator; label: string }> = [
  { value: 'contains', label: 'Contains' }, { value: 'equals', label: 'Equals' },
  { value: 'not-equals', label: 'Does not equal' }, { value: 'greater-than', label: 'Greater than' },
  { value: 'less-than', label: 'Less than' }, { value: 'is-empty', label: 'Is empty' },
  { value: 'not-empty', label: 'Is not empty' },
]
const controlClass = 'rounded-md border border-border bg-background px-2.5 py-2 text-xs text-foreground'
const textCaseLabels: Record<TextCase, string> = { none: 'Keep case', upper: 'UPPERCASE', lower: 'lowercase', title: 'Title Case' }
const transformLabels: Record<TransformType, string> = { keep: 'Keep original type', text: 'Text', number: 'Number', boolean: 'Boolean', date: 'Date' }

export function CleaningControls({ dataset, options, onChange, onPreview }: Props) {
  const [search, setSearch] = useState('')
  const metrics = useMemo(() => analyzeDataset(dataset), [dataset])
  const defaultColumnConfigs = useMemo(() => createCleaningOptions(dataset, options.mode).columns, [dataset, options.mode])
  const recommendations = metrics.missing + metrics.duplicates + metrics.outliers
  const validationIssues = useMemo(() => validateDataset(dataset, options), [dataset, options])
  const automatic = options.mode === 'automatic'
  const term = search.trim().toLowerCase()
  const patch = (next: Partial<CleaningOptions>) => onChange({ ...options, ...next })
  const getColumnConfig = (name: string): ColumnCleaningConfig => {
    const fallback = defaultColumnConfigs[name]
    const current = options.columns[name]
    return { ...fallback, ...current, text: { ...fallback.text, ...current?.text } }
  }
  const patchColumn = (name: string, update: Partial<ColumnCleaningConfig>) => {
    const current = getColumnConfig(name)
    patch({ columns: { ...options.columns, [name]: { ...current, ...update, text: { ...current.text, ...update.text } } } })
  }
  const patchText = (name: string, update: Partial<ColumnCleaningConfig['text']>) => patchColumn(name, { text: { ...getColumnConfig(name).text, ...update } })
  const resetAll = () => onChange(createCleaningOptions(dataset, options.mode))
  const columnMatches = (name: string) => {
    const analysis = metrics.columnAnalysis.find((item) => item.name === name)
    return !term || `${name} ${analysis?.type ?? ''} missing outlier text type date trim case rename remove split`.toLowerCase().includes(term)
  }
  const categoryMatches = (keywords: string[]) => !term || keywords.some((keyword) => keyword.includes(term) || term.includes(keyword))
  const moveColumn = (name: string, direction: -1 | 1) => {
    const order = [...options.columnOrder]
    const index = order.indexOf(name)
    const target = index + direction
    if (index < 0 || target < 0 || target >= order.length) return
    ;[order[index], order[target]] = [order[target], order[index]]
    patch({ columnOrder: order })
  }

  return (
    <section className="panel mt-5 overflow-hidden" aria-labelledby="cleaning-controls-title">
      <div className="panel-header flex-wrap gap-4">
        <div>
          <p className="eyebrow">Cleaning controls · browser memory only</p>
          <h3 id="cleaning-controls-title" className="mt-1 text-base font-semibold tracking-tight">Review your cleaning plan</h3>
          <p className="mt-1 text-xs text-muted-foreground">Hybrid mode is active. Review rule-based recommendations and preview every operation before applying it to a working copy.</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">Mode
          <select aria-label="Cleaning mode" className={controlClass} value={options.mode} onChange={(event) => onChange(createCleaningOptions(dataset, event.target.value as CleaningMode))}>
            <option value="automatic">Automatic</option><option value="hybrid">Hybrid · recommended</option><option value="manual">Manual</option>
          </select>
        </label>
      </div>

      <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs"><span className="rounded-full bg-lime/10 px-2 py-1 text-lime">{recommendations} signals</span><span className="text-muted-foreground">{metrics.missing} missing · {metrics.duplicates} duplicate rows · {metrics.outliers} IQR outliers</span></div>
        <label className="relative block"><span className="sr-only">Search cleaning operations and columns</span><Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><input className="dataset-search w-full pl-8 sm:w-64" placeholder="Search operations or columns" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      </div>

      <div className="grid gap-4 p-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-3">
          {dataset.columns.filter(columnMatches).map((name) => {
            const analysis = metrics.columnAnalysis.find((item) => item.name === name)!
            const config = getColumnConfig(name)
            const numeric = analysis.type === 'number'
            const isTextual = analysis.type === 'text' || analysis.type === 'mixed'
            return <details key={name} className="rounded-xl border border-border bg-muted/15" open={!!term || dataset.columns.length <= 4}>
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
                <input type="checkbox" aria-label={`Enable cleaning for ${name}`} checked={config.enabled} disabled={automatic} onChange={(event) => patchColumn(name, { enabled: event.target.checked })} className="size-4 accent-cyan-300" onClick={(event) => event.stopPropagation()} />
                <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{name}</span><span className="mt-1 block text-[10px] text-muted-foreground">{analysis.type} · {analysis.missing} missing · {numeric ? `${analysis.outliers ?? 0} IQR outliers` : `${analysis.distinct} unique values`}</span></span>
                <span className="status-pill">{config.enabled ? 'Enabled' : 'Skipped'}</span>
              </summary>
              <div className="flex flex-col gap-4 border-t border-border p-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="flex flex-col gap-2 text-xs text-muted-foreground">Missing values
                    <select aria-label={`${name} missing-value strategy`} className={controlClass} value={config.missing} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { missing: event.target.value as ColumnCleaningConfig['missing'] })}>
                      {numeric && <><option value="median">Median imputation</option><option value="mean">Mean imputation</option><option value="interpolate">Linear interpolation</option></>}
                      <option value="mode">Mode imputation</option><option value="custom">Custom constant</option><option value="forward">Forward fill</option><option value="backward">Backward fill</option><option value="drop-rows">Remove rows missing this value</option><option value="leave">Leave unchanged</option>
                    </select>
                  </label>
                  {config.missing === 'custom' && <label className="flex flex-col gap-2 text-xs text-muted-foreground">Replacement constant<input aria-label={`${name} custom replacement`} className="dataset-search w-full" value={config.customValue} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { customValue: event.target.value })} placeholder="Enter a value" /></label>}
                  {numeric && <div className="rounded-lg border border-border bg-background/50 p-3 md:col-span-2">
                    <label className="flex items-center gap-2 text-xs font-medium"><input type="checkbox" checked={config.outlierEnabled} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { outlierEnabled: event.target.checked })} className="size-4 accent-cyan-300" />Treat numeric outliers in {name}</label>
                    {config.outlierEnabled && <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Detection<select aria-label={`${name} outlier detection`} value={config.outlierMethod} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { outlierMethod: event.target.value as ColumnCleaningConfig['outlierMethod'] })} className={controlClass}><option value="iqr">IQR fences</option><option value="zscore">Z-score</option></select></label>
                      {config.outlierMethod === 'iqr' ? <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">IQR multiplier<input aria-label={`${name} IQR multiplier`} type="number" min="0" step="0.1" value={config.iqrMultiplier} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { iqrMultiplier: Math.max(0, Number(event.target.value)) })} className={controlClass} /></label> : <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Z-score threshold<input aria-label={`${name} Z-score threshold`} type="number" min="0" step="0.1" value={config.zscoreThreshold} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { zscoreThreshold: Math.max(0, Number(event.target.value)) })} className={controlClass} /></label>}
                      <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Treatment<select aria-label={`${name} outlier treatment`} value={config.outlierAction} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { outlierAction: event.target.value as ColumnCleaningConfig['outlierAction'] })} className={controlClass}><option value="cap">Cap at boundaries</option><option value="median">Replace with median</option><option value="remove">Remove affected rows</option><option value="leave">Leave unchanged</option></select></label>
                    </div>}
                  </div>}
                </div>

                {isTextual && <details className="rounded-lg border border-border bg-background/40" open={!!term && (categoryMatches(['text', 'trim', 'spaces', 'uppercase', 'lowercase', 'title', 'special', 'replace', 'split']) || name.toLowerCase().includes(term))}>
                  <summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-medium">Text cleanup and splitting</summary>
                  <div className="grid gap-3 border-t border-border p-3 sm:grid-cols-2">
                    <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={config.text.trim} disabled={automatic || !config.enabled} onChange={(event) => patchText(name, { trim: event.target.checked })} className="size-4 accent-cyan-300" />Trim leading/trailing whitespace</label>
                    <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={config.text.collapseSpaces} disabled={automatic || !config.enabled} onChange={(event) => patchText(name, { collapseSpaces: event.target.checked })} className="size-4 accent-cyan-300" />Collapse repeated spaces</label>
                    <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={config.text.removeSpecialCharacters} disabled={automatic || !config.enabled} onChange={(event) => patchText(name, { removeSpecialCharacters: event.target.checked })} className="size-4 accent-cyan-300" />Remove special characters</label>
                    <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={config.text.removeEmptyStrings} disabled={automatic || !config.enabled} onChange={(event) => patchText(name, { removeEmptyStrings: event.target.checked })} className="size-4 accent-cyan-300" />Convert empty strings to missing values</label>
                    <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Text case<select aria-label={`${name} text case`} className={controlClass} value={config.text.case} disabled={automatic || !config.enabled} onChange={(event) => patchText(name, { case: event.target.value as TextCase })}>{Object.entries(textCaseLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                    <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Split column with delimiter<input aria-label={`${name} split delimiter`} className={controlClass} value={config.splitDelimiter} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { splitDelimiter: event.target.value })} placeholder="e.g. , or |" /></label>
                    <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Find text<input aria-label={`${name} find text`} className={controlClass} value={config.text.findText} disabled={automatic || !config.enabled} onChange={(event) => patchText(name, { findText: event.target.value })} /></label>
                    <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Replace with<input aria-label={`${name} replacement text`} className={controlClass} value={config.text.replaceText} disabled={automatic || !config.enabled} onChange={(event) => patchText(name, { replaceText: event.target.value })} /></label>
                  </div>
                </details>}

                <details className="rounded-lg border border-border bg-background/40" open={!!term && (categoryMatches(['type', 'convert', 'date', 'rename', 'remove column']) || name.toLowerCase().includes(term))}>
                  <summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-medium">Type and column management</summary>
                  <div className="grid gap-3 border-t border-border p-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Convert data type<select aria-label={`${name} conversion type`} className={controlClass} value={config.convertTo} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { convertTo: event.target.value as TransformType })}>{Object.entries(transformLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                    <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Rename column<input aria-label={`${name} new column name`} className={controlClass} value={config.renameTo} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { renameTo: event.target.value })} placeholder={name} /></label>
                    <label className="flex items-center gap-2 text-xs sm:col-span-2"><input type="checkbox" checked={config.remove} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { remove: event.target.checked })} className="size-4 accent-cyan-300" />Remove this column in the approved working copy</label>
                  </div>
                </details>
                {numeric && <details className="rounded-lg border border-border bg-background/40" open={!!term && categoryMatches(['normalize', 'min-max', 'z-score', 'standardize', 'round'])}>
                  <summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-medium">Normalize and numeric formatting</summary>
                  <div className="grid gap-3 border-t border-border p-3 sm:grid-cols-2">
                    <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={config.numericTransform.enabled} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { numericTransform: { ...config.numericTransform, enabled: event.target.checked } })} className="size-4 accent-cyan-300" />Apply numeric transformation</label>
                    <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Method<select className={controlClass} aria-label={`${name} numeric transformation`} value={config.numericTransform.method} disabled={automatic || !config.enabled || !config.numericTransform.enabled} onChange={(event) => patchColumn(name, { numericTransform: { ...config.numericTransform, method: event.target.value as 'min-max' | 'z-score' | 'round' } })}><option value="min-max">Min-Max normalization (0–1)</option><option value="z-score">Z-score standardization</option><option value="round">Round decimal places</option></select></label>
                    {config.numericTransform.method === 'round' && <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Decimal places<input type="number" min="0" max="12" className={controlClass} value={config.numericTransform.decimals} disabled={automatic || !config.enabled || !config.numericTransform.enabled} onChange={(event) => patchColumn(name, { numericTransform: { ...config.numericTransform, decimals: Math.min(12, Math.max(0, Number(event.target.value))) } })} /></label>}
                  </div>
                </details>}
                <details className="rounded-lg border border-border bg-background/40" open={!!term && categoryMatches(['validation', 'email', 'phone', 'negative', 'minimum', 'maximum', 'date'])}>
                  <summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-medium">Validation rules · {validationIssues.filter((issue) => issue.column === name).length} flagged</summary>
                  <div className="grid gap-3 border-t border-border p-3 sm:grid-cols-2">
                    {([['email', 'Email format'], ['phone', 'Phone format'], ['date', 'Valid date'], ['nonNegative', 'Non-negative numbers'], ['consistentType', 'Numeric type consistency']] as const).map(([key, label]) => <label key={key} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={config.validation[key]} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { validation: { ...config.validation, [key]: event.target.checked } })} className="size-4 accent-cyan-300" />{label}</label>)}
                    <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Minimum<input type="number" className={controlClass} value={config.validation.minimum} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { validation: { ...config.validation, minimum: event.target.value } })} placeholder="No minimum" /></label>
                    <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Maximum<input type="number" className={controlClass} value={config.validation.maximum} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { validation: { ...config.validation, maximum: event.target.value } })} placeholder="No maximum" /></label>
                    <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">When invalid<select className={controlClass} value={config.validation.action} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { validation: { ...config.validation, action: event.target.value as 'flag' | 'replace' | 'remove-row' } })}><option value="flag">Flag only (safe default)</option><option value="replace">Replace with a value</option><option value="remove-row">Remove affected rows</option></select></label>
                    {config.validation.action === 'replace' && <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Replacement value<input className={controlClass} value={config.validation.replacement} disabled={automatic || !config.enabled} onChange={(event) => patchColumn(name, { validation: { ...config.validation, replacement: event.target.value } })} placeholder="Enter correction" /></label>}
                    {validationIssues.filter((issue) => issue.column === name).slice(0, 3).map((issue, index) => <p key={`${issue.rowIndex}-${issue.rule}-${index}`} className="text-[10px] text-rose-300 sm:col-span-2">Row {issue.rowIndex}: {issue.rule} ({String(issue.value)})</p>)}
                  </div>
                </details>
                <button type="button" disabled={automatic} className="button-ghost justify-self-start" onClick={() => patchColumn(name, createCleaningOptions(dataset, options.mode).columns[name])}><RotateCcw className="size-3.5" />Reset this column</button>
              </div>
            </details>
          })}
          {dataset.columns.filter(columnMatches).length === 0 && <p className="rounded-lg border border-border p-4 text-xs text-muted-foreground">No columns match this search.</p>}

          {categoryMatches(['duplicate', 'deduplicate', 'keep first', 'keep last']) && <details className="rounded-xl border border-border bg-muted/15" open={!!term && categoryMatches(['duplicate', 'deduplicate'])}>
            <summary className="cursor-pointer list-none px-4 py-3 text-xs font-medium">Duplicate rows · {metrics.duplicates} detected</summary>
            <div className="grid gap-3 border-t border-border p-4 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={options.duplicates.enabled} disabled={automatic} onChange={(event) => patch({ duplicates: { ...options.duplicates, enabled: event.target.checked } })} className="size-4 accent-cyan-300" />Remove duplicates</label>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">Keep<select aria-label="Duplicate row to retain" value={options.duplicates.keep} disabled={automatic || !options.duplicates.enabled} onChange={(event) => patch({ duplicates: { ...options.duplicates, keep: event.target.value as 'first' | 'last' } })} className={controlClass}><option value="first">First occurrence</option><option value="last">Last occurrence</option></select></label>
              <div className="sm:col-span-2"><p className="mb-2 text-[10px] text-muted-foreground">Compare rows using selected columns</p><div className="flex flex-wrap gap-2">{dataset.columns.map((column) => <label key={column} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1.5 text-[10px]"><input type="checkbox" checked={options.duplicates.columns.includes(column)} disabled={automatic || !options.duplicates.enabled} onChange={(event) => patch({ duplicates: { ...options.duplicates, columns: event.target.checked ? [...options.duplicates.columns, column] : options.duplicates.columns.filter((item) => item !== column) } })} className="size-3 accent-cyan-300" />{column}</label>)}</div></div>
            </div>
          </details>}

          {categoryMatches(['merge', 'combine columns']) && <details className="rounded-xl border border-border bg-muted/15" open={!!term && categoryMatches(['merge', 'combine columns'])}>
            <summary className="cursor-pointer list-none px-4 py-3 text-xs font-medium">Merge columns</summary>
            <div className="grid gap-3 border-t border-border p-4 sm:grid-cols-2">
              <div className="flex flex-wrap gap-2 sm:col-span-2">{dataset.columns.map((column) => <label key={column} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1.5 text-[10px]"><input type="checkbox" checked={options.merge.columns.includes(column)} disabled={automatic} onChange={(event) => patch({ merge: { ...options.merge, columns: event.target.checked ? [...options.merge.columns, column] : options.merge.columns.filter((item) => item !== column) } })} className="size-3 accent-cyan-300" />{column}</label>)}</div>
              <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">New column name<input aria-label="Merged column name" className={controlClass} value={options.merge.name} disabled={automatic} onChange={(event) => patch({ merge: { ...options.merge, name: event.target.value } })} /></label>
              <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Join delimiter<input aria-label="Merge delimiter" className={controlClass} value={options.merge.delimiter} disabled={automatic} onChange={(event) => patch({ merge: { ...options.merge, delimiter: event.target.value } })} /></label>
              <label className="flex items-center gap-2 text-xs sm:col-span-2"><input type="checkbox" checked={options.merge.removeSources} disabled={automatic} onChange={(event) => patch({ merge: { ...options.merge, removeSources: event.target.checked } })} className="size-4 accent-cyan-300" />Remove source columns after merging</label>
            </div>
          </details>}

          {categoryMatches(['row', 'column', 'filter', 'sort', 'empty', 'missing threshold', 'reorder']) && <details className="rounded-xl border border-border bg-muted/15" open={!!term && categoryMatches(['row', 'column', 'filter', 'sort', 'empty', 'missing threshold', 'reorder'])}>
            <summary className="cursor-pointer list-none px-4 py-3 text-xs font-medium">Row and column management</summary>
            <div className="grid gap-4 border-t border-border p-4 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={options.removeEmptyRows} disabled={automatic} onChange={(event) => patch({ removeEmptyRows: event.target.checked })} className="size-4 accent-cyan-300" />Remove completely empty rows</label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={options.removeEmptyColumns} disabled={automatic} onChange={(event) => patch({ removeEmptyColumns: event.target.checked })} className="size-4 accent-cyan-300" />Remove completely empty columns</label>
              <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Remove columns with more than this percent missing<input aria-label="Missing-value column threshold" type="number" min="0" max="100" className={controlClass} value={options.missingColumnThreshold ?? ''} disabled={automatic} onChange={(event) => patch({ missingColumnThreshold: event.target.value === '' ? null : Math.min(100, Math.max(0, Number(event.target.value))) })} placeholder="Disabled" /></label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={options.filter.enabled} disabled={automatic} onChange={(event) => patch({ filter: { ...options.filter, enabled: event.target.checked } })} className="size-4 accent-cyan-300" />Filter rows before applying</label>
              <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Filter column<select aria-label="Filter condition column" className={controlClass} value={options.filter.column ?? ''} disabled={automatic || !options.filter.enabled} onChange={(event) => patch({ filter: { ...options.filter, column: event.target.value || null } })}>{dataset.columns.map((column) => <option key={column} value={column}>{column}</option>)}</select></label>
              <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Condition<select aria-label="Filter condition operator" className={controlClass} value={options.filter.operator} disabled={automatic || !options.filter.enabled} onChange={(event) => patch({ filter: { ...options.filter, operator: event.target.value as DataFilterOperator } })}>{filterOperators.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select></label>
              {!['is-empty', 'not-empty'].includes(options.filter.operator) && <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Match value<input aria-label="Filter match value" className={controlClass} value={options.filter.value} disabled={automatic || !options.filter.enabled} onChange={(event) => patch({ filter: { ...options.filter, value: event.target.value } })} /></label>}
              <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Combine conditions<select className={controlClass} value={options.filter.combine} disabled={automatic || !options.filter.enabled} onChange={(event) => patch({ filter: { ...options.filter, combine: event.target.value as 'and' | 'or' } })}><option value="and">Match all (AND)</option><option value="or">Match any (OR)</option></select></label>
              {options.filter.conditions.map((condition, index) => <div key={index} className="grid gap-2 rounded-md border border-border p-2 sm:col-span-2 sm:grid-cols-3"><select aria-label={`Additional filter ${index + 1} column`} className={controlClass} value={condition.column ?? ''} disabled={automatic || !options.filter.enabled} onChange={(event) => { const conditions = [...options.filter.conditions]; conditions[index] = { ...condition, column: event.target.value || null }; patch({ filter: { ...options.filter, conditions } }) }}>{dataset.columns.map((column) => <option key={column} value={column}>{column}</option>)}</select><select aria-label={`Additional filter ${index + 1} operator`} className={controlClass} value={condition.operator} disabled={automatic || !options.filter.enabled} onChange={(event) => { const conditions = [...options.filter.conditions]; conditions[index] = { ...condition, operator: event.target.value as DataFilterOperator }; patch({ filter: { ...options.filter, conditions } }) }}>{filterOperators.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select><input aria-label={`Additional filter ${index + 1} value`} className={controlClass} value={condition.value} disabled={automatic || !options.filter.enabled} placeholder="Condition value" onChange={(event) => { const conditions = [...options.filter.conditions]; conditions[index] = { ...condition, value: event.target.value }; patch({ filter: { ...options.filter, conditions } }) }} /></div>)}
              <button type="button" className="button-ghost justify-self-start" disabled={automatic || !options.filter.enabled || options.filter.conditions.length >= 3} onClick={() => patch({ filter: { ...options.filter, conditions: [...options.filter.conditions, { column: dataset.columns[0] ?? null, operator: 'equals', value: '' }] } })}>Add filter condition</button>
              <div className="rounded-lg border border-border bg-background/40 p-3 sm:col-span-2"><p className="mb-3 text-xs font-medium">Calculated column</p><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={options.calculatedColumn.enabled} disabled={automatic} onChange={(event) => patch({ calculatedColumn: { ...options.calculatedColumn, enabled: event.target.checked } })} className="size-4 accent-cyan-300" />Create from arithmetic</label><div className="mt-3 grid gap-2 sm:grid-cols-2"><input className={controlClass} aria-label="Calculated column name" placeholder="New column name" value={options.calculatedColumn.name} disabled={automatic || !options.calculatedColumn.enabled} onChange={(event) => patch({ calculatedColumn: { ...options.calculatedColumn, name: event.target.value } })} /><select className={controlClass} aria-label="Calculated left column" value={options.calculatedColumn.left ?? ''} disabled={automatic || !options.calculatedColumn.enabled} onChange={(event) => patch({ calculatedColumn: { ...options.calculatedColumn, left: event.target.value || null } })}>{dataset.columns.map((column) => <option key={column} value={column}>{column}</option>)}</select><select className={controlClass} aria-label="Calculated arithmetic operator" value={options.calculatedColumn.operator} disabled={automatic || !options.calculatedColumn.enabled} onChange={(event) => patch({ calculatedColumn: { ...options.calculatedColumn, operator: event.target.value as '+' | '-' | '*' | '/' } })}><option value="+">Add (+)</option><option value="-">Subtract (−)</option><option value="*">Multiply (×)</option><option value="/">Divide (÷)</option></select><label className="flex items-center gap-2 text-[10px]"><input type="checkbox" checked={options.calculatedColumn.rightIsColumn} disabled={automatic || !options.calculatedColumn.enabled} onChange={(event) => patch({ calculatedColumn: { ...options.calculatedColumn, rightIsColumn: event.target.checked, right: event.target.checked ? (dataset.columns[1] ?? dataset.columns[0] ?? '') : '' } })} className="size-3 accent-cyan-300" />Use another column</label>{options.calculatedColumn.rightIsColumn ? <select className={controlClass} aria-label="Calculated right column" value={options.calculatedColumn.right} disabled={automatic || !options.calculatedColumn.enabled} onChange={(event) => patch({ calculatedColumn: { ...options.calculatedColumn, right: event.target.value } })}>{dataset.columns.map((column) => <option key={column} value={column}>{column}</option>)}</select> : <input type="number" className={controlClass} aria-label="Calculated constant" placeholder="Numeric constant" value={options.calculatedColumn.right} disabled={automatic || !options.calculatedColumn.enabled} onChange={(event) => patch({ calculatedColumn: { ...options.calculatedColumn, right: event.target.value } })} />}</div></div>
              <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Sort rows by<select aria-label="Sort rows by column" className={controlClass} value={options.sort.column ?? ''} disabled={automatic} onChange={(event) => patch({ sort: { ...options.sort, column: event.target.value || null } })}><option value="">Keep current order</option>{dataset.columns.map((column) => <option key={column} value={column}>{column}</option>)}</select></label>
              <label className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">Sort direction<select aria-label="Sort direction" className={controlClass} value={options.sort.direction} disabled={automatic || !options.sort.column} onChange={(event) => patch({ sort: { ...options.sort, direction: event.target.value as 'asc' | 'desc' } })}><option value="asc">Ascending</option><option value="desc">Descending</option></select></label>
              <div className="sm:col-span-2"><p className="mb-2 text-[10px] text-muted-foreground">Column order (arrows move each column in the exported dataset)</p><div className="flex flex-wrap gap-2">{options.columnOrder.map((column) => <div key={column} className="flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-[10px]"><span>{column}</span><button aria-label={`Move ${column} up`} disabled={automatic || options.columnOrder.indexOf(column) === 0} onClick={() => moveColumn(column, -1)} className="text-muted-foreground disabled:opacity-30"><ArrowUp className="size-3" /></button><button aria-label={`Move ${column} down`} disabled={automatic || options.columnOrder.indexOf(column) === options.columnOrder.length - 1} onClick={() => moveColumn(column, 1)} className="text-muted-foreground disabled:opacity-30"><ArrowDown className="size-3" /></button></div>)}</div></div>
            </div>
          </details>}
        </div>

        <aside className="h-fit rounded-xl border border-border bg-background/70 p-4">
          <div className="flex items-center gap-2"><WandSparkles className="size-4 text-lime" /><p className="text-xs font-semibold">Plan review</p></div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{options.mode === 'hybrid' ? 'Review and adjust each recommendation. Nothing changes until you preview and approve it.' : options.mode === 'automatic' ? 'Recommended settings are locked in automatic mode. Preview expected changes before applying.' : 'Configure text, type, row, and column operations independently. Preview every change before applying.'}</p>
          <div className="my-4 border-t border-border" />
          <p className="text-xs text-muted-foreground">Source data remains unchanged. A new working version is created only after approval.</p>
          <button type="button" className="button-primary mt-4 w-full" onClick={onPreview}><WandSparkles className="size-4" />Preview cleaning plan</button>
          <button type="button" className="button-ghost mt-2 w-full justify-center" onClick={resetAll}><RotateCcw className="size-3.5" />Reset all settings</button>
        </aside>
      </div>
    </section>
  )
}
