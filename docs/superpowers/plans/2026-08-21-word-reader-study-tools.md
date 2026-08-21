# Word Reader Study Tools Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add three study tools to the "list open" view of `WordReaderScreen` — a hide/show-meaning toggle, a shuffle toggle with reshuffle, and a per-word "known" checkbox with a hide-known filter and reset — as specified in `docs/superpowers/specs/2026-08-21-word-reader-study-tools-design.md`.

**Architecture:** All new UI state lives as local `useState` in `WordReaderScreen.tsx` (no new hook/context — see spec's "Component Approach"). Reordering reuses the existing `shuffle` utility in `src/utils/shuffle.ts` (already used by `src/hooks/useGameLogic.ts` for quiz-answer randomization — Task 1 discovered this during implementation and added test coverage for it instead of introducing a duplicate). Known-word marks are persisted per list ID via three new functions in `storage.ts`, following the exact pattern already used by `loadAllProgress`/`getProgress`/`saveProgress`/`deleteProgress`.

**Tech Stack:** React 18 + TypeScript, Vite, Tailwind (via `@apply` in `src/index.css`), Vitest for the one pure-logic unit test.

## Global Constraints

- Static client-side app only — no backend, no API calls, no new dependencies.
- Word identity key for persistence is `Word['word']` (string), matching the existing `wrongwords` storage convention in `storage.ts`.
- `meaningHidden`, `shuffled`, `hideKnown` are session-only (reset whenever a new list is opened from the picker); `knownWords` is the only piece persisted to `localStorage`, per list ID.
- i18n substitution follows the existing pattern exactly: `t(key, lang).replace('{placeholder}', String(value))` — see `GameScreen.tsx:203`, `LandingScreen.tsx:112`, `StartScreen.tsx:90`. There is no templating engine in `t()` itself.
- Confirmation dialogs reuse the existing global `.modal-overlay.modal-overlay--fixed` / `.modal-panel` / `.modal-title` / `.modal-body` / `.modal-actions` CSS (defined in `src/index.css:339-393`) and the `Button` component's `plain`/`danger` variants — mirror `ListScreen.tsx`'s delete-confirm block exactly (lines 66-94), not `GameScreen.tsx`'s (which uses the non-`--fixed` overlay because it has its own positioned wrapper).
- Toggle buttons reuse the existing `ModeButton` component (`src/components/ui/ModeButton.tsx`) for visual consistency with other toggles in the app (e.g. category/mode selectors).
- Per the spec's Testing section: only the pure `shuffle` utility gets an automated unit test (matches the project's existing pattern — `fileParser.test.ts` only tests pure functions; `storage.ts` has zero test coverage today because it depends on `localStorage`, and `vite.config.ts` runs tests in `environment: 'node'` with no DOM/localStorage polyfill). Everything else is verified manually in the browser, per this project's established convention for UI changes.

---

### Task 1: Add test coverage for the existing `shuffle` utility

**Note (added after Task 1 was first attempted):** the original version of this
task called for *creating* a new `shuffleArray` utility. During implementation
it turned out `src/utils/shuffle.ts` already exports a `shuffle<T>(arr: T[]): T[]`
function — a Fisher–Yates shuffle already consumed by `src/hooks/useGameLogic.ts`
for quiz-answer randomization. The first attempt overwrote that file with a
duplicate `shuffleArray` function, which deleted the `shuffle` export and broke
`useGameLogic.ts`'s import (confirmed via `npx tsc --noEmit`:
`error TS2305: Module '"../utils/shuffle"' has no exported member 'shuffle'`).
That commit was corrected before proceeding. This task is revised below to
reuse the existing function and just add the test coverage it never had.

**Files:**
- Test: `src/utils/shuffle.test.ts` (create)

**Interfaces:**
- Consumes: the existing `shuffle<T>(arr: T[]): T[]` function already exported
  from `src/utils/shuffle.ts`. **Do not rename, move, or modify this
  function or its export** — `src/hooks/useGameLogic.ts` imports it and must
  keep working unchanged.
