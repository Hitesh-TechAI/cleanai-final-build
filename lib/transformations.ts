import type { CellValue, CleaningOptions, DatasetRow, DataFilterOperator, TransformType } from './dataset'

const isMissing = (value: CellValue | undefined) => value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
const asText = (value: CellValue) => value instanceof Date ? value.toISOString() : String(value)
const asNumber = (value: CellValue) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value !== 'string' || value.trim() === '') return null
  const parsed = Number(value.trim())
  return Number.isFinite(parsed) ? parsed : null
}
const uniqueName = (base: string, columns: string[]) => {
  const normalized = base.trim() || 'Column'
  let candidate = normalized
  let suffix = 2
  while (columns.includes(candidate)) candidate = `${normalized} (${suffix++})`
  return candidate
}
const sameValue = (left: CellValue, right: CellValue) => left instanceof Date && right instanceof Date ? left.getTime() === right.getTime() : left === right

function parseDateValue(value: CellValue): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : new Date(value.getTime())
  if (typeof value !== 'string') return null
  const raw = value.trim()
  if (!raw || /^\d{1,4}$/.test(raw) || /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(raw)) return null
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:$|[Tt ])/.exec(raw)
  if (isoMatch) {
    const year = Number(isoMatch[1])
    const month = Number(isoMatch[2])
    const day = Number(isoMatch[3])
    const calendarDate = new Date(0)
    calendarDate.setUTCFullYear(year, month - 1, day)
    calendarDate.setUTCHours(0, 0, 0, 0)
    if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day) return null
    if (raw.length === 10) return calendarDate
  }
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function convertValue(value: CellValue, type: TransformType): { value: CellValue; invalid: boolean } {
  if (isMissing(value) || type === 'keep') return { value, invalid: false }
  if (type === 'text') return { value: asText(value), invalid: false }
  if (type === 'number') {
    const parsed = asNumber(value)
    return parsed === null ? { value: null, invalid: true } : { value: parsed, invalid: false }
  }
  if (type === 'boolean') {
    if (typeof value === 'boolean') return { value, invalid: false }
    const normalized = asText(value).trim().toLowerCase()
    if (['true', 'yes', '1'].includes(normalized)) return { value: true, invalid: false }
    if (['false', 'no', '0'].includes(normalized)) return { value: false, invalid: false }
    return { value: null, invalid: true }
  }
  if (type === 'date') {
    const parsed = parseDateValue(value)
    return parsed === null ? { value: null, invalid: true } : { value: parsed, invalid: false }
  }
  return { value, invalid: false }
}

function matchesFilter(value: CellValue | undefined, operator: DataFilterOperator, expected: string) {
  if (operator === 'is-empty') return isMissing(value)
  if (operator === 'not-empty') return !isMissing(value)
  if (isMissing(value)) return false
  const actual = asText(value!)
  if (operator === 'contains') return actual.toLocaleLowerCase().includes(expected.toLocaleLowerCase())
  if (operator === 'equals') return actual.toLocaleLowerCase() === expected.toLocaleLowerCase()
  if (operator === 'not-equals') return actual.toLocaleLowerCase() !== expected.toLocaleLowerCase()
  const leftNumber = asNumber(value!)
  const rightNumber = Number(expected)
  if (leftNumber !== null && expected.trim() !== '' && Number.isFinite(rightNumber)) return operator === 'greater-than' ? leftNumber > rightNumber : leftNumber < rightNumber
  const leftDate = value instanceof Date ? value.getTime() : Date.parse(actual)
  const rightDate = Date.parse(expected)
  if (Number.isFinite(leftDate) && Number.isFinite(rightDate)) return operator === 'greater-than' ? leftDate > rightDate : leftDate < rightDate
  return false
}

