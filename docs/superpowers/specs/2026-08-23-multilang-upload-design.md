# Multi-Language Word List Upload — Design Spec
Date: 2026-08-23

## Overview

The previous upload pipeline (see `2026-08-21-smart-upload-design.md`) is explicitly Japanese-vocabulary-specific: `detectColumns()` picks the "word" column by Japanese-script density and the "meaning" column by Hangul density. A German (or any Latin-script) word column scores `ja: 0` everywhere, so detection always returns `null` and the file is rejected.

This spec removes the language assumption from column identification entirely, replacing script-based auto-detection with a **column-count-driven** rule, with script detection demoted to a best-effort *hint* rather than a requirement. It also adds a per-list "word language" tag, used only for display/filtering — completely decoupled from parsing.

Out of scope (unchanged from prior spec, still true): free-form prose extraction, clipboard paste, new file formats beyond CSV/XLSX/DOCX/PDF, mapping columns other than word/meaning (e.g. reading, example sentence), and meaning-language tracking (meaning is not tagged — only the word/source language is).

## Column Identification

`src/utils/fileParser.ts` changes:

- `parseFile(file): Promise<string[][]>` — now returns **raw rows**, not `Word[]`. All four branches (csv/xlsx/docx/pdf) stop calling `rowsToWords` themselves; that decision moves up to the caller, because it may now require user input.
- `analyzeTable(rows): { colCount, wordCol: number | null, meaningCol: number | null, headerGuess: boolean }` — new function, the entry point for deciding columns:
  - `colCount < 2` → `{ wordCol: null, meaningCol: null }` (unparseable, distinct error).
  - `colCount === 2` → **always** `wordCol: 0, meaningCol: 1` (left = word, right = meaning). No script detection, no reordering — this is a hard positional rule per product decision, even though it means a 2-column file with word/meaning swapped will parse "wrong" (the user corrects this by fixing their source file, not by the app guessing).
  - `colCount >= 3` → falls back to the existing `detectColumns()` script heuristic as a *best-effort guess*. If it returns a confident result, that's the default selection; if not, both columns are `null` and the UI must force a manual pick before the file can be saved.
- `guessHeaderRow(rows, cols): boolean` — new function, decides whether row 0 looks like a header, replacing the old per-row script filter (which is being removed because it silently discards non-Japanese/non-Korean word rows — the exact bug we're fixing). Heuristic: for each of the word/meaning columns, if the *rest* of the rows (excluding row 0) show a dominant script (avg Japanese score ≥ 0.3 for the word column, or avg Korean score ≥ 0.3 for the meaning column) that row 0's own cell in that column fails to match, guess `true`. If neither column has a dominant script (e.g. a German word column), this always guesses `false` — ambiguous cases default to *not* skipping, and the user corrects it manually via a checkbox.
- `rowsToWords(rows, cols: { wordCol, meaningCol }, skipFirstRow): Word[]` — new **exported, parameterized** replacement for the old private `rowsToWords`. No script filtering at all — a row survives if its word and meaning cells are both non-empty after trimming. `skipFirstRow` drops `rows[0]` before mapping.

`scriptScore`, `detectColumns`, and `groupIntoGrid` are unchanged — they're still used (as a hint, not a gate) by `analyzeTable`/`guessHeaderRow`.

## UI Changes

`src/components/screens/UploadScreen.tsx`:

- On file select: `parseFile` → raw rows → `analyzeTable` seeds `wordCol`/`meaningCol`/`skipHeader` state.
- If `colCount >= 3`: two `<select>` dropdowns ("word column" / "meaning column") are shown, pre-filled with the detected guess when available, each option labeled with that column's row-0 cell as a hint (`rows[0][i] || '#'+(i+1)`). A column already picked for one dropdown is disabled in the other.
- A single checkbox ("first row is a header — exclude it") is always shown once a file is loaded, seeded from `headerGuess`, freely togglable.
- `parsedWords` is derived reactively (`useMemo`) from `rawRows` + `wordCol` + `meaningCol` + `skipHeader`, so toggling the checkbox or changing a dropdown updates the preview table and count immediately — no re-parsing the file.
- New "word language" `<select>` (always visible, independent of file state): Japanese / German / English / French / Spanish / Chinese / Other. Picking "Other" reveals a free-text input. This value is saved as `WordList.language` and never influences parsing.

## Data Model

`src/types/index.ts`: `WordList` gains `language?: string` — either one of the fixed codes (`'ja' | 'de' | 'en' | 'fr' | 'es' | 'zh'`) or an arbitrary free-text string when the user picked "Other". Optional, so existing stored lists (no `language`) remain valid.

`src/utils/wordLanguages.ts` (new file): exports the fixed code list and a `wordLanguageLabel(code, lang)` helper that looks up the i18n label for a known code or echoes back an unrecognized string (free text) as-is.

`src/data/builtinWords.ts`: `getBuiltinList()` now sets `language: 'ja'`.

## List Filtering

`src/components/screens/ListScreen.tsx`: when 2+ distinct `language` values are present across all lists, render a row of filter chips ("All" + one per language present, using `wordLanguageLabel`). Selecting one filters the rendered list; lists with no `language` set only ever appear under "All". Filtering everything out under a specific language (impossible in practice since the chip only appears for languages that have ≥1 list, but kept for correctness) shows a distinct "no lists in this language" message rather than the "no lists at all" empty state.

## Backward Compatibility

- Existing 2-column Japanese/Korean CSV/XLSX/DOCX files must keep parsing correctly: the header-row guess must still fire for `단어,뜻` and `単語,意味` style headers (verified by the two `guessHeaderRow` cases mirroring the old regression tests).
- Existing saved `WordList`s without a `language` field continue to load and play; they just don't participate in language filtering.
- The 2-column "swapped order" auto-correction (`뜻,단어` → still parsed correctly) that the old `detectColumns`-based `parseFile` provided is **intentionally dropped** for the 2-column case — this is a deliberate simplification, not an oversight, per the column-count-driven rule above.

## Testing

- `analyzeTable`: 2-column fixed positional rule (including the now-"wrong" swapped-order case, asserted as staying `wordCol: 0`), 3+-column delegating to `detectColumns`, 3+-column returning `null` columns when no script pattern exists (e.g. German + extra column), `colCount < 2`.
- `guessHeaderRow`: the two existing header-row regression fixtures (`단어,뜻` and `単語,意味`), a German-word case (expect `false`, since there's no dominant script to break), and a single-row table (expect `false`).
- `rowsToWords`: header-skip on/off, empty-cell filtering, and a German-word fixture proving script is no longer required to keep a row.
- `parseFile`: updated to assert raw `string[][]` output for CSV and XLSX instead of `Word[]`.
- Manual verification in-browser: upload a 2-column German CSV, a 3+-column Japanese XLSX (confirm pre-filled guess still works), a 3+-column German file (confirm forced manual pick), and check the language filter appears/behaves correctly on the list screen once 2+ languages exist.
