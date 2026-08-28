// English names for the built-in word-language codes. Kept local (rather than
// reusing the UI i18n strings) so this module has no imports: it is bundled into
// the /api/define serverless function, where every extra relative import is a
// path-resolution risk. An unknown free-text code is passed through unchanged.
const WORD_LANGUAGE_NAMES: Record<string, string> = {
  ja: 'Japanese',
  de: 'German',
  en: 'English',
  fr: 'French',
  es: 'Spanish',
  zh: 'Chinese',
}

function wordLanguageName(code: string): string {
  return WORD_LANGUAGE_NAMES[code] ?? code
}

// The default is overridable per-deployment via the GEMINI_MODEL env var, so the
// current free-tier model can be swapped without a code change. Confirm the live
// id at https://aistudio.google.com/ before first deploy.
// 2026-08: gemini-2.5-flash-lite was retired for new users (Gemini returns 404
// "no longer available to new users"); 3.5-flash-lite is its replacement.
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite'

export const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'

// Give up on a stalled Gemini call before the platform's own function timeout
// does, so the caller gets a clean mapped result instead of a raw 504.
export const GEMINI_TIMEOUT_MS = 15000

const SYSTEM_INSTRUCTION_TEMPLATE = `You are a precise bilingual dictionary. You are given exactly ONE word or short phrase in {WORD_LANGUAGE}. Produce a concise dictionary entry.

Rules:
- "meaning": the core meaning written in {UI_LANGUAGE}. One short line. If the word has a few common senses, join up to 3 of them with "; ".
- "partOfSpeech": the part of speech, written in {UI_LANGUAGE} (for example: noun / verb / adjective, or the equivalent term in {UI_LANGUAGE}).
- "example": ONE natural, everyday sentence in {WORD_LANGUAGE} that actually uses the given word. Keep it under 15 words.
- "exampleTranslation": a faithful translation of "example" into {UI_LANGUAGE}.
- If the input is not a real word or phrase in {WORD_LANGUAGE}, or is gibberish, set "ok" to false and set every other field to an empty string "".
- Reply with ONLY the JSON object defined by the schema. No markdown, no comments.`

export const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    meaning: { type: 'string' },
    partOfSpeech: { type: 'string' },
    example: { type: 'string' },
    exampleTranslation: { type: 'string' },
  },
  required: ['ok', 'meaning', 'partOfSpeech', 'example', 'exampleTranslation'],
  propertyOrdering: ['ok', 'meaning', 'partOfSpeech', 'example', 'exampleTranslation'],
} as const

export type UiLang = 'ko' | 'en'

export interface DefineInput {
  word: string
  wordLang: string
  uiLang: UiLang
}

function uiLanguageName(uiLang: UiLang): string {
  return uiLang === 'ko' ? 'Korean' : 'English'
}

/**
 * Assemble the full generateContent request body. The caller never writes a
 * prompt; this is the whole template, with the two language slots filled in.
 */
export function buildRequestPayload(input: DefineInput) {
  const wordLanguage = wordLanguageName(input.wordLang)
  const uiLanguage = uiLanguageName(input.uiLang)
  const system = SYSTEM_INSTRUCTION_TEMPLATE
    .replace(/\{WORD_LANGUAGE\}/g, wordLanguage)
    .replace(/\{UI_LANGUAGE\}/g, uiLanguage)

  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: `Word: ${input.word}` }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.2,
      maxOutputTokens: 400,
    },
  }
}

/** Pull the model's JSON text out of a generateContent response object. */
export function extractGeminiText(data: unknown): string | null {
  const parts = (data as any)?.candidates?.[0]?.content?.parts
  if (!Array.isArray(parts)) return null
  const withText = parts.find((p: any) => typeof p?.text === 'string')
  return withText ? withText.text : null
}

export interface DefineResult {
  status: number
  body: Record<string, unknown>
}

const BAD_RESPONSE: DefineResult = { status: 502, body: { reason: 'bad_response' } }

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string'
}

/**
 * Turn a raw Gemini HTTP response (status + body text) into the result the
 * browser gets back. Kept separate from the network call so it is pure and
 * fully unit-testable.
 */
