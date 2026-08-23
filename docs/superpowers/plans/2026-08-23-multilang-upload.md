# Multi-Language Word List Upload Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users upload word lists in any language (not just Japanese) by replacing script-based column auto-detection with a column-count-driven rule (2 columns = fixed left/right, 3+ columns = user-picked, hinted by the existing script heuristic), plus a per-list language tag used only for display/filtering.

**Architecture:** `src/utils/fileParser.ts` splits into two layers: `parseFile()` now returns raw `string[][]` rows (no more built-in word/meaning extraction), and a new `analyzeTable()` + `rowsToWords()` pair decides which columns are word/meaning and turns rows into `Word[]`, given either an automatic 2-column rule or a user-supplied column selection. `UploadScreen.tsx` becomes reactive: parsing happens once per file, then column pickers / header checkbox / language dropdown re-derive the preview via `useMemo` without re-reading the file. A new `language?: string` field on `WordList` (set at upload time from a fixed dropdown + free-text "other") powers a language filter on `ListScreen.tsx`.

**Tech Stack:** React 18 + TypeScript, Vite, Vitest (existing stack, no new dependencies).

## Global Constraints

- No new npm dependencies.
- No new file formats beyond the existing CSV/XLSX/DOCX/PDF (this plan only changes column/word extraction, not file-type support).
- `scriptScore`, `detectColumns`, and `groupIntoGrid` in `fileParser.ts` keep their exact existing behavior and tests — they're reused as a *hint*, not rewritten.
- This codebase has no component-testing library (`vitest` only, no `@testing-library/react`). Do not add one for this plan — UI tasks (5, 6) are verified manually in the dev server, matching existing project convention (no `*.test.tsx` files exist anywhere in the repo).
- Full spec: `docs/superpowers/specs/2026-08-23-multilang-upload-design.md`.

---

### Task 1: Add `guessHeaderRow` to `fileParser.ts`

**Files:**
- Modify: `src/utils/fileParser.ts:74-76` (insert after `detectColumns`, before `PositionedText`)
- Modify: `src/utils/fileParser.test.ts:3` (import) and `:118-120` (insert new describe block)

**Interfaces:**
- Produces: `export interface ColumnSelection { wordCol: number; meaningCol: number }`, `export function guessHeaderRow(rows: string[][], cols: ColumnSelection): boolean`

- [ ] **Step 1: Write the failing tests**

Edit `src/utils/fileParser.test.ts`. First, update the import line:

```ts
// OLD:
import { scriptScore, detectColumns, parseFile, groupIntoGrid, type PositionedText } from './fileParser'

// NEW:
import { scriptScore, detectColumns, parseFile, groupIntoGrid, guessHeaderRow, type PositionedText } from './fileParser'
```

Then insert this new `describe` block immediately before `describe('CSV parsing via parseFile (exercises rowsToWords)', ...)` (i.e. right after the `detectColumns` describe block's closing `})`):

```ts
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/utils/fileParser.test.ts`
Expected: FAIL — `guessHeaderRow` is not exported from `./fileParser`.

- [ ] **Step 3: Implement `guessHeaderRow`**

In `src/utils/fileParser.ts`, insert this block immediately after the `detectColumns` function's closing `}` (right before `export interface PositionedText {`):

```ts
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/utils/fileParser.test.ts`
Expected: PASS (all tests, including the 4 new ones).

- [ ] **Step 5: Commit**

```bash
git add src/utils/fileParser.ts src/utils/fileParser.test.ts
git commit -m "feat: add guessHeaderRow for language-agnostic header detection"
```

---

### Task 2: Add `analyzeTable` to `fileParser.ts`

**Files:**
- Modify: `src/utils/fileParser.ts` (insert after `guessHeaderRow`, before `PositionedText`)
- Modify: `src/utils/fileParser.test.ts` (import, and insert new describe block)

**Interfaces:**
- Consumes: `ColumnSelection`, `guessHeaderRow` (Task 1), `detectColumns` (existing)
- Produces: `export interface TableAnalysis { colCount: number; wordCol: number | null; meaningCol: number | null; headerGuess: boolean }`, `export function analyzeTable(rows: string[][]): TableAnalysis`

- [ ] **Step 1: Write the failing tests**

Update the import line in `src/utils/fileParser.test.ts`:

```ts
// OLD:
import { scriptScore, detectColumns, parseFile, groupIntoGrid, guessHeaderRow, type PositionedText } from './fileParser'

// NEW:
import { scriptScore, detectColumns, parseFile, groupIntoGrid, guessHeaderRow, analyzeTable, type PositionedText } from './fileParser'
```

Insert this block right after the `guessHeaderRow` describe block (added in Task 1) and before `describe('CSV parsing via parseFile ...)`:

```ts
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
    expect(analyzeTable(rows)).toEqual({ colCount: 4, wordCol: 1, meaningCol: 3, headerGuess: false })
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/utils/fileParser.test.ts`
Expected: FAIL — `analyzeTable` is not exported from `./fileParser`.

- [ ] **Step 3: Implement `analyzeTable`**

In `src/utils/fileParser.ts`, insert this block immediately after the `guessHeaderRow` function's closing `}` (right before `export interface PositionedText {`):

```ts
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/utils/fileParser.test.ts`
Expected: PASS (all tests, including the 5 new ones).

- [ ] **Step 5: Commit**

```bash
git add src/utils/fileParser.ts src/utils/fileParser.test.ts
git commit -m "feat: add analyzeTable for column-count-driven word/meaning detection"
```

---

### Task 3: Make `parseFile` return raw rows; replace `rowsToWords` with a parameterized, exported version

**Files:**
- Modify: `src/utils/fileParser.ts:128-201` (replace `rowsToWords`, `parsePdf`, `parseFile`)
- Modify: `src/utils/fileParser.test.ts` (import, replace the two `parseFile` describe blocks, add `rowsToWords` describe block)

**Interfaces:**
- Consumes: `ColumnSelection` (Task 1)
- Produces: `export function rowsToWords(rows: string[][], cols: ColumnSelection, skipFirstRow: boolean): Word[]`, `export async function parseFile(file: File): Promise<string[][]>` (signature change — return type is now `string[][]`, not `Word[]`)

This is the one task that changes an existing exported function's signature. `rowsToWords` had no exported callers outside this file before now (it was module-private), and `parseFile`'s only caller today is `UploadScreen.tsx`, which Task 5 updates — until Task 5 lands, `UploadScreen.tsx` will not type-check against the new `parseFile` return type. That's expected and fine within this plan (each task's own test suite passes; whole-app type-checking is restored by Task 5). If you want a type-checking checkpoint after this task, note `npx tsc --noEmit` will show one pre-existing error in `UploadScreen.tsx` until Task 5 — this is not a regression to fix here.

