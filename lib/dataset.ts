import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { applyDataTransformations } from './transformations'

export type CellValue = string | number | boolean | Date | null
export type DatasetRow = Record<string, CellValue>
export type Dataset = { columns: string[]; rows: DatasetRow[]; fileName: string; fileSize: number }
export type ColumnAnalysis = {
  name: string
  type: 'number' | 'boolean' | 'date' | 'text' | 'empty' | 'mixed'
  missing: number
  distinct: number
  mean?: number
  median?: number
  min?: number
  max?: number
  outliers?: number
  lowerFence?: number
  upperFence?: number
}
export type DatasetMetrics = {
  rows: number
  columns: number
  cells: number
  missing: number
  missingPercent: number
  duplicates: number
  outliers: number
  score: number
  columnAnalysis: ColumnAnalysis[]
}
export type CleaningMode = 'automatic' | 'manual' | 'hybrid'
export type MissingStrategy = 'median' | 'mean' | 'mode' | 'custom' | 'forward' | 'backward' | 'interpolate' | 'drop-rows' | 'leave'
export type OutlierMethod = 'iqr' | 'zscore'
export type OutlierAction = 'cap' | 'remove' | 'median' | 'leave'
export type TransformType = 'keep' | 'text' | 'number' | 'boolean' | 'date'
export type NumericTransform = { enabled: boolean; method: 'min-max' | 'z-score' | 'round'; decimals: number }
export type CalculatedColumn = { enabled: boolean; name: string; left: string | null; operator: '+' | '-' | '*' | '/'; right: string; rightIsColumn: boolean }
export type ValidationConfig = { email: boolean; phone: boolean; date: boolean; nonNegative: boolean; minimum: string; maximum: string; consistentType: boolean; action: 'flag' | 'replace' | 'remove-row'; replacement: string }
export type TextCase = 'none' | 'upper' | 'lower' | 'title'
export type DataFilterOperator = 'contains' | 'equals' | 'not-equals' | 'greater-than' | 'less-than' | 'is-empty' | 'not-empty'
export type ColumnCleaningConfig = {
  enabled: boolean
  missing: MissingStrategy
  customValue: string
  outlierEnabled: boolean
  outlierMethod: OutlierMethod
  iqrMultiplier: number
  zscoreThreshold: number
  outlierAction: OutlierAction
  text: { trim: boolean; collapseSpaces: boolean; case: TextCase; removeSpecialCharacters: boolean; findText: string; replaceText: string; removeEmptyStrings: boolean }
  convertTo: TransformType
  numericTransform: NumericTransform
  validation: ValidationConfig
  renameTo: string
  remove: boolean
  splitDelimiter: string
}
export type CleaningOptions = {
  mode: CleaningMode
  columns: Record<string, ColumnCleaningConfig>
  duplicates: { enabled: boolean; columns: string[]; keep: 'first' | 'last' }
  merge: { columns: string[]; delimiter: string; name: string; removeSources: boolean }
  removeEmptyRows: boolean
  removeEmptyColumns: boolean
  missingColumnThreshold: number | null
  filter: { enabled: boolean; column: string | null; operator: DataFilterOperator; value: string; conditions: Array<{ column: string | null; operator: DataFilterOperator; value: string }>; combine: 'and' | 'or' }
  sort: { column: string | null; direction: 'asc' | 'desc' }
  columnOrder: string[]
  calculatedColumn: CalculatedColumn
}
export type CleaningResult = {
  columns: string[]
  rows: DatasetRow[]
  missingResolved: number
  duplicatesRemoved: number
  outliersTreated: number
  modifiedCells: number
  rowsRemoved: number
  rowsFiltered: number
  columnsRemoved: number
  columnsAdded: number
  invalidValues: number
  affectedColumns: string[]
}

const isMissing = (value: CellValue | undefined) => value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
const numberValue = (value: CellValue | undefined) => typeof value === 'number' && Number.isFinite(value) ? value : typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null
const isValidIsoDate = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  date.setUTCHours(0, 0, 0, 0)
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}
const round = (value: number) => Math.round(value * 100) / 100

