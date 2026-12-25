import { describe, it, expect, vi } from 'vitest'
import {
  buildRequestPayload,
  extractGeminiText,
  interpretGeminiResult,
  handleDefineRequest,
  DEFAULT_MODEL,
} from './aiDictionary'

// A minimal stand-in for fetch: resolves to an object with `status` and `text()`.
function fakeFetch(status: number, textBody: string) {
  return (async () => ({ status, text: async () => textBody })) as unknown as typeof fetch
}
function throwingFetch() {
  return (async () => { throw new Error('network down') }) as unknown as typeof fetch
}

// Shape a Gemini generateContent response wrapping the model's JSON string.
function geminiEnvelope(entry: unknown): string {
  return JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify(entry) }] } }],
  })
}

const okEntry = {
  ok: true,
  meaning: '개',
  partOfSpeech: '명사',
  example: '犬が走る。',
  exampleTranslation: '개가 달린다.',
}

describe('buildRequestPayload', () => {
  it('fills the word-language slot from the language code', () => {
    const p = buildRequestPayload({ word: '犬', wordLang: 'ja', uiLang: 'ko' })
    const system = p.systemInstruction.parts[0].text
    expect(system).toContain('Japanese')
    expect(system).toContain('Korean')
  })

  it('uses English as the UI language name when uiLang is en', () => {
    const p = buildRequestPayload({ word: 'Hund', wordLang: 'de', uiLang: 'en' })
    const system = p.systemInstruction.parts[0].text
    expect(system).toContain('German')
    expect(system).toContain('English')
  })

  it('passes an unknown free-text language through unchanged', () => {
    const p = buildRequestPayload({ word: 'ciao', wordLang: 'Italiano', uiLang: 'ko' })
    expect(p.systemInstruction.parts[0].text).toContain('Italiano')
  })

  it('puts the raw word in the user turn and forces JSON output', () => {
    const p = buildRequestPayload({ word: '犬', wordLang: 'ja', uiLang: 'ko' })
    expect(p.contents[0].parts[0].text).toBe('Word: 犬')
    expect(p.generationConfig.responseMimeType).toBe('application/json')
    expect(p.generationConfig.responseSchema.required).toEqual([
      'ok', 'meaning', 'partOfSpeech', 'example', 'exampleTranslation',
    ])
  })
})

describe('extractGeminiText', () => {
  it('returns the first part that has text', () => {
    expect(extractGeminiText(JSON.parse(geminiEnvelope(okEntry)))).toBe(JSON.stringify(okEntry))
  })

  it('returns null when candidates are missing', () => {
    expect(extractGeminiText({})).toBeNull()
    expect(extractGeminiText({ candidates: [] })).toBeNull()
  })

  it('returns null when no part carries text', () => {
    expect(extractGeminiText({ candidates: [{ content: { parts: [{ inlineData: {} }] } }] })).toBeNull()
  })
})

describe('interpretGeminiResult', () => {
  it('maps HTTP 429 to a quota result', () => {
    expect(interpretGeminiResult(429, '')).toEqual({ status: 429, body: { reason: 'quota' } })
  })

  it('maps HTTP 503 (model overloaded) to a quota result', () => {
    expect(interpretGeminiResult(503, '')).toEqual({ status: 429, body: { reason: 'quota' } })
  })

  it('maps HTTP 400/403/404 to server_misconfigured', () => {
    expect(interpretGeminiResult(400, '')).toEqual({ status: 500, body: { reason: 'server_misconfigured' } })
    expect(interpretGeminiResult(403, '')).toEqual({ status: 500, body: { reason: 'server_misconfigured' } })
    expect(interpretGeminiResult(404, '')).toEqual({ status: 500, body: { reason: 'server_misconfigured' } })
  })

  it('maps other non-200 statuses to bad_response', () => {
    expect(interpretGeminiResult(500, '')).toEqual({ status: 502, body: { reason: 'bad_response' } })
  })

  it('maps unparseable envelope text to bad_response', () => {
    expect(interpretGeminiResult(200, 'not json')).toEqual({ status: 502, body: { reason: 'bad_response' } })
  })

  it('maps an unparseable inner JSON string to bad_response', () => {
    const env = JSON.stringify({ candidates: [{ content: { parts: [{ text: '{oops' }] } }] })
    expect(interpretGeminiResult(200, env)).toEqual({ status: 502, body: { reason: 'bad_response' } })
  })

  it('maps a missing field to bad_response', () => {
    const { exampleTranslation, ...missing } = okEntry
    expect(interpretGeminiResult(200, geminiEnvelope(missing))).toEqual({ status: 502, body: { reason: 'bad_response' } })
  })

  it('maps ok:false to not_a_word', () => {
    const notWord = { ok: false, meaning: '', partOfSpeech: '', example: '', exampleTranslation: '' }
    expect(interpretGeminiResult(200, geminiEnvelope(notWord))).toEqual({ status: 422, body: { reason: 'not_a_word' } })
  })

  it('maps a valid entry to a 200 with fields renamed for the Word model', () => {
    expect(interpretGeminiResult(200, geminiEnvelope(okEntry))).toEqual({
      status: 200,
      body: { ok: true, meaning: '개', pos: '명사', ex: '犬が走る。', exTrans: '개가 달린다.' },
    })
  })
})

