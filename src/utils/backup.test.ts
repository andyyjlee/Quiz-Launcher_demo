import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WordList } from '../types'
import { importSharedList, mergeBackup, parseDataFile, serializeBackup, serializeList, type Backup, type SharedList } from './backup'
import { loadCustomWordLists, loadKnownWords, loadReviewItems, loadScores, getProgress, recordMiss, saveCustomWordLists, saveKnownWords, saveProgress, saveScoreEntry } from './storage'

let store: Record<string, string>
let failOn: string | null
beforeEach(() => {
  store = {}
  failOn = null
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => { if (k === failOn) { failOn = null; throw new Error('full') } store[k] = v },
    removeItem: (k: string) => { delete store[k] },
  })
})
afterEach(() => vi.unstubAllGlobals())

const list = (id: string, name: string, words: [string, string][]): WordList => ({
  id, name, builtin: false, hasCategories: false, createdAt: null, language: 'en',
  words: words.map(([word, meaning]) => ({ word, meaning })),
})
function seed() {
  saveCustomWordLists([list('wl_1', 'A', [['dog', '개'], ['cat', '고양이']])])
  recordMiss({ word: 'dog', meaning: '개' }, 'wl_1')
  saveKnownWords('wl_1', new Set(['cat']))
  saveProgress('wl_1', { highScore: 500, plays: 3, bestStreak: 4, achievements: ['first_play'] })
  saveScoreEntry({ score: 500, wordListId: 'wl_1', wordListName: 'A', date: '2026-12-01T00:00:00.000Z', timeLimit: true })
}

describe('backup', () => {
  it('restores everything onto an empty browser, and a second load adds nothing', () => {
    seed()
    const before = { ...store }
    const file = parseDataFile(serializeBackup()) as Backup
    store = {}
    expect(mergeBackup(file)).toBe(true)
    const parsed = (s: typeof store) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, JSON.parse(v)]))
    expect(parsed(store)).toEqual(parsed(before))
    mergeBackup(file)
    expect(parsed(store)).toEqual(parsed(before))
  })

  it('merges: adds missing words, keeps this device on conflict, takes the higher score', () => {
    seed()
    const file = parseDataFile(serializeBackup()) as Backup
    store = {}
    saveCustomWordLists([list('wl_1', 'A', [['dog', '강아지'], ['fox', '여우']]), list('wl_2', 'B', [['x', 'y']])])
    saveProgress('wl_1', { highScore: 900, plays: 1, bestStreak: 1, achievements: [] })
    expect(mergeBackup(file)).toBe(true)
    expect(loadCustomWordLists().map(l => l.words.map(w => w.meaning))).toEqual([['강아지', '여우', '고양이'], ['y']])
    expect(getProgress('wl_1')).toEqual({ highScore: 900, plays: 3, bestStreak: 4, achievements: ['first_play'] })
    expect([loadReviewItems().length, loadScores().length, [...loadKnownWords('wl_1')]]).toEqual([1, 1, ['cat']])
  })

  it('puts everything back when storage fills up halfway', () => {
    seed()
    const file = parseDataFile(serializeBackup()) as Backup
    file.lists.push(list('wl_9', 'new', [['a', 'b']]))
    const before = { ...store }
    failOn = 'vocabgame_wrongwords_v1'
    expect(mergeBackup(file)).toBe(false)
    expect(store).toEqual(before)
  })
})

describe('shared list', () => {
  it('carries words only and lands as a separate, renamed list', () => {
    seed()
    const raw = serializeList(loadCustomWordLists()[0])
    expect(raw).not.toMatch(/score|stage|due|wl_1/)
    const file = parseDataFile(raw) as SharedList
    expect(importSharedList(file, '?')).toBe('A (2)')
    expect(importSharedList(file, '?')).toBe('A (3)')
    expect(new Set(loadCustomWordLists().map(l => l.id)).size).toBe(3)
  })
})

describe('untrusted files', () => {
  const wrap = (o: object) => JSON.stringify({ app: 'quiz-launcher', version: 1, ...o })
  it('rejects what the app did not make', () => {
    for (const raw of ['', 'hi', 'null', '[]', '{}', '{"app":"x"}', wrap({ type: 'list', words: [] }), wrap({ type: 'list', words: [{ word: 1 }] }), wrap({ type: 'backup' })]) {
      expect(parseDataFile(raw)).toBeNull()
    }
  })
  it('drops malformed parts and forged ids', () => {
    const b = parseDataFile(`{"app":"quiz-launcher","version":1,"type":"backup",
      "lists":[{"id":"builtin-jlpt-n4","words":[{"word":"a","meaning":"b"}]},{"id":"wl_ok","name":{},"words":[null,{"word":"a","meaning":"b","ex":{}}]}],
      "progress":{"__proto__":{"plays":1},"constructor":{},"wl_ok":{"highScore":"9","achievements":[1]}},
      "review":[{"word":"a","meaning":"b","due":"soon","stage":99}],"scores":[{"score":1}],"known":{"wl_ok":"x"}}`) as Backup
    expect(b.lists).toHaveLength(1)
    expect(b.lists[0].words).toEqual([{ word: 'a', meaning: 'b' }])
    expect(b.progress).toEqual({ wl_ok: { highScore: 0, plays: 0, bestStreak: 0, achievements: [] } })
    expect(b.review).toEqual([{ word: 'a', meaning: 'b' }])
    expect([b.scores, b.known]).toEqual([[], { wl_ok: [] }])
  })
})
