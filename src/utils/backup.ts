import type { Progress, ReviewItem, ScoreEntry, Word, WordList } from '../types'
import {
  BUILTIN_LIST_ID, REVIEW_LIST_ID,
  WORDLISTS_KEY, PROGRESS_KEY, SCORES_KEY, WRONG_WORDS_KEY, KNOWN_WORDS_KEY,
  loadAllKnownWords, loadAllProgress, loadCustomWordLists, loadReviewItems, loadScores, saveCustomWordLists,
} from './storage'

const APP = 'quiz-launcher'
const VERSION = 1
// localStorage itself holds about 5 MB, so nothing bigger could be restored.
const MAX_FILE_CHARS = 5_000_000

export interface Backup {
  type: 'backup'
  lists: WordList[]
  progress: Record<string, Progress>
  scores: ScoreEntry[]
  review: ReviewItem[]
  known: Record<string, string[]>
}
export interface SharedList {
  type: 'list'
  name: string
  language?: string
  words: Word[]
}

export function serializeBackup(): string {
  const data: Backup = {
    type: 'backup',
    lists: loadCustomWordLists(),
    progress: loadAllProgress(),
    scores: loadScores(),
    review: loadReviewItems(),
    known: loadAllKnownWords(),
  }
  return JSON.stringify({ app: APP, version: VERSION, ...data })
}

export function serializeList(list: WordList): string {
  const data: SharedList = { type: 'list', name: list.name ?? '', language: list.language, words: list.words }
  return JSON.stringify({ app: APP, version: VERSION, ...data })
}

// ── Reading. A file can come from anyone, so every field is checked and
//    anything unknown is dropped before it gets near stored data. ─────────
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)
const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const present = <T>(v: T | null): v is T => v !== null
const isDay = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const validId = (id: unknown): id is string => typeof id === 'string' && /^(wl_|builtin-|review-)[\w-]{1,100}$/.test(id)
const CATS = ['noun', 'verb', 'i-adj', 'na-adj', 'adverb']

function readWord(v: unknown): Word | null {
  if (!isObj(v)) return null
  const word = text(v.word)
  const meaning = text(v.meaning)
  if (!word || !meaning) return null
  const out: Word = { word, meaning }
  for (const k of ['reading', 'meaningEn', 'pos', 'ex', 'exKo'] as const) {
    const s = text(v[k])
    if (s) out[k] = s
  }
  if (CATS.includes(v.cat as string)) out.cat = v.cat as Word['cat']
  return out
}
const readWords = (v: unknown): Word[] => array(v).map(readWord).filter(present)

function readList(v: unknown): WordList | null {
  if (!isObj(v) || !validId(v.id) || v.id === BUILTIN_LIST_ID || v.id === REVIEW_LIST_ID) return null
  const words = readWords(v.words)
  if (words.length === 0) return null
  const createdAt = text(v.createdAt)
  return {
    id: v.id, name: text(v.name) ?? null, builtin: false, hasCategories: false,
    createdAt: createdAt && !Number.isNaN(Date.parse(createdAt)) ? createdAt : null,
    language: text(v.language), words,
  }
}

function readReview(v: unknown): ReviewItem | null {
  const word = readWord(v)
  if (!word || !isObj(v)) return null
  const item: ReviewItem = { ...word }
  if (validId(v.listId)) item.listId = v.listId
  if (isDay(v.due)) {
    item.due = v.due
    item.stage = Math.min(count(v.stage), 2)
  }
  return item
}

function readScore(v: unknown): ScoreEntry | null {
  if (!isObj(v) || !validId(v.wordListId) || !text(v.date) || Number.isNaN(Date.parse(v.date as string))) return null
  return {
    score: count(v.score), wordListId: v.wordListId, wordListName: text(v.wordListName) ?? '',
    date: v.date as string, timeLimit: v.timeLimit === true,
  }
}

function readById<T>(v: unknown, read: (x: unknown) => T): Record<string, T> {
  return isObj(v)
    ? Object.fromEntries(Object.entries(v).filter(([id]) => validId(id)).map(([id, x]) => [id, read(x)]))
    : {}
}
const readStrings = (v: unknown): string[] => array(v).filter((x): x is string => typeof x === 'string')
function readProgress(v: unknown): Progress {
  const p = isObj(v) ? v : {}
  return {
    highScore: count(p.highScore), plays: count(p.plays), bestStreak: count(p.bestStreak),
    achievements: readStrings(p.achievements),
  }
}

