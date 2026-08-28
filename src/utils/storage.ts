import type { Progress, ScoreEntry, Word, WordList } from '../types'
import { BUILTIN_LIST_ID, getBuiltinList } from '../data/builtinWords'

const SETTINGS_KEY    = 'vocabgame_settings_v1'
const WORDLISTS_KEY   = 'vocabgame_wordlists_v1'
const PROGRESS_KEY    = 'vocabgame_progress_v1'
const SCORES_KEY      = 'vocabgame_scores_v1'
const WRONG_WORDS_KEY = 'vocabgame_wrongwords_v1'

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
  lang: 'ko', muted: false, theme: 'vintage', timeLimitEnabled: true, infiniteLivesEnabled: false,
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
export function saveCustomWordLists(arr: WordList[]) {
  try { localStorage.setItem(WORDLISTS_KEY, JSON.stringify(arr)) } catch { /* noop */ }
}
export function loadAllWordLists(): WordList[] {
  return [getBuiltinList(), ...loadCustomWordLists()]
}

// AI dictionary: create a fresh custom list seeded with one word.
// The 4-word minimum is an upload-flow rule only; a dictionary list grows
// one lookup at a time, so it is not enforced here.
export function createAiWordList(name: string, language: string, first: Word): WordList {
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
  saveCustomWordLists(custom)
  return list
}

export type AddWordOutcome = 'added' | 'overwritten' | 'duplicate'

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
    saveCustomWordLists(custom)
    return 'overwritten'
  }
  list.words.push(word)
  saveCustomWordLists(custom)
  return 'added'
}

// Progress
function loadAllProgress(): Record<string, Progress> {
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

// Wrong words (persistent across sessions)
export function loadWrongWords(): Word[] {
  try { return JSON.parse(localStorage.getItem(WRONG_WORDS_KEY) ?? 'null') || [] }
  catch { return [] }
}

export function addWrongWords(words: Word[]) {
  if (words.length === 0) return
  const existing = loadWrongWords()
  const map = new Map(existing.map(w => [w.word, w]))
  words.forEach(w => map.set(w.word, w))
  try { localStorage.setItem(WRONG_WORDS_KEY, JSON.stringify([...map.values()])) } catch { /* noop */ }
}

export function removeCorrectWords(wordKeys: string[]) {
  if (wordKeys.length === 0) return
  const toRemove = new Set(wordKeys)
  const updated = loadWrongWords().filter(w => !toRemove.has(w.word))
  try { localStorage.setItem(WRONG_WORDS_KEY, JSON.stringify(updated)) } catch { /* noop */ }
}

export { BUILTIN_LIST_ID }
