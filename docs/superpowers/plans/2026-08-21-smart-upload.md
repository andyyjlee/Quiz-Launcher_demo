# Smart Word List Upload Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users upload CSV/XLSX files with reordered or extra columns, and table-layout PDF files, and have Japanese words + Korean meanings auto-detected without any fixed column position.

**Architecture:** Add script-based (Unicode range) column detection to `src/utils/fileParser.ts` that scores each column by Japanese-script and Hangul content, replacing the current hardcoded "column 0 = word, column 1 = meaning" assumption. Reuse this detection for a new PDF branch that reconstructs a row/column text grid from PDF glyph positions via `pdfjs-dist`. No backend, no API calls — everything runs client-side, same as the existing CSV/XLSX/DOCX parsers.

**Tech Stack:** TypeScript, Vite, React. New deps: `pdfjs-dist` (runtime, PDF text extraction), `vitest` (dev, this project has no test runner yet).

## Global Constraints

- Spec: `docs/superpowers/specs/2026-08-21-smart-upload-design.md` — read it if anything below is unclear.
- Fully static/client-side. No backend, no API key, no LLM calls. (Spec: Overview)
- Japanese-only detection, hardcoded — no multi-language parameterization in this iteration. (Spec: Overview)
- Existing simple 2-column CSV/XLSX/DOCX files (word col 0, meaning col 1, optional header) MUST keep working after this change — hard regression requirement. (Spec: Backward Compatibility)
- No new column-reselection UI. The existing preview table is the only pre-save check. (Spec: UI / Error Handling)
- Detection threshold constant: `0.3` average script-ratio per column, used to decide "no valid column found". (Spec: Column Auto-Detection Algorithm)

---

### Task 1: Vitest setup + `scriptScore` / `detectColumns`

**Files:**
- Modify: `package.json` (add `vitest` devDependency, add `test` script)
- Modify: `vite.config.ts` (switch to `vitest/config`, add `test` block)
- Modify: `src/utils/fileParser.ts` (add `scriptScore`, `detectColumns`)
- Create: `src/utils/fileParser.test.ts`

**Interfaces:**
- Produces (exported from `src/utils/fileParser.ts`):
  - `scriptScore(s: string): { ja: number; ko: number; kanji: number }`
  - `detectColumns(rows: string[][]): { wordCol: number; meaningCol: number } | null`
  - `npm test` runs the whole vitest suite once (no watch).

- [ ] **Step 1: Install vitest**

```bash
npm install -D vitest
```

- [ ] **Step 2: Add the `test` script to `package.json`**

In `package.json`, in `"scripts"`, add (alongside the existing `dev`/`build`/`preview` entries):

```json
"test": "vitest run"
```

- [ ] **Step 3: Switch `vite.config.ts` to `vitest/config`**

Replace the full contents of `vite.config.ts` with:

```ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
  },
})
```

- [ ] **Step 4: Write the failing tests**

Create `src/utils/fileParser.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { scriptScore, detectColumns } from './fileParser'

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
```

- [ ] **Step 5: Run the tests to verify they fail**

Run: `npx vitest run src/utils/fileParser.test.ts`
Expected: FAIL — `scriptScore` and `detectColumns` are not exported from `./fileParser` (module has no such exports yet).

- [ ] **Step 6: Implement `scriptScore` and `detectColumns`**

In `src/utils/fileParser.ts`, add these exports (near the top of the file, after the existing imports):

```ts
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
      const cell = row[c]
      if (!cell || !cell.trim()) continue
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

  let wordCol = 0
  for (let c = 1; c < avg.length; c++) {
    const cur = avg[c]
    const best = avg[wordCol]
    if (cur.ja > best.ja || (cur.ja === best.ja && cur.kanji > best.kanji)) wordCol = c
  }
  if (avg[wordCol].ja < DETECTION_THRESHOLD) return null

  let meaningCol = -1
  for (let c = 0; c < avg.length; c++) {
    if (c === wordCol) continue
    if (meaningCol === -1 || avg[c].ko > avg[meaningCol].ko) meaningCol = c
  }
  if (meaningCol === -1 || avg[meaningCol].ko < DETECTION_THRESHOLD) return null

  return { wordCol, meaningCol }
}
```

- [ ] **Step 7: Run the tests to verify they pass**

