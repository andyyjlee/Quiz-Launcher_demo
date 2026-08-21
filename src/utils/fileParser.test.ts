import { describe, it, expect } from 'vitest'
import * as XLSX from 'xlsx'
import { scriptScore, detectColumns, parseFile, groupIntoGrid, type PositionedText } from './fileParser'

// rowsToWords itself isn't exported (internal to parseFile's CSV/XLSX/DOCX/PDF
// branches), so these tests exercise it indirectly through a CSV/XLSX File —
// the thinnest public entry point that reaches it.
function csvFile(text: string): File {
  return new File([text], 'test.csv', { type: 'text/csv' })
}

function xlsxFile(rows: unknown[][]): File {
  const wb = XLSX.utils.book_new()
  const sheet = XLSX.utils.aoa_to_sheet(rows)
  XLSX.utils.book_append_sheet(wb, sheet, 'Sheet1')
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
  return new File([buf], 'test.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

describe('scriptScore', () => {
  it('scores pure hiragana/katakana/kanji as fully Japanese', () => {
    expect(scriptScore('食べる').ja).toBe(1)
    expect(scriptScore('タベル').ja).toBe(1)
    expect(scriptScore('食べる').kanji).toBeCloseTo(1 / 3)
  })

  it('scores pure Hangul as fully Korean', () => {
    expect(scriptScore('먹다').ko).toBe(1)
    expect(scriptScore('먹다').ja).toBe(0)
  })

  it('returns zeros for empty or whitespace-only input', () => {
    expect(scriptScore('')).toEqual({ ja: 0, ko: 0, kanji: 0 })
    expect(scriptScore('   ')).toEqual({ ja: 0, ko: 0, kanji: 0 })
  })
})

describe('detectColumns', () => {
  it('detects word/meaning columns in the standard column order', () => {
    const rows = [
      ['단어', '뜻'],
      ['食べる', '먹다'],
      ['飲む', '마시다'],
      ['見る', '보다'],
      ['聞く', '듣다'],
    ]
    expect(detectColumns(rows)).toEqual({ wordCol: 0, meaningCol: 1 })
  })

  it('detects columns when word/meaning are swapped', () => {
    const rows = [
      ['뜻', '단어'],
      ['먹다', '食べる'],
      ['마시다', '飲む'],
      ['보다', '見る'],
      ['듣다', '聞く'],
    ]
    expect(detectColumns(rows)).toEqual({ wordCol: 1, meaningCol: 0 })
  })

  it('ignores extra non-matching columns (e.g. part of speech, numbers)', () => {
    const rows = [
      ['번호', '단어', '품사', '뜻'],
      ['1', '食べる', 'verb', '먹다'],
      ['2', '飲む', 'verb', '마시다'],
      ['3', '見る', 'verb', '보다'],
      ['4', '聞く', 'verb', '듣다'],
    ]
    expect(detectColumns(rows)).toEqual({ wordCol: 1, meaningCol: 3 })
  })

  it('prefers the kanji-bearing column over a pure-kana furigana column', () => {
    const rows = [
      ['読み', '単語', '意味'],
      ['たべる', '食べる', '먹다'],
      ['のむ', '飲む', '마시다'],
      ['みる', '見る', '보다'],
      ['きく', '聞く', '듣다'],
    ]
    expect(detectColumns(rows)).toEqual({ wordCol: 1, meaningCol: 2 })
  })

  it('returns null when no column is meaningfully Japanese', () => {
    const rows = [
      ['name', 'meaning'],
      ['apple', '사과'],
      ['banana', '바나나'],
      ['cherry', '체리'],
      ['date', '대추'],
    ]
    expect(detectColumns(rows)).toBeNull()
  })

  it('does not let a mostly-empty stray column outscore a fully-populated one', () => {
    const rows = [
      ['단어', '뜻', '메모'],
      ['食べる', '먹다', ''],
      ['飲む', '마시다', ''],
      ['見る', '보다', ''],
      ['聞く', '듣다', ''],
      ['話す', '이야기하다', '飲む'], // single stray cell: scores high in ja but populated in only 1/6 rows
    ]
    expect(detectColumns(rows)).toEqual({ wordCol: 0, meaningCol: 1 })
  })

  it('returns null when no column is meaningfully Korean', () => {
    const rows = [
      ['word', 'reading'],
      ['食べる', 'たべる'],
      ['飲む', 'のむ'],
      ['見る', 'みる'],
      ['聞く', 'きく'],
    ]
    expect(detectColumns(rows)).toBeNull()
  })
})

describe('CSV parsing via parseFile (exercises rowsToWords)', () => {
  it('parses a standard 2-column file with a header row (regression)', async () => {
    const csv = '단어,뜻\n食べる,먹다\n飲む,마시다\n見る,보다\n聞く,듣다\n'
    const words = await parseFile(csvFile(csv))
    expect(words).toEqual([
      { word: '食べる', meaning: '먹다' },
      { word: '飲む', meaning: '마시다' },
      { word: '見る', meaning: '보다' },
      { word: '聞く', meaning: '듣다' },
    ])
  })

  it('parses a standard 2-column file with no header row', async () => {
    const csv = '食べる,먹다\n飲む,마시다\n見る,보다\n聞く,듣다\n'
    const words = await parseFile(csvFile(csv))
    expect(words).toEqual([
      { word: '食べる', meaning: '먹다' },
      { word: '飲む', meaning: '마시다' },
      { word: '見る', meaning: '보다' },
      { word: '聞く', meaning: '듣다' },
    ])
  })

  it('parses a reordered, multi-column file, ignoring extra columns', async () => {
    const csv = '번호,뜻,품사,단어\n1,먹다,verb,食べる\n2,마시다,verb,飲む\n3,보다,verb,見る\n4,듣다,verb,聞く\n'
    const words = await parseFile(csvFile(csv))
    expect(words).toEqual([
      { word: '食べる', meaning: '먹다' },
      { word: '飲む', meaning: '마시다' },
      { word: '見る', meaning: '보다' },
      { word: '聞く', meaning: '듣다' },
    ])
  })

  it('excludes a Japanese-language header row (単語/意味), which is not caught by ja-only filtering', async () => {
    const csv = '単語,意味\n食べる,먹다\n飲む,마시다\n見る,보다\n聞く,듣다\n'
    const words = await parseFile(csvFile(csv))
    expect(words).toEqual([
      { word: '食べる', meaning: '먹다' },
      { word: '飲む', meaning: '마시다' },
      { word: '見る', meaning: '보다' },
      { word: '聞く', meaning: '듣다' },
    ])
  })

  it('returns an empty array when no Japanese/Korean columns are found', async () => {
    const csv = 'word,meaning\napple,fruit\nbanana,fruit\n'
    const words = await parseFile(csvFile(csv))
    expect(words).toEqual([])
  })
})

describe('XLSX parsing via parseFile', () => {
  it('parses a standard 2-column sheet with a header row (regression)', async () => {
    const rows = [
      ['단어', '뜻'],
      ['食べる', '먹다'],
      ['飲む', '마시다'],
      ['見る', '보다'],
      ['聞く', '듣다'],
    ]
    const words = await parseFile(xlsxFile(rows))
    expect(words).toEqual([
      { word: '食べる', meaning: '먹다' },
      { word: '飲む', meaning: '마시다' },
      { word: '見る', meaning: '보다' },
      { word: '聞く', meaning: '듣다' },
    ])
  })

  it('does not crash on a sheet with an extra numeric column (e.g. a 번호 index column)', async () => {
    const rows: unknown[][] = [
      ['번호', '단어', '뜻'],
      [1, '食べる', '먹다'],
      [2, '飲む', '마시다'],
      [3, '見る', '보다'],
      [4, '聞く', '듣다'],
    ]
    const words = await parseFile(xlsxFile(rows))
    expect(words).toEqual([
      { word: '食べる', meaning: '먹다' },
      { word: '飲む', meaning: '마시다' },
      { word: '見る', meaning: '보다' },
      { word: '聞く', meaning: '듣다' },
    ])
  })
})

describe('groupIntoGrid', () => {
  it('groups items with close y-coordinates into the same row, sorted top to bottom', () => {
    const items: PositionedText[] = [
      { str: 'A1', x: 0, y: 100, width: 10 },
      { str: 'B1', x: 0, y: 50, width: 10 },
      { str: 'A2', x: 50, y: 100, width: 10 },
      { str: 'B2', x: 50, y: 51, width: 10 }, // within yTolerance of B1's y=50
    ]
    expect(groupIntoGrid(items)).toEqual([
      ['A1', 'A2'],
      ['B1', 'B2'],
    ])
  })

  it('splits columns at gaps wider than xGap, and joins narrower gaps with a space', () => {
    const items: PositionedText[] = [
      { str: '食べる', x: 0, y: 0, width: 30 },   // ends at x=30
      { str: '먹다', x: 45, y: 0, width: 20 },     // gap of 15 from prev end -> within default xGap(10)? no: 15 > 10, new cell
    ]
    // gap (45 - 30 = 15) exceeds default xGap of 10, so these are two cells
    expect(groupIntoGrid(items)).toEqual([['食べる', '먹다']])
  })

  it('joins two items in the same cell when the gap is small', () => {
    const items: PositionedText[] = [
      { str: '먹다,', x: 0, y: 0, width: 20 },
      { str: '드시다', x: 25, y: 0, width: 30 }, // gap of 5, within xGap -> same cell, space-joined
    ]
    expect(groupIntoGrid(items)).toEqual([['먹다, 드시다']])
  })

  it('returns an empty array for empty input', () => {
    expect(groupIntoGrid([])).toEqual([])
  })

  it('treats a gap of exactly 1 as kerning (no space) and a gap of exactly 2 as a real space', () => {
    const noSpace: PositionedText[] = [
      { str: 'A', x: 0, y: 0, width: 10 },   // ends at x=10
      { str: 'B', x: 11, y: 0, width: 10 },  // gap of exactly 1 -> same glyph run, no space
    ]
    expect(groupIntoGrid(noSpace)).toEqual([['AB']])

    const withSpace: PositionedText[] = [
      { str: 'A', x: 0, y: 0, width: 10 },   // ends at x=10
      { str: 'B', x: 12, y: 0, width: 10 },  // gap of exactly 2 -> space-joined token
    ]
    expect(groupIntoGrid(withSpace)).toEqual([['A B']])
  })
})
