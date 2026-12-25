import { t } from '../i18n'
import type { Lang } from '../types'

/** "Next review: tomorrow, 3 words", or how review starts when none wait. */
export function reviewDayLabel(next: { days: number; count: number } | null, lang: Lang): string {
  if (!next) return t('review_none_hint', lang)
  const day = next.days === 1
    ? t('review_tomorrow', lang)
    : t('review_in_days', lang).replace('{n}', String(next.days))
  return t('review_next_hint', lang).replace('{day}', day).replace('{n}', String(next.count))
}
