import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  DAILY_LOOKUP_CAP,
  MIN_GAP_MS,
  usedToday,
  remainingToday,
  recordLookup,
  msUntilNextAllowed,
  lastLookupAt,
  markLookup,
} from './aidictLimits'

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

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-08-29T10:00:00'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('daily cap', () => {
  it('starts at zero used / full allowance', () => {
    expect(usedToday()).toBe(0)
    expect(remainingToday()).toBe(DAILY_LOOKUP_CAP)
  })

  it('counts each recorded lookup', () => {
    recordLookup()
    recordLookup()
    recordLookup()
    expect(usedToday()).toBe(3)
    expect(remainingToday()).toBe(DAILY_LOOKUP_CAP - 3)
  })

  it('resets when the local day rolls over', () => {
    recordLookup()
    recordLookup()
    expect(usedToday()).toBe(2)

    vi.setSystemTime(new Date('2026-08-30T09:00:00'))
    expect(usedToday()).toBe(0)
    expect(remainingToday()).toBe(DAILY_LOOKUP_CAP)

    recordLookup()
    expect(usedToday()).toBe(1)
  })

  it('never reports a negative allowance', () => {
    for (let i = 0; i < DAILY_LOOKUP_CAP + 5; i++) recordLookup()
    expect(remainingToday()).toBe(0)
  })

  it('treats corrupt storage as zero used', () => {
    localStorage.setItem('vocabgame_aidict_daily_v1', 'not json')
    expect(usedToday()).toBe(0)
  })
})

describe('msUntilNextAllowed', () => {
  it('is zero when there was no previous lookup', () => {
    expect(msUntilNextAllowed(null)).toBe(0)
  })

  it('returns the remaining gap right after a lookup', () => {
    const now = Date.now()
    expect(msUntilNextAllowed(now - 500)).toBe(MIN_GAP_MS - 500)
  })

  it('is zero once the gap has elapsed', () => {
    expect(msUntilNextAllowed(Date.now() - (MIN_GAP_MS + 1))).toBe(0)
  })
})

describe('persisted last-lookup timestamp', () => {
  it('has no stored time until a lookup is marked', () => {
    expect(lastLookupAt()).toBeNull()
  })

  it('round-trips the marked time so the gap survives a fresh read', () => {
    const now = Date.now()
    markLookup(now)
    expect(lastLookupAt()).toBe(now)
    expect(msUntilNextAllowed(lastLookupAt())).toBe(MIN_GAP_MS)
  })

  it('reports the gap as elapsed once MIN_GAP_MS has passed', () => {
    markLookup(Date.now())
    vi.advanceTimersByTime(MIN_GAP_MS + 1)
    expect(msUntilNextAllowed(lastLookupAt())).toBe(0)
  })

  it('treats corrupt storage as no stored time', () => {
    localStorage.setItem('vocabgame_aidict_last_v1', 'not json')
    expect(lastLookupAt()).toBeNull()
  })
})
