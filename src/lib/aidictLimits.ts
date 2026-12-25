// Client-side guards for the shared free-tier Gemini quota. None of this is
// security (a determined user can clear localStorage); it just stops honest
// accidental hammering from burning the key everyone shares.

const KEY = 'vocabgame_aidict_daily_v1'
const GAP_KEY = 'vocabgame_aidict_last_v1'

// Soft ceiling per device per day. The shared free-tier key (gemini-2.5-flash-lite)
// allows ~1,000 requests/day total; with a small, known audience, 50 per device
// keeps the whole group comfortably under that even if many people use it hard.
export const DAILY_LOOKUP_CAP = 50

// Minimum spacing between two lookups from one screen. The free tier allows
// ~15 requests/minute total, i.e. one per 4s, so a single device pacing itself
// at this gap never outruns the shared per-minute budget on its own.
export const MIN_GAP_MS = 4000

export function localDay(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

interface DailyState {
  date: string
  count: number
}

function read(): DailyState | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (raw && typeof raw.date === 'string' && typeof raw.count === 'number') {
      return raw as DailyState
    }
  } catch {
    /* corrupt or unavailable; fall through */
  }
  return null
}

function write(state: DailyState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* storage full or blocked; the cap is best-effort */
  }
}

/** Lookups already made today (0 once the day rolls over). */
export function usedToday(): number {
  const s = read()
  return s && s.date === localDay(new Date()) ? s.count : 0
}

/** Lookups still allowed today, never negative. */
export function remainingToday(): number {
  return Math.max(0, DAILY_LOOKUP_CAP - usedToday())
}

/** Count one lookup against today's allowance. */
export function recordLookup(): void {
  write({ date: localDay(new Date()), count: usedToday() + 1 })
}

/**
 * Milliseconds the caller must still wait before the next lookup is allowed by
 * the spacing rule. 0 means "go now".
 */
export function msUntilNextAllowed(lastLookupAt: number | null): number {
  if (lastLookupAt == null) return 0
  return Math.max(0, MIN_GAP_MS - (Date.now() - lastLookupAt))
}

/**
 * Epoch-ms of the last lookup this device started, or null if none is stored.
 * Persisted so the spacing gap is not reset by leaving and re-entering the
 * screen.
 */
export function lastLookupAt(): number | null {
  try {
    const raw = JSON.parse(localStorage.getItem(GAP_KEY) ?? 'null')
    return typeof raw === 'number' ? raw : null
  } catch {
    return null
  }
}

/** Stamp "a lookup just went out" for the spacing rule to read back later. */
export function markLookup(now: number = Date.now()): void {
  try {
    localStorage.setItem(GAP_KEY, JSON.stringify(now))
  } catch {
    /* storage full or blocked; spacing is best-effort */
  }
}