/** Null when this is not a file the app made, or nothing in it is usable. */
export function parseDataFile(raw: string): Backup | SharedList | null {
  if (raw.length > MAX_FILE_CHARS) return null
  let v: unknown
  try { v = JSON.parse(raw.replace(/^\uFEFF/, '')) } catch { return null }
  if (!isObj(v) || v.app !== APP || v.version !== VERSION) return null

  if (v.type === 'list') {
    const words = readWords(v.words)
    return words.length > 0 ? { type: 'list', name: text(v.name) ?? '', language: text(v.language), words } : null
  }
  if (v.type === 'backup' && Array.isArray(v.lists)) {
    return {
      type: 'backup',
      lists: v.lists.map(readList).filter(present),
      progress: readById(v.progress, readProgress),
      scores: array(v.scores).map(readScore).filter(present),
      review: array(v.review).map(readReview).filter(present),
      known: readById(v.known, readStrings),
    }
  }
  return null
}

// ── Writing ──────────────────────────────────────────────────────────────

/** All or nothing: a write refused halfway puts every key back as it was. */
function writeAll(entries: [string, unknown][]): boolean {
  let before: [string, string | null][] = []
  try {
    before = entries.map(([k]) => [k, localStorage.getItem(k)])
    entries.forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)))
    return true
  } catch {
    try {
      // Clear first so the old, smaller values are certain to fit again.
      before.forEach(([k]) => localStorage.removeItem(k))
      before.forEach(([k, v]) => { if (v !== null) localStorage.setItem(k, v) })
    } catch { /* storage is blocked entirely, so nothing was written either */ }
    return false
  }
}

/** Adds what this device lacks. Where both have an entry, the device wins. */
export function mergeBackup(b: Backup): boolean {
  const lists = loadCustomWordLists()
  for (const incoming of b.lists) {
    const mine = lists.find(l => l.id === incoming.id)
    if (!mine) { lists.push(incoming); continue }
    const have = new Set(mine.words.map(w => w.word))
    mine.words.push(...incoming.words.filter(w => !have.has(w.word)))
  }

  const progress = loadAllProgress()
  for (const [id, p] of Object.entries(b.progress)) {
    const mine = progress[id]
    progress[id] = mine ? {
      highScore: Math.max(mine.highScore, p.highScore),
      plays: Math.max(mine.plays, p.plays),
      bestStreak: Math.max(mine.bestStreak, p.bestStreak),
      achievements: [...new Set([...mine.achievements, ...p.achievements])],
    } : p
  }

  const scoreKey = (s: ScoreEntry) => `${s.date}|${s.wordListId}|${s.score}`
  const scores = [...new Map([...b.scores, ...loadScores()].map(s => [scoreKey(s), s])).values()]
    .sort((a, z) => z.score - a.score).slice(0, 10)

  const reviewKey = (i: ReviewItem) => JSON.stringify([i.listId ?? '', i.word])
  const review = [...new Map([...b.review, ...loadReviewItems()].map(i => [reviewKey(i), i])).values()]

  const known = loadAllKnownWords()
  for (const [id, words] of Object.entries(b.known)) known[id] = [...new Set([...(known[id] ?? []), ...words])]

  return writeAll([
    [WORDLISTS_KEY, lists], [PROGRESS_KEY, progress], [SCORES_KEY, scores],
    [WRONG_WORDS_KEY, review], [KNOWN_WORDS_KEY, known],
  ])
}

/** Always a separate list: a friend's file never changes an existing one. */
export function importSharedList(s: SharedList, fallbackName: string): string | null {
  const custom = loadCustomWordLists()
  const taken = new Set(custom.map(l => l.name))
  const base = s.name || fallbackName
  let name = base
  for (let n = 2; taken.has(name); n++) name = `${base} (${n})`
  custom.push({
    id: 'wl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
    name, builtin: false, hasCategories: false, createdAt: new Date().toISOString(),
    language: s.language, words: s.words,
  })
  return saveCustomWordLists(custom) ? name : null
}

/**
 * Phone: the share sheet (KakaoTalk, Files, Drive). Elsewhere: a download.
 * It is a .txt because browsers refuse to share .json files.
 */
export async function deliverFile(name: string, content: string): Promise<void> {
  const file = new File([content], `${name.replace(/[\\/:*?"<>|]/g, '_')}.txt`, { type: 'text/plain' })
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return // closed the sheet on purpose
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
