import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { loadWrongWords, REVIEW_LIST_ID } from '../../utils/storage'
import Card from '../ui/Card'
import Button from '../ui/Button'

export default function LandingScreen() {
  const { lang, setScreen, setCurrentList } = useApp()
  const wrongWords = loadWrongWords()
  const hasEnough  = wrongWords.length >= 4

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
      <h1 className="font-black text-[1.35rem] mb-1 tracking-tight">{t('landing_title', lang)}</h1>
      <p className="text-[0.86rem] opacity-75 leading-snug mb-4">{t('landing_subtitle', lang)}</p>

      <Button className="mb-[10px]" onClick={() => setScreen('list')}>
        {t('nav_new_game', lang)}
      </Button>

      {/* 복습 버튼: 오답 단어 수 표시, 4개 미만이면 비활성 */}
      <button
        onClick={hasEnough ? startReview : undefined}
        disabled={!hasEnough}
        className="btn-neo mb-[10px] flex items-center justify-center gap-2"
        style={{
          background: hasEnough ? '#FF3E9A' : '#555',
          cursor: hasEnough ? 'pointer' : 'not-allowed',
          opacity: hasEnough ? 1 : 0.55,
        }}
      >
        {t('nav_review', lang)}
        <span className="text-[0.78rem] opacity-80 font-normal">
          {hasEnough
            ? `(${wrongWords.length})`
            : `— ${t('review_no_words', lang)}`}
        </span>
      </button>

      <Button variant="accent" className="mb-[10px]" onClick={() => setScreen('leaderboard')}>
        {t('nav_leaderboard', lang)}
      </Button>
      <Button variant="plain" onClick={() => setScreen('settings')}>
        {t('nav_settings', lang)}
      </Button>
    </Card>
  )
}
