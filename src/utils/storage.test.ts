import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { Word } from '../types'
import { BUILTIN_LIST_ID } from '../data/builtinWords'
import {
  createAiWordList,
  addWordToList,
  loadCustomWordLists,
  saveCustomWordLists,
  buildReviewList,
  dueReviewItems,
  loadReviewItems,
  nextReview,
  recordMiss,
  recordReviewCorrect,
  removeReviewForList,
} from './storage'

function memoryStorage(): Storage {
  let store: Record<string, string> = {}
  return {
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => { store[k] = String(v) },
    removeItem: (k: string) => { delete store[k] },
    clear: () => { store = {} },
    key: (i: number) => Object.keys(store)[i] ?? null,
    get length() { return Object.keys(store).length },
  } as Storage
}

const w = (word: string, meaning: string): Word => ({ word, meaning })

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('createAiWordList', () => {
  it('creates a custom list seeded with a single word and persists it', () => {
    const list = createAiWordList('내 사전', 'ja', { word: '犬', meaning: '개', pos: '명사', ex: '犬が走る。', exKo: '개가 달린다.' })!

    expect(list.id).toMatch(/^wl_/)
    expect(list.builtin).toBe(false)
    expect(list.name).toBe('내 사전')
    expect(list.language).toBe('ja')
    expect(list.words).toHaveLength(1)

    const stored = loadCustomWordLists()
    expect(stored).toHaveLength(1)
    expect(stored[0].words[0].word).toBe('犬')
    expect(stored[0].words[0].pos).toBe('명사')
  })

  it('does not enforce the 4-word upload minimum', () => {
    const list = createAiWordList('한 단어짜리', 'de', w('Hund', '개'))!
    expect(list.words).toHaveLength(1)
    expect(loadCustomWordLists()).toHaveLength(1)
  })

  it('appends rather than replacing when called twice', () => {
    createAiWordList('A', 'ja', w('犬', '개'))
    createAiWordList('B', 'ja', w('猫', '고양이'))
    expect(loadCustomWordLists().map(l => l.name)).toEqual(['A', 'B'])
  })
})

describe('addWordToList', () => {
  it('appends a new word to an existing custom list', () => {
    const list = createAiWordList('사전', 'ja', w('犬', '개'))!
    const outcome = addWordToList(list.id, w('猫', '고양이'), { overwrite: false })

    expect(outcome).toBe('added')
    expect(loadCustomWordLists()[0].words.map(x => x.word)).toEqual(['犬', '猫'])
  })

  it('returns "duplicate" and writes nothing when the word exists and overwrite is false', () => {
    const list = createAiWordList('사전', 'ja', w('犬', '개'))!
    const outcome = addWordToList(list.id, { word: '犬', meaning: '강아지 (덮어쓰기 시도)' }, { overwrite: false })

    expect(outcome).toBe('duplicate')
    const stored = loadCustomWordLists()[0]
    expect(stored.words).toHaveLength(1)
    expect(stored.words[0].meaning).toBe('개')
  })

  it('replaces the existing entry when overwrite is true', () => {
    const list = createAiWordList('사전', 'ja', w('犬', '개'))!
    const outcome = addWordToList(list.id, { word: '犬', meaning: '개, 강아지', pos: '명사' }, { overwrite: true })

    expect(outcome).toBe('overwritten')
    const stored = loadCustomWordLists()[0]
    expect(stored.words).toHaveLength(1)
    expect(stored.words[0].meaning).toBe('개, 강아지')
    expect(stored.words[0].pos).toBe('명사')
  })

  it('throws when the target is the built-in list', () => {
    expect(() => addWordToList(BUILTIN_LIST_ID, w('犬', '개'), { overwrite: false }))
      .toThrow(/built-in/)
  })

  it('throws when the list id is unknown', () => {
    saveCustomWordLists([])
    expect(() => addWordToList('wl_missing', w('犬', '개'), { overwrite: false }))
      .toThrow(/not found/)
  })
})

describe('failed writes', () => {
  it('reports failure instead of pretending the word was saved', () => {
    const list = createAiWordList('A', 'en', w('dog', '개'))!
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('full') })
    expect(createAiWordList('B', 'en', w('cat', '고양이'))).toBeNull()
    expect(addWordToList(list.id, w('cat', '고양이'), { overwrite: false })).toBe('failed')
    expect(addWordToList(list.id, w('dog', '강아지'), { overwrite: true })).toBe('failed')
  })
})

describe('spaced review', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 30, 23, 50)) })
  afterEach(() => { vi.useRealTimers() })
  const day = (d: number) => vi.setSystemTime(new Date(2026, 11, 30 + d, 0, 5))

  it('returns after 1, 3 and 7 days, then graduates', () => {
    recordMiss(w('dog', '개'), 'wl_1')
    expect(dueReviewItems()).toEqual([])
    expect(nextReview()).toEqual({ days: 1, count: 1 })
    day(1) // minutes later, but past local midnight and into a new year soon
    recordReviewCorrect(dueReviewItems()[0])
    expect(nextReview()).toEqual({ days: 3, count: 1 })
    day(4)
    recordReviewCorrect(dueReviewItems()[0])
    expect(nextReview()).toEqual({ days: 7, count: 1 })
    day(11)
    recordReviewCorrect(dueReviewItems()[0])
    expect(loadReviewItems()).toEqual([])
  })

  it('a miss restarts the word, and answering it later that day does not advance it', () => {
    recordMiss(w('dog', '개'), 'wl_1')
    day(1); recordReviewCorrect(dueReviewItems()[0])
    day(4)
    const item = dueReviewItems()[0]
    recordMiss(item)
    recordReviewCorrect(item)
    expect(loadReviewItems()).toMatchObject([{ word: 'dog', listId: 'wl_1', stage: 0 }])
    expect(nextReview()).toEqual({ days: 1, count: 1 })
  })

  it('treats words saved by the old version as due now and schedules them', () => {
    localStorage.setItem('vocabgame_wrongwords_v1', JSON.stringify([w('old', '낡은')]))
    expect(buildReviewList('r').words).toHaveLength(1)
    recordReviewCorrect(dueReviewItems()[0])
    expect(nextReview()).toEqual({ days: 3, count: 1 })
    recordMiss(w('old', '낡은'), 'wl_1')
    expect(loadReviewItems()).toHaveLength(1)
  })

  it('keeps the same word from two lists apart when one list is deleted', () => {
    recordMiss(w('die', '죽다'), 'wl_en')
    recordMiss(w('die', '그'), 'wl_de')
    removeReviewForList('wl_en')
    expect(loadReviewItems().map(i => i.meaning)).toEqual(['그'])
  })

  it('updates the review copy when AI overwrites the word', () => {
    const list = createAiWordList('A', 'en', w('dog', '틀린 뜻'))!
    recordMiss(list.words[0], list.id)
    addWordToList(list.id, w('dog', '개'), { overwrite: true })
    expect(loadReviewItems()[0].meaning).toBe('개')
  })
})