function normalizeRows(rows: Record<string, unknown>[]): { columns: string[]; rows: DatasetRow[] } {
  const columns = Object.keys(rows[0] ?? {}).map((column, index) => column.trim() || `Column ${index + 1}`)
  const uniqueColumns = columns.map((column, index) => {
    let name = column
    let suffix = 2
    while (columns.slice(0, index).includes(name)) name = `${column} (${suffix++})`
    return name
  })
  const normalized: DatasetRow[] = rows.map((source) => {
    const values = Object.keys(rows[0] ?? {}).map((key, index) => {
      const raw = source[key]
      const value = raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '') ? null : raw
      const cell: CellValue = value === null ? null : value instanceof Date ? value : typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string' ? value : String(value)
      return [uniqueColumns[index], cell]
    })
    return Object.fromEntries(values) as DatasetRow
  })
  return { columns: uniqueColumns, rows: normalized }
}

export async function parseDataset(file: File): Promise<Dataset> {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (!['csv', 'xlsx', 'xls'].includes(extension ?? '')) throw new Error('Choose a CSV, XLSX, or XLS file.')
  if (file.size === 0) throw new Error('This file is empty. Choose a dataset with a header row and data.')
  let sourceRows: Record<string, unknown>[]
  if (extension === 'csv') {
    const parsed = Papa.parse<Record<string, unknown>>(await file.text(), { header: true, skipEmptyLines: 'greedy', dynamicTyping: false })
    const fatal = parsed.errors.find((error) => error.type === 'Delimiter' || error.code === 'TooManyFields' || error.code === 'TooFewFields')
    if (fatal && parsed.data.length === 0) throw new Error(`Could not parse CSV: ${fatal.message}`)
    sourceRows = parsed.data.filter((row) => Object.values(row).some((value) => !isMissing(value as CellValue)))
  } else {
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
    const firstSheet = workbook.SheetNames[0]
    if (!firstSheet) throw new Error('The workbook has no worksheets.')
    sourceRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheet], { defval: null, raw: true, blankrows: false })
  }
  if (sourceRows.length === 0) throw new Error('No data rows were found. Make sure the first row contains column headers.')
  const normalized = normalizeRows(sourceRows)
  if (normalized.columns.length === 0) throw new Error('No columns were found in this dataset.')
  return { ...normalized, fileName: file.name, fileSize: file.size }
}

function median(numbers: number[]) {
  if (!numbers.length) return null
  const sorted = [...numbers].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}
function quantile(numbers: number[], fraction: number) {
  if (!numbers.length) return 0
  const sorted = [...numbers].sort((a, b) => a - b)
  const position = (sorted.length - 1) * fraction
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
}
function duplicateCount(rows: DatasetRow[], columns: string[]) {
  if (!columns.length) return 0
  const seen = new Set<string>()
  let duplicates = 0
  rows.forEach((row) => {
    const key = JSON.stringify(columns.map((column) => row[column] instanceof Date ? row[column].toISOString() : row[column] ?? null))
    if (seen.has(key)) duplicates += 1
    else seen.add(key)
  })
  return duplicates
}
function statistics(numbers: number[]) {
  const mean = numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : null
  const deviation = mean === null ? 0 : Math.sqrt(numbers.reduce((sum, value) => sum + (value - mean) ** 2, 0) / numbers.length)
  return { mean, deviation }
}
function outlierBounds(numbers: number[], method: OutlierMethod, multiplier: number, threshold: number) {
  if (!numbers.length) return { lower: -Infinity, upper: Infinity }
  if (method === 'zscore') {
    const { mean, deviation } = statistics(numbers)
    if (mean === null || deviation === 0) return { lower: -Infinity, upper: Infinity }
    return { lower: mean - threshold * deviation, upper: mean + threshold * deviation }
  }
  const q1 = quantile(numbers, 0.25)
  const q3 = quantile(numbers, 0.75)
  const range = (q3 - q1) * multiplier
  return { lower: q1 - range, upper: q3 + range }
}
function mode(values: CellValue[]) {
  const counts = new Map<string, { value: CellValue; count: number }>()
  values.filter((value) => !isMissing(value)).forEach((value) => {
    const key = value instanceof Date ? value.toISOString() : String(value)
    const current = counts.get(key)
    counts.set(key, { value, count: (current?.count ?? 0) + 1 })
  })
  return [...counts.values()].sort((a, b) => b.count - a.count)[0]?.value
}
function getMissingReplacement(rows: DatasetRow[], column: string, config: ColumnCleaningConfig): CellValue | undefined {
  const values = rows.map((row) => row[column])
  const present = values.filter((value) => !isMissing(value))
  const numbers = present.map(numberValue).filter((value): value is number => value !== null)
  if (config.missing === 'mean') return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : undefined
  if (config.missing === 'median') return numbers.length ? median(numbers) ?? undefined : undefined
  if (config.missing === 'mode') return mode(present)
  if (config.missing === 'custom') {
    if (config.customValue.trim() === '') return undefined
    if (numbers.length === present.length && present.length) {
      const numeric = Number(config.customValue)
      return Number.isFinite(numeric) ? numeric : undefined
    }
    return config.customValue
  }
  return undefined
}

