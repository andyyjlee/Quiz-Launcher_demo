import { handleDefineRequest } from '../src/lib/aiDictionary.js'

// Vercel serverless function. The browser never talks to Gemini directly; it
// POSTs { word, wordLang, uiLang } here, and the API key lives only in this
// runtime as the GEMINI_API_KEY env var.
//
// All logic sits in src/lib/aiDictionary.ts so it stays unit-testable; this file
// is just the HTTP shell.
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ reason: 'method_not_allowed' })
    return
  }

  // Vercel parses JSON bodies automatically, but fall back to parsing a raw
  // string body so the function is not sensitive to how the request was sent.
  let body: unknown = req.body
  if (typeof body === 'string') {
    try { body = JSON.parse(body) } catch { body = null }
  }

  const result = await handleDefineRequest({
    body,
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL,
    fetchImpl: fetch,
  })

  res.status(result.status).json(result.body)
}
