import { describe, it, expect } from 'vitest'
import { scriptScore, detectColumns } from './fileParser'

describe('scriptScore', () => {
  it('scores pure hiragana/katakana/kanji as fully Japanese', () => {
    expect(scriptScore('食べる').ja).toBe(1)
    expect(scriptScore('タベル').ja).toBe(1)
    expect(scriptScore('食べる').kanji).toBeCloseTo(1 / 3)
  })

  it('scores pure Hangul as fully Korean', () => {
    expect(scriptScore('먹다').ko).toBe(1)
    expect(scriptScore('먹다').ja).toBe(0)
  })

  it('returns zeros for empty or whitespace-only input', () => {
    expect(scriptScore('')).toEqual({ ja: 0, ko: 0, kanji: 0 })
    expect(scriptScore('   ')).toEqual({ ja: 0, ko: 0, kanji: 0 })
  })
})

describe('detectColumns', () => {
  it('detects word/meaning columns in the standard column order', () => {
    const rows = [
      ['단어', '뜻'],
      ['食べる', '먹다'],
      ['飲む', '마시다'],
      ['見る', '보다'],
      ['聞く', '듣다'],
    ]
    expect(detectColumns(rows)).toEqual({ wordCol: 0, meaningCol: 1 })
  })

  it('detects columns when word/meaning are swapped', () => {
    const rows = [
      ['뜻', '단어'],
      ['먹다', '食べる'],
      ['마시다', '飲む'],
      ['보다', '見る'],
      ['듣다', '聞く'],
    ]
    expect(detectColumns(rows)).toEqual({ wordCol: 1, meaningCol: 0 })
  })

  it('ignores extra non-matching columns (e.g. part of speech, numbers)', () => {
    const rows = [
      ['번호', '단어', '품사', '뜻'],
      ['1', '食べる', 'verb', '먹다'],
      ['2', '飲む', 'verb', '마시다'],
      ['3', '見る', 'verb', '보다'],
      ['4', '聞く', 'verb', '듣다'],
    ]
    expect(detectColumns(rows)).toEqual({ wordCol: 1, meaningCol: 3 })
  })

  it('prefers the kanji-bearing column over a pure-kana furigana column', () => {
    const rows = [
      ['読み', '単語', '意味'],
      ['たべる', '食べる', '먹다'],
      ['のむ', '飲む', '마시다'],
      ['みる', '見る', '보다'],
      ['きく', '聞く', '듣다'],
    ]
    expect(detectColumns(rows)).toEqual({ wordCol: 1, meaningCol: 2 })
  })

  it('returns null when no column is meaningfully Japanese', () => {
    const rows = [
      ['name', 'meaning'],
      ['apple', '사과'],
      ['banana', '바나나'],
      ['cherry', '체리'],
      ['date', '대추'],
    ]
    expect(detectColumns(rows)).toBeNull()
  })

  it('returns null when no column is meaningfully Korean', () => {
    const rows = [
      ['word', 'reading'],
      ['食べる', 'たべる'],
      ['飲む', 'のむ'],
      ['見る', 'みる'],
      ['聞く', 'きく'],
    ]
    expect(detectColumns(rows)).toBeNull()
  })
})
