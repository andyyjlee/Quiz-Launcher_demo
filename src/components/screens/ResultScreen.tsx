import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { getProgress } from '../../utils/storage'
import { getMeaning } from '../../utils/wordUtils'
import Card from '../ui/Card'
import Button from '../ui/Button'

export default function ResultScreen() {
  const { lang, currentList, gameResult, setScreen } = useApp()
  if (!currentList || !gameResult) { setScreen('landing'); return null }

  const progress = getProgress(currentList.id)
  const { score, bestStreakRun, wrongLog, correctLog, newAchievements } = gameResult
  const isNewHigh = score > progress.highScore || (progress.plays === 1)
  const totalAnswered = correctLog.length + wrongLog.length
  const accuracy = totalAnswered > 0 ? Math.round((correctLog.length / totalAnswered) * 100) : 0

  return (
    <Card scrollable>
      <h1 className="font-black text-[1.35rem] mb-2 tracking-tight">{t('result_title', lang)}</h1>
      <div className="text-center mb-[10px]">
        <span className="font-black text-[2rem]">{score}</span>
      </div>

      {/* Stats */}
      {[
        { label: t('result_accuracy', lang),   value: `${accuracy}%` },
        { label: t('result_best_combo', lang),  value: String(bestStreakRun) },
        { label: t('result_high_score', lang),  value: `${progress.highScore}${isNewHigh ? ' 🆕' : ''}` },
        { label: t('result_plays', lang),       value: `${progress.plays}${t('result_plays_suffix', lang)}` },
      ].map(({ label, value }) => (
        <div key={label} className="flex justify-between py-[6px] border-b-2 border-dashed border-black/[0.13] font-semibold text-[0.88rem]">
          <span>{label}</span>
          <span>{value}</span>
        </div>
      ))}

      {/* 무한 목숨 모드 배지 */}
      {gameResult.infiniteLivesEnabled && (
        <div className="mt-[10px] border-[3px] border-ink rounded-[10px] px-3 py-2 bg-accent text-ink font-black text-[0.82rem]" style={{ boxShadow: '3px 3px 0 #14181F' }}>
          {t('result_infinite_lives_badge', lang)}
        </div>
      )}

      {/* 새 업적 알림 */}
      {newAchievements.length > 0 && (
        <div className="mt-[10px] border-[3px] border-ink rounded-[10px] px-3 py-2 bg-secondary text-white" style={{ boxShadow: '3px 3px 0 #14181F' }}>
          <div className="font-black text-[0.82rem] mb-1">{t('result_new_achievement', lang)}</div>
          {newAchievements.map((name) => (
            <div key={name} className="text-[0.8rem] font-semibold opacity-90">{name}</div>
          ))}
        </div>
      )}

      {/* Wrong words */}
      {wrongLog.length > 0 && (
        <div className="mt-[10px]">
          <div className="text-[0.8rem] font-bold mb-[2px]">{t('result_wrong_title', lang)}</div>
          <div className="max-h-[130px] overflow-y-auto pr-[2px]">
            {wrongLog.map((w, i) => (
              <div key={i} className="text-[0.8rem] py-[5px] border-b border-black/[0.08]">
                <b className="text-secondary">{w.word}</b>
                {w.reading ? ` (${w.reading})` : ''} — {getMeaning(w, lang)}
              </div>
            ))}
          </div>
        </div>
      )}

      <Button className="mt-[10px] mb-[10px]" onClick={() => setScreen('start')}>
        {t('retry_btn', lang)}
      </Button>
      <Button variant="plain" onClick={() => setScreen('landing')}>
        {t('home', lang)}
      </Button>
    </Card>
  )
}