Run: `npx vitest run src/utils/fileParser.test.ts`
Expected: PASS — all 8 tests green.

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json vite.config.ts src/utils/fileParser.ts src/utils/fileParser.test.ts
git commit -m "feat: add script-based column detection for word list uploads"
```

---

### Task 2: Wire `rowsToWords` to auto-detected columns

**Files:**
- Modify: `src/utils/fileParser.ts:5-13` (the `rowsToWords` function)
- Modify: `src/utils/fileParser.test.ts` (append tests)

**Interfaces:**
- Consumes: `detectColumns(rows: string[][]): { wordCol: number; meaningCol: number } | null` and `scriptScore(s: string): { ja: number; ko: number; kanji: number }` from Task 1.
- Produces: `rowsToWords(rows: string[][]): Word[]` (unexported, used internally by `parseFile`) — now column-order-agnostic and no longer relies on a positional header skip.

- [ ] **Step 1: Write the failing tests**

Append to `src/utils/fileParser.test.ts`:

```ts
import { parseFile } from './fileParser'

// rowsToWords itself isn't exported (internal to parseFile's CSV/XLSX/DOCX/PDF
// branches), so these tests exercise it indirectly through a CSV File — the
// thinnest public entry point that reaches it.
function csvFile(text: string): File {
  return new File([text], 'test.csv', { type: 'text/csv' })
}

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

  it('returns an empty array when no Japanese/Korean columns are found', async () => {
    const csv = 'word,meaning\napple,fruit\nbanana,fruit\n'
    const words = await parseFile(csvFile(csv))
    expect(words).toEqual([])
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/utils/fileParser.test.ts`
Expected: FAIL on the new `describe('CSV parsing via parseFile...')` tests — `rowsToWords` still uses `r[0]`/`r[1]` and `slice(1)`, so the reordered-column and no-header cases produce wrong results.

- [ ] **Step 3: Update `rowsToWords`**

In `src/utils/fileParser.ts`, replace the existing `rowsToWords` function:

```ts
function rowsToWords(rows: string[][]): Word[] {
  return rows
    .slice(1)
    .map(r => ({
      word:    (r[0] != null ? String(r[0]) : '').trim(),
      meaning: (r[1] != null ? String(r[1]) : '').trim(),
    }))
    .filter(w => w.word && w.meaning)
}
```

with:

```ts
function rowsToWords(rows: string[][]): Word[] {
  const cols = detectColumns(rows)
  if (!cols) return []
  const { wordCol, meaningCol } = cols
  return rows
    .map(r => ({
      word:    (r[wordCol] != null ? String(r[wordCol]) : '').trim(),
      meaning: (r[meaningCol] != null ? String(r[meaningCol]) : '').trim(),
    }))
    .filter(w => w.word && w.meaning && scriptScore(w.word).ja > 0)
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/utils/fileParser.test.ts`
Expected: PASS — all tests green, including the new CSV-via-`parseFile` cases.

- [ ] **Step 5: Commit**

```bash
git add src/utils/fileParser.ts src/utils/fileParser.test.ts
git commit -m "feat: make rowsToWords column-order-agnostic via auto-detection"
```

---

### Task 3: `groupIntoGrid` — PDF text-item clustering

**Files:**
- Modify: `src/utils/fileParser.ts` (add `PositionedText` interface, `groupIntoGrid`)
- Modify: `src/utils/fileParser.test.ts` (append tests)

**Interfaces:**
- Produces (exported from `src/utils/fileParser.ts`):
  - `interface PositionedText { str: string; x: number; y: number; width: number }`
  - `groupIntoGrid(items: PositionedText[], yTolerance?: number, xGap?: number): string[][]`
- This is a pure function with no dependency on `pdfjs-dist` — it operates on plain `{str, x, y, width}` objects so it's testable without a real PDF file. Task 4 is what wires actual `pdfjs-dist` output into this shape.

- [ ] **Step 1: Write the failing tests**

Append to `src/utils/fileParser.test.ts`:

```ts
import { groupIntoGrid, type PositionedText } from './fileParser'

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
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/utils/fileParser.test.ts`
Expected: FAIL — `groupIntoGrid` and `PositionedText` are not exported from `./fileParser` yet.

- [ ] **Step 3: Implement `groupIntoGrid`**

In `src/utils/fileParser.ts`, add (after the `detectColumns` function):

```ts
export interface PositionedText {
  str: string
  x: number
  y: number
  width: number
}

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
        cellText += ' '
      }
      cellText += item.str
      prevEnd = item.x + item.width
    }
    if (cellText) cells.push(cellText.trim())
    return cells
  })
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/utils/fileParser.test.ts`
Expected: PASS — all tests green.

- [ ] **Step 5: Commit**

```bash
git add src/utils/fileParser.ts src/utils/fileParser.test.ts
git commit -m "feat: add groupIntoGrid for reconstructing table rows/cols from PDF text positions"
```

---

### Task 4: Wire PDF parsing into `parseFile`

**Files:**
- Modify: `package.json` (add `pdfjs-dist` dependency)
- Modify: `src/utils/fileParser.ts` (add `parsePdf`, add `pdf` branch to `parseFile`)

**Interfaces:**
- Consumes: `groupIntoGrid` (Task 3), `rowsToWords` (Task 2), both already in this file.
- Produces: `parseFile(file: File): Promise<Word[]>` now also accepts files with a `.pdf` extension.

- [ ] **Step 1: Install pdfjs-dist**

```bash
npm install pdfjs-dist
```

- [ ] **Step 2: Add the PDF branch to `parseFile`**

In `src/utils/fileParser.ts`, add this function (after `groupIntoGrid`, before `parseFile`):

```ts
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
```

Then, in `parseFile`, add the `pdf` case right before the final `throw new Error('unsupported file type')`:

```ts
  if (ext === 'pdf') {
    return parsePdf(file)
  }

  throw new Error('unsupported file type')