- [ ] **Step 1: Write the failing tests**

Update the import line in `src/utils/fileParser.test.ts`:

```ts
// OLD:
import { scriptScore, detectColumns, parseFile, groupIntoGrid, guessHeaderRow, analyzeTable, type PositionedText } from './fileParser'

// NEW:
import { scriptScore, detectColumns, parseFile, groupIntoGrid, guessHeaderRow, analyzeTable, rowsToWords, type PositionedText } from './fileParser'
```

Replace the entire `describe('CSV parsing via parseFile (exercises rowsToWords)', ...)` block and the entire `describe('XLSX parsing via parseFile', ...)` block (everything from that first describe's opening line through the second describe's closing `})`, i.e. the two blocks that currently assert `parseFile` returns `Word[]`) with:

```ts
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
```

Note: the old test "excludes a Japanese-language header row (単語/意味)..." is not lost — that exact fixture is already covered by the `guessHeaderRow` test added in Task 1 ("guesses true when the header meaning cell breaks the Korean pattern..."), since header exclusion is now `guessHeaderRow`'s responsibility, not `parseFile`'s.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/utils/fileParser.test.ts`
Expected: FAIL — `rowsToWords` is not exported, and the `parseFile` tests fail their `toEqual` assertions (old `parseFile` still returns `Word[]`).

- [ ] **Step 3: Implement**

In `src/utils/fileParser.ts`, replace the entire block from `function rowsToWords(rows: string[][]): Word[] {` through the end of `parseFile` (i.e. everything from the old private `rowsToWords` down to the final `throw new Error('unsupported file type')` and its closing `}`) with:

```ts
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

