import type { Word } from '../types'
import type { Lang } from '../types'

export function getMeaning(word: Word, lang: Lang): string {
  if (lang === 'en' && word.meaningEn) return word.meaningEn
  return word.meaning
}
