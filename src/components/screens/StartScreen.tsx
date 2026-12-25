import { useEffect } from 'react'
import { useApp } from '../../context/AppContext'
import { t, catLabel } from '../../i18n'
import { getProgress, REVIEW_LIST_ID } from '../../utils/storage'
import { CAT_ORDER } from '../../data/builtinWords'
import Card from '../ui/Card'
import Button from '../ui/Button'
import BackButton from '../ui/BackButton'
import ModeButton from '../ui/ModeButton'

export default function StartScreen() {
  const {
    lang, currentList, selectedMode, timeLimitEnabled, infiniteLivesEnabled,
    setScreen, setSelectedMode, setTimeLimitEnabled, setInfiniteLivesEnabled,
  } = useApp()

  // Redirect in an effect, not during render (StrictMode warns and it can loop).
  useEffect(() => {
    if (!currentList) setScreen('landing')
  }, [currentList, setScreen])
  if (!currentList) return null

  const isReview = currentList.id === REVIEW_LIST_ID
  const progress = getProgress(currentList.id)
  const listName = currentList.builtin ? t('builtin_list_name', lang) : (currentList.name ?? '')

  const cats = currentList.hasCategories
    ? ['all', ...CAT_ORDER].filter(cat => {
        if (cat === 'all') return true
        return currentList.words.some(w => w.cat === cat)
      })
    : ['all']

  function handleStart() {
    setScreen('game')
  }

  return (
    <Card footer={<Button onClick={handleStart}>{t('start_btn', lang)}</Button>}>
      <BackButton onClick={() => setScreen(isReview ? 'landing' : 'list')} label={t('back', lang)} />
      <h1 className="font-black text-[1.35rem] mb-1 tracking-tight">{listName}</h1>
      <p className="text-[0.86rem] leading-snug mb-4" style={{ color: 'var(--ink-muted)' }}>{t(isReview ? 'review_start_subtitle' : 'start_subtitle', lang)}</p>

      {currentList.hasCategories && (
        <div className="grid grid-cols-3 gap-2 mb-5">
          {cats.map(cat => {
            const count = cat === 'all'
              ? currentList.words.length
              : currentList.words.filter(w => w.cat === cat).length
            return (
              <ModeButton key={cat} active={selectedMode === cat} onClick={() => setSelectedMode(cat)}>
                {(cat === 'all' ? t('mode_all', lang) : catLabel(cat, lang))} {count}
              </ModeButton>
            )
          })}
        </div>
      )}

      <div className="text-[0.8rem] font-bold mb-2">{t('timelimit_label', lang)}</div>
      <div className="flex gap-2">
        <ModeButton active={timeLimitEnabled} onClick={() => setTimeLimitEnabled(true)}>
          {t('timelimit_on', lang)}
        </ModeButton>
        <ModeButton active={!timeLimitEnabled} onClick={() => setTimeLimitEnabled(false)}>
          {t('timelimit_off', lang)}
        </ModeButton>
      </div>

      {!isReview && <>
      <div className="text-[0.8rem] font-bold mt-5 mb-2">{t('infinite_lives_label', lang)}</div>
      <div className="flex gap-2">
        <ModeButton active={infiniteLivesEnabled} onClick={() => setInfiniteLivesEnabled(true)}>
          {t('infinite_lives_on', lang)}
        </ModeButton>
        <ModeButton active={!infiniteLivesEnabled} onClick={() => setInfiniteLivesEnabled(false)}>
          {t('infinite_lives_off', lang)}
        </ModeButton>
      </div>
      {infiniteLivesEnabled && (
        <p className="text-[0.75rem] text-danger font-semibold mt-2">
          ⚠ {t('infinite_lives_warning', lang)}
        </p>
      )}

      <div className="text-[0.85rem] leading-relaxed mt-5" style={{ color: 'var(--ink-muted)' }}>
        {progress.plays === 0 ? (
          t('best_stats_none', lang)
        ) : (
          <>
            {t('best_score_label', lang)} <b>{progress.highScore}</b><br />
            {t('best_combo_label', lang)} <b>{progress.bestStreak}</b> · {t('total_plays_line', lang).replace('{n}', String(progress.plays))}
          </>
        )}
      </div>
      </>}
    </Card>
  )
}
