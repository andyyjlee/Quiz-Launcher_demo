import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { loadScores, loadWrongWords, getProgress } from '../../utils/storage'
import { BUILTIN_LIST_ID } from '../../data/builtinWords'
import type { Lang } from '../../types'
import Card from '../ui/Card'
import BackButton from '../ui/BackButton'

function ProgressRing({ pct, plays, lang }: { pct: number; plays: number; lang: Lang }) {
  const r = 26
  const circ = 2 * Math.PI * r
  const offset = circ * (1 - pct / 100)
  return (
    <div className="landing-ring">
      <svg width="68" height="68" viewBox="0 0 68 68" style={{ display: 'block' }}>
        <circle cx="34" cy="34" r={r} fill="none" strokeWidth="5" className="ring-track" />
        <circle
          cx="34" cy="34" r={r}
          fill="none" strokeWidth="5"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="ring-fill"
          style={{ transform: 'rotate(-90deg)', transformOrigin: '34px 34px', transition: 'stroke-dashoffset 1s ease' }}
        />
      </svg>
      <div className="ring-inner">
        <span className="ring-pct">{pct}%</span>
        <span className="ring-sub">{lang === 'ko' ? `${plays} / 30회` : `${plays} / 30`}</span>
      </div>
    </div>
  )
}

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
  const wrongWords = loadWrongWords()
  const progress = getProgress(BUILTIN_LIST_ID)
  const progressPct = Math.min(100, Math.round(progress.plays / 30 * 100))

  return (
    <Card scrollable>
      <BackButton onClick={() => setScreen('landing')} label={t('back', lang)} />

      <h1 className="font-black text-[1.6rem] mb-4 tracking-tight">{t('your_stats', lang)}</h1>

      {/* Stats badges + progress ring */}
      <div className="landing-stats-row">
        <div className="landing-badges">
          <div className="landing-badge">
            <span className="badge-val">{progress.highScore || '–'}</span>
            <span className="badge-lbl">BEST</span>
          </div>
          <div className="landing-badge">
            <span className="badge-val">{progress.plays}</span>
            <span className="badge-lbl">{lang === 'ko' ? '플레이' : 'PLAYS'}</span>
          </div>
          <div className="landing-badge">
            <span className="badge-val">{wrongWords.length}</span>
            <span className="badge-lbl">{lang === 'ko' ? '복습' : 'REVIEW'}</span>
          </div>
        </div>
        <ProgressRing pct={progressPct} plays={progress.plays} lang={lang} />
      </div>

      <h1 className="font-black text-[1.35rem] mb-4 tracking-tight">{t('leaderboard_title', lang)}</h1>

      {scores.length === 0 ? (
        <p className="text-[0.86rem] opacity-75">{t('leaderboard_empty', lang)}</p>
      ) : (
        scores.map((s, i) => (
          <div
            key={i}
            className="flex items-center gap-[10px] border-[3px] border-ink rounded-[10px] px-3 py-2 mb-2 bg-white"
            style={{ boxShadow: 'var(--shadow-md)' }}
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
