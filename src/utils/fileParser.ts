import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import type { Word } from '../types'

function rowsToWords(rows: string[][]): Word[] {
  return rows
    .slice(1)
    .map(r => ({
      word:    (r[0] != null ? String(r[0]) : '').trim(),
      meaning: (r[1] != null ? String(r[1]) : '').trim(),
    }))
    .filter(w => w.word && w.meaning)
}

export async function parseFile(file: File): Promise<Word[]> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''

  if (ext === 'csv') {
    const text = await file.text()
    const result = Papa.parse<string[]>(text, { skipEmptyLines: true })
    return rowsToWords(result.data)
  }

  if (ext === 'xlsx' || ext === 'xls') {
    const buf = await file.arrayBuffer()
    const wb = XLSX.read(buf, { type: 'array' })
    const sheet = wb.Sheets[wb.SheetNames[0]]
    const rows: string[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })
    return rowsToWords(rows)
  }

  if (ext === 'docx') {
    const mammoth = await import('mammoth')
    const buf = await file.arrayBuffer()
    const result = await mammoth.convertToHtml({ arrayBuffer: buf })
    const doc = new DOMParser().parseFromString(result.value, 'text/html')
    const table = doc.querySelector('table')
    if (!table) return []
    const rows = Array.from(table.querySelectorAll('tr')).map(tr =>
      Array.from(tr.querySelectorAll('td,th')).map(td =>
        td.textContent?.replace(/\s+/g, ' ').trim() ?? ''
      )
    )
    return rowsToWords(rows)
  }

  throw new Error('unsupported file type')
}
