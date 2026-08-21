# Word Reader Study Tools — Design Spec
Date: 2026-08-21

## Overview

`WordReaderScreen` (`src/components/screens/WordReaderScreen.tsx`, screen id `wordreader`) currently shows a chosen word list as a static scrollable read-only list: word, reading, meaning per row, in upload order. It has no interactivity beyond picking which list to open.

This spec adds three study tools to the "list open" view, aimed at forcing active recall and letting the learner focus on what they don't know yet:

1. **뜻 가리기 (hide meanings)** — one button hides/shows every row's meaning at once.
2. **랜덤 순서 (shuffle)** — toggle randomizes row order, with a reshuffle action while active.
3. **암기 완료 체크 (mark as known)** — per-word checkbox, persisted per list, with a toggle to filter known words out of view.

Out of scope for this iteration (captured as future ideas at the end): example sentence display, pronunciation (TTS), category filtering.

## Component Approach

All new state lives directly in `WordReaderScreen` as local `useState`, no new hook or context. The screen is a single ~80-line component with one clear responsibility (show a list); the added state (5 small pieces, all consumed only here) doesn't justify extracting a custom hook yet. If this screen grows further (e.g. example sentences + TTS later), revisit extracting a `useWordReaderState` hook at that point — not now (YAGNI).

Two considered alternatives:
- **Hook extraction now** (`useWordReaderState(listId)`) — rejected as premature; nothing else consumes this state today.
- **Flashcard/swipe mode instead of augmenting the list view** — rejected; user asked specifically for a hide-meaning button on the existing read list, not a mode change. Bigger scope, bigger risk, not what was requested.

## State

All local to the component, scoped to the currently open list (reset when `selectedList` changes, i.e. when going back to the list picker and opening a list again):

```ts
const [meaningHidden, setMeaningHidden] = useState(false)
const [shuffled, setShuffled] = useState(false)
const [shuffleSeed, setShuffleSeed] = useState(0) // bump to force reshuffle
const [hideKnown, setHideKnown] = useState(false)
const [knownWords, setKnownWords] = useState<Set<string>>(() => new Set())
```

- `meaningHidden`, `shuffled`, `hideKnown`: session-only (not persisted). These are viewing preferences for "this pass through the list," not durable settings — re-opening the list starts fresh, matching how a re-read session should behave.
- `knownWords`: loaded from storage when a list is opened (`useEffect` keyed on `selectedList.id`), written to storage on every toggle. This one **is** persisted — it represents actual learning progress, which must survive closing the app.
- Word identity key: `w.word` (matches the existing `wrongwords` storage convention in `storage.ts`, which already accepts word-string collisions as an acceptable edge case for this app).

Shuffled display order is derived, not stored as separate state:
```ts
const displayWords = useMemo(() => {
  const withIndex = selectedList.words.map((w, i) => ({ w, i }))
  if (!shuffled) return withIndex
  return shuffle(withIndex, shuffleSeed) // seeded so toggling off/on without reshuffling is stable within a render
}, [selectedList, shuffled, shuffleSeed])
```
`shuffle` is a small Fisher–Yates helper added to `src/utils/` (or inlined in the component file — implementation detail for the plan step). Clicking "다시 섞기" increments `shuffleSeed`, which is the only thing that changes the resulting order.

## Storage

New module-level additions to `src/utils/storage.ts`, following the existing `wrongwords` pattern exactly:

```ts
const KNOWN_WORDS_KEY = 'vocabgame_knownwords_v1'

// Record<listId, string[]> — array of Word['word'] values marked known
export function loadKnownWords(listId: string): Set<string> { ... }
export function saveKnownWords(listId: string, known: Set<string>): void { ... }
```

Same `try { ... } catch { /* noop */ }` localStorage guard pattern as every other function in this file. Stored per list ID so marks on one list never bleed into another (including the builtin list and the wrong-words review list, both of which are valid `listId`s already).

## UI

### Toolbar

New row inside the "list open" `<Card>`, placed between the existing word-count line and the scroll container:

```
[👁 뜻 가리기]   [🔀 랜덤 순서]  (재섞기 shown only while shuffled is on)        3/20 암기완료  [숨기기 ⬜]
```

- `뜻 가리기` / `랜덤 순서`: `Button` component, `variant="plain"` (or `secondary`), toggled active state shown via a class modifier (e.g. `.word-reader-toolbar-btn--active`) — same visual language as other toggle buttons already in the app (checked existing `ModeButton`/`Button` variants for consistency; final class naming is an implementation detail).
- Reshuffle control ("다시 섞기") only renders when `shuffled` is true, sits right next to the shuffle toggle.
- Progress text `"{knownCount}/{total} 암기완료"` always visible once a list is open (new i18n keys, ko/en).
- `숨기기` is a small switch/checkbox bound to `hideKnown`, label "암기한 단어 숨기기" (new i18n key).