```

- [ ] **Step 3: Type-check the project**

Run: `npx tsc --noEmit`
Expected: no errors. If `pdfjs-dist`'s shipped types don't line up with the `content.items` cast, adjust the cast in `parsePdf` (the shape needed is just `{ str, transform: number[], width }` per item) until this passes — do not loosen it to `any` for the whole function, keep the `as` cast scoped to the one line.

- [ ] **Step 4: Manual smoke test (no automated PDF fixture in this task)**

There's no unit test in this step because generating a binary PDF fixture is out of proportion to this task — `groupIntoGrid`'s logic is already covered in Task 3, and `parsePdf` is a thin glue function. Manual, real-file verification happens in Task 6.

Run: `npm run build`
Expected: build succeeds (confirms the dynamic `import('pdfjs-dist')` and worker URL resolve correctly under Vite's production bundler, not just dev).

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json src/utils/fileParser.ts
git commit -m "feat: parse table-layout PDF word lists via pdfjs-dist"
```

---

### Task 5: UI wiring — accept PDF, new error message

**Files:**
- Modify: `src/i18n/index.ts:43` (ko block) and `:154` (en block) — add `upload_error_no_words`; also modify `upload_choose_file` at `:45` and `:156`
- Modify: `src/components/screens/UploadScreen.tsx:19-38` (`handleFile`) and `:82` (file input `accept`)

**Interfaces:**
- Consumes: `parseFile(file: File): Promise<Word[]>` (Tasks 1-4) — relies on it returning `[]` (not throwing) when column detection fails on a structurally-readable file, and still throwing only for genuinely unsupported extensions.
- Produces: no new exports; this is the UI-facing leaf of the feature.

- [ ] **Step 1: Add the new i18n key and update the file-picker label**

In `src/i18n/index.ts`, in the `ko` block, change line 43-45 from:

```ts
    upload_error_type: '파일을 읽을 수 없습니다. csv, xlsx, docx 파일과 형식을 확인해주세요.',
    upload_error_name: '단어장 이름을 입력해주세요.',
    upload_choose_file: '📄 파일 선택 (CSV · XLSX · DOCX)',
```

to:

```ts
    upload_error_type: '파일을 읽을 수 없습니다. csv, xlsx, docx, pdf 파일과 형식을 확인해주세요.',
    upload_error_no_words: '일본어 단어와 뜻을 찾지 못했어요. 파일 형식을 확인해주세요.',
    upload_error_name: '단어장 이름을 입력해주세요.',
    upload_choose_file: '📄 파일 선택 (CSV · XLSX · DOCX · PDF)',
```

In the `en` block, change line 154-156 from:

