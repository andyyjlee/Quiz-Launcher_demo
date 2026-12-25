import type { Progress, ReviewItem, ScoreEntry, Word, WordList } from '../types'
import { localDay } from '../lib/aidictLimits'
import { BUILTIN_LIST_ID, getBuiltinList } from '../data/builtinWords'

const SETTINGS_KEY    = 'vocabgame_settings_v1'
export const WORDLISTS_KEY   = 'vocabgame_wordlists_v1'
export const PROGRESS_KEY    = 'vocabgame_progress_v1'
export const SCORES_KEY      = 'vocabgame_scores_v1'
export const WRONG_WORDS_KEY = 'vocabgame_wrongwords_v1'

export const REVIEW_LIST_ID = 'review-wrong-words'

// Settings
type Settings = {
  lang: 'ko' | 'en'
  muted: boolean
  theme: 'vintage' | 'clean'
  timeLimitEnabled: boolean
  infiniteLivesEnabled: boolean
}
const DEFAULT_SETTINGS: Settings = {
  lang: 'ko', muted: false, theme: 'clean', timeLimitEnabled: true, infiniteLivesEnabled: false,
}
export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') || {}
    if (raw.theme === 'playful') raw.theme = 'vintage'
    return { ...DEFAULT_SETTINGS, ...raw }
  }
  catch { return DEFAULT_SETTINGS }
}
export function saveSettings(s: Partial<Settings>) {
  try {
    const current = loadSettings()
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...current, ...s }))
  } catch { /* noop */ }
}

// Custom word lists
export function loadCustomWordLists(): WordList[] {
  try { return JSON.parse(localStorage.getItem(WORDLISTS_KEY) ?? 'null') || [] }
  catch { return [] }
}
/** False when the browser refused the write (storage full or blocked). */
export function saveCustomWordLists(arr: WordList[]): boolean {
  try {
    localStorage.setItem(WORDLISTS_KEY, JSON.stringify(arr))
    return true
  } catch { return false }
}
export function loadAllWordLists(): WordList[] {
  return [getBuiltinList(), ...loadCustomWordLists()]
}

// AI dictionary: create a fresh custom list seeded with one word.
// The 4-word minimum is an upload-flow rule only; a dictionary list grows
// one lookup at a time, so it is not enforced here. Null when it cannot be saved.
export function createAiWordList(name: string, language: string, first: Word): WordList | null {
  const list: WordList = {
    id: 'wl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
    name,
    builtin: false,
    hasCategories: false,
    createdAt: new Date().toISOString(),
    language,
    words: [first],
  }
  const custom = loadCustomWordLists()
  custom.push(list)
  return saveCustomWordLists(custom) ? list : null
}

export type AddWordOutcome = 'added' | 'overwritten' | 'duplicate' | 'failed'

// AI dictionary: append one word to an existing custom list, keyed by `word`.
// Returns 'duplicate' (and writes nothing) when the word is already present
// and `overwrite` is false. The built-in list is code-defined and cannot be
// a target.
export function addWordToList(
  listId: string,
  word: Word,
  opts: { overwrite: boolean },
): AddWordOutcome {
  if (listId === BUILTIN_LIST_ID) throw new Error('cannot modify the built-in list')
  const custom = loadCustomWordLists()
  const list = custom.find(l => l.id === listId)
  if (!list) throw new Error('word list not found: ' + listId)
  const idx = list.words.findIndex(w => w.word === word.word)
  if (idx >= 0) {
    if (!opts.overwrite) return 'duplicate'
    list.words[idx] = word
    if (!saveCustomWordLists(custom)) return 'failed'
    // Review keeps its own copy of the word, so it needs the new meaning too.
    saveReviewItems(loadReviewItems().map(i =>
      i.listId === listId && i.word === word.word ? { ...i, ...word } : i))
    return 'overwritten'
  }
  list.words.push(word)
  return saveCustomWordLists(custom) ? 'added' : 'failed'
}

