import Papa from 'papaparse'
import * as XLSX from 'xlsx'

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
export type CleaningOptions = { fillMissing: boolean; removeDuplicates: boolean; outlierMode: 'none' | 'cap' | 'remove' }
export type CleaningResult = { rows: DatasetRow[]; missingResolved: number; duplicatesRemoved: number; outliersTreated: number }

const isMissing = (value: CellValue | undefined) => value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
const numberValue = (value: CellValue) => typeof value === 'number' && Number.isFinite(value) ? value : typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null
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
    const text = await file.text()
    const parsed = Papa.parse<Record<string, unknown>>(text, { header: true, skipEmptyLines: 'greedy', dynamicTyping: false })
    const fatal = parsed.errors.find((error) => error.type === 'Delimiter' || error.code === 'TooManyFields' || error.code === 'TooFewFields')
    if (fatal && parsed.data.length === 0) throw new Error(`Could not parse CSV: ${fatal.message}`)
    sourceRows = parsed.data.filter((row) => Object.values(row).some((value) => !isMissing(value as CellValue)))
  } else {
    const buffer = await file.arrayBuffer()
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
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
  const seen = new Set<string>()
  let duplicates = 0
  rows.forEach((row) => {
    const key = JSON.stringify(columns.map((column) => row[column] instanceof Date ? row[column].toISOString() : row[column] ?? null))
    if (seen.has(key)) duplicates += 1
    else seen.add(key)
  })
  return duplicates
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
    const allDates = present.length > 0 && present.every((value) => value instanceof Date)
    let type: ColumnAnalysis['type'] = present.length === 0 ? 'empty' : allNumbers ? 'number' : allBooleans ? 'boolean' : allDates ? 'date' : numbers.length > 0 ? 'mixed' : 'text'
    const analysis: ColumnAnalysis = { name, type, missing: values.filter(isMissing).length, distinct: new Set(present.map((value) => value instanceof Date ? value.toISOString() : String(value))).size }
    if (type === 'number') {
      const q1 = quantile(numbers, 0.25)
      const q3 = quantile(numbers, 0.75)
      const iqr = q3 - q1
      const lowerFence = q1 - 1.5 * iqr
      const upperFence = q3 + 1.5 * iqr
      const outlierCount = numbers.filter((value) => value < lowerFence || value > upperFence).length
      analysis.mean = round(numbers.reduce((sum, value) => sum + value, 0) / numbers.length)
      analysis.median = round(median(numbers) ?? 0)
      analysis.min = Math.min(...numbers)
      analysis.max = Math.max(...numbers)
      analysis.outliers = outlierCount
      analysis.lowerFence = lowerFence
      analysis.upperFence = upperFence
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

export function cleanDataset(dataset: Pick<Dataset, 'columns' | 'rows'>, options: CleaningOptions): CleaningResult {
  const columns = dataset.columns
  const initialRows = dataset.rows.map((row) => ({ ...row }))
  let rows = initialRows
  let missingResolved = 0
  let outliersTreated = 0

  if (options.fillMissing) {
    const metrics = analyzeDataset(dataset)
    for (const column of columns) {
      const analysis = metrics.columnAnalysis.find((item) => item.name === column)
      const present = rows.map((row) => row[column]).filter((value) => !isMissing(value))
      let replacement: CellValue | undefined
      if (analysis?.type === 'number') {
        const values = present.map((value) => numberValue(value)).filter((value): value is number => value !== null)
        replacement = median(values) ?? undefined
      } else if (analysis?.type === 'text' || analysis?.type === 'boolean' || analysis?.type === 'date') {
        const counts = new Map<string, { value: CellValue; count: number }>()
        present.forEach((value) => {
          const key = value instanceof Date ? value.toISOString() : String(value)
          const entry = counts.get(key)
          counts.set(key, { value, count: (entry?.count ?? 0) + 1 })
        })
        replacement = [...counts.values()].sort((a, b) => b.count - a.count)[0]?.value
      }
      if (replacement !== undefined) rows = rows.map((row) => {
        if (!isMissing(row[column])) return row
        missingResolved += 1
        return { ...row, [column]: replacement! }
      })
    }
  }

  const metrics = analyzeDataset(dataset)
  const outlierColumns = metrics.columnAnalysis.filter((item) => item.type === 'number' && (item.outliers ?? 0) > 0)
  if (options.outlierMode === 'cap') {
    rows = rows.map((row) => {
      const updated = { ...row }
      outlierColumns.forEach((column) => {
        const value = numberValue(updated[column.name])
        if (value === null) return
        const capped = Math.min(column.upperFence ?? value, Math.max(column.lowerFence ?? value, value))
        if (capped !== value) { updated[column.name] = capped; outliersTreated += 1 }
      })
      return updated
    })
  } else if (options.outlierMode === 'remove') {
    const before = rows.length
    rows = rows.filter((row) => !outlierColumns.some((column) => {
      const value = numberValue(row[column.name])
      return value !== null && (value < (column.lowerFence ?? -Infinity) || value > (column.upperFence ?? Infinity))
    }))
    outliersTreated = before - rows.length
  }

  let duplicatesRemoved = 0
  if (options.removeDuplicates) {
    const seen = new Set<string>()
    rows = rows.filter((row) => {
      const key = JSON.stringify(columns.map((column) => row[column] instanceof Date ? (row[column] as Date).toISOString() : row[column] ?? null))
      if (seen.has(key)) { duplicatesRemoved += 1; return false }
      seen.add(key)
      return true
    })
  }
  return { rows, missingResolved, duplicatesRemoved, outliersTreated }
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