```ts
    upload_error_type: 'Could not read the file. Please check it is a csv, xlsx, or docx file in the right format.',
    upload_error_name: 'Please enter a word list name.',
    upload_choose_file: '📄 Choose a file (CSV · XLSX · DOCX)',
```

to:

```ts
    upload_error_type: 'Could not read the file. Please check it is a csv, xlsx, docx, or pdf file in the right format.',
    upload_error_no_words: "Couldn't find Japanese words and meanings. Please check the file format.",
    upload_error_name: 'Please enter a word list name.',
    upload_choose_file: '📄 Choose a file (CSV · XLSX · DOCX · PDF)',
```

- [ ] **Step 2: Update `UploadScreen.tsx`'s file input to accept PDF**

In `src/components/screens/UploadScreen.tsx`, change:

```tsx
          accept=".csv,.xlsx,.xls,.docx"
```

to:

```tsx
          accept=".csv,.xlsx,.xls,.docx,.pdf"
```

- [ ] **Step 3: Split the "too few words" branch on `words.length === 0`**

In `src/components/screens/UploadScreen.tsx`, change:

```ts
      const words = await parseFile(file)
      if (words.length < 4) {
        setStatus({ msg: t('upload_error_empty', lang), ok: false })
        return
      }
```

to:

```ts
      const words = await parseFile(file)
      if (words.length === 0) {
        setStatus({ msg: t('upload_error_no_words', lang), ok: false })
        return
      }
      if (words.length < 4) {
        setStatus({ msg: t('upload_error_empty', lang), ok: false })
        return
      }
```

- [ ] **Step 4: Type-check and build**

Run: `npx tsc --noEmit && npm run build`
Expected: no errors, build succeeds.

- [ ] **Step 5: Run the full test suite**

Run: `npm test`
Expected: PASS — all tests from Tasks 1-3 still green.

- [ ] **Step 6: Commit**

```bash
git add src/i18n/index.ts src/components/screens/UploadScreen.tsx
git commit -m "feat: accept PDF uploads and show a clearer no-words-found message"
```

---

### Task 6: Manual browser verification

**Files:** none (verification only — fix-forward into the relevant task's files if something's broken, then re-commit there, don't create a new commit here unless a fix was needed)

No interfaces — this task confirms the feature works end-to-end in a real browser, since automated tests in this plan use synthetic data (Task 4, Step 4 explains why there's no automated PDF fixture).

- [ ] **Step 1: Start the dev server**

Run: `npm run dev`
Expected: Vite prints a local URL (e.g. `http://localhost:5173`).

- [ ] **Step 2: Prepare three test files**

Using the scratchpad directory, create:
- `simple.csv` — the existing supported shape (word col 0, meaning col 1), e.g.:
  ```
  단어,뜻
  食べる,먹다
  飲む,마시다
  見る,보다
  聞く,듣다
  ```
- `reordered.csv` — extra + swapped columns, e.g.:
  ```
  번호,뜻,품사,단어
  1,먹다,동사,食べる
  2,마시다,동사,飲む
  3,보다,동사,見る
  4,듣다,동사,聞く
  ```
- A table-layout PDF containing the same word/meaning pairs as `reordered.csv`, in a table with at least one extra column (e.g. export the reordered table from a spreadsheet app to PDF, or construct one any convenient way — the point is it must be a real text-layer PDF with a visible table, not a scanned image).

- [ ] **Step 3: Verify in the browser**

Navigate to the app, go to the upload screen, and for each of the three files:
1. Choose the file.
2. Confirm the status line shows "N개 단어를 찾았습니다" (or the English equivalent) with the correct count.
3. Confirm the preview table shows the correct Japanese word in the left column and the correct Korean meaning in the right column, for every row — not the "번호"/"품사" filler columns, and not swapped.
4. For `reordered.csv` and the PDF, confirm the result matches `simple.csv`'s pairs (same 4 words/meanings, just re-derived from a differently-shaped source).

- [ ] **Step 4: Verify the negative case**

Upload a CSV with no Japanese content at all (e.g. `word,meaning\napple,fruit\n`). Confirm the status line shows the new "찾지 못했어요" / "Couldn't find" message, not the old "4개 필요" message (since 0 words were found, not 1-3).

- [ ] **Step 5: If anything is wrong, fix it in the relevant task's file and re-run that task's tests before re-verifying here.** If everything passes, no commit is needed for this task.
