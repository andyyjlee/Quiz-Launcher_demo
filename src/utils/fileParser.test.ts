import { describe, it, expect } from 'vitest'
import * as XLSX from 'xlsx'
import { scriptScore, detectColumns, parseFile, groupIntoGrid, guessHeaderRow, analyzeTable, rowsToWords, type PositionedText } from './fileParser'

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

describe('guessHeaderRow', () => {
  it('guesses true when the header word cell breaks the Japanese pattern of the rest', () => {
    const rows = [
      ['단어', '뜻'],
      ['食べる', '먹다'],
      ['飲む', '마시다'],
    ]
    expect(guessHeaderRow(rows, { wordCol: 0, meaningCol: 1 })).toBe(true)
  })

  it('guesses true when the header meaning cell breaks the Korean pattern of the rest (word cell itself looks Japanese)', () => {
    const rows = [
      ['単語', '意味'],
      ['食べる', '먹다'],
      ['飲む', '마시다'],
    ]
    expect(guessHeaderRow(rows, { wordCol: 0, meaningCol: 1 })).toBe(true)
  })

  it('guesses false when there is no dominant script to break (e.g. a German word column)', () => {
    const rows = [
      ['Wort', '뜻'],
      ['Haus', '집'],
      ['Baum', '나무'],
    ]
    expect(guessHeaderRow(rows, { wordCol: 0, meaningCol: 1 })).toBe(false)
  })

  it('guesses false for a single-row table', () => {
    expect(guessHeaderRow([['식빵', '식빵뜻']], { wordCol: 0, meaningCol: 1 })).toBe(false)
  })
})

describe('analyzeTable', () => {
  it('fixes 2-column files to left=word, right=meaning, and guesses the header', () => {
    const rows = [
      ['단어', '뜻'],
      ['食べる', '먹다'],
      ['飲む', '마시다'],
    ]
    expect(analyzeTable(rows)).toEqual({ colCount: 2, wordCol: 0, meaningCol: 1, headerGuess: true })
  })

  it('does not reorder a 2-column file even when meaning/word are positionally swapped', () => {
    const rows = [
      ['뜻', '단어'],
      ['먹다', '食べる'],
    ]
    expect(analyzeTable(rows)).toEqual({ colCount: 2, wordCol: 0, meaningCol: 1, headerGuess: false })
  })

  it('delegates to detectColumns for 3+ column files', () => {
    const rows = [
      ['번호', '단어', '품사', '뜻'],
      ['1', '食べる', 'verb', '먹다'],
      ['2', '飲む', 'verb', '마시다'],
      ['3', '見る', 'verb', '보다'],
      ['4', '聞く', 'verb', '듣다'],
    ]
    expect(analyzeTable(rows)).toEqual({ colCount: 4, wordCol: 1, meaningCol: 3, headerGuess: true })
  })

  it('returns null columns for a 3+ column file with no clear script pattern (needs manual selection)', () => {
    const rows = [
      ['#', 'Wort', 'Bedeutung'],
      ['1', 'Haus', '집'],
      ['2', 'Baum', '나무'],
    ]
    expect(analyzeTable(rows)).toEqual({ colCount: 3, wordCol: null, meaningCol: null, headerGuess: false })
  })

  it('returns null columns for a file with fewer than 2 columns', () => {
    expect(analyzeTable([['word1'], ['word2']])).toEqual({ colCount: 1, wordCol: null, meaningCol: null, headerGuess: false })
  })
})

describe('parseFile (CSV)', () => {
  it('returns raw rows, header included, for a 2-column file', async () => {
    const csv = '단어,뜻\n食べる,먹다\n飲む,마시다\n見る,보다\n聞く,듣다\n'
    const rows = await parseFile(csvFile(csv))
    expect(rows).toEqual([
      ['단어', '뜻'],
      ['食べる', '먹다'],
      ['飲む', '마시다'],
      ['見る', '보다'],
      ['聞く', '듣다'],
    ])
  })

  it('returns the raw rows unchanged even when no column looks Japanese/Korean (detection is no longer parseFile\'s job)', async () => {
    const csv = 'word,meaning\napple,fruit\nbanana,fruit\n'
    const rows = await parseFile(csvFile(csv))
    expect(rows).toEqual([
      ['word', 'meaning'],
      ['apple', 'fruit'],
      ['banana', 'fruit'],
    ])
  })
})

describe('parseFile (XLSX)', () => {
  it('returns raw rows for a standard sheet', async () => {
    const rows = [
      ['단어', '뜻'],
      ['食べる', '먹다'],
      ['飲む', '마시다'],
    ]
    const result = await parseFile(xlsxFile(rows))
    expect(result).toEqual(rows)
  })

  it('coerces numeric cells to strings (no crash on a numeric index column)', async () => {
    const rows: unknown[][] = [
      ['번호', '단어', '뜻'],
      [1, '食べる', '먹다'],
      [2, '飲む', '마시다'],
    ]
    const result = await parseFile(xlsxFile(rows))
    expect(result).toEqual([
      ['번호', '단어', '뜻'],
      ['1', '食べる', '먹다'],
      ['2', '飲む', '마시다'],
    ])
  })
})

describe('rowsToWords', () => {
  it('extracts word/meaning from the given columns, skipping the header row when asked', () => {
    const rows = [
      ['단어', '뜻'],
      ['食べる', '먹다'],
      ['飲む', '마시다'],
    ]
    expect(rowsToWords(rows, { wordCol: 0, meaningCol: 1 }, true)).toEqual([
      { word: '食べる', meaning: '먹다' },
      { word: '飲む', meaning: '마시다' },
    ])
  })

  it('keeps the first row when skipFirstRow is false', () => {
    const rows = [
      ['食べる', '먹다'],
      ['飲む', '마시다'],
    ]
    expect(rowsToWords(rows, { wordCol: 0, meaningCol: 1 }, false)).toEqual([
      { word: '食べる', meaning: '먹다' },
      { word: '飲む', meaning: '마시다' },
    ])
  })

  it('filters out rows with an empty word or meaning cell', () => {
    const rows = [
      ['食べる', '먹다'],
      ['', '마시다'],
      ['見る', ''],
    ]
    expect(rowsToWords(rows, { wordCol: 0, meaningCol: 1 }, false)).toEqual([
      { word: '食べる', meaning: '먹다' },
    ])
  })

  it('extracts non-Japanese words correctly (e.g. German), since script is no longer required', () => {
    const rows = [
      ['Wort', 'Bedeutung'],
      ['Haus', '집'],
      ['Baum', '나무'],
    ]
    expect(rowsToWords(rows, { wordCol: 0, meaningCol: 1 }, true)).toEqual([
      { word: 'Haus', meaning: '집' },
      { word: 'Baum', meaning: '나무' },
    ])
  })

  it('reads columns by index regardless of order (reordered file)', () => {
    const rows = [
      ['번호', '뜻', '품사', '단어'],
      ['1', '먹다', 'verb', '食べる'],
    ]
    expect(rowsToWords(rows, { wordCol: 3, meaningCol: 1 }, true)).toEqual([
      { word: '食べる', meaning: '먹다' },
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

describe('CSV encoding', () => {
  it("reads Korean Excel's CP949 files as well as UTF-8", async () => {
    const cp949 = new Uint8Array([0x64, 0x6f, 0x67, 0x2c, 0xb0, 0xb3, 0x0a]) // dog,개
    expect(await parseFile(new File([cp949], 'a.csv'))).toEqual([['dog', '개']])
    expect(await parseFile(new File(['\uFEFFdog,개\n'], 'b.csv'))).toEqual([['dog', '개']])
  })
})
