import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { loadScores } from '../../utils/storage'
import Card from '../ui/Card'
import BackButton from '../ui/BackButton'

function formatDate(iso: string, lang: string) {
  try {
    return new Date(iso).toLocaleDateString(lang === 'ko' ? 'ko-KR' : 'en-US', {
      year: 'numeric', month: '2-digit', day: '2-digit',
    })
  } catch { return '' }
}

export default function LeaderboardScreen() {
  const { lang, setScreen } = useApp()
  const scores = loadScores()

  return (
    <Card scrollable>
      <BackButton onClick={() => setScreen('landing')} label={t('back', lang)} />
      <h1 className="font-black text-[1.35rem] mb-4 tracking-tight">{t('leaderboard_title', lang)}</h1>

      {scores.length === 0 ? (
        <p className="text-[0.86rem] opacity-75">{t('leaderboard_empty', lang)}</p>
      ) : (
        scores.map((s, i) => (
          <div
            key={i}
            className="flex items-center gap-[10px] border-[3px] border-ink rounded-[10px] px-3 py-2 mb-2 bg-white"
            style={{ boxShadow: '3px 3px 0 #14181F' }}
          >
            <span className="font-black text-[1.1rem] w-7 text-center text-primary shrink-0">
              {i + 1}
            </span>
            <span className="flex-1 min-w-0">
              <div className="font-bold">{s.score}</div>
              <div className="text-[0.72rem] opacity-65">
                {s.wordListName} · {formatDate(s.date, lang)}
              </div>
            </span>
          </div>
        ))
      )}
    </Card>
  )
}