- Produces: no new exports. This task adds test coverage only.

- [ ] **Step 1: Write tests for the existing implementation**

Create `src/utils/shuffle.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { shuffle } from './shuffle'

describe('shuffle', () => {
  it('returns an array with the same length', () => {
    const input = [1, 2, 3, 4, 5]
    expect(shuffle(input)).toHaveLength(5)
  })

  it('returns an array with the same elements (order-independent)', () => {
    const input = ['a', 'b', 'c', 'd']
    const result = shuffle(input)
    expect([...result].sort()).toEqual([...input].sort())
  })

  it('does not mutate the input array', () => {
    const input = [1, 2, 3, 4, 5]
    const original = [...input]
    shuffle(input)
    expect(input).toEqual(original)
  })

  it('returns a new array reference, not the same one', () => {
    const input = [1, 2, 3]
    expect(shuffle(input)).not.toBe(input)
  })

  it('handles an empty array', () => {
    expect(shuffle([])).toEqual([])
  })

  it('handles a single-element array', () => {
    expect(shuffle([1])).toEqual([1])
  })
})
```

- [ ] **Step 2: Run the test and confirm it passes**

Run: `npx vitest run src/utils/shuffle.test.ts`
Expected: PASS — 6 tests passed. This is testing pre-existing, already-correct
code, so there is no RED phase here. If any test fails, stop and report
BLOCKED — it means `shuffle` behaves differently than assumed, and its
existing consumer (`src/hooks/useGameLogic.ts`) needs to be checked before
anything else proceeds.

- [ ] **Step 3: Run the full test suite to confirm no regressions**

Run: `npm test`
Expected: PASS — all existing tests plus the new `shuffle.test.ts` tests pass.

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors. This confirms `src/hooks/useGameLogic.ts`'s existing
`import { shuffle } from '../utils/shuffle'` still resolves — this task must
not touch `shuffle.ts`'s exports.

- [ ] **Step 5: Commit**

```bash
git add src/utils/shuffle.test.ts
git commit -m "test: add coverage for the existing shuffle utility"
```

---

### Task 2: Known-words storage + i18n keys

**Files:**
- Modify: `src/utils/storage.ts` (insert after the `// Progress` block, which currently ends at line 67, right before `// Scores` at line 69)
- Modify: `src/i18n/index.ts` (insert after `untitled_list` in both the `ko` block, currently line 69, and the `en` block, currently line 182)

**Interfaces:**
- Produces: `loadKnownWords(listId: string): Set<string>`, `saveKnownWords(listId: string, known: Set<string>): void`, `clearKnownWords(listId: string): void` — all exported from `src/utils/storage.ts`.
- Produces: i18n keys `word_reader_hide_meaning`, `word_reader_shuffle`, `word_reader_reshuffle`, `word_reader_known_progress`, `word_reader_hide_known`, `word_reader_all_known`, `word_reader_show_all`, `word_reader_reset_known`, `word_reader_reset_confirm` — available via `t(key, lang)` in both `ko` and `en`.

- [ ] **Step 1: Add known-words storage functions**

In `src/utils/storage.ts`, insert this block immediately after the `Progress` section (after the closing `}` of `deleteProgress`, i.e. after current line 67, before the `// Scores` comment):

```ts

// Known words (per-list "I've memorized this" marks, persisted across sessions)
const KNOWN_WORDS_KEY = 'vocabgame_knownwords_v1'
function loadAllKnownWords(): Record<string, string[]> {
  try { return JSON.parse(localStorage.getItem(KNOWN_WORDS_KEY) ?? 'null') || {} }
  catch { return {} }
}
function saveAllKnownWords(all: Record<string, string[]>) {
  try { localStorage.setItem(KNOWN_WORDS_KEY, JSON.stringify(all)) } catch { /* noop */ }
}
export function loadKnownWords(listId: string): Set<string> {
  return new Set(loadAllKnownWords()[listId] ?? [])
}
export function saveKnownWords(listId: string, known: Set<string>) {
  const all = loadAllKnownWords()
  all[listId] = [...known]
  saveAllKnownWords(all)
}
export function clearKnownWords(listId: string) {
  const all = loadAllKnownWords()
  delete all[listId]
  saveAllKnownWords(all)
}
```

