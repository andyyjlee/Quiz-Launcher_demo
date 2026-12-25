import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { useApp } from '../../context/AppContext'
import { t, catLabel } from '../../i18n'
import { useSound } from '../../hooks/useSound'
import { useParticles } from '../../hooks/useParticles'
import { useGameLogic } from '../../hooks/useGameLogic'
import { saveProgress, saveScoreEntry, getProgress, loadAllWordLists, recordMiss, recordReviewCorrect, REVIEW_LIST_ID } from '../../utils/storage'
import Card from '../ui/Card'
import Button from '../ui/Button'

export default function GameScreen() {
  const {
    lang, currentList, selectedMode, timeLimitEnabled, infiniteLivesEnabled: infiniteSetting,
    muted, setScreen, setGameResult,
  } = useApp()
  const isReview = currentList?.id === REVIEW_LIST_ID
  // A review always runs to the end: three misses would cut off exactly the
  // words that need it most.
  const infiniteLivesEnabled = infiniteSetting || isReview
  const distractorWords = useMemo(
    () => isReview ? loadAllWordLists().flatMap(l => l.words) : (currentList?.words ?? []),
    [isReview, currentList],
  )

  const stageRef  = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const quitCancelRef = useRef<HTMLButtonElement>(null)
  const [shakeClass, setShakeClass] = useState('')
  const [feverVisible, setFeverVisible] = useState(false)
  const [dialog, setDialog] = useState<'quit' | 'pause' | null>(null)
  const sound    = useSound()
  sound.muted = muted
  const particles = useParticles(canvasRef, stageRef)

  // resize canvas
  useEffect(() => {
    const resize = () => {
      const stage = stageRef.current
      const canvas = canvasRef.current
      if (stage && canvas) {
        canvas.width  = stage.clientWidth
        canvas.height = stage.clientHeight
      }
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  function shake(type: 'small' | 'big' | 'gameover' = 'small') {
    const cls = type === 'gameover' ? 'animate-shakeGameOver' : type === 'big' ? 'animate-shakeBig' : 'animate-shake'
    const dur = type === 'gameover' ? 700 : type === 'big' ? 450 : 220
    setShakeClass('')
    requestAnimationFrame(() => setShakeClass(cls))
    setTimeout(() => setShakeClass(''), dur)
  }

  function triggerFever() {
    setFeverVisible(false)
    requestAnimationFrame(() => setFeverVisible(true))
    setTimeout(() => setFeverVisible(false), 1100)
  }

  const handleGameOver = useCallback((result: {
    score: number
    bestStreakRun: number
    wrongLog: import('../../types').Word[]
    correctLog: import('../../types').Word[]
    timeLimitEnabled: boolean
    infiniteLivesEnabled: boolean
  }) => {
    if (!currentList) return
    // Every answer already updated the review schedule; reviews keep no score.
    if (isReview) {
      setGameResult({ ...result, newAchievements: [], isNewHighScore: false })
      setScreen('result')
      return
    }
    const progress = getProgress(currentList.id)
    const prevHighScore = progress.highScore
    progress.plays += 1
    const newAchievements: string[] = []

    if (!result.infiniteLivesEnabled) {
      progress.highScore  = Math.max(progress.highScore, result.score)
      progress.bestStreak = Math.max(progress.bestStreak, result.bestStreakRun)
      function unlock(id: string, label: string) {
        if (!progress.achievements.includes(id)) {
          progress.achievements.push(id)
          newAchievements.push(label)
        }
      }
      if (progress.plays === 1)        unlock('first_play', t('achievement_first_play', lang))
      if (result.bestStreakRun >= 10)  unlock('combo_10',   t('achievement_combo_10', lang))
      if (result.bestStreakRun >= 20)  unlock('combo_20',   t('achievement_combo_20', lang))
      if (result.score >= 3000)        unlock('score_3000', t('achievement_score_3000', lang))
    } else {
      if (progress.plays === 1 && !progress.achievements.includes('first_play')) {
        progress.achievements.push('first_play')
        newAchievements.push(t('achievement_first_play', lang))
      }
    }

    saveProgress(currentList.id, progress)
    if (!result.infiniteLivesEnabled) {
      saveScoreEntry({
        score: result.score,
        wordListId: currentList.id,
        wordListName: currentList.builtin ? t('builtin_list_name', lang) : (currentList.name ?? ''),
        date: new Date().toISOString(),
        timeLimit: result.timeLimitEnabled,
      })
    }
    const isNewHighScore = !result.infiniteLivesEnabled && result.score > prevHighScore
    setGameResult({
      score: result.score,
      bestStreakRun: result.bestStreakRun,
      wrongLog: result.wrongLog,
      correctLog: result.correctLog,
      timeLimitEnabled: result.timeLimitEnabled,
      infiniteLivesEnabled: result.infiniteLivesEnabled,
      newAchievements,
      isNewHighScore,
    })
    setScreen('result')
  }, [currentList, isReview, lang, setGameResult, setScreen])

  const {
    score, lives, streak, feverLeft, currentWord, options, timerPct, showExample, answered, questionKey,
    lastAnswerCorrect, startGame, answerByIndex, finishRun, optionBtnsRef,
  } = useGameLogic({
    wordList: currentList!,
    selectedMode,
    timeLimitEnabled,
    infiniteLivesEnabled,
    lang,
    paused: dialog !== null,
    review: isReview,
    distractorWords,
    onGameOver: handleGameOver,
    onCorrect: (el) => {
      if (isReview && currentWord) recordReviewCorrect(currentWord)
      sound.correct()
      if (el) particles.burst(el)
    },
    onWrong:     () => sound.wrong(),
    // Saved on the spot, so quitting early cannot lose it.
    onWrongWord: (word) => isReview ? recordMiss(word) : recordMiss(word, currentList!.id),
    onLevelUp:   () => { sound.levelup(); triggerFever() },
    onDanger:    () => sound.danger(),
    onShake:     () => shake('small'),
    onShakeBig:  () => shake('gameover'),
  })

  useEffect(() => {
    sound.ensure()
    startGame()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function IconX() {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
      </svg>
    )
  }

  // Answer marks — colour alone never carries correctness.
  function IconCheck() {
    return (
      <svg className="opt-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    )
  }
  function IconCross() {
    return (
      <svg className="opt-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           strokeWidth="3.5" strokeLinecap="round" aria-hidden="true">
        <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    )
  }

  // keyboard shortcuts 1-4
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (answered) return
      const idx = parseInt(e.key, 10) - 1
      if (idx >= 0 && idx < options.length) answerByIndex(idx)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [answered, options, answerByIndex])

  // Coming back from another app lands on a pause screen, not a running clock.
  useEffect(() => {
    if (!timeLimitEnabled) return
    function onVisibility() {
      if (document.hidden) setDialog(d => d ?? 'pause')
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [timeLimitEnabled])

  // Quit / pause dialog: Escape closes it, focus starts on the safe action.
  useEffect(() => {
    if (!dialog) return
    quitCancelRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setDialog(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dialog])

  if (!currentList) return null

  const hearts = infiniteLivesEnabled
    ? '∞'
    : Array.from({ length: 3 }, (_, i) => i < lives ? '❤️' : '🖤').join('')
  const livesAriaLabel = infiniteLivesEnabled
    ? t('a11y_invincible_mode', lang)
    : t('a11y_lives_remaining', lang).replace('{n}', String(lives))
  const comboWord = t('combo_label', lang)
  const comboText = feverLeft > 0
    ? `${comboWord} ${streak} · 🔥 FEVER x2`
    : `${comboWord} ${streak}`
  const comboPct = Math.min(100, (streak % 5) * 20)

  const correctMeaning = options.find(o => o.state === 'correct')?.text ?? ''
  const announcement = [
    lastAnswerCorrect ? t('a11y_correct', lang) : t('a11y_wrong', lang),
    lastAnswerCorrect ? '' : `${t('a11y_answer_was', lang)} ${correctMeaning}`,
    livesAriaLabel,
    `${t('score_label', lang)} ${score}`,
  ].filter(Boolean).join('. ')

  return (
    <div ref={stageRef} className={`w-full max-w-[440px] relative ${shakeClass}`}>
      <canvas ref={canvasRef} id="particleCanvas" />

      {/* 나가기 확인 · 일시정지 모달 */}
      {dialog && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quit-modal-title"
        >
          <div className="modal-panel">
            <div id="quit-modal-title" className="modal-title">{t(dialog === 'pause' ? 'pause_title' : 'quit_confirm', lang)}</div>
            {!infiniteLivesEnabled && <div className="modal-body">{t('quit_confirm_sub', lang)}</div>}
            <div className="modal-actions">
              <Button ref={quitCancelRef} variant="plain" onClick={() => setDialog(null)}>
                {t('quit_no', lang)}
              </Button>
              <Button variant="danger" onClick={() => infiniteLivesEnabled ? finishRun() : setScreen('landing')}>
                {t(infiniteLivesEnabled ? 'finish_btn' : 'quit_yes', lang)}
              </Button>
            </div>
          </div>
        </div>
      )}

      <Card>
        {/* Fever banner */}
        <div
          className="absolute top-[-14px] left-1/2 bg-secondary text-white font-black px-[14px] py-[6px] rounded-full border-[3px] border-ink text-[0.8rem] pointer-events-none"
          style={{
            boxShadow: 'var(--shadow-md)',
            transform: feverVisible ? 'translateX(-50%) scale(1)' : 'translateX(-50%) scale(0)',
            animation: feverVisible ? 'feverPop 1.1s ease forwards' : 'none',
          }}
        >
          🔥 FEVER TIME x2
        </div>

        {/* Screen-reader running commentary: correctness, lives, score. */}
        <div className="sr-only" role="status" aria-live="assertive" aria-atomic="true">
          {answered && lastAnswerCorrect !== null ? announcement : ''}
        </div>

        {/* HUD: Quit / Finish · Lives · Score */}
        <div className="flex items-center mb-3 gap-2">
          <div style={{ flex: 1 }}>
            <button
              className="game-quit-btn"
              onClick={() => infiniteLivesEnabled ? finishRun() : setDialog('quit')}
            >
              {!infiniteLivesEnabled && <IconX />}
              <span>{infiniteLivesEnabled ? t('finish_btn', lang) : t('quit_btn', lang)}</span>
            </button>
          </div>
          <div
            className="text-base tracking-widest text-center"
            style={{ flex: 1 }}
            role="img"
            aria-label={livesAriaLabel}
          >
            {hearts}
          </div>
          <div className="font-black text-[0.92rem] text-right" style={{ flex: 1 }}>
            {t('score_label', lang)} <span>{score}</span>
          </div>
        </div>

        {/* Timer bar */}
        {timeLimitEnabled && (
          <div
            role="progressbar"
            aria-valuenow={Math.round(timerPct * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t('a11y_time_remaining', lang)}
            className="h-3 border-[3px] border-ink rounded-[8px] overflow-hidden mb-4"
            style={{ background: 'var(--timer-track-bg)' }}
          >
            <div
              className="h-full transition-none"
              style={{ width: `${timerPct * 100}%`, background: 'var(--timer-fill)' }}
            />
          </div>
        )}

        {/* Category badge */}
        {currentWord?.cat && (
          <div className="text-center mb-2">
            <span className="inline-block bg-secondary text-white text-[0.68rem] font-bold px-[9px] py-[3px] rounded-full border-2 border-ink">
              {catLabel(currentWord.cat, lang)}
            </span>
          </div>
        )}

        {/* Word */}
        <div className="font-black text-[2rem] text-center leading-[1.15] mb-[2px] break-keep">
          {currentWord?.word}
        </div>
        <div className="text-center text-[0.95rem] text-primary font-bold mb-4">
          {currentWord?.reading && currentWord.reading !== currentWord.word ? currentWord.reading : ''}
        </div>

        {/* Options */}
        <div className="grid grid-cols-2 gap-[10px]">
          {options.map((opt, i) => (
            /* aria-disabled, not disabled: a disabled element drops focus to
               <body>, forcing a keyboard user to re-traverse every question. */
            <button
              key={`${questionKey}-${i}`}
              ref={el => { optionBtnsRef.current[i] = el }}
              onClick={() => { if (!answered) answerByIndex(i) }}
              className={`opt-btn ${opt.state}`}
              aria-disabled={answered}
            >
              <span
                className="absolute top-[3px] left-[6px] text-[0.68rem] font-bold"
                style={{ color: 'var(--ink-muted)' }}
                aria-hidden="true"
              >
                {i + 1}
              </span>
              {opt.state === 'correct' && <IconCheck />}
              {opt.state === 'wrong' && <IconCross />}
              {opt.text}
            </button>
          ))}
        </div>

        {/* Combo bar */}
        <div className="mt-[14px]">
          <div className="h-[10px] border-[3px] border-ink rounded-[8px] overflow-hidden" style={{ background: 'var(--combo-track-bg)' }}>
            <div
              className="h-full transition-all duration-200"
              style={{ width: `${comboPct}%`, background: 'var(--combo-fill)' }}
            />
          </div>
          <div className="text-[0.75rem] mt-1" style={{ color: 'var(--ink-muted)' }}>{comboText}</div>
        </div>

        {/* Example sentence — only reserves space when the word has one,
            so uploaded lists without examples don't play with an empty rule. */}
        {currentWord?.ex && (
          <div
            className="mt-3 text-[0.78rem] leading-relaxed border-t-2 border-dashed pt-2"
            style={{
              borderColor: 'var(--border-soft)',
              opacity: showExample ? 1 : 0,
              transition: 'opacity .25s ease',
            }}
          >
            <div className="font-bold">{currentWord.ex}</div>
            <div style={{ color: 'var(--ink-muted)' }}>{currentWord.exKo}</div>
          </div>
        )}
      </Card>
    </div>
  )
}