export function applyDataTransformations(dataset: { columns: string[]; rows: DatasetRow[] }, options: CleaningOptions) {
  let columns = [...dataset.columns]
  let rows = dataset.rows.map((row) => ({ ...row }))
  let modifiedCells = 0
  let invalidValues = 0
  let rowsRemoved = 0
  let rowsFiltered = 0
  let columnsRemoved = 0
  let columnsAdded = 0
  const affectedColumns = new Set<string>()
  const originalNames = [...columns]

  for (const column of originalNames) {
    const config = options.columns[column]
    if (!config?.enabled || !columns.includes(column)) continue
    const text = config.text
    const hasTextWork = text.trim || text.collapseSpaces || text.case !== 'none' || text.removeSpecialCharacters || text.findText !== '' || text.removeEmptyStrings
    if (hasTextWork) {
      rows = rows.map((row) => {
        const value = row[column]
        if (typeof value !== 'string') return row
        let next = value
        if (text.trim) next = next.trim()
        if (text.collapseSpaces) next = next.replace(/\s+/g, ' ')
        if (text.removeSpecialCharacters) next = next.replace(/[^\p{L}\p{N}\s._-]/gu, '')
        if (text.findText) next = next.split(text.findText).join(text.replaceText)
        if (text.case === 'upper') next = next.toLocaleUpperCase()
        if (text.case === 'lower') next = next.toLocaleLowerCase()
        if (text.case === 'title') next = next.toLocaleLowerCase().replace(/(^|\s)\p{L}/gu, (letter) => letter.toLocaleUpperCase())
        const result: CellValue = text.removeEmptyStrings && next.trim() === '' ? null : next
        if (!sameValue(value, result)) {
          modifiedCells += 1
          affectedColumns.add(column)
          return { ...row, [column]: result }
        }
        return row
      })
    }

    if (config.convertTo !== 'keep') {
      rows = rows.map((row) => {
        const converted = convertValue(row[column], config.convertTo)
        if (converted.invalid) invalidValues += 1
        if (!sameValue(row[column], converted.value)) {
          modifiedCells += 1
          affectedColumns.add(column)
          return { ...row, [column]: converted.value }
        }
        return row
      })
    }

    if (config.numericTransform.enabled) {
      const numeric = rows.map((row) => asNumber(row[column]))
      const values = numeric.filter((value): value is number => value !== null)
      if (values.length) {
        const mean = values.reduce((sum, value) => sum + value, 0) / values.length
        const deviation = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length)
        const min = Math.min(...values)
        const max = Math.max(...values)
        rows = rows.map((row, index) => {
          const value = numeric[index]
          if (value === null) return row
          let next: number
          if (config.numericTransform.method === 'min-max') next = max === min ? 0 : (value - min) / (max - min)
          else if (config.numericTransform.method === 'z-score') next = deviation === 0 ? 0 : (value - mean) / deviation
          else next = Number(value.toFixed(Math.min(12, Math.max(0, config.numericTransform.decimals))))
          if (next !== value) { modifiedCells += 1; affectedColumns.add(column) }
          return { ...row, [column]: next }
        })
      }
    }

    if (config.splitDelimiter) {
      const splitSource = rows.map((row) => row[column])
      const parts = splitSource.map((value) => typeof value === 'string' ? value.split(config.splitDelimiter) : [])
      const maxParts = Math.max(0, ...parts.map((items) => items.length))
      if (maxParts > 1) {
        const newColumns = Array.from({ length: maxParts }, (_, index) => uniqueName(`${column}_part_${index + 1}`, [...columns, ...Array.from({ length: index }, (_unused, offset) => `${column}_part_${offset + 1}`)]))
        columns.push(...newColumns)
        rows = rows.map((row, rowIndex) => {
          const entries = Object.fromEntries(newColumns.map((name, index) => [name, parts[rowIndex][index]?.trim() || null]))
          modifiedCells += Object.values(entries).filter((value) => value !== null).length
          return { ...row, ...entries }
        })
        columnsAdded += newColumns.length
        affectedColumns.add(column)
        newColumns.forEach((name) => affectedColumns.add(name))
      }
    }
  }

  if (options.calculatedColumn.enabled && options.calculatedColumn.left && options.calculatedColumn.name.trim()) {
    const { left, operator, right, rightIsColumn } = options.calculatedColumn
    const name = uniqueName(options.calculatedColumn.name, columns)
    const constant = Number(right)
    if (columns.includes(left) && (rightIsColumn ? columns.includes(right) : Number.isFinite(constant) && right.trim() !== '')) {
      rows = rows.map((row) => {
        const a = asNumber(row[left])
        const b = rightIsColumn ? asNumber(row[right]) : constant
        if (a === null || b === null || (operator === '/' && b === 0)) return { ...row, [name]: null }
        const value = operator === '+' ? a + b : operator === '-' ? a - b : operator === '*' ? a * b : a / b
        const result = Number.isFinite(value) ? value : null
        if (result !== null) modifiedCells += 1
        return { ...row, [name]: result }
      })
      columns.push(name)
      columnsAdded += 1
      affectedColumns.add(left)
      if (rightIsColumn) affectedColumns.add(right)
      affectedColumns.add(name)
    }
  }

  if (options.merge.columns.length > 1) {
    const sourceColumns = options.merge.columns.filter((column) => columns.includes(column))
    if (sourceColumns.length > 1) {
      const mergedColumn = uniqueName(options.merge.name || 'Merged column', columns)
      rows = rows.map((row) => {
        const values = sourceColumns.map((column) => row[column]).filter((value): value is Exclude<CellValue, null> => !isMissing(value))
        const mergedValue: CellValue = values.length ? values.map(asText).join(options.merge.delimiter) : null
        if (mergedValue !== null) modifiedCells += 1
        return { ...row, [mergedColumn]: mergedValue }
      })
      columns.push(mergedColumn)
      columnsAdded += 1
      sourceColumns.forEach((column) => affectedColumns.add(column))
      affectedColumns.add(mergedColumn)
      if (options.merge.removeSources) {
        columns = columns.filter((column) => !sourceColumns.includes(column))
        rows = rows.map((row) => {
          const next = { ...row }
          sourceColumns.forEach((column) => delete next[column])
          return next
        })
        columnsRemoved += sourceColumns.length
      }
    }
  }

  const renameMap = new Map<string, string>()
  const renamedColumns: string[] = []
  for (const column of columns) {
    const config = options.columns[column]
    const requested = config?.renameTo.trim() || column
    const nextName = uniqueName(requested, renamedColumns)
    renamedColumns.push(nextName)
    if (nextName !== column) {
      renameMap.set(column, nextName)
      affectedColumns.add(column)
      affectedColumns.add(nextName)
    }
  }
  if (renameMap.size) {
    columns = columns.map((column) => renameMap.get(column) ?? column)
    rows = rows.map((row) => Object.fromEntries(Object.entries(row).map(([column, value]) => [renameMap.get(column) ?? column, value])) as DatasetRow)
  }

  const explicitRemovals = originalNames.filter((column) => options.columns[column]?.remove && columns.includes(renameMap.get(column) ?? column)).map((column) => renameMap.get(column) ?? column)
  if (explicitRemovals.length) {
    columns = columns.filter((column) => !explicitRemovals.includes(column))
    rows = rows.map((row) => {
      const next = { ...row }
      explicitRemovals.forEach((column) => delete next[column])
      return next
    })
    columnsRemoved += explicitRemovals.length
    explicitRemovals.forEach((column) => affectedColumns.add(column))
  }

  const emptyColumnRemovals = options.removeEmptyColumns ? columns.filter((column) => rows.every((row) => isMissing(row[column]))) : []
  const missingThresholdRemovals = options.missingColumnThreshold === null ? [] : columns.filter((column) => {
    const missingCount = rows.filter((row) => isMissing(row[column])).length
    const percent = rows.length ? (missingCount / rows.length) * 100 : 100
    return percent > options.missingColumnThreshold!
  })
  const automaticRemovals = [...new Set([...emptyColumnRemovals, ...missingThresholdRemovals])]
  if (automaticRemovals.length) {
    columns = columns.filter((column) => !automaticRemovals.includes(column))
    rows = rows.map((row) => {
      const next = { ...row }
      automaticRemovals.forEach((column) => delete next[column])
      return next
    })
    columnsRemoved += automaticRemovals.length
    automaticRemovals.forEach((column) => affectedColumns.add(column))
  }

  if (options.removeEmptyRows) {
    const before = rows.length
    rows = rows.filter((row) => columns.some((column) => !isMissing(row[column])))
    rowsRemoved += before - rows.length
  }

  const filterColumn = options.filter.column ? (renameMap.get(options.filter.column) ?? options.filter.column) : null
  if (options.filter.enabled) {
    const conditions = [
      ...(filterColumn ? [{ column: filterColumn, operator: options.filter.operator, value: options.filter.value }] : []),
      ...options.filter.conditions.map((condition) => ({ ...condition, column: condition.column ? renameMap.get(condition.column) ?? condition.column : null })),
    ].filter((condition) => condition.column && columns.includes(condition.column))
    if (conditions.length) {
      const before = rows.length
      rows = rows.filter((row) => options.filter.combine === 'and'
        ? conditions.every((condition) => matchesFilter(row[condition.column!], condition.operator, condition.value))
        : conditions.some((condition) => matchesFilter(row[condition.column!], condition.operator, condition.value)))
      rowsFiltered = before - rows.length
      rowsRemoved += rowsFiltered
      conditions.forEach((condition) => affectedColumns.add(condition.column!))
    }
  }

  if (options.sort.column) {
    const sortColumn = renameMap.get(options.sort.column) ?? options.sort.column
    if (columns.includes(sortColumn)) {
      const direction = options.sort.direction === 'asc' ? 1 : -1
      rows = rows.map((row, index) => ({ row, index })).sort((left, right) => {
        const a = left.row[sortColumn]
        const b = right.row[sortColumn]
        if (isMissing(a) && isMissing(b)) return left.index - right.index
        if (isMissing(a)) return 1
        if (isMissing(b)) return -1
        const aNumber = asNumber(a!)
        const bNumber = asNumber(b!)
        const comparison = aNumber !== null && bNumber !== null ? aNumber - bNumber : a instanceof Date && b instanceof Date ? a.getTime() - b.getTime() : asText(a!).localeCompare(asText(b!), undefined, { numeric: true, sensitivity: 'base' })
        return comparison * direction || left.index - right.index
      }).map((item) => item.row)
      affectedColumns.add(sortColumn)
    }
  }

  const configuredOrder = options.columnOrder.map((column) => renameMap.get(column) ?? column).filter((column) => columns.includes(column))
  if (configuredOrder.length) columns = [...configuredOrder, ...columns.filter((column) => !configuredOrder.includes(column))]

  return { columns, rows, modifiedCells, invalidValues, rowsRemoved, rowsFiltered, columnsRemoved, columnsAdded, affectedColumns: [...affectedColumns] }
}