- [ ] **Step 2: Add i18n keys (ko)**

In `src/i18n/index.ts`, in the `ko` block, insert immediately after the line `untitled_list: '이름 없는 단어장',` (currently line 69) and before `score_label: 'SCORE',`:

```ts
    word_reader_hide_meaning: '뜻 가리기',
    word_reader_shuffle: '랜덤 순서',
    word_reader_reshuffle: '다시 섞기',
    word_reader_known_progress: '{done}/{total} 암기완료',
    word_reader_hide_known: '암기한 단어 숨기기',
    word_reader_all_known: '모든 단어를 암기했어요! 🎉',
    word_reader_show_all: '숨기기 끄기',
    word_reader_reset_known: '전체 초기화',
    word_reader_reset_confirm: '암기 표시를 모두 지울까요?',
```

- [ ] **Step 3: Add i18n keys (en)**

In the `en` block, insert immediately after the line `untitled_list: 'Untitled List',` (currently line 182) and before `score_label: 'SCORE',`:

```ts
    word_reader_hide_meaning: 'Hide meanings',
    word_reader_shuffle: 'Shuffle',
    word_reader_reshuffle: 'Reshuffle',
    word_reader_known_progress: '{done}/{total} known',
    word_reader_hide_known: 'Hide known words',
    word_reader_all_known: "You've memorized every word! 🎉",
    word_reader_show_all: 'Show all',
    word_reader_reset_known: 'Reset progress',
    word_reader_reset_confirm: 'Clear all memorized marks?',
```

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors (these are additive changes to already-valid files; this just confirms no typo broke the object literal or function signatures).

- [ ] **Step 5: Commit**

```bash
git add src/utils/storage.ts src/i18n/index.ts
git commit -m "feat: add known-words storage and word reader i18n keys"
```

---

### Task 3: Hide-meaning and shuffle toolbar

**Files:**
- Modify: `src/components/screens/WordReaderScreen.tsx` (full rewrite of the file's contents — it's 77 lines, small enough to replace wholesale)
- Modify: `src/index.css` (add toolbar/reshuffle/masked-meaning styles after the existing `.word-reader-meaning` rule, currently ending at line 925; add two selectors to the shared `:focus-visible` list at lines 405-418)

**Interfaces:**
- Consumes: the existing `shuffle` function from `../../utils/shuffle` (test-covered by Task 1; do not modify it — `useGameLogic.ts` also depends on it).
- Produces: no new exports — this is a leaf screen component. Task 4 will further modify this same file.

- [ ] **Step 1: Replace `src/components/screens/WordReaderScreen.tsx`**

