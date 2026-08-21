# Smart Word List Upload — Design Spec
Date: 2026-08-21

## Overview
Currently `parseFile()` (`src/utils/fileParser.ts`) assumes a rigid 2-column layout for CSV/XLSX (column 0 = word, column 1 = meaning, first row = header, skipped positionally) and requires DOCX to contain an HTML `<table>`. Any deviation — reordered columns, extra columns (part of speech, examples, furigana), or PDF input — fails to parse.

This spec adds **script-based automatic column detection** so users can upload CSV/XLSX files with reordered or extra columns, and adds **PDF support** (table-layout PDFs), without requiring any backend, API key, or per-upload cost. The app stays a fully static client-side site.

Scope is explicitly Japanese-vocabulary-specific (this app is a JLPT vocab app — `builtin_list_name: 'JLPT N4 단어'` — not a general multi-language tool). The detection logic is isolated in one function so it could later be parameterized for other languages, but no such generalization is built now (YAGNI).

Out of scope: free-form prose documents (word/meaning embedded in sentences), clipboard paste, an in-UI column-reselection override, and any LLM/AI-based extraction.

## Column Auto-Detection Algorithm

New code in `src/utils/fileParser.ts`:

```ts
function scriptScore(s: string): { ja: number; ko: number; kanji: number }
```
Computes, over the characters of `s`, the fraction that fall in:
- `ja`: Hiragana (`぀-ゟ`) + Katakana (`゠-ヿ`) + Kanji (`一-鿿`) ranges
- `kanji`: Kanji range only (subset of `ja`, tracked separately for tie-breaking)
- `ko`: Hangul (`가-힣`) range

```ts
function detectColumns(rows: string[][]): { wordCol: number; meaningCol: number } | null
```
- For each column index present across `rows`, average the `scriptScore` of its non-empty cells.
- `wordCol` = column with the highest average `ja` score; ties broken by higher average `kanji` ratio (prefers a real word column over a pure-kana furigana/reading column).
- `meaningCol` = column (excluding `wordCol`) with the highest average `ko` score.
- If the best `ja` score or the best `ko` score falls below a threshold (0.3), return `null` — signals detection failure.

`rowsToWords(rows)` changes from positional `r[0]`/`r[1]` to using `detectColumns`'s result. It keeps a row only if the word cell contains at least one Japanese-script character. This single content-based filter replaces the old `slice(1)` positional header skip — header rows (e.g. "단어", "뜻", "품사") contain no Japanese characters and are dropped naturally, as are blank rows.

If `detectColumns` returns `null`, `parseFile` returns an empty array (existing callers already treat `words.length < 4` as the "couldn't parse" case shown to the user).

This same `detectColumns` + `rowsToWords` pipeline is used for CSV, XLSX, DOCX-table, and the new PDF path — one shared implementation.

## PDF Support

Add `pdfjs-dist` as a new dependency, dynamically imported (`await import('pdfjs-dist')`) inside the `pdf` branch of `parseFile`, matching the existing lazy-load pattern used for `mammoth`.

Flow, per page:
1. Call `getTextContent()` to get text items with x/y position data.
2. Group items into rows: items whose y-coordinates fall within a small tolerance of each other belong to the same row (sorted top-to-bottom).
3. Within a row, sort items left-to-right by x-coordinate; split into cells at gaps where the horizontal space between consecutive items exceeds a threshold (heuristic column-boundary detection based on whitespace runs).
4. Collect all pages' rows into one `string[][]` grid and pass it through the existing `detectColumns` + `rowsToWords` pipeline.

**Known limitations** (accepted, not solved by this spec): merged table cells, multi-column page layouts, and scanned/image-only PDFs (no text layer) may not parse correctly. These fail through the same empty-result path as any other unparseable file — no special-cased error.

## UI / Error Handling

`src/components/screens/UploadScreen.tsx`:
- File input `accept` attribute gains `.pdf`.
- New i18n key `upload_error_no_words` (ko/en):
  - ko: "일본어 단어와 뜻을 찾지 못했어요. 파일 형식을 확인해주세요."
  - en: "Couldn't find Japanese words and meanings. Please check the file format."
- `UploadScreen`'s existing `words.length < 4` check in `handleFile` is refined: when `words.length === 0` (column detection found nothing at all), show `upload_error_no_words`; when `0 < words.length < 4` (some valid pairs found, just too few), keep the existing `upload_error_empty` message. `upload_error_type` is unchanged, still used only for genuinely unsupported file extensions (the `throw` path in `parseFile`).
- No new column-override UI. The existing preview table (already rendered from `parsedWords`) is the user's chance to catch a misdetection before saving — if the preview looks wrong, they cancel and fix the source file. A manual column-reselection control is explicitly deferred to a future iteration if it turns out to be needed.

## Backward Compatibility

Existing simple 2-column CSV/XLSX/DOCX files (word in col 0, meaning in col 1, optional header row) must continue to parse correctly under the new detection logic — this is a hard requirement, not just a nice-to-have, since it's the primary format in current use.

## Testing

- Unit tests for `scriptScore` and `detectColumns`: pure Japanese/Korean columns, reordered columns, extra non-matching columns (e.g. English/numeric), no-header vs header row, ambiguous/no-Japanese-column input (expect `null`).
- `rowsToWords` regression test against the existing simple 2-column fixture to confirm no behavior change for the common case.
- Manual verification in-browser (per project convention of testing UI changes live): upload a reordered-column XLSX, a multi-column CSV, and a table-layout PDF; confirm the preview table shows correct word/meaning pairs.
