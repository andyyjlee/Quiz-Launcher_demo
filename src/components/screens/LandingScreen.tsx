import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { loadWrongWords, REVIEW_LIST_ID, getProgress } from '../../utils/storage'
import { BUILTIN_LIST_ID } from '../../data/builtinWords'
import type { Lang } from '../../types'
import Card from '../ui/Card'

function IconPlay() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  )
}
function IconBook({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </svg>
  )
}
function IconTrophy() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="8 21 12 21 16 21" />
      <line x1="12" y1="17" x2="12" y2="21" />
      <path d="M7 4H17l-1 7a4 4 0 0 1-8 0L7 4z" />
      <path d="M17 4h2a2 2 0 0 1 2 2v1a4 4 0 0 1-4 4h-1" />
      <path d="M7 4H5a2 2 0 0 0-2 2v1a4 4 0 0 0 4 4h1" />
    </svg>
  )
}
function IconGear() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  )
}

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

export default function LandingScreen() {
  const { lang, setScreen, setCurrentList } = useApp()
  const wrongWords = loadWrongWords()
  const hasEnough = wrongWords.length >= 4
  const progress = getProgress(BUILTIN_LIST_ID)

  // Progress toward 30-play goal
  const progressPct = Math.min(100, Math.round(progress.plays / 30 * 100))

  function startReview() {
    setCurrentList({
      id: REVIEW_LIST_ID,
      name: t('review_list_name', lang),
      builtin: false,
      hasCategories: false,
      createdAt: null,
      words: wrongWords,
    })
    setScreen('start')
  }

  return (
    <Card>
      {/* Settings icon — top-right corner */}
      <button
        className="landing-settings-btn"
        onClick={() => setScreen('settings')}
        aria-label="Settings"
      >
        <IconGear />
      </button>

      {/* Header */}
      <h1 className="landing-title">{t('landing_title', lang)}</h1>
      <p className="landing-sub">{t('landing_subtitle', lang)}</p>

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

      {/* Primary: New Game */}
      <button className="btn-start" onClick={() => setScreen('list')}>
        <IconPlay />
        <span>{lang === 'ko' ? '새 게임' : 'Start'}</span>
      </button>

      {/* Word Reader */}
      <button className="btn-read" onClick={() => setScreen('wordreader')}>
        <IconBook size={16} />
        <span>{lang === 'ko' ? '단어장 읽기' : 'Read Word List'}</span>
      </button>

      {/* Secondary: Review + Scores */}
      <div className="landing-secondary-row">
        <button
          className="btn-secondary-outline"
          onClick={hasEnough ? startReview : undefined}
          disabled={!hasEnough}
          title={!hasEnough ? t('review_no_words', lang) : undefined}
        >
          <IconBook />
          <span>{lang === 'ko' ? '복습' : 'Review'}</span>
          {hasEnough && (
            <span className="landing-badge-count">{wrongWords.length}</span>
          )}
        </button>
        <button
          className="btn-secondary-outline"
          onClick={() => setScreen('leaderboard')}
        >
          <IconTrophy />
          <span>{lang === 'ko' ? '최고기록' : 'Scores'}</span>
        </button>
      </div>
    </Card>
  )
}