On narrow viewports the toolbar wraps to two lines (flex-wrap), consistent with how other multi-control rows in this app already behave — no new responsive mechanism needed.

### Word rows

Each row gains a leading circular check button:

```
( ✓ )  食べる (たべる)          먹다 / ??????
```

- Unchecked: empty circle outline.
- Checked: filled circle + checkmark, row text drops to a muted/lower-opacity style (`--ink-muted`, matching the token already used elsewhere in this codebase per the current diff on `UploadScreen.tsx`) — signals "already known" without fully hiding it (when `hideKnown` is off).
- Clicking toggles `knownWords` membership for that word and immediately calls `saveKnownWords`.
- When `hideKnown` is true, checked rows are filtered out of `displayWords` entirely (not just styled).
- Meaning cell: when `meaningHidden` is true, render a fixed placeholder (`······`) instead of the real text — a visual mask, not `visibility:hidden`, so row height doesn't shift when toggling.

### Empty state (all known + hidden)

When `hideKnown` is true and every visible word is filtered out (i.e. `displayWords.length === 0 && selectedList.words.length > 0`), replace the scroll list with a small celebratory message + inline action:

> 모든 단어를 암기했어요! 🎉  [숨기기 끄기]

New i18n keys: `word_reader_all_known` (ko/en), reusing the existing `back`-button-style text button for "숨기기 끄기" (just calls `setHideKnown(false)`).

### Reset control

When `knownWords.size > 0`, a small low-emphasis text link "전체 초기화" appears at the bottom of the toolbar area (not the primary row, to avoid accidental taps). Clicking it requires one confirm step before clearing `knownWords` for the current list (in state and storage) — undoing 20 individual checks by hand would be tedious, so this is worth guarding. Reuses the existing confirm-modal pattern already in the app (same `.modal-title`/`.modal-body` CSS classes used by `GameScreen`'s quit-game confirmation), not a new modal component.

## i18n

New keys needed in both `ko` and `en` blocks of `src/i18n/index.ts`:
- `word_reader_hide_meaning` ("뜻 가리기" / "Hide meanings")
- `word_reader_shuffle` ("랜덤 순서" / "Shuffle")
- `word_reader_reshuffle` ("다시 섞기" / "Reshuffle")
- `word_reader_known_progress` ("{done}/{total} 암기완료" / "{done}/{total} known") — uses existing `{n}`-style placeholder substitution already present in this file (e.g. `total_plays_line`)
- `word_reader_hide_known` ("암기한 단어 숨기기" / "Hide known words")
- `word_reader_all_known` ("모든 단어를 암기했어요! 🎉" / "You've memorized every word! 🎉")
- `word_reader_show_all` ("숨기기 끄기" / "Show all")
- `word_reader_reset_known` ("전체 초기화" / "Reset progress")
- `word_reader_reset_confirm` ("암기 표시를 모두 지울까요?" / "Clear all memorized marks?")

## Edge Cases

- Opening a list with 0 words: toolbar still renders but is inert (0/0 암기완료); existing behavior for empty lists elsewhere in the app is unaffected.
- Switching lists (back → pick another list): all session state (`meaningHidden`, `shuffled`, `hideKnown`) resets to defaults; `knownWords` reloads from storage for the new list's ID.
- Marking a word known while `meaningHidden` is on: no interaction between the two features — masking is purely visual on the meaning cell, unaffected by known-state.
- `REVIEW_LIST_ID` (wrong-words review list) is a valid `listId` for known-word storage like any other — no special-casing needed since storage is keyed generically.

## Testing

- Manual verification in-browser (per project convention): open a list, toggle hide-meaning, toggle shuffle + reshuffle a few times, check/uncheck known words, toggle hide-known, drive it to the empty state, reset progress, and confirm state survives closing/reopening the list (known words only) and does not survive for the two session-only toggles.
- No new automated test file planned — this screen currently has no test coverage and the changes are primarily UI interaction wiring over existing data; `storage.ts` additions follow an already-untested pattern (`loadWrongWords`/`saveWrongWords` etc. also have no dedicated tests today), so this doesn't introduce a new gap.

## Future Ideas (not in this iteration)

Captured from the brainstorm for later:
- **예문 표시**: `Word.ex` / `Word.exKo` already exist in the data model but are never rendered anywhere in the app. A toggle to show the example sentence under each row would reuse existing data with no parsing changes needed.
- **발음 듣기 (TTS)**: tap a word to hear it via the browser's `SpeechSynthesis` API (`ja-JP` voice) — no backend/cost needed, connects visual + auditory recall.
- **카테고리 필터**: filter rows by `Word.cat` (noun/verb/adjective/...) for lists where `hasCategories` is true.