export function analyzeDataset(dataset: Pick<Dataset, 'columns' | 'rows'>): DatasetMetrics {
  const { columns, rows } = dataset
  const cells = rows.length * columns.length
  const missing = rows.reduce((total, row) => total + columns.filter((column) => isMissing(row[column])).length, 0)
  const columnAnalysis: ColumnAnalysis[] = columns.map((name) => {
    const values = rows.map((row) => row[name])
    const present = values.filter((value) => !isMissing(value))
    const numbers = present.map((value) => numberValue(value)).filter((value): value is number => value !== null)
    const allNumbers = present.length > 0 && numbers.length === present.length
    const allBooleans = present.length > 0 && present.every((value) => typeof value === 'boolean' || value === 'true' || value === 'false')
    const allDates = present.length > 0 && present.every((value) => value instanceof Date || (typeof value === 'string' && isValidIsoDate(value)))
    const type: ColumnAnalysis['type'] = present.length === 0 ? 'empty' : allNumbers ? 'number' : allBooleans ? 'boolean' : allDates ? 'date' : numbers.length > 0 ? 'mixed' : 'text'
    const analysis: ColumnAnalysis = { name, type, missing: values.filter(isMissing).length, distinct: new Set(present.map((value) => value instanceof Date ? value.toISOString() : String(value))).size }
    if (type === 'number') {
      const q1 = quantile(numbers, 0.25)
      const q3 = quantile(numbers, 0.75)
      const iqr = q3 - q1
      const bounds = outlierBounds(numbers, 'iqr', 1.5, 3)
      analysis.mean = round(numbers.reduce((sum, value) => sum + value, 0) / numbers.length)
      analysis.median = round(median(numbers) ?? 0)
      analysis.min = Math.min(...numbers)
      analysis.max = Math.max(...numbers)
      analysis.outliers = numbers.filter((value) => value < bounds.lower || value > bounds.upper).length
      analysis.lowerFence = bounds.lower
      analysis.upperFence = bounds.upper
    }
    return analysis
  })
  const duplicates = duplicateCount(rows, columns)
  const outliers = columnAnalysis.reduce((sum, column) => sum + (column.outliers ?? 0), 0)
  const missingPercent = cells ? (missing / cells) * 100 : 0
  const issueRate = cells ? (missing + duplicates * columns.length + outliers) / cells : 0
  const score = rows.length ? Math.max(0, Math.min(100, Math.round(100 - issueRate * 100))) : 0
  return { rows: rows.length, columns: columns.length, cells, missing, missingPercent: round(missingPercent), duplicates, outliers, score, columnAnalysis }
}

