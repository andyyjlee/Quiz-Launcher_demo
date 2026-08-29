import { useState, useEffect } from 'react'
import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { getProgress } from '../../utils/storage'
import { getMeaning } from '../../utils/wordUtils'
import Card from '../ui/Card'
import Button from '../ui/Button'

export default function ResultScreen() {
  const { lang, currentList, gameResult, setScreen } = useApp()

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

  const progress = getProgress(currentList.id)
  const { score, bestStreakRun, wrongLog, correctLog, newAchievements } = gameResult
  const totalAnswered = correctLog.length + wrongLog.length
  const accuracy = totalAnswered > 0 ? Math.round((correctLog.length / totalAnswered) * 100) : 0

  const statsRows: { label: string; value: string; bar?: number }[] = [
    { label: t('result_accuracy', lang),  value: `${accuracy}%`, bar: accuracy },
    { label: t('result_best_combo', lang), value: String(bestStreakRun) },
    { label: t('result_high_score', lang), value: `${progress.highScore}${isNewHighScore ? ' ★' : ''}` },
    { label: t('result_plays', lang),      value: `${progress.plays}${t('result_plays_suffix', lang)}` },
  ]

  const footer = (
    <>
      {/* 재도전 버튼 2종 — 항상 노출되는 고정 영역 */}
      {/* Both labels share one size so neither wraps in the split row at
          ~320px ("즉시 재도전 ▶" / "Play Again ▶" overflow at .btn-neo's
          base 1rem). */}
      <div className="flex gap-2 mb-2">
        <Button className="flex-1 !text-[0.85rem] !py-[9px]" onClick={() => setScreen('game')}>
          {t('result_retry_quick', lang)}
        </Button>
        <Button variant="plain" className="flex-1 !text-[0.85rem] !py-[9px]" onClick={() => setScreen('start')}>
          {t('result_retry_settings', lang)}
        </Button>
      </div>
      <Button variant="plain" className="!text-[0.85rem] !py-[9px]" onClick={() => setScreen('landing')}>
        {t('home', lang)}
      </Button>
    </>
  )

  return (
    <Card footer={footer}>
      {/* 신기록 축하 배너 */}
      {showCelebration && (
        <div
          className="text-center mb-4 bg-accent border-[3px] border-ink rounded-[14px] px-4 py-3 animate-newHighPop relative overflow-hidden"
          style={{ boxShadow: 'var(--shadow-btn)' }}
          role="status"
          aria-live="polite"
        >
          <div className="font-black text-[1.25rem]">{t('new_high_banner', lang)}</div>
          <div className="text-[0.82rem] font-semibold mt-[2px]">{t('new_high_sub', lang)}</div>
        </div>
      )}
      {/* 신기록이지만 애니메이션 꺼진 경우 정적 배너 */}
      {isNewHighScore && prefersReducedMotion && (
        <div
          className="text-center mb-4 bg-accent border-[3px] border-ink rounded-[14px] px-4 py-3"
          style={{ boxShadow: 'var(--shadow-btn)' }}
          role="status"
        >
          <div className="font-black text-[1.25rem]">{t('new_high_banner', lang)}</div>
          <div className="text-[0.82rem] font-semibold mt-[2px]">{t('new_high_sub', lang)}</div>
        </div>
      )}

      <h1 className="font-black text-[1.35rem] mb-3 tracking-tight">{t('result_title', lang)}</h1>

      {/* Score — solid, on a fully bordered panel. The gradient this used
          to run faded to ~1.6:1 at its right edge on parchment. */}
      <div
        className="text-center mb-4 py-4 rounded-[12px] border-2"
        style={{ background: 'var(--preview-bg)', borderColor: 'var(--preview-accent)' }}
      >
        <p
          className="text-[0.66rem] font-bold uppercase tracking-widest mb-1"
          style={{ color: 'var(--ink-muted)' }}
        >
          {t('score_label', lang)}
        </p>
        <span
          className="font-black text-[3.2rem] leading-none"
          style={{ color: 'var(--landing-title-color)' }}
        >
          {score}
        </span>
      </div>

      {/* Stats */}
      {statsRows.map(({ label, value, bar }) => (
        <div
          key={label}
          className="py-[7px] border-b-2 border-dashed"
          style={{ borderColor: 'var(--border-soft)' }}
        >
          <div className="flex justify-between font-semibold text-[0.88rem]">
            <span>{label}</span>
            <span style={{ color: 'var(--badge-val-color)', fontWeight: 800 }}>{value}</span>
          </div>
          {bar !== undefined && (
            <div className="mt-[5px] h-[5px] rounded-full overflow-hidden" style={{ background: 'var(--ring-track)' }}>
              <div
                className="h-full rounded-full"
                style={{
                  width: `${bar}%`,
                  background: 'var(--ring-fill)',
                  transition: prefersReducedMotion ? 'none' : 'width 0.7s ease',
                }}
              />
            </div>
          )}
        </div>
      ))}

      {/* 무한 목숨 모드 배지 */}
      {gameResult.infiniteLivesEnabled && (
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

      {/* 틀린 단어 목록 — max-height 제거, 카드 전체가 스크롤 */}
      {wrongLog.length > 0 && (
        <div className="mt-[10px]">
          <div className="text-[0.8rem] font-bold mb-[4px]">{t('result_wrong_title', lang)}</div>
          {wrongLog.map((w, i) => (
            <div
              key={i}
              className="text-[0.8rem] py-[5px] border-b"
              style={{ borderColor: 'var(--border-soft)' }}
            >
              <b className="text-ink">{w.word}</b>
              {w.reading ? ` (${w.reading})` : ''} — {getMeaning(w, lang)}
            </div>
          ))}
        </div>
      )}

    </Card>
  )
}
