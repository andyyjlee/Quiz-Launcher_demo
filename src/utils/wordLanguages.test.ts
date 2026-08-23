import { describe, it, expect } from 'vitest'
import { WORD_LANGUAGES, wordLanguageLabel } from './wordLanguages'

describe('wordLanguageLabel', () => {
  it('looks up the Korean i18n label for a known language code', () => {
    expect(wordLanguageLabel('ja', 'ko')).toBe('일본어')
    expect(wordLanguageLabel('de', 'ko')).toBe('독일어')
  })

  it('looks up the English i18n label for a known language code', () => {
    expect(wordLanguageLabel('ja', 'en')).toBe('Japanese')
    expect(wordLanguageLabel('de', 'en')).toBe('German')
  })

  it('echoes back an unrecognized string as-is (free-text "other" language)', () => {
    expect(wordLanguageLabel('이탈리아어', 'ko')).toBe('이탈리아어')
  })

  it('exports exactly the six predefined codes', () => {
    expect(WORD_LANGUAGES).toEqual(['ja', 'de', 'en', 'fr', 'es', 'zh'])
  })
})