export function createCleaningOptions(dataset: Pick<Dataset, 'columns' | 'rows'>, modeName: CleaningMode = 'hybrid'): CleaningOptions {
  const metrics = analyzeDataset(dataset)
  const columns: Record<string, ColumnCleaningConfig> = {}
  metrics.columnAnalysis.forEach((analysis) => {
    const stringValues = dataset.rows.map((row) => row[analysis.name]).filter((value): value is string => typeof value === 'string')
    columns[analysis.name] = {
      enabled: true,
      missing: analysis.type === 'number' ? 'median' : 'mode',
      customValue: '',
      outlierEnabled: analysis.type === 'number' && (analysis.outliers ?? 0) > 0,
      outlierMethod: 'iqr',
      iqrMultiplier: 1.5,
      zscoreThreshold: 3,
      outlierAction: 'cap',
      text: { trim: stringValues.some((value) => value !== value.trim()), collapseSpaces: stringValues.some((value) => /\s{2,}/.test(value)), case: 'none', removeSpecialCharacters: false, findText: '', replaceText: '', removeEmptyStrings: false },
      convertTo: analysis.type === 'date' && stringValues.length > 0 ? 'date' : 'keep',
      numericTransform: { enabled: false, method: 'min-max', decimals: 2 },
      validation: { email: false, phone: false, date: false, nonNegative: false, minimum: '', maximum: '', consistentType: false, action: 'flag', replacement: '' },
      renameTo: '',
      remove: false,
      splitDelimiter: '',
    }
  })
  return {
    mode: modeName,
    columns,
    duplicates: { enabled: metrics.duplicates > 0, columns: [...dataset.columns], keep: 'first' },
    merge: { columns: [], delimiter: ' ', name: 'Merged column', removeSources: false },
    removeEmptyRows: false,
    removeEmptyColumns: false,
    missingColumnThreshold: null,
    filter: { enabled: false, column: dataset.columns[0] ?? null, operator: 'contains', value: '', conditions: [], combine: 'and' },
    sort: { column: null, direction: 'asc' },
    columnOrder: [...dataset.columns],
    calculatedColumn: { enabled: false, name: 'Calculated column', left: dataset.columns[0] ?? null, operator: '+', right: '', rightIsColumn: false },
  }
}

export type ValidationIssue = { rowIndex: number; column: string; rule: string; value: CellValue }

export function validateDataset(dataset: Pick<Dataset, 'columns' | 'rows'>, options: CleaningOptions): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  dataset.columns.forEach((column) => {
    const config = options.columns[column]?.validation
    if (!config) return
    const presentValues = dataset.rows.map((row) => row[column]).filter((value) => !isMissing(value))
    const numericCount = presentValues.filter((value) => numberValue(value) !== null).length
    const expectsNumeric = presentValues.length > 0 && numericCount > presentValues.length / 2
    dataset.rows.forEach((row, rowIndex) => {
      const value = row[column]
      if (isMissing(value)) return
      const text = value instanceof Date ? value.toISOString() : String(value).trim()
      const add = (rule: string) => issues.push({ rowIndex: rowIndex + 1, column, rule, value })
      if (config.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) add('Invalid email')
      if (config.phone && !/^\+?[\d().\s-]{7,20}$/.test(text)) add('Invalid phone')
      if (config.date && !(value instanceof Date && !Number.isNaN(value.getTime())) && !(/^\d{4}-\d{2}-\d{2}$/.test(text) && isValidIsoDate(text))) add('Invalid date')
      const numeric = numberValue(value)
      if (config.nonNegative && numeric !== null && numeric < 0) add('Negative number')
      if (config.minimum !== '' && numeric !== null && numeric < Number(config.minimum)) add(`Below minimum ${config.minimum}`)
      if (config.maximum !== '' && numeric !== null && numeric > Number(config.maximum)) add(`Above maximum ${config.maximum}`)
      if (config.consistentType && expectsNumeric && numeric === null) add('Inconsistent numeric type')
    })
  })
  return issues
}

