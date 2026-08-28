import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { Word } from '../types'
import { BUILTIN_LIST_ID } from '../data/builtinWords'
import {
  createAiWordList,
  addWordToList,
  loadCustomWordLists,
  saveCustomWordLists,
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
    const list = createAiWordList('내 사전', 'ja', { word: '犬', meaning: '개', pos: '명사', ex: '犬が走る。', exKo: '개가 달린다.' })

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
    const list = createAiWordList('한 단어짜리', 'de', w('Hund', '개'))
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
    const list = createAiWordList('사전', 'ja', w('犬', '개'))
    const outcome = addWordToList(list.id, w('猫', '고양이'), { overwrite: false })

    expect(outcome).toBe('added')
    expect(loadCustomWordLists()[0].words.map(x => x.word)).toEqual(['犬', '猫'])
  })

  it('returns "duplicate" and writes nothing when the word exists and overwrite is false', () => {
    const list = createAiWordList('사전', 'ja', w('犬', '개'))
    const outcome = addWordToList(list.id, { word: '犬', meaning: '강아지 (덮어쓰기 시도)' }, { overwrite: false })

    expect(outcome).toBe('duplicate')
    const stored = loadCustomWordLists()[0]
    expect(stored.words).toHaveLength(1)
    expect(stored.words[0].meaning).toBe('개')
  })

  it('replaces the existing entry when overwrite is true', () => {
    const list = createAiWordList('사전', 'ja', w('犬', '개'))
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