export async function parseFile(file: File): Promise<string[][]> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''

  if (ext === 'csv') {
    const text = await file.text()
    const result = Papa.parse<string[]>(text, { skipEmptyLines: true })
    return result.data
  }

  if (ext === 'xlsx' || ext === 'xls') {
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/utils/fileParser.test.ts`
Expected: PASS (full file — `scriptScore`, `detectColumns`, `guessHeaderRow`, `analyzeTable`, `parseFile`, `rowsToWords`, `groupIntoGrid` describe blocks all green).

- [ ] **Step 5: Commit**

```bash
git add src/utils/fileParser.ts src/utils/fileParser.test.ts
git commit -m "refactor: parseFile returns raw rows, rowsToWords takes explicit column selection"
```

---

### Task 4: Add `WordList.language`, `wordLanguages.ts`, and language-name i18n keys

**Files:**
- Modify: `src/types/index.ts:13-20` (add `language?: string` to `WordList`)
- Create: `src/utils/wordLanguages.ts`
- Create: `src/utils/wordLanguages.test.ts`
- Modify: `src/data/builtinWords.ts:168-177` (tag builtin list `language: 'ja'`)
- Modify: `src/i18n/index.ts` (add `lang_word_*` keys, ko and en)

**Interfaces:**
- Consumes: `Lang` type (`src/types/index.ts`), `t()` (`src/i18n`)
- Produces: `export const WORD_LANGUAGES: readonly ['ja','de','en','fr','es','zh']`, `export type WordLanguageCode`, `export function wordLanguageLabel(code: string, lang: Lang): string`

- [ ] **Step 1: Write the failing test**

Create `src/utils/wordLanguages.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { WORD_LANGUAGES, wordLanguageLabel } from './wordLanguages'

describe('wordLanguageLabel', () => {
  it('looks up the Korean i18n label for a known language code', () => {
    expect(wordLanguageLabel('ja', 'ko')).toBe('일본어')
    expect(wordLanguageLabel('de', 'ko')).toBe('독일어')
  })

  it('looks up the English i18n label for a known language code', () => {
    expect(wordLanguageLabel('ja', 'en')).toBe('Japanese')
    expect(wordLanguageLabel('de', 'en')).toBe('German')
  })

  it('echoes back an unrecognized string as-is (free-text "other" language)', () => {
    expect(wordLanguageLabel('이탈리아어', 'ko')).toBe('이탈리아어')
  })

  it('exports exactly the six predefined codes', () => {
    expect(WORD_LANGUAGES).toEqual(['ja', 'de', 'en', 'fr', 'es', 'zh'])
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/utils/wordLanguages.test.ts`
Expected: FAIL — `Cannot find module './wordLanguages'`.

- [ ] **Step 3: Implement**

Create `src/utils/wordLanguages.ts`:

```ts
import { t } from '../i18n'
import type { Lang } from '../types'

export const WORD_LANGUAGES = ['ja', 'de', 'en', 'fr', 'es', 'zh'] as const
export type WordLanguageCode = typeof WORD_LANGUAGES[number]

export function wordLanguageLabel(code: string, lang: Lang): string {
  if ((WORD_LANGUAGES as readonly string[]).includes(code)) return t(`lang_word_${code}`, lang)
  return code
}
```

In `src/types/index.ts`, edit the `WordList` interface:

```ts
// OLD:
export interface WordList {
  id: string
  name: string | null
  builtin: boolean
  hasCategories: boolean
  createdAt: string | null
  words: Word[]
}

// NEW:
export interface WordList {
  id: string
  name: string | null
  builtin: boolean
  hasCategories: boolean
  createdAt: string | null
  words: Word[]
  language?: string
}
```

In `src/data/builtinWords.ts`, edit `getBuiltinList()`:

```ts
// OLD:
export function getBuiltinList(): WordList {
  return {
    id: BUILTIN_LIST_ID,
    name: null,
    builtin: true,
    hasCategories: true,
    createdAt: null,
    words: BUILTIN_WORDS,
  }
}

// NEW:
export function getBuiltinList(): WordList {
  return {
    id: BUILTIN_LIST_ID,
    name: null,
    builtin: true,
    hasCategories: true,
    createdAt: null,
    words: BUILTIN_WORDS,
    language: 'ja',
  }
}
```

In `src/i18n/index.ts`, in the `ko` block:

```ts
// OLD:
    lang_ko: '한국어',
    lang_en: 'English',
    list_title_play: '단어장 선택',

// NEW:
    lang_ko: '한국어',
    lang_en: 'English',
    lang_word_ja: '일본어',
    lang_word_de: '독일어',
    lang_word_en: '영어',
    lang_word_fr: '프랑스어',
    lang_word_es: '스페인어',
    lang_word_zh: '중국어',
    lang_word_other: '기타',
    list_title_play: '단어장 선택',
```

In the `en` block:

```ts
// OLD:
    lang_ko: '한국어',
    lang_en: 'English',
    list_title_play: 'Choose a Word List',

// NEW:
    lang_ko: '한국어',
    lang_en: 'English',
    lang_word_ja: 'Japanese',
    lang_word_de: 'German',
    lang_word_en: 'English',
    lang_word_fr: 'French',
    lang_word_es: 'Spanish',
    lang_word_zh: 'Chinese',
    lang_word_other: 'Other',
    list_title_play: 'Choose a Word List',
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/utils/wordLanguages.test.ts`
Expected: PASS.

Also run the full suite to confirm nothing else broke:

Run: `npm test`
Expected: PASS (all files).

- [ ] **Step 5: Commit**

```bash
git add src/types/index.ts src/utils/wordLanguages.ts src/utils/wordLanguages.test.ts src/data/builtinWords.ts src/i18n/index.ts
git commit -m "feat: add WordList.language, wordLanguages helper, and language-name i18n keys"
```

---

### Task 5: Rework `UploadScreen.tsx` for column selection, header toggle, and language tagging

**Files:**
- Modify: `src/components/screens/UploadScreen.tsx` (full rewrite)
- Modify: `src/i18n/index.ts` (add remaining `upload_*` keys, remove now-unused `upload_error_no_words`)

**Interfaces:**
- Consumes: `parseFile`, `analyzeTable`, `rowsToWords` (Tasks 3, 2, 1), `WORD_LANGUAGES`, `wordLanguageLabel` (Task 4)

No automated test (no component-testing library in this repo — see Global Constraints). Verified with `npx tsc --noEmit` plus manual browser testing.

- [ ] **Step 1: Update i18n keys**

In `src/i18n/index.ts`, `ko` block — replace the `upload_*`/`preview_*` section:

```ts
// OLD:
    upload_title: '단어장 업로드',
    upload_desc:
      'CSV 또는 XLSX: 첫 번째 열 = 단어, 두 번째 열 = 뜻. 첫 줄은 제목(헤더) 줄로 취급되어 무시됩니다. DOCX는 표(단어/뜻 2칸)가 포함된 파일이어야 합니다.',
    upload_name_label: '단어장 이름',
    upload_name_placeholder: '예: 토익 필수 단어 100',
    upload_save_btn: '저장하고 시작하기 ▶',
    upload_error_empty: '단어를 찾을 수 없습니다. 파일 형식을 확인해주세요. (최소 4개 필요)',
    upload_error_type: '파일을 읽을 수 없습니다. csv, xlsx, docx, pdf 파일과 형식을 확인해주세요.',
    upload_error_no_words: '일본어 단어와 뜻을 찾지 못했어요. 파일 형식을 확인해주세요.',
    upload_error_name: '단어장 이름을 입력해주세요.',
    upload_choose_file: '📄 파일 선택 (CSV · XLSX · DOCX · PDF)',
    upload_save_hint: '먼저 단어 4개 이상이 담긴 파일을 선택해주세요.',
    upload_parsed_count: '개 단어를 찾았습니다',
    upload_parsing: '파일을 분석하는 중...',
    preview_word: '단어',
    preview_meaning: '뜻',

// NEW:
    upload_title: '단어장 업로드',
    upload_desc:
      'CSV, XLSX, DOCX(표), PDF(표 형식)를 지원해요. 2칼럼 파일은 왼쪽=단어, 오른쪽=뜻으로 자동 인식되고, 3칼럼 이상이면 어떤 칼럼이 단어/뜻인지 직접 선택할 수 있어요.',
    upload_name_label: '단어장 이름',
    upload_name_placeholder: '예: 토익 필수 단어 100',
    upload_language_label: '단어 언어',
    upload_language_other_placeholder: '언어 이름을 입력하세요 (예: 이탈리아어)',
    upload_error_language: '단어 언어를 입력해주세요.',
    upload_save_btn: '저장하고 시작하기 ▶',
    upload_error_empty: '단어를 찾을 수 없습니다. 파일 형식을 확인해주세요. (최소 4개 필요)',
    upload_error_type: '파일을 읽을 수 없습니다. csv, xlsx, docx, pdf 파일과 형식을 확인해주세요.',
    upload_error_columns: '칼럼이 2개 이상인 파일이 필요합니다.',
    upload_error_pick_columns: '단어 칼럼과 뜻 칼럼을 선택해주세요.',
    upload_error_name: '단어장 이름을 입력해주세요.',
    upload_choose_file: '📄 파일 선택 (CSV · XLSX · DOCX · PDF)',
    upload_save_hint: '먼저 단어 4개 이상이 담긴 파일을 선택해주세요.',
    upload_parsed_count: '개 단어를 찾았습니다',
    upload_parsing: '파일을 분석하는 중...',
    upload_column_word_label: '단어 칼럼',
    upload_column_meaning_label: '뜻 칼럼',
    upload_column_select_placeholder: '칼럼 선택',
    upload_header_checkbox: '첫 번째 행은 제목(헤더) 행이라 제외',
    preview_word: '단어',
    preview_meaning: '뜻',
```

`en` block — replace the equivalent section:

```ts
// OLD:
    upload_title: 'Upload Word List',
    upload_desc:
      'Rules: File in CSV or XLSX. Column 1 = word, column 2 = meaning. The first row is treated as a header and skipped. DOCX files must contain a table with 2 columns (word / meaning).',
    upload_name_label: 'Word List Name',
    upload_name_placeholder: 'e.g. TOEIC Essential 100',
    upload_save_btn: 'Save & Start ▶',
    upload_error_empty: 'No words found. Please check the file format. (At least 4 required)',
    upload_error_type: 'Could not read the file. Please check it is a csv, xlsx, docx, or pdf file in the right format.',
    upload_error_no_words: "Couldn't find Japanese words and meanings. Please check the file format.",
    upload_error_name: 'Please enter a word list name.',
    upload_choose_file: '📄 Choose a file (CSV · XLSX · DOCX · PDF)',
    upload_save_hint: 'Choose a file with at least 4 words first.',
    upload_parsed_count: ' words found',
    upload_parsing: 'Analyzing file...',
    preview_word: 'Word',
    preview_meaning: 'Meaning',

// NEW:
    upload_title: 'Upload Word List',
    upload_desc:
      'Supports CSV, XLSX, DOCX (table), and PDF (grid layout). A 2-column file is auto-read as word (left) / meaning (right); with 3+ columns you can pick which column is which.',
    upload_name_label: 'Word List Name',
    upload_name_placeholder: 'e.g. TOEIC Essential 100',
    upload_language_label: 'Word Language',
    upload_language_other_placeholder: 'Enter a language name (e.g. Italian)',
    upload_error_language: 'Please enter a word language.',
    upload_save_btn: 'Save & Start ▶',
    upload_error_empty: 'No words found. Please check the file format. (At least 4 required)',
    upload_error_type: 'Could not read the file. Please check it is a csv, xlsx, docx, or pdf file in the right format.',
    upload_error_columns: 'The file needs at least 2 columns.',
    upload_error_pick_columns: 'Please choose the word and meaning columns.',
    upload_error_name: 'Please enter a word list name.',
    upload_choose_file: '📄 Choose a file (CSV · XLSX · DOCX · PDF)',
    upload_save_hint: 'Choose a file with at least 4 words first.',
    upload_parsed_count: ' words found',
    upload_parsing: 'Analyzing file...',
    upload_column_word_label: 'Word Column',
    upload_column_meaning_label: 'Meaning Column',
    upload_column_select_placeholder: 'Choose a column',
    upload_header_checkbox: 'First row is a header — exclude it',
    preview_word: 'Word',
    preview_meaning: 'Meaning',
```

- [ ] **Step 2: Rewrite `UploadScreen.tsx`**

Replace the entire contents of `src/components/screens/UploadScreen.tsx` with:

```tsx
import { useState, useRef, useMemo } from 'react'
import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { parseFile, analyzeTable, rowsToWords } from '../../utils/fileParser'
import { loadCustomWordLists, saveCustomWordLists } from '../../utils/storage'
import { WORD_LANGUAGES, wordLanguageLabel } from '../../utils/wordLanguages'
import Card from '../ui/Card'
import Button from '../ui/Button'
import BackButton from '../ui/BackButton'

export default function UploadScreen() {
  const { lang, setScreen, setCurrentList } = useApp()
  const [nameVal, setNameVal] = useState('')
  const [status, setStatus] = useState<{ msg: string; ok: boolean } | null>(null)
  const [fileName, setFileName] = useState('')
  const [rawRows, setRawRows] = useState<string[][]>([])
  const [colCount, setColCount] = useState(0)
  const [wordCol, setWordCol] = useState<number | null>(null)
  const [meaningCol, setMeaningCol] = useState<number | null>(null)
  const [skipHeader, setSkipHeader] = useState(false)
  const [language, setLanguage] = useState<string>('ja')
  const [customLanguage, setCustomLanguage] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const columnsChosen = wordCol != null && meaningCol != null
  const parsedWords = useMemo(() => {
    if (wordCol == null || meaningCol == null) return []
    return rowsToWords(rawRows, { wordCol, meaningCol }, skipHeader)
  }, [rawRows, wordCol, meaningCol, skipHeader])

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    setStatus({ msg: t('upload_parsing', lang), ok: true })
    setFileName(file.name)
    setRawRows([])
    setColCount(0)
    setWordCol(null)
    setMeaningCol(null)
    setSkipHeader(false)
    try {
      const rows = await parseFile(file)
      const analysis = analyzeTable(rows)
      setRawRows(rows)
      setColCount(analysis.colCount)
      setWordCol(analysis.wordCol)
      setMeaningCol(analysis.meaningCol)
      setSkipHeader(analysis.headerGuess)
      if (analysis.colCount < 2) {
        setStatus({ msg: t('upload_error_columns', lang), ok: false })
        return
      }
      setStatus(null)
      if (!nameVal.trim()) setNameVal(file.name.replace(/\.[^.]+$/, ''))
    } catch {
      setStatus({ msg: t('upload_error_type', lang), ok: false })
    }
  }

  function handleSave() {
    if (parsedWords.length < 4) return
    const name = nameVal.trim()
    if (!name) { setStatus({ msg: t('upload_error_name', lang), ok: false }); return }
    const finalLanguage = language === 'other' ? customLanguage.trim() : language
    if (language === 'other' && !finalLanguage) {
      setStatus({ msg: t('upload_error_language', lang), ok: false })
      return
    }

    const newList = {
      id: 'wl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      name,
      builtin: false,
      hasCategories: false,
      createdAt: new Date().toISOString(),
      language: finalLanguage,
      words: parsedWords.map(w => ({ word: w.word, meaning: w.meaning })),
    }
    const custom = loadCustomWordLists()
    custom.push(newList)
    saveCustomWordLists(custom)
    setCurrentList(newList)
    setScreen('start')
  }

  return (
    <Card scrollable>
      <BackButton onClick={() => setScreen('list')} label={t('back', lang)} />
      <h1 className="font-black text-[1.35rem] mb-1 tracking-tight">{t('upload_title', lang)}</h1>
      <p className="text-[0.86rem] leading-snug mb-4" style={{ color: 'var(--ink-muted)' }}>{t('upload_desc', lang)}</p>

      <label className="block text-[0.8rem] font-bold mb-1">{t('upload_name_label', lang)}</label>
      <input
        type="text"
        value={nameVal}
        onChange={e => setNameVal(e.target.value)}
        placeholder={t('upload_name_placeholder', lang)}
        className="w-full px-[10px] py-[10px] border-[3px] border-ink rounded-[8px] font-sans text-[0.9rem] mb-3 box-border"
      />

      <label className="block text-[0.8rem] font-bold mb-1">{t('upload_language_label', lang)}</label>
      <select
        value={language}
        onChange={e => setLanguage(e.target.value)}
        className="w-full px-[10px] py-[10px] border-[3px] border-ink rounded-[8px] font-sans text-[0.9rem] mb-2 box-border"
      >
        {WORD_LANGUAGES.map(code => (
          <option key={code} value={code}>{wordLanguageLabel(code, lang)}</option>
        ))}
        <option value="other">{t('lang_word_other', lang)}</option>
      </select>
      {language === 'other' && (
        <input
          type="text"
          value={customLanguage}
          onChange={e => setCustomLanguage(e.target.value)}
          placeholder={t('upload_language_other_placeholder', lang)}
          className="w-full px-[10px] py-[10px] border-[3px] border-ink rounded-[8px] font-sans text-[0.9rem] mb-3 box-border"
        />
      )}

      {/* The raw OS file input was the pivotal control of this whole flow
          at ~20px tall and in a foreign visual language. */}
      <label className="btn-read cursor-pointer">
        {fileName || t('upload_choose_file', lang)}
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.xlsx,.xls,.docx,.pdf"
          onChange={handleFile}
          className="sr-only"
        />
      </label>

      {rawRows.length > 0 && colCount >= 2 && (
        <div className="mt-3">
          {colCount >= 3 && (
            <div className="flex gap-2 mb-2">
              <div className="flex-1">
                <label className="block text-[0.78rem] font-bold mb-1">{t('upload_column_word_label', lang)}</label>
                <select
                  value={wordCol ?? ''}
                  onChange={e => setWordCol(e.target.value === '' ? null : Number(e.target.value))}
                  className="w-full px-2 py-2 border-[3px] border-ink rounded-[8px] text-[0.82rem] box-border"
                >
                  <option value="">{t('upload_column_select_placeholder', lang)}</option>
                  {Array.from({ length: colCount }, (_, i) => (
                    <option key={i} value={i} disabled={i === meaningCol}>
                      {rawRows[0]?.[i] || `#${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="block text-[0.78rem] font-bold mb-1">{t('upload_column_meaning_label', lang)}</label>
                <select
                  value={meaningCol ?? ''}
                  onChange={e => setMeaningCol(e.target.value === '' ? null : Number(e.target.value))}
                  className="w-full px-2 py-2 border-[3px] border-ink rounded-[8px] text-[0.82rem] box-border"
                >
                  <option value="">{t('upload_column_select_placeholder', lang)}</option>
                  {Array.from({ length: colCount }, (_, i) => (
                    <option key={i} value={i} disabled={i === wordCol}>
                      {rawRows[0]?.[i] || `#${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-[0.8rem] font-bold mb-2">
            <input
              type="checkbox"
              checked={skipHeader}
              onChange={e => setSkipHeader(e.target.checked)}
            />
            {t('upload_header_checkbox', lang)}
          </label>
        </div>
      )}

      <div role="status" aria-live="polite" className="min-h-[18px] mb-[10px]">
        {status && (
          <div
            className="text-[0.8rem] font-bold"
            style={{ color: status.ok ? 'var(--color-primary)' : 'var(--color-danger)' }}
          >
            {status.msg}
          </div>
        )}
        {!status && rawRows.length > 0 && colCount >= 2 && !columnsChosen && (
          <div className="text-[0.8rem] font-bold" style={{ color: 'var(--color-danger)' }}>
            {t('upload_error_pick_columns', lang)}
          </div>
        )}
        {!status && columnsChosen && (
          <div
            className="text-[0.8rem] font-bold"
            style={{ color: parsedWords.length >= 4 ? 'var(--color-primary)' : 'var(--color-danger)' }}
          >
            {parsedWords.length >= 4
              ? parsedWords.length + t('upload_parsed_count', lang)
              : t('upload_error_empty', lang)}
          </div>
        )}
      </div>

      {parsedWords.length > 0 && (
        <table className="w-full border-collapse text-[0.78rem] mb-3">
          <thead>
            <tr>
              <th className="border-b border-black/10 px-[6px] py-1 text-left font-bold">{t('preview_word', lang)}</th>
              <th className="border-b border-black/10 px-[6px] py-1 text-left font-bold">{t('preview_meaning', lang)}</th>
            </tr>
          </thead>
          <tbody>
            {parsedWords.slice(0, 8).map((w, i) => (
              <tr key={i}>
                <td className="border-b border-black/10 px-[6px] py-1">{w.word}</td>
                <td className="border-b border-black/10 px-[6px] py-1">{w.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Button
        disabled={parsedWords.length < 4}
        onClick={handleSave}
        aria-describedby={parsedWords.length < 4 ? 'save-hint' : undefined}
      >
        {t('upload_save_btn', lang)}
      </Button>
      {/* The button used to look fully live while doing nothing. */}
      {parsedWords.length < 4 && (
        <p id="save-hint" className="text-[0.78rem] mt-2" style={{ color: 'var(--ink-muted)' }}>
          {t('upload_save_hint', lang)}
        </p>
      )}
    </Card>
  )
}
```

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors (this also confirms Task 3's temporary `UploadScreen.tsx` mismatch, noted in Task 3, is now resolved).

- [ ] **Step 4: Run the full test suite**

Run: `npm test`
Expected: PASS (this task touches no `.test.ts` files, but confirms the rewrite didn't break `fileParser`'s consumers indirectly).

- [ ] **Step 5: Manually verify in the dev server**

Run: `npm run dev`, open the app, go to 단어장 추가 (Upload), and check:
1. Upload a 2-column CSV with a `단어,뜻` header (e.g. reuse an existing test fixture's content) → header checkbox should be pre-checked, preview should show only data rows, no column pickers shown.
2. Upload a 3+-column Japanese XLSX/CSV (word, part-of-speech, meaning) → column pickers should appear, pre-filled correctly, header checkbox behavior unchanged.
3. Create a small 2-column German CSV by hand (e.g. `Haus,집` / `Baum,나무`, no header) → uploads successfully, preview shows the German words (this was impossible before this plan).
4. Create a 3+-column German CSV (e.g. `#,Wort,Bedeutung`) → column pickers appear with both blank, save button stays disabled with the "pick columns" message until both are chosen manually.
5. Pick "Other" in the language dropdown, type a custom language, save, confirm no crash.
6. Confirm the existing "최소 4단어" disabled-save behavior still works.

- [ ] **Step 6: Commit**

```bash
git add src/components/screens/UploadScreen.tsx src/i18n/index.ts
git commit -m "feat: reactive column picker, header toggle, and language tag on upload screen"
```

---

### Task 6: Add language filter to `ListScreen.tsx`

**Files:**
- Modify: `src/components/screens/ListScreen.tsx`
- Modify: `src/i18n/index.ts` (add `list_filter_*` keys)

**Interfaces:**
- Consumes: `wordLanguageLabel` (Task 4), `WordList.language` (Task 4)

No automated test (see Global Constraints). Verified with `npx tsc --noEmit` plus manual browser testing.

- [ ] **Step 1: Add i18n keys**

In `src/i18n/index.ts`, `ko` block:

```ts
// OLD:
    list_manage_btn: '관리',
    list_manage_done: '완료',
    builtin_list_name: 'JLPT N4 단어',

// NEW:
    list_manage_btn: '관리',
    list_manage_done: '완료',
    list_filter_all_languages: '전체',
    list_filter_empty: '이 언어의 단어장이 없어요.',
    builtin_list_name: 'JLPT N4 단어',
```

`en` block:

```ts
// OLD:
    list_manage_btn: 'Edit',
    list_manage_done: 'Done',
    builtin_list_name: 'JLPT N4 Vocabulary',

// NEW:
    list_manage_btn: 'Edit',
    list_manage_done: 'Done',
    list_filter_all_languages: 'All',
    list_filter_empty: 'No word lists in this language yet.',
    builtin_list_name: 'JLPT N4 Vocabulary',
```

- [ ] **Step 2: Add the filter to `ListScreen.tsx`**

Edit the imports:

```tsx
// OLD:
import type { WordList } from '../../types'
import Card from '../ui/Card'

// NEW:
import type { WordList } from '../../types'
import { wordLanguageLabel } from '../../utils/wordLanguages'
import Card from '../ui/Card'
```

Edit the component body (add filter state and derived lists):

```tsx
// OLD:
export default function ListScreen() {
  const { lang, setScreen, setCurrentList } = useApp()
  // Bumped after a delete so the list re-reads storage without the
  // screen ping-pong that used to flash the Landing screen.
  const [version, setVersion] = useState(0)
  const lists = loadAllWordLists()
  const hasCustom = lists.some(l => !l.builtin)

  const [isManaging, setIsManaging] = useState(false)

// NEW:
export default function ListScreen() {
  const { lang, setScreen, setCurrentList } = useApp()
  // Bumped after a delete so the list re-reads storage without the
  // screen ping-pong that used to flash the Landing screen.
  const [version, setVersion] = useState(0)
  const lists = loadAllWordLists()
  const hasCustom = lists.some(l => !l.builtin)

  const [filterLanguage, setFilterLanguage] = useState<string | null>(null)
  const languagesPresent = Array.from(
    new Set(lists.map(l => l.language).filter((l): l is string => !!l))
  )
  const visibleLists = filterLanguage ? lists.filter(l => l.language === filterLanguage) : lists

  const [isManaging, setIsManaging] = useState(false)
```

Edit the render section (filter chips, empty states, and map source):

```tsx
// OLD:
        {lists.length === 0 && (
          <p className="text-[0.86rem] mb-4" style={{ color: 'var(--ink-muted)' }}>
            {t('list_empty', lang)}
          </p>
        )}

        {lists.map(list => (

// NEW:
        {languagesPresent.length >= 2 && (
          <div className="flex flex-wrap gap-2 mb-3">
            <button
              className={`list-manage-toggle${filterLanguage === null ? ' active' : ''}`}
              onClick={() => setFilterLanguage(null)}
            >
              {t('list_filter_all_languages', lang)}
            </button>
            {languagesPresent.map(code => (
              <button
                key={code}
                className={`list-manage-toggle${filterLanguage === code ? ' active' : ''}`}
                onClick={() => setFilterLanguage(code)}
              >
                {wordLanguageLabel(code, lang)}
              </button>
            ))}
          </div>
        )}

        {lists.length === 0 && (
          <p className="text-[0.86rem] mb-4" style={{ color: 'var(--ink-muted)' }}>
            {t('list_empty', lang)}
          </p>
        )}

        {lists.length > 0 && visibleLists.length === 0 && (
          <p className="text-[0.86rem] mb-4" style={{ color: 'var(--ink-muted)' }}>
            {t('list_filter_empty', lang)}
          </p>
        )}

        {visibleLists.map(list => (
```

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Run the full test suite**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Manually verify in the dev server**

With `npm run dev` running:
1. With only the builtin JLPT list (and no custom lists, or custom lists all tagged `ja`), confirm the filter row does NOT appear (only one distinct language present).
2. Upload one German list (via Task 5's UI) alongside the builtin Japanese list — confirm the filter row now shows "전체 / 일본어 / 독일어" (or "All / Japanese / German" in English UI), and clicking each filters the list correctly.
3. Confirm clicking a language with zero matching lists is unreachable (chips only ever render for languages that have ≥1 list) and that `list_filter_empty` only appears in the (currently unreachable but still correct) case where the filtered set is empty — no crash either way.
4. Confirm delete/manage flows still work correctly on the filtered subset.

- [ ] **Step 6: Commit**

```bash
git add src/components/screens/ListScreen.tsx src/i18n/index.ts
git commit -m "feat: add word-language filter to the list screen"
```

---

## Self-Review

**Spec coverage:**
- Column identification (2-col fixed, 3+-col hint+manual) → Tasks 1–3.
- Header-row handling via checkbox, seeded by a script-based guess → Task 1 (`guessHeaderRow`) + Task 5 (checkbox UI).
- Word-language tag, decoupled from parsing, fixed dropdown + free text → Task 4 (data) + Task 5 (UI).
- Builtin list tagged `ja` → Task 4.
- Language filter on `ListScreen` → Task 6.
- Backward compatibility (existing 2-col JP/KR files with headers) → covered by `guessHeaderRow` tests in Task 1 and the regression-equivalent `parseFile`/`rowsToWords` tests in Task 3.

**Placeholder scan:** No TBD/TODO markers; every step has complete, runnable code and exact commands.

**Type consistency:** `ColumnSelection` (Task 1) is reused verbatim by `analyzeTable` (Task 2), `rowsToWords` (Task 3), and `UploadScreen.tsx`'s inline `{ wordCol, meaningCol }` literal (Task 5) — same two field names throughout. `TableAnalysis`'s `wordCol`/`meaningCol`/`headerGuess` fields match what `UploadScreen.tsx` destructures from `analyzeTable`'s result in Task 5. `WordList.language` (Task 4) matches the `language` key set in `UploadScreen.tsx`'s `newList` object (Task 5) and read in `ListScreen.tsx` (Task 6).