describe('handleDefineRequest', () => {
  const base = {
    apiKey: 'test-key',
    model: undefined,
    body: { word: '犬', wordLang: 'ja', uiLang: 'ko' },
  }

  it('returns server_misconfigured when the api key is absent', async () => {
    const r = await handleDefineRequest({ ...base, apiKey: undefined, fetchImpl: fakeFetch(200, '') })
    expect(r).toEqual({ status: 500, body: { reason: 'server_misconfigured' } })
  })

  it('returns bad_request when the body is missing a word', async () => {
    const r = await handleDefineRequest({ ...base, body: { wordLang: 'ja', uiLang: 'ko' }, fetchImpl: fakeFetch(200, '') })
    expect(r).toEqual({ status: 400, body: { reason: 'bad_request' } })
  })

  it('returns bad_request for an unsupported uiLang', async () => {
    const r = await handleDefineRequest({ ...base, body: { word: '犬', wordLang: 'ja', uiLang: 'fr' }, fetchImpl: fakeFetch(200, '') })
    expect(r).toEqual({ status: 400, body: { reason: 'bad_request' } })
  })

  it('returns the mapped entry on a successful Gemini call', async () => {
    const r = await handleDefineRequest({ ...base, fetchImpl: fakeFetch(200, geminiEnvelope(okEntry)) })
    expect(r).toEqual({
      status: 200,
      body: { ok: true, meaning: '개', pos: '명사', ex: '犬が走る。', exTrans: '개가 달린다.' },
    })
  })

  it('surfaces a Gemini 429 as a quota result', async () => {
    const r = await handleDefineRequest({ ...base, fetchImpl: fakeFetch(429, '{}') })
    expect(r).toEqual({ status: 429, body: { reason: 'quota' } })
  })

  it('surfaces a Gemini 503 as a quota result', async () => {
    const r = await handleDefineRequest({ ...base, fetchImpl: fakeFetch(503, '{}') })
    expect(r).toEqual({ status: 429, body: { reason: 'quota' } })
  })

  it('maps an aborted (timed-out) Gemini call to bad_response', async () => {
    const abortFetch = (async () => {
      const e = new Error('aborted')
      e.name = 'AbortError'
      throw e
    }) as unknown as typeof fetch
    const r = await handleDefineRequest({ ...base, fetchImpl: abortFetch })
    expect(r).toEqual({ status: 502, body: { reason: 'bad_response' } })
  })

  it('maps a network failure to bad_response', async () => {
    const r = await handleDefineRequest({ ...base, fetchImpl: throwingFetch() })
    expect(r).toEqual({ status: 502, body: { reason: 'bad_response' } })
  })

  it('exposes a default model id', () => {
    expect(DEFAULT_MODEL).toMatch(/^gemini-/)
  })
})

describe('language length limit', () => {
  it('rejects an oversized language before spending an AI call', async () => {
    const fetchImpl = vi.fn(async () => ({ status: 429, text: async () => '' }))
    const send = (n: number) => handleDefineRequest({
      apiKey: 'k', model: undefined, fetchImpl: fetchImpl as unknown as typeof fetch,
      body: { word: 'a', wordLang: 'z'.repeat(n), uiLang: 'ko' },
    })
    expect((await send(51)).status).toBe(400)
    expect(fetchImpl).not.toHaveBeenCalled()
    await send(50)
    expect(fetchImpl).toHaveBeenCalledOnce()
  })
})
