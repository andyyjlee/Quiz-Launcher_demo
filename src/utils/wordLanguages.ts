import { t } from '../i18n'
import type { Lang } from '../types'

export const WORD_LANGUAGES = ['ja', 'de', 'en', 'fr', 'es', 'zh'] as const
export type WordLanguageCode = typeof WORD_LANGUAGES[number]

export function wordLanguageLabel(code: string, lang: Lang): string {
  if ((WORD_LANGUAGES as readonly string[]).includes(code)) return t(`lang_word_${code}`, lang)
  return code
}