```tsx
import { useMemo, useState } from 'react'
import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { loadAllWordLists } from '../../utils/storage'
import { shuffle } from '../../utils/shuffle'
import type { WordList } from '../../types'
import BackButton from '../ui/BackButton'
import Card from '../ui/Card'
import ModeButton from '../ui/ModeButton'

export default function WordReaderScreen() {
  const { lang, setScreen } = useApp()
  const [selectedList, setSelectedList] = useState<WordList | null>(null)
  const [meaningHidden, setMeaningHidden] = useState(false)
  const [shuffled, setShuffled] = useState(false)
  const [shuffleSeed, setShuffleSeed] = useState(0)

  const allLists = loadAllWordLists()

  // useMemo must run unconditionally on every render (Rules of Hooks), so it
  // sits above the early return below and guards for a null selectedList itself.
  const orderedWords = useMemo(() => {
    if (!selectedList) return []
    const indexed = selectedList.words.map((w, i) => ({ w, i }))
    return shuffled ? shuffle(indexed) : indexed
  }, [selectedList, shuffled, shuffleSeed])

  if (!selectedList) {
    return (
      <Card>
        <BackButton
          onClick={() => setScreen('landing')}
          label={t('back', lang)}
        />
        <h1 className="word-reader-title">
          {t('list_title_play', lang)}
        </h1>
        <div className="word-reader-list-items">
          {allLists.map(list => {
            const name = list.name ?? t('untitled_list', lang)
            return (
              <button
                key={list.id}
                className="word-reader-list-btn"
                onClick={() => {
                  setSelectedList(list)
                  setMeaningHidden(false)
                  setShuffled(false)
                }}
              >
                <div className="word-reader-list-info">
                  <span className="word-reader-list-name">{name}</span>
                  <span className="word-reader-list-count">
                    {list.words.length}{t('list_count_suffix', lang)}
                  </span>
                </div>
                <span className="word-reader-list-arrow">›</span>
              </button>
            )
          })}
        </div>
      </Card>
    )
  }

  const displayName = selectedList.name ?? t('untitled_list', lang)

  return (
    <Card>
      <BackButton
        onClick={() => setSelectedList(null)}
        label={t('back', lang)}
      />
      <h1 className="word-reader-title word-reader-title--sm">{displayName}</h1>
      <p className="word-reader-count">
        {selectedList.words.length}{t('list_count_suffix', lang)}
      </p>
      <div className="word-reader-toolbar">
        <ModeButton active={meaningHidden} onClick={() => setMeaningHidden(v => !v)}>
          {t('word_reader_hide_meaning', lang)}
        </ModeButton>
        <ModeButton active={shuffled} onClick={() => setShuffled(v => !v)}>
          {t('word_reader_shuffle', lang)}
        </ModeButton>
        {shuffled && (
          <button
            type="button"
            className="word-reader-reshuffle-btn"
            onClick={() => setShuffleSeed(s => s + 1)}
          >
            {t('word_reader_reshuffle', lang)}
          </button>
        )}
      </div>
      <div className="word-reader-scroll">
        {orderedWords.map(({ w, i }) => (
          <div key={i} className="word-reader-row">
            <div className="word-reader-left">
              <span className="word-reader-word">{w.word}</span>
              {w.reading && <span className="word-reader-reading">{w.reading}</span>}
            </div>
            <span className={`word-reader-meaning ${meaningHidden ? 'word-reader-meaning--masked' : ''}`}>
              {meaningHidden ? '······' : (lang === 'ko' ? w.meaning : (w.meaningEn ?? w.meaning))}
            </span>
          </div>
        ))}
      </div>
    </Card>
  )
}
```

- [ ] **Step 2: Add toolbar/reshuffle/masked-meaning CSS**