// Progress
export function loadAllProgress(): Record<string, Progress> {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? 'null') || {} }
  catch { return {} }
}
export function getProgress(listId: string): Progress {
  return loadAllProgress()[listId] || { highScore: 0, plays: 0, bestStreak: 0, achievements: [] }
}
export function saveProgress(listId: string, p: Progress) {
  const all = loadAllProgress()
  all[listId] = p
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(all)) } catch { /* noop */ }
}
export function deleteProgress(listId: string) {
  const all = loadAllProgress()
  delete all[listId]
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(all)) } catch { /* noop */ }
}

// Known words (per-list "I've memorized this" marks, persisted across sessions)
export const KNOWN_WORDS_KEY = 'vocabgame_knownwords_v1'
export function loadAllKnownWords(): Record<string, string[]> {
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

// Scores
export function loadScores(): ScoreEntry[] {
  try { return JSON.parse(localStorage.getItem(SCORES_KEY) ?? 'null') || [] }
  catch { return [] }
}
export function saveScoreEntry(entry: ScoreEntry) {
  const scores = loadScores()
  scores.push(entry)
  scores.sort((a, b) => b.score - a.score)
  try { localStorage.setItem(SCORES_KEY, JSON.stringify(scores.slice(0, 10))) } catch { /* noop */ }
}
export function removeScoresForList(listId: string) {
  const scores = loadScores().filter(s => s.wordListId !== listId)
  try { localStorage.setItem(SCORES_KEY, JSON.stringify(scores)) } catch { /* noop */ }
}

// Spaced review: a missed word comes back after 1, 3, then 7 days. Three
// on-time correct answers graduate it; any miss sends it back to the start.
export const REVIEW_INTERVALS = [1, 3, 7]

export function loadReviewItems(): ReviewItem[] {
  try { return JSON.parse(localStorage.getItem(WRONG_WORDS_KEY) ?? 'null') || [] }
  catch { return [] }
}
function saveReviewItems(items: ReviewItem[]) {
  try { localStorage.setItem(WRONG_WORDS_KEY, JSON.stringify(items)) } catch { /* noop */ }
}

function dayFromNow(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return localDay(d)
}
const isDue = (item: ReviewItem) => (item.due ?? '') <= localDay(new Date())

export function dueReviewItems(): ReviewItem[] {
  return loadReviewItems().filter(isDue)
}

/** The nearest future review day and how many words wait on it. */
export function nextReview(): { days: number; count: number } | null {
  const future = loadReviewItems().filter(i => !isDue(i)).map(i => i.due!).sort()
  if (future.length === 0) return null
  const days = Math.round((Date.parse(future[0]) - Date.parse(localDay(new Date()))) / 86_400_000)
  return { days, count: future.filter(d => d === future[0]).length }
}

export function buildReviewList(name: string): WordList {
  return {
    id: REVIEW_LIST_ID, name, builtin: false, hasCategories: false, createdAt: null,
    words: dueReviewItems(),
  }
}

// An entry without a listId predates scheduling; it matches on word + meaning.
function sameReviewWord(item: ReviewItem, word: Word, listId?: string): boolean {
  return item.word === word.word &&
    (item.listId === listId || (!item.listId && item.meaning === word.meaning))
}

export function recordMiss(word: ReviewItem, listId: string | undefined = word.listId) {
  const rest = loadReviewItems().filter(i => !sameReviewWord(i, word, listId))
  saveReviewItems([...rest, { ...word, listId, stage: 0, due: dayFromNow(REVIEW_INTERVALS[0]) }])
}

/** Correct answer in a review. A word not due (already missed today) stays put. */
export function recordReviewCorrect(word: ReviewItem) {
  saveReviewItems(loadReviewItems().flatMap(i => {
    if (!sameReviewWord(i, word, word.listId) || !isDue(i)) return [i]
    const stage = (i.stage ?? 0) + 1
    return stage >= REVIEW_INTERVALS.length ? [] : [{ ...i, stage, due: dayFromNow(REVIEW_INTERVALS[stage]) }]
  }))
}

export function removeReviewForList(listId: string) {
  saveReviewItems(loadReviewItems().filter(i => i.listId !== listId))
}

export { BUILTIN_LIST_ID }
