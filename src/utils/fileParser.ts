import type { Word } from '../types'

// papaparse (CSV) and xlsx (SheetJS) together weigh ~120 kB gzip. The game
// boots on the bundled word list and most players never upload a file, so
// these are pulled in only when parseFile() actually hits that branch —
// same lazy treatment as mammoth (docx) and pdfjs (pdf) below.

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

export interface ColumnSelection {
  wordCol: number
  meaningCol: number
}

function avgScore(rows: string[][], col: number, key: 'ja' | 'ko'): number {
  const scores = rows.map(r => scriptScore(r[col] != null ? String(r[col]) : '')[key])
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0
}

// Row 0 is guessed to be a header when the *rest* of the rows establish a
// dominant script for a column (e.g. Japanese word / Korean meaning) that
// row 0's own cell in that column breaks. If no dominant script exists at
// all (e.g. a Latin-script word column), this always guesses false — the
// user decides via the header checkbox instead.
export function guessHeaderRow(rows: string[][], cols: ColumnSelection): boolean {
  if (rows.length < 2) return false
  const rest = rows.slice(1)
  const wordDominantJa = avgScore(rest, cols.wordCol, 'ja') >= DETECTION_THRESHOLD
  const meaningDominantKo = avgScore(rest, cols.meaningCol, 'ko') >= DETECTION_THRESHOLD
  const header = rows[0]
  const headerWord = header[cols.wordCol] != null ? String(header[cols.wordCol]) : ''
  const headerMeaning = header[cols.meaningCol] != null ? String(header[cols.meaningCol]) : ''
  return (
    (wordDominantJa && scriptScore(headerWord).ja < DETECTION_THRESHOLD) ||
    (meaningDominantKo && scriptScore(headerMeaning).ko < DETECTION_THRESHOLD)
  )
}

export interface TableAnalysis {
  colCount: number
  wordCol: number | null
  meaningCol: number | null
  headerGuess: boolean
}

// Column identification is column-count-driven, not language-driven: a
// 2-column file is always left=word/right=meaning (no script assumption,
// so any language works); 3+ columns fall back to the script-based
// detectColumns() heuristic as a best-effort guess the caller may need to
// let the user override.
export function analyzeTable(rows: string[][]): TableAnalysis {
  const colCount = rows.reduce((max, r) => Math.max(max, r.length), 0)
  if (colCount < 2) return { colCount, wordCol: null, meaningCol: null, headerGuess: false }

  if (colCount === 2) {
    const cols: ColumnSelection = { wordCol: 0, meaningCol: 1 }
    return { colCount, ...cols, headerGuess: guessHeaderRow(rows, cols) }
  }

  const detected = detectColumns(rows)
  if (!detected) return { colCount, wordCol: null, meaningCol: null, headerGuess: false }
  return { colCount, ...detected, headerGuess: guessHeaderRow(rows, detected) }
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

export function rowsToWords(rows: string[][], cols: ColumnSelection, skipFirstRow: boolean): Word[] {
  const dataRows = skipFirstRow ? rows.slice(1) : rows
  return dataRows
    .map(r => ({
      word:    (r[cols.wordCol] != null ? String(r[cols.wordCol]) : '').trim(),
      meaning: (r[cols.meaningCol] != null ? String(r[cols.meaningCol]) : '').trim(),
    }))
    .filter(w => w.word && w.meaning)
}

async function parsePdfRows(file: File): Promise<string[][]> {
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

  return allRows
}

// Korean Excel's plain "CSV" is CP949, not UTF-8. (`euc-kr` is the web
// platform's label for CP949.)
export function decodeCsv(buf: ArrayBuffer): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf) }
  catch { return new TextDecoder('euc-kr').decode(buf) }
}

export async function parseFile(file: File): Promise<string[][]> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''

  if (ext === 'csv') {
    const { default: Papa } = await import('papaparse')
    const text = decodeCsv(await file.arrayBuffer())
    const result = Papa.parse<string[]>(text, { skipEmptyLines: true })
    return result.data
  }

  if (ext === 'xlsx' || ext === 'xls') {
    const XLSX = await import('xlsx')
    const buf = await file.arrayBuffer()
    const wb = XLSX.read(buf, { type: 'array' })
    const sheet = wb.Sheets[wb.SheetNames[0]]
    const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' })
    return raw.map(r => r.map(c => (c == null ? '' : String(c))))
  }

  if (ext === 'docx') {
    const mammoth = await import('mammoth')
    const buf = await file.arrayBuffer()
    const result = await mammoth.convertToHtml({ arrayBuffer: buf })
    const doc = new DOMParser().parseFromString(result.value, 'text/html')
    const table = doc.querySelector('table')
    if (!table) return []
    return Array.from(table.querySelectorAll('tr')).map(tr =>
      Array.from(tr.querySelectorAll('td,th')).map(td =>
        td.textContent?.replace(/\s+/g, ' ').trim() ?? ''
      )
    )
  }

  if (ext === 'pdf') {
    return parsePdfRows(file)
  }

  throw new Error('unsupported file type')
}