export function interpretGeminiResult(httpStatus: number, rawText: string): DefineResult {
  // 429 = rate limited, 503 = model overloaded. Both are "come back later",
  // so the user sees the same "too many requests" message rather than a
  // confusing "couldn't read the response".
  if (httpStatus === 429 || httpStatus === 503) return { status: 429, body: { reason: 'quota' } }
  // 400/403 from Gemini means the key is missing, invalid, or blocked; 404 means
  // the configured model id does not exist (e.g. retired). All are our
  // configuration problem, not the user's and not a rate limit.
  if (httpStatus === 400 || httpStatus === 403 || httpStatus === 404) {
    return { status: 500, body: { reason: 'server_misconfigured' } }
  }
  if (httpStatus !== 200) return BAD_RESPONSE

  let outer: unknown
  try {
    outer = JSON.parse(rawText)
  } catch {
    return BAD_RESPONSE
  }

  const inner = extractGeminiText(outer)
  if (inner == null) return BAD_RESPONSE

  let entry: any
  try {
    entry = JSON.parse(inner)
  } catch {
    return BAD_RESPONSE
  }

  if (
    typeof entry?.ok !== 'boolean' ||
    !isNonEmptyString(entry.meaning) ||
    !isNonEmptyString(entry.partOfSpeech) ||
    !isNonEmptyString(entry.example) ||
    !isNonEmptyString(entry.exampleTranslation)
  ) {
    return BAD_RESPONSE
  }

  if (entry.ok === false) return { status: 422, body: { reason: 'not_a_word' } }

  return {
    status: 200,
    body: {
      ok: true,
      meaning: entry.meaning,
      pos: entry.partOfSpeech,
      ex: entry.example,
      exTrans: entry.exampleTranslation,
    },
  }
}

export interface DefineDeps {
  body: unknown
  apiKey: string | undefined
  model: string | undefined
  fetchImpl: typeof fetch
}

function parseBody(body: unknown): DefineInput | null {
  if (typeof body !== 'object' || body == null) return null
  const { word, wordLang, uiLang } = body as Record<string, unknown>
  if (typeof word !== 'string' || word.trim() === '' || word.trim().length > 100) return null
  if (typeof wordLang !== 'string' || wordLang.trim() === '') return null
  if (uiLang !== 'ko' && uiLang !== 'en') return null
  return { word: word.trim(), wordLang: wordLang.trim(), uiLang }
}

/**
 * Framework-agnostic orchestrator: validate input, call Gemini through the
 * injected fetch, and map the outcome to { status, body }. `api/define.ts` is a
 * thin adapter over this.
 */
export async function handleDefineRequest(deps: DefineDeps): Promise<DefineResult> {
  if (!deps.apiKey) return { status: 500, body: { reason: 'server_misconfigured' } }

  const input = parseBody(deps.body)
  if (!input) return { status: 400, body: { reason: 'bad_request' } }

  const model = deps.model && deps.model.trim() !== '' ? deps.model.trim() : DEFAULT_MODEL
  const payload = buildRequestPayload(input)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS)

  let resp: { status: number; text: () => Promise<string> }
  try {
    resp = await deps.fetchImpl(`${GEMINI_ENDPOINT}/${model}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': deps.apiKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
  } catch {
    // Includes the abort on timeout: from the caller's side a stalled call and
    // a dropped connection are the same "no usable answer".
    return BAD_RESPONSE
  } finally {
    clearTimeout(timer)
  }

  const text = await resp.text()
  // TEMP DIAGNOSTIC — remove after debugging /api/define
  console.error('[define] generateContent', resp.status, 'model=', model, 'body[:300]=', text.slice(0, 300))
  if (resp.status !== 200) {
    try {
      const listResp = await deps.fetchImpl(`${GEMINI_ENDPOINT.replace(/\/models$/, '')}/models`, {
        headers: { 'x-goog-api-key': deps.apiKey },
      })
      const listText = await listResp.text()
      const names = (JSON.parse(listText).models ?? [])
        .map((m: any) => m.name)
        .filter((n: string) => /flash|lite|pro/.test(n))
      console.error('[define] ListModels', listResp.status, 'usable=', JSON.stringify(names))
    } catch (e) {
      console.error('[define] ListModels failed:', (e as Error)?.message)
    }
  }
  return interpretGeminiResult(resp.status, text)
}
