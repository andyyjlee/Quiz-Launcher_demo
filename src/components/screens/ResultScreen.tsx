import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { getProgress } from '../../utils/storage'
import Card from '../ui/Card'
import Button from '../ui/Button'

export default function ResultScreen() {
  const { lang, currentList, gameResult, setScreen } = useApp()
  if (!currentList || !gameResult) { setScreen('landing'); return null }

  const progress = getProgress(currentList.id)
  const { score, bestStreakRun, wrongLog } = gameResult
  const isNewHigh = score >= progress.highScore

  return (
    <Card scrollable>
      <h1 className="font-black text-[1.35rem] mb-2 tracking-tight">{t('result_title', lang)}</h1>
      <div className="text-center mb-[10px]">
        <span className="font-black text-[2rem]">{score}</span>
      </div>

      {/* Stats */}
      {[
        { label: t('result_best_combo', lang), value: String(bestStreakRun) },
        { label: t('result_high_score', lang), value: `${progress.highScore}${isNewHigh ? ' 🆕' : ''}` },
        { label: t('result_plays', lang),      value: `${progress.plays}${t('result_plays_suffix', lang)}` },
      ].map(({ label, value }) => (
        <div key={label} className="flex justify-between py-[6px] border-b-2 border-dashed border-black/[0.13] font-semibold text-[0.88rem]">
          <span>{label}</span>
          <span dangerouslySetInnerHTML={{ __html: value }} />
        </div>
      ))}

      {/* Wrong words */}
      {wrongLog.length > 0 && (
        <div className="mt-[10px]">
          <div className="text-[0.8rem] font-bold mb-[2px]">{t('result_wrong_title', lang)}</div>
          <div className="max-h-[130px] overflow-y-auto pr-[2px]">
            {wrongLog.map((w, i) => (
              <div key={i} className="text-[0.8rem] py-[5px] border-b border-black/[0.08]">
                <b className="text-secondary">{w.word}</b>
                {w.reading ? ` (${w.reading})` : ''} — {w.meaning}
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