export function cleanDataset(dataset: Pick<Dataset, 'columns' | 'rows'>, options: CleaningOptions): CleaningResult {
  let rows = dataset.rows.map((row) => ({ ...row }))
  let missingResolved = 0
  let duplicatesRemoved = 0
  let outliersTreated = 0
  let modifiedCells = 0
  const activeConfig = (column: string) => options.columns[column] ?? {
    enabled: false, missing: 'leave' as MissingStrategy, customValue: '', outlierEnabled: false,
    outlierMethod: 'iqr' as OutlierMethod, iqrMultiplier: 1.5, zscoreThreshold: 3,
    outlierAction: 'leave' as OutlierAction,
    text: { trim: false, collapseSpaces: false, case: 'none', removeSpecialCharacters: false, findText: '', replaceText: '', removeEmptyStrings: false },
    convertTo: 'keep', numericTransform: { enabled: false, method: 'min-max', decimals: 2 },
    validation: { email: false, phone: false, date: false, nonNegative: false, minimum: '', maximum: '', consistentType: false, action: 'flag', replacement: '' },
    renameTo: '', remove: false, splitDelimiter: '',
  }
  const toDrop = new Set<number>()
  const affectedColumns = new Set<string>()
  let rowsRemoved = 0

  dataset.columns.forEach((column) => {
    const config = activeConfig(column)
    if (!config.enabled || config.missing === 'leave') return
    if (config.missing === 'drop-rows') {
      rows.forEach((row, index) => { if (isMissing(row[column])) toDrop.add(index) })
      return
    }
    const initialRows = rows.map((row) => ({ ...row }))
    const replacement = getMissingReplacement(initialRows, column, config)
    rows = rows.map((row, index) => {
      if (!isMissing(row[column])) return row
      let value = replacement
      if (config.missing === 'forward') {
        for (let prior = index - 1; prior >= 0; prior -= 1) if (!isMissing(initialRows[prior][column])) { value = initialRows[prior][column]; break }
      } else if (config.missing === 'backward') {
        for (let next = index + 1; next < initialRows.length; next += 1) if (!isMissing(initialRows[next][column])) { value = initialRows[next][column]; break }
      } else if (config.missing === 'interpolate') {
        const before = initialRows.slice(0, index).map((item, rowIndex) => ({ rowIndex, value: numberValue(item[column]) })).filter((item): item is { rowIndex: number; value: number } => item.value !== null).pop()
        const after = initialRows.slice(index + 1).map((item, rowIndex) => ({ rowIndex: index + 1 + rowIndex, value: numberValue(item[column]) })).find((item): item is { rowIndex: number; value: number } => item.value !== null)
        if (before && after) value = before.value + ((after.value - before.value) * (index - before.rowIndex)) / (after.rowIndex - before.rowIndex)
      }
      if (value === undefined || isMissing(value)) return row
      missingResolved += 1
      modifiedCells += 1
      affectedColumns.add(column)
      return { ...row, [column]: value }
    })
  })
  if (toDrop.size) {
    rowsRemoved += toDrop.size
    rows = rows.filter((_, index) => !toDrop.has(index))
    dataset.columns.forEach((column) => { if (activeConfig(column).missing === 'drop-rows') affectedColumns.add(column) })
  }

  const outlierRows = new Set<number>()
  dataset.columns.forEach((column) => {
    const config = activeConfig(column)
    if (!config.enabled || !config.outlierEnabled || config.outlierAction === 'leave') return
    const numeric = rows.map((row) => numberValue(row[column])).filter((value): value is number => value !== null)
    const bounds = outlierBounds(numeric, config.outlierMethod, Math.max(0, config.iqrMultiplier), Math.max(0, config.zscoreThreshold))
    const replacement = median(numeric)
    rows.forEach((row, index) => {
      const value = numberValue(row[column])
      if (value === null || (value >= bounds.lower && value <= bounds.upper)) return
      if (config.outlierAction === 'remove') outlierRows.add(index)
      else if (config.outlierAction === 'median' && replacement !== null) {
        rows[index] = { ...row, [column]: replacement }
        outliersTreated += 1
        modifiedCells += 1
        affectedColumns.add(column)
      } else if (config.outlierAction === 'cap') {
        const capped = Math.min(bounds.upper, Math.max(bounds.lower, value))
        rows[index] = { ...row, [column]: capped }
        outliersTreated += 1
        modifiedCells += 1
        affectedColumns.add(column)
      }
    })
  })
  if (outlierRows.size) {
    outliersTreated += outlierRows.size
    rowsRemoved += outlierRows.size
    rows = rows.filter((_, index) => !outlierRows.has(index))
    dataset.columns.forEach((column) => { if (activeConfig(column).outlierAction === 'remove') affectedColumns.add(column) })
  }

  const duplicateColumns = options.duplicates.columns.filter((column) => dataset.columns.includes(column))
  if (options.duplicates.enabled && duplicateColumns.length) {
    const seen = new Set<string>()
    if (options.duplicates.keep === 'first') {
      rows = rows.filter((row) => {
        const key = JSON.stringify(duplicateColumns.map((column) => row[column] instanceof Date ? (row[column] as Date).toISOString() : row[column] ?? null))
        if (seen.has(key)) { duplicatesRemoved += 1; return false }
        seen.add(key)
        return true
      })
    } else {
      const kept = new Set<string>()
      rows = rows.reverse().filter((row) => {
        const key = JSON.stringify(duplicateColumns.map((column) => row[column] instanceof Date ? (row[column] as Date).toISOString() : row[column] ?? null))
        if (kept.has(key)) { duplicatesRemoved += 1; return false }
        kept.add(key)
        return true
      }).reverse()
    }
  }
  const validationIssues = validateDataset({ columns: dataset.columns, rows }, options)
  const invalidRowIndexes = new Set<number>()
  const replacedCells = new Set<string>()
  validationIssues.forEach((issue) => {
    const config = activeConfig(issue.column).validation
    if (config.action === 'remove-row') invalidRowIndexes.add(issue.rowIndex - 1)
    const cellKey = `${issue.rowIndex - 1}:${issue.column}`
    if (config.action === 'replace' && config.replacement !== '' && !replacedCells.has(cellKey)) {
      replacedCells.add(cellKey)
      const rowIndex = issue.rowIndex - 1
      const currentValue = rows[rowIndex]?.[issue.column]
      if (currentValue !== undefined) {
        const replacement: CellValue = typeof currentValue === 'number' && Number.isFinite(Number(config.replacement)) ? Number(config.replacement) : config.replacement
        rows[rowIndex] = { ...rows[rowIndex], [issue.column]: replacement }
        modifiedCells += 1
        affectedColumns.add(issue.column)
      }
    }
  })
  if (invalidRowIndexes.size) {
    rowsRemoved += invalidRowIndexes.size
    rows = rows.filter((_row, index) => !invalidRowIndexes.has(index))
    validationIssues.forEach((issue) => { if (activeConfig(issue.column).validation.action === 'remove-row') affectedColumns.add(issue.column) })
  }
  const transformed = applyDataTransformations({ columns: dataset.columns, rows }, options)
  if (duplicatesRemoved) options.duplicates.columns.forEach((column) => affectedColumns.add(column))
  return {
    ...transformed,
    missingResolved,
    duplicatesRemoved,
    outliersTreated,
    modifiedCells: modifiedCells + transformed.modifiedCells,
    invalidValues: transformed.invalidValues + validationIssues.length,
    rowsRemoved: Math.max(rowsRemoved + transformed.rowsRemoved, dataset.rows.length - transformed.rows.length),
    affectedColumns: [...new Set([...affectedColumns, ...transformed.affectedColumns])],
  }
}

export function exportCsv(dataset: Pick<Dataset, 'columns' | 'rows'>) {
  return Papa.unparse({ fields: dataset.columns, data: dataset.rows.map((row) => dataset.columns.map((column) => row[column] instanceof Date ? (row[column] as Date).toISOString() : row[column] ?? '')) })
}
export function exportExcel(dataset: Pick<Dataset, 'columns' | 'rows'>) {
  const worksheet = XLSX.utils.json_to_sheet(dataset.rows.map((row) => Object.fromEntries(dataset.columns.map((column) => [column, row[column] instanceof Date ? (row[column] as Date).toISOString() : row[column]]))), { header: dataset.columns })
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Cleaned data')
  return XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}