In `src/index.css`, insert immediately after the `.word-reader-meaning { ... }` rule (currently lines 920-925, right before the `WORD READER SCREEN` section's closing `═══` comment at line 927):

```css

.word-reader-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}
.word-reader-toolbar .btn-mode {
  flex: 0 0 auto;
}
.word-reader-reshuffle-btn {
  font-family: inherit;
  font-weight: 700;
  font-size: 0.72rem;
  color: var(--ink-muted);
  text-decoration: underline;
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px 2px;
}
.word-reader-meaning--masked {
  letter-spacing: 2px;
  color: var(--ink-muted);
}
```

- [ ] **Step 3: Add focus-visible outline for the new reshuffle button**

In `src/index.css`, in the shared `:focus-visible` selector list (currently lines 405-415), add `.word-reader-reshuffle-btn:focus-visible,` as a new line — e.g. right after `.word-reader-list-btn:focus-visible,` (currently line 413):

```css
.word-reader-list-btn:focus-visible,
.word-reader-reshuffle-btn:focus-visible,
.back-btn:focus-visible,
```

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Manual verification in browser**

Run: `npm run dev`, open the printed local URL.
1. From the landing screen, click "단어장 읽기" (Read Word List), then pick any list with several words.
2. Click "뜻 가리기" — every row's meaning should switch to `······`. Click again — meanings return.
3. Click "랜덤 순서" — row order should visibly change. A "다시 섞기" link should appear next to it; click it a few times and confirm the order changes each time.
4. Click "랜덤 순서" again to turn it off — order should return to the original upload order.
5. Go back to the list picker and re-open the same list — both toggles should be back to their default (off) state.
6. Resize the browser narrow (or use device toolbar) — the toolbar should wrap instead of overflowing.

- [ ] **Step 6: Commit**

```bash
git add src/components/screens/WordReaderScreen.tsx src/index.css
git commit -m "feat: add hide-meaning and shuffle toggles to word reader"
```

---

### Task 4: Known-word checkboxes, hide-known filter, progress, empty state, reset

**Files:**
- Modify: `src/components/screens/WordReaderScreen.tsx` (full rewrite, building on Task 3's version)
- Modify: `src/index.css` (restructure `.word-reader-row`, add check-button/progress/hide-known/reset/empty-state styles, extend the `:focus-visible` list)

**Interfaces:**
- Consumes: `loadKnownWords`, `saveKnownWords`, `clearKnownWords` from `../../utils/storage` (Task 2); the nine `word_reader_*` i18n keys (Task 2); `Button` from `../ui/Button` (existing component, used for the confirm modal, matching `ListScreen.tsx`'s delete-confirm pattern).

- [ ] **Step 1: Replace `src/components/screens/WordReaderScreen.tsx`**

```tsx
import { useMemo, useState } from 'react'
import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { loadAllWordLists, loadKnownWords, saveKnownWords, clearKnownWords } from '../../utils/storage'
import { shuffle } from '../../utils/shuffle'
import type { WordList } from '../../types'
import BackButton from '../ui/BackButton'
import Button from '../ui/Button'
import Card from '../ui/Card'
import ModeButton from '../ui/ModeButton'

export default function WordReaderScreen() {
  const { lang, setScreen } = useApp()
  const [selectedList, setSelectedList] = useState<WordList | null>(null)
  const [meaningHidden, setMeaningHidden] = useState(false)
  const [shuffled, setShuffled] = useState(false)
  const [shuffleSeed, setShuffleSeed] = useState(0)
  const [hideKnown, setHideKnown] = useState(false)
  const [knownWords, setKnownWords] = useState<Set<string>>(() => new Set())
  const [showResetConfirm, setShowResetConfirm] = useState(false)

  const allLists = loadAllWordLists()

  // useMemo must run unconditionally on every render (Rules of Hooks), so it
  // sits above the early return below and guards for a null selectedList itself.
  const orderedWords = useMemo(() => {
    if (!selectedList) return []
    const indexed = selectedList.words.map((w, i) => ({ w, i }))
    const ordered = shuffled ? shuffle(indexed) : indexed
    return hideKnown ? ordered.filter(({ w }) => !knownWords.has(w.word)) : ordered
  }, [selectedList, shuffled, shuffleSeed, hideKnown, knownWords])

  if (!selectedList) {
    return (
      <Card>
        <BackButton
          onClick={() => setScreen('landing')}
          label={t('back', lang)}
        />
        <h1 className="word-reader-title">
          {t('list_title_play', lang)}
        </h1>
        <div className="word-reader-list-items">
          {allLists.map(list => {
            const name = list.name ?? t('untitled_list', lang)
            return (
              <button
                key={list.id}
                className="word-reader-list-btn"
                onClick={() => {
                  setSelectedList(list)
                  setMeaningHidden(false)
                  setShuffled(false)
                  setHideKnown(false)
                  setKnownWords(loadKnownWords(list.id))
                }}
              >
                <div className="word-reader-list-info">
                  <span className="word-reader-list-name">{name}</span>
                  <span className="word-reader-list-count">
                    {list.words.length}{t('list_count_suffix', lang)}
                  </span>
                </div>
                <span className="word-reader-list-arrow">›</span>
              </button>
            )
          })}
        </div>
      </Card>
    )
  }

  const displayName = selectedList.name ?? t('untitled_list', lang)

  function toggleKnown(word: string) {
    const next = new Set(knownWords)
    if (next.has(word)) next.delete(word)
    else next.add(word)
    setKnownWords(next)
    saveKnownWords(selectedList.id, next)
  }

  const allKnownAndHidden = hideKnown && orderedWords.length === 0 && selectedList.words.length > 0

  return (
    <>
      <Card>
        <BackButton
          onClick={() => setSelectedList(null)}
          label={t('back', lang)}
        />
        <h1 className="word-reader-title word-reader-title--sm">{displayName}</h1>
        <p className="word-reader-count">
          {selectedList.words.length}{t('list_count_suffix', lang)}
        </p>
        <div className="word-reader-toolbar">
          <ModeButton active={meaningHidden} onClick={() => setMeaningHidden(v => !v)}>
            {t('word_reader_hide_meaning', lang)}
          </ModeButton>
          <ModeButton active={shuffled} onClick={() => setShuffled(v => !v)}>
            {t('word_reader_shuffle', lang)}
          </ModeButton>
          {shuffled && (
            <button
              type="button"
              className="word-reader-reshuffle-btn"
              onClick={() => setShuffleSeed(s => s + 1)}
            >
              {t('word_reader_reshuffle', lang)}
            </button>
          )}
          <span className="word-reader-toolbar-spacer" />
          <span className="word-reader-progress">
            {t('word_reader_known_progress', lang)
              .replace('{done}', String(knownWords.size))
              .replace('{total}', String(selectedList.words.length))}
          </span>
          <label className="word-reader-hide-known">
            <input
              type="checkbox"
              checked={hideKnown}
              onChange={e => setHideKnown(e.target.checked)}
            />
            {t('word_reader_hide_known', lang)}
          </label>
        </div>
        {knownWords.size > 0 && (
          <button
            type="button"
            className="word-reader-reset-link"
            onClick={() => setShowResetConfirm(true)}
          >
            {t('word_reader_reset_known', lang)}
          </button>
        )}
        {allKnownAndHidden ? (
          <div className="word-reader-empty-known">
            <p>{t('word_reader_all_known', lang)}</p>
            <Button variant="plain" onClick={() => setHideKnown(false)}>
              {t('word_reader_show_all', lang)}
            </Button>
          </div>
        ) : (
          <div className="word-reader-scroll">
            {orderedWords.map(({ w, i }) => {
              const isKnown = knownWords.has(w.word)
              return (
                <div key={i} className={`word-reader-row ${isKnown ? 'known' : ''}`}>
                  <button
                    type="button"
                    className={`word-reader-check ${isKnown ? 'known' : ''}`}
                    onClick={() => toggleKnown(w.word)}
                    aria-pressed={isKnown}
                    aria-label={w.word}
                  >
                    {isKnown ? '✓' : ''}
                  </button>
                  <div className="word-reader-row-main">
                    <div className="word-reader-left">
                      <span className="word-reader-word">{w.word}</span>
                      {w.reading && <span className="word-reader-reading">{w.reading}</span>}
                    </div>
                    <span className={`word-reader-meaning ${meaningHidden ? 'word-reader-meaning--masked' : ''}`}>
                      {meaningHidden ? '······' : (lang === 'ko' ? w.meaning : (w.meaningEn ?? w.meaning))}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>
      {showResetConfirm && (
        <div
          className="modal-overlay modal-overlay--fixed"
          onClick={() => setShowResetConfirm(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-known-modal-title"
        >
          <div className="modal-panel" onClick={e => e.stopPropagation()}>
            <div id="reset-known-modal-title" className="modal-title">
              {t('word_reader_reset_known', lang)}
            </div>
            <div className="modal-body">
              {t('word_reader_reset_confirm', lang)}
            </div>
            <div className="modal-actions">
              <Button variant="plain" onClick={() => setShowResetConfirm(false)}>
                {t('list_confirm_cancel', lang)}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setKnownWords(new Set())
                  clearKnownWords(selectedList.id)
                  setShowResetConfirm(false)
                }}
              >
                {t('word_reader_reset_known', lang)}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
```

- [ ] **Step 2: Update `.word-reader-row` and add the new row/toolbar/modal-adjacent styles**

In `src/index.css`, replace the existing `.word-reader-row` rule (currently):

```css
.word-reader-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 0;
  border-bottom: 1px solid var(--badge-border);
}
```

with:

```css
.word-reader-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px solid var(--badge-border);
}
.word-reader-row-main {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex: 1;
  min-width: 0;
}
```

Then, in the block added in Task 3 (after `.word-reader-meaning--masked`), append:

```css
.word-reader-check {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2px solid var(--border-strong);
  background: var(--surface);
  color: transparent;
  font-size: 0.7rem;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  cursor: pointer;
}
.word-reader-check.known {
  background: var(--btn-accent-bg);
  border-color: var(--btn-accent-bd);
  color: var(--btn-accent-fg);
}
.word-reader-row.known .word-reader-word,
.word-reader-row.known .word-reader-reading,
.word-reader-row.known .word-reader-meaning {
  color: var(--ink-muted);
}
.word-reader-toolbar-spacer {
  flex: 1 1 auto;
}
.word-reader-progress {
  font-size: 0.72rem;
  color: var(--ink-muted);
  white-space: nowrap;
}
.word-reader-hide-known {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.72rem;
  color: var(--color-ink);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
}
.word-reader-reset-link {
  display: block;
  font-family: inherit;
  font-size: 0.7rem;
  color: var(--ink-muted);
  text-decoration: underline;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
  margin: -6px 0 12px;
}
.word-reader-empty-known {
  text-align: center;
  padding: 40px 12px;
  color: var(--color-ink);
}
.word-reader-empty-known p {
  margin: 0 0 14px;
  font-size: 0.95rem;
  font-weight: 700;
}
```

- [ ] **Step 3: Extend focus-visible list**

In `src/index.css`, in the same shared `:focus-visible` selector list touched in Task 3, add `.word-reader-check:focus-visible,` and `.word-reader-reset-link:focus-visible,`:

```css
.word-reader-list-btn:focus-visible,
.word-reader-reshuffle-btn:focus-visible,
.word-reader-check:focus-visible,
.word-reader-reset-link:focus-visible,
.back-btn:focus-visible,
```

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Manual verification in browser**

Run: `npm run dev`, open the printed local URL.
1. Open a word list with 6+ words. Confirm the progress text reads "0/N 암기완료" (or "0/N known" in English).
2. Click the circle checkbox on a couple of rows — they should show a checkmark and the row text should dim; progress text updates to "2/N".
3. Turn on "암기한 단어 숨기기" — the two checked rows should disappear from the list; progress text stays "2/N".
4. With the hide-known switch still on, check every remaining word until none are left unchecked — the list should be replaced by the "모든 단어를 암기했어요! 🎉" message with a "숨기기 끄기" button; clicking it should turn the switch off and bring all rows back.
5. Reload the page (or navigate away to the landing screen and back into the same list) — the checked words should still show as known (persisted), while "뜻 가리기"/"랜덤 순서"/"숨기기" should all be back to off (session-only).
6. With at least one word checked, click "전체 초기화" — a confirm modal should appear; click cancel and confirm nothing changed; reopen it and confirm — all checks should clear and progress should read "0/N".
7. Switch language (Settings screen) to English and back to Korean — confirm every new label translates correctly (뜻 가리기/Hide meanings, 랜덤 순서/Shuffle, 다시 섞기/Reshuffle, progress text, 암기한 단어 숨기기/Hide known words, empty-state message, 전체 초기화/Reset progress, confirm modal body text).

- [ ] **Step 6: Commit**

```bash
git add src/components/screens/WordReaderScreen.tsx src/index.css
git commit -m "feat: add known-word tracking, hide-known filter, and reset to word reader"
```
