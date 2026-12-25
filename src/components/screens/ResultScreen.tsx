import { Fragment, useState, useEffect } from 'react'
import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { buildReviewList, dueReviewItems, getProgress, nextReview, REVIEW_LIST_ID } from '../../utils/storage'
import { getMeaning } from '../../utils/wordUtils'
import { reviewDayLabel } from '../../utils/reviewLabel'
import Card from '../ui/Card'
import Button from '../ui/Button'

export default function ResultScreen() {
  const { lang, currentList, gameResult, setScreen, setCurrentList } = useApp()

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const isNewHighScore = gameResult?.isNewHighScore ?? false
  const [showCelebration, setShowCelebration] = useState(isNewHighScore && !prefersReducedMotion)
  useEffect(() => {
    if (!isNewHighScore) return
    const timer = setTimeout(() => setShowCelebration(false), 3200)
    return () => clearTimeout(timer)
  }, [isNewHighScore])

  // Redirect in an effect, not during render (StrictMode warns and it can loop).
  const missingRun = !currentList || !gameResult
  useEffect(() => {
    if (missingRun) setScreen('landing')
  }, [missingRun, setScreen])
  if (!currentList || !gameResult) return null

  const isReview = currentList.id === REVIEW_LIST_ID
  const dueLeft = isReview ? dueReviewItems().length : 0
  const progress = getProgress(currentList.id)
  const { score, bestStreakRun, wrongLog, correctLog, newAchievements } = gameResult
  const totalAnswered = correctLog.length + wrongLog.length
  const accuracy = totalAnswered > 0 ? Math.round((correctLog.length / totalAnswered) * 100) : 0

  const statsRows: { label: string; value: string }[] = [
    { label: t('result_accuracy', lang),   value: `${accuracy}%` },
    { label: t('result_best_combo', lang), value: String(bestStreakRun) },
    ...(isReview ? [] : [
      { label: t('result_high_score', lang), value: `${progress.highScore}${isNewHighScore ? ' ★' : ''}` },
      { label: t('result_plays', lang),      value: `${progress.plays}${t('result_plays_suffix', lang)}` },
    ]),
  ]

  // 신기록 배너 — 애니메이션 버전과 정적 버전이 같은 마크업을 공유한다.
  const showHighBanner = showCelebration || (isNewHighScore && prefersReducedMotion)
  const highBanner = showHighBanner && (
    <div
      className={`result-highbanner ${showCelebration ? 'animate-newHighPop' : ''}`}
      style={{ boxShadow: 'var(--shadow-btn)' }}
      role="status"
      aria-live="polite"
    >
      <span className="font-black text-[1.02rem] leading-none">{t('new_high_banner', lang)}</span>
      <span className="text-[0.74rem] font-semibold">{t('new_high_sub', lang)}</span>
    </div>
  )

  function continueReview() {
    setCurrentList(buildReviewList(t('review_list_name', lang)))
    setScreen('game')
  }

  const footer = (
    <>
      {isReview && dueLeft > 0 && (
        <Button className="!text-[0.85rem] !py-[9px] mb-2" onClick={continueReview}>
          {t('review_continue', lang).replace('{n}', String(dueLeft))}
        </Button>
      )}
      {/* 재도전 버튼 2종 — 항상 노출되는 고정 영역 */}
      {/* Both labels share one size so neither wraps in the split row at
          ~320px ("즉시 재도전 ▶" / "Play Again ▶" overflow at .btn-neo's
          base 1rem). */}
      {!isReview && <div className="flex gap-2 mb-2">
        <Button className="flex-1 !text-[0.85rem] !py-[9px]" onClick={() => setScreen('game')}>
          {t('result_retry_quick', lang)}
        </Button>
        <Button variant="plain" className="flex-1 !text-[0.85rem] !py-[9px]" onClick={() => setScreen('start')}>
          {t('result_retry_settings', lang)}
        </Button>
      </div>}
      <Button variant="plain" className="!text-[0.85rem] !py-[9px]" onClick={() => setScreen('landing')}>
        {t('home', lang)}
      </Button>
    </>
  )

  return (
    <Card footer={footer} className="result-card">
      {/* 요약(점수·통계·버튼)은 항상 한 화면에 들어오고, 길어질 수 있는
          '틀린 단어' 목록만 자체 영역에서 스크롤된다. */}
      <div className="result-scroll">
        {highBanner}

        <h1 className="result-title">{t(isReview ? 'review_result_title' : 'result_title', lang)}</h1>

        {/* Score — solid panel, fully bordered. */}
        <div className="result-score">
          <p className="result-score__label">{t('score_label', lang)}</p>
          <span className="result-score__value">{score}</span>
        </div>

        {/* Stats readout */}
        <div className="result-stats">
          {statsRows.map(({ label, value }, i) => (
            <Fragment key={label}>
              <div className="result-stats__cell">
                <span>{label}</span>
                <span className="result-stats__value">{value}</span>
              </div>
              {/* 정답률 게이지 — 정답률 행 바로 아래 */}
              {i === 0 && (
                <div className="result-stats__bar" aria-hidden="true">
                  <div
                    style={{
                      transform: `scaleX(${Math.max(0, Math.min(100, accuracy)) / 100})`,
                      transition: prefersReducedMotion ? 'none' : undefined,
                    }}
                  />
                </div>
              )}
            </Fragment>
          ))}
        </div>

        {isReview && dueLeft === 0 && (
          <p className="text-[0.82rem] font-bold text-center mt-[10px]">
            {t('review_done', lang)} {nextReview() && reviewDayLabel(nextReview(), lang)}
          </p>
        )}

        {/* 무한 목숨 모드 배지 */}
        {gameResult.infiniteLivesEnabled && !isReview && (
          <div
            className="mt-[10px] border-[3px] border-ink rounded-[10px] px-3 py-2 bg-accent text-ink font-black text-[0.82rem]"
            style={{ boxShadow: 'var(--shadow-md)' }}
          >
            {t('result_infinite_lives_badge', lang)}
          </div>
        )}

        {/* 새 업적 알림 */}
        {newAchievements.length > 0 && (
          <div
            className="mt-[10px] border-[3px] border-ink rounded-[10px] px-3 py-2 bg-secondary text-white"
            style={{ boxShadow: 'var(--shadow-md)' }}
            role="status"
          >
            <div className="font-black text-[0.82rem] mb-1">{t('result_new_achievement', lang)}</div>
            {newAchievements.map((name) => (
              <div key={name} className="text-[0.8rem] font-semibold">{name}</div>
            ))}
          </div>
        )}

        {/* 틀린 단어 목록 — 자체 영역에서만 스크롤 (페이지는 스크롤되지 않음) */}
        {wrongLog.length > 0 && (
          <div className="result-wrong">
            <div className="result-wrong__title">{t('result_wrong_title', lang)}</div>
            <div className="result-wrong__list">
              {[...new Set(wrongLog)].map((w, i) => (
                <div key={i} className="result-wrong__row">
                  <div>
                    <b>{w.word}</b>
                    {w.reading ? ` (${w.reading})` : ''} — {getMeaning(w, lang)}
                  </div>
                  {w.ex && (
                    <div className="result-wrong__ex">
                      <span className="result-wrong__ex-src">{w.ex}</span>
                      {w.exKo && <span className="result-wrong__ex-trans">{w.exKo}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Card>
  )
}
