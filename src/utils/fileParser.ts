import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import type { Word } from '../types'

export function scriptScore(s: string): { ja: number; ko: number; kanji: number } {
  const chars = Array.from(s).filter(c => !/\s/.test(c))
  if (chars.length === 0) return { ja: 0, ko: 0, kanji: 0 }

  let ja = 0
  let ko = 0
  let kanji = 0
  for (const c of chars) {
    const code = c.codePointAt(0)!
    const isHiragana = code >= 0x3040 && code <= 0x309f
    const isKatakana = code >= 0x30a0 && code <= 0x30ff
    const isKanji = code >= 0x4e00 && code <= 0x9fff
    if (isHiragana || isKatakana || isKanji) ja++
    if (isKanji) kanji++
    if (code >= 0xac00 && code <= 0xd7a3) ko++
  }
  return { ja: ja / chars.length, ko: ko / chars.length, kanji: kanji / chars.length }
}

const DETECTION_THRESHOLD = 0.3

export function detectColumns(rows: string[][]): { wordCol: number; meaningCol: number } | null {
  const colCount = rows.reduce((max, r) => Math.max(max, r.length), 0)
  if (colCount < 2) return null

  const totals = Array.from({ length: colCount }, () => ({ ja: 0, ko: 0, kanji: 0, n: 0 }))
  for (const row of rows) {
    for (let c = 0; c < colCount; c++) {
      const cell = row[c] == null ? '' : String(row[c])
      if (!cell.trim()) continue
      const score = scriptScore(cell)
      totals[c].ja += score.ja
      totals[c].ko += score.ko
      totals[c].kanji += score.kanji
      totals[c].n++
    }
  }

  const avg = totals.map(t => ({
    ja: t.n ? t.ja / t.n : 0,
    ko: t.n ? t.ko / t.n : 0,
    kanji: t.n ? t.kanji / t.n : 0,
  }))

  // A column populated in only a handful of rows can still average a high
  // score if its few cells happen to look Japanese/Korean — require a
  // minimum amount of coverage before a column is eligible to be chosen,
  // so a single stray cell can't hijack detection. Lenient for small
  // inputs (e.g. a 2-row file) by capping the requirement at 3.
  const minCoverage = Math.min(3, Math.ceil(rows.length * 0.5))
  const eligible = totals.map(t => t.n >= minCoverage)

  let wordCol = -1
  for (let c = 0; c < avg.length; c++) {
    if (!eligible[c]) continue
    const cur = avg[c]
    const best = wordCol === -1 ? null : avg[wordCol]
    if (!best || cur.ja > best.ja || (cur.ja === best.ja && cur.kanji > best.kanji)) wordCol = c
  }
  if (wordCol === -1 || avg[wordCol].ja < DETECTION_THRESHOLD) return null

  let meaningCol = -1
  for (let c = 0; c < avg.length; c++) {
    if (c === wordCol || !eligible[c]) continue
    if (meaningCol === -1 || avg[c].ko > avg[meaningCol].ko) meaningCol = c
  }
  if (meaningCol === -1 || avg[meaningCol].ko < DETECTION_THRESHOLD) return null

  return { wordCol, meaningCol }
}

export interface PositionedText {
  str: string
  x: number
  y: number
  width: number
}

// yTolerance and xGap are in PDF user-space points (the coordinate system
// pdfjs-dist reports text positions in), so these defaults are only
// meaningful at that scale.
export function groupIntoGrid(
  items: PositionedText[],
  yTolerance = 3,
  xGap = 10,
): string[][] {
  if (items.length === 0) return []

  const sorted = [...items].sort((a, b) => b.y - a.y)
  const rows: PositionedText[][] = []
  for (const item of sorted) {
    const lastRow = rows[rows.length - 1]
    if (lastRow && Math.abs(lastRow[0].y - item.y) <= yTolerance) {
      lastRow.push(item)
    } else {
      rows.push([item])
    }
  }

  return rows.map(row => {
    const sortedRow = [...row].sort((a, b) => a.x - b.x)
    const cells: string[] = []
    let cellText = ''
    let prevEnd = -Infinity
    for (const item of sortedRow) {
      const gap = item.x - prevEnd
      if (cellText && gap > xGap) {
        cells.push(cellText.trim())
        cellText = ''
      } else if (cellText && gap > 1) {
        // A gap of ~1pt or less is glyph kerning within the same run (no
        // space in the source text); anything wider than that but still
        // under xGap is a real space-joined token within the same cell.
        cellText += ' '
      }
      cellText += item.str
      prevEnd = item.x + item.width
    }
    if (cellText) cells.push(cellText.trim())
    return cells
  })
}

async function parsePdf(file: File): Promise<Word[]> {
  const pdfjsLib = await import('pdfjs-dist')
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.mjs',
    import.meta.url,
  ).toString()

  const buf = await file.arrayBuffer()
  const doc = await pdfjsLib.getDocument({ data: buf }).promise

  const allRows: string[][] = []
  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum)
    const content = await page.getTextContent()
    const items: PositionedText[] = (content.items as Array<{ str?: string; transform: number[]; width: number }>)
      .filter(it => it.str && it.str.trim() !== '')
      .map(it => ({ str: it.str!, x: it.transform[4], y: it.transform[5], width: it.width }))
    allRows.push(...groupIntoGrid(items))
  }

  return rowsToWords(allRows)
}

function rowsToWords(rows: string[][]): Word[] {
  const cols = detectColumns(rows)
  if (!cols) return []
  const { wordCol, meaningCol } = cols
  return rows
    .map(r => ({
      word:    (r[wordCol] != null ? String(r[wordCol]) : '').trim(),
      meaning: (r[meaningCol] != null ? String(r[meaningCol]) : '').trim(),
    }))
    .filter(w => w.word && w.meaning && scriptScore(w.word).ja > 0 && scriptScore(w.meaning).ko > 0)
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
    const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' })
    const rows: string[][] = raw.map(r => r.map(c => (c == null ? '' : String(c))))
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

  if (ext === 'pdf') {
    return parsePdf(file)
  }

  throw new Error('unsupported file type')
}
