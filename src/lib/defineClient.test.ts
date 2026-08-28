import { describe, it, expect } from 'vitest'
import { requestDefinition } from './defineClient'

function jsonResponse(status: number, body: unknown): typeof fetch {
  return (async () => ({
    status,
    json: async () => body,
  })) as unknown as typeof fetch
}
function noBodyResponse(status: number): typeof fetch {
  return (async () => ({
    status,
    json: async () => { throw new Error('no body') },
  })) as unknown as typeof fetch
}
function droppedConnection(): typeof fetch {
  return (async () => { throw new TypeError('Failed to fetch') }) as unknown as typeof fetch
}
function abortedRequest(): typeof fetch {
  return (async () => {
    const e = new Error('The operation was aborted')
    e.name = 'AbortError'
    throw e
  }) as unknown as typeof fetch
}

const input = { word: '犬', wordLang: 'ja', uiLang: 'ko' as const }

describe('requestDefinition', () => {
  it('returns the entry on a 200 ok payload', async () => {
    const r = await requestDefinition(input, jsonResponse(200, {
      ok: true, meaning: '개', pos: '명사', ex: '犬が走る。', exTrans: '개가 달린다.',
    }))
    expect(r).toEqual({ ok: true, meaning: '개', pos: '명사', ex: '犬が走る。', exTrans: '개가 달린다.' })
  })

  it('maps 429 to quota', async () => {
    expect(await requestDefinition(input, jsonResponse(429, { reason: 'quota' })))
      .toEqual({ ok: false, reason: 'quota' })
  })

  it('maps 422 to not_a_word', async () => {
    expect(await requestDefinition(input, jsonResponse(422, { reason: 'not_a_word' })))
      .toEqual({ ok: false, reason: 'not_a_word' })
  })

  it('maps 500 to server', async () => {
    expect(await requestDefinition(input, jsonResponse(500, { reason: 'server_misconfigured' })))
      .toEqual({ ok: false, reason: 'server' })
  })

  it('maps 502 and other statuses to bad_response', async () => {
    expect(await requestDefinition(input, jsonResponse(502, { reason: 'bad_response' })))
      .toEqual({ ok: false, reason: 'bad_response' })
  })

  it('maps a thrown fetch to network', async () => {
    expect(await requestDefinition(input, droppedConnection()))
      .toEqual({ ok: false, reason: 'network' })
  })

  it('maps an aborted (timed-out) request to timeout', async () => {
    expect(await requestDefinition(input, abortedRequest()))
      .toEqual({ ok: false, reason: 'timeout' })
  })

  it('treats a 200 with an unreadable body as bad_response', async () => {
    expect(await requestDefinition(input, noBodyResponse(200)))
      .toEqual({ ok: false, reason: 'bad_response' })
  })
})
