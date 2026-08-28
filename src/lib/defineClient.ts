import type { UiLang } from './aiDictionary'

export type DefineErrorReason =
  | 'quota'
  | 'not_a_word'
  | 'bad_response'
  | 'server'
  | 'network'
  | 'timeout'

// Cap the wait so a stalled /api/define never leaves the screen stuck on
// "loading" with the button disabled.
export const DEFINE_TIMEOUT_MS = 20000

export type DefineOutcome =
  | { ok: true; meaning: string; pos: string; ex: string; exTrans: string }
  | { ok: false; reason: DefineErrorReason }

export interface DefineClientInput {
  word: string
  wordLang: string
  uiLang: UiLang
}

/**
 * Browser-side wrapper around the /api/define serverless function. Maps every
 * HTTP outcome (and a dropped connection) onto a single tagged result the
 * screen can switch on.
 */
export async function requestDefinition(
  input: DefineClientInput,
  fetchImpl: typeof fetch = fetch,
): Promise<DefineOutcome> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), DEFINE_TIMEOUT_MS)
  try {
    let res: Response
    try {
      res = await fetchImpl('/api/define', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: controller.signal,
      })
    } catch (err) {
      const aborted = (err as { name?: string })?.name === 'AbortError'
      return { ok: false, reason: aborted ? 'timeout' : 'network' }
    }

    let data: any = null
    try {
      data = await res.json()
    } catch {
      /* leave data null; handled below */
    }

    if (res.status === 200 && data && data.ok === true) {
      return {
        ok: true,
        meaning: String(data.meaning ?? ''),
        pos: String(data.pos ?? ''),
        ex: String(data.ex ?? ''),
        exTrans: String(data.exTrans ?? ''),
      }
    }
    if (res.status === 429) return { ok: false, reason: 'quota' }
    if (res.status === 422) return { ok: false, reason: 'not_a_word' }
    if (res.status === 500) return { ok: false, reason: 'server' }
    return { ok: false, reason: 'bad_response' }
  } finally {
    clearTimeout(timer)
  }
}
