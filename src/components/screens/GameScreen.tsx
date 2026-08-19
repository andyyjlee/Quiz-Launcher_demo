import { useEffect, useRef, useState, useCallback } from 'react'
import { useApp } from '../../context/AppContext'
import { t, catLabel } from '../../i18n'
import { useSound } from '../../hooks/useSound'
import { useParticles } from '../../hooks/useParticles'
import { useGameLogic } from '../../hooks/useGameLogic'
import { saveProgress, saveScoreEntry, getProgress, addWrongWords, removeCorrectWords, REVIEW_LIST_ID } from '../../utils/storage'
import Card from '../ui/Card'

export default function GameScreen() {
  const {
    lang, currentList, selectedMode, timeLimitEnabled, infiniteLivesEnabled,
    muted, setMuted, setScreen, setGameResult,
  } = useApp()

  const stageRef  = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [shakeClass, setShakeClass] = useState('')
  const [feverVisible, setFeverVisible] = useState(false)
  const [confirmExit, setConfirmExit] = useState(false)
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

    // 오답 단어 누적 저장, 복습 모드에서 맞힌 단어는 제거
    addWrongWords(result.wrongLog)
    if (currentList.id === REVIEW_LIST_ID) {
      removeCorrectWords(result.correctLog.map(w => w.word))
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
  }, [currentList, lang, setGameResult, setScreen])

  const {
    score, lives, streak, feverLeft, currentWord, options, timerPct, showExample, answered,
    startGame, answerByIndex, optionBtnsRef,
  } = useGameLogic({
    wordList: currentList!,
    selectedMode,
    timeLimitEnabled,
    infiniteLivesEnabled,
    lang,
    onGameOver: handleGameOver,
    onCorrect: (el) => {
      sound.correct()
      if (el) particles.burst(el)
    },
    onWrong:     () => sound.wrong(),
    onWrongWord: infiniteLivesEnabled ? (word) => addWrongWords([word]) : undefined,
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

  if (!currentList) return null

  const hearts = infiniteLivesEnabled
    ? '∞'
    : Array.from({ length: 3 }, (_, i) => i < lives ? '❤️' : '🖤').join('')
  const comboWord = lang === 'ko' ? '콤보' : 'Combo'
  const comboText = feverLeft > 0
    ? `${comboWord} ${streak} · 🔥 FEVER x2`
    : `${comboWord} ${streak}`
  const comboPct = Math.min(100, (streak % 5) * 20)

  return (
    <div ref={stageRef} className={`w-full max-w-[440px] relative ${shakeClass}`}>
      <canvas ref={canvasRef} id="particleCanvas" />

      {/* 나가기 버튼 — 항상 표시 */}
      <button
        onClick={() => setConfirmExit(true)}
        className="bg-white text-ink border-[3px] border-ink rounded-[8px] font-bold text-[0.78rem] px-3 py-[6px] cursor-pointer mb-3"
        style={{ boxShadow: '3px 3px 0 #14181F' }}
      >
        {t('quit_btn', lang)}
      </button>

      {/* 나가기 확인 모달 */}
      {confirmExit && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 rounded-[20px]">
          <div
            className="bg-bg border-[3px] border-ink rounded-[16px] px-6 py-5 text-center w-[260px]"
            style={{ boxShadow: '6px 6px 0 #14181F' }}
          >
            <div className="font-black text-[1rem] mb-1">{t('quit_confirm', lang)}</div>
            <div className="text-[0.8rem] opacity-60 mb-5">{t('quit_confirm_sub', lang)}</div>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setScreen('landing')}
                className="bg-danger text-white border-[3px] border-ink rounded-[8px] font-black text-[0.85rem] px-4 py-2 cursor-pointer"
                style={{ boxShadow: '3px 3px 0 #14181F' }}
              >
                {t('quit_yes', lang)}
              </button>
              <button
                onClick={() => setConfirmExit(false)}
                className="bg-white text-ink border-[3px] border-ink rounded-[8px] font-black text-[0.85rem] px-4 py-2 cursor-pointer"
                style={{ boxShadow: '3px 3px 0 #14181F' }}
              >
                {t('quit_no', lang)}
              </button>
            </div>
          </div>
        </div>
      )}

      <Card>
        {/* Fever banner */}
        <div
          className="absolute top-[-14px] left-1/2 bg-secondary text-white font-black px-[14px] py-[6px] rounded-full border-[3px] border-ink text-[0.8rem] pointer-events-none"
          style={{
            boxShadow: '3px 3px 0 #14181F',
            transform: feverVisible ? 'translateX(-50%) scale(1)' : 'translateX(-50%) scale(0)',
            animation: feverVisible ? 'feverPop 1.1s ease forwards' : 'none',
          }}
        >
          🔥 FEVER TIME x2
        </div>

        {/* HUD */}
        <div className="flex justify-between items-center mb-3">
          <div className="text-base tracking-widest">{hearts}</div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMuted(!muted)}
              className="text-[1.15rem] cursor-pointer opacity-60 hover:opacity-100 transition-opacity leading-none"
              title={muted ? '소리 켜기' : '소리 끄기'}
            >
              {muted ? '🔇' : '🔊'}
            </button>
            <div className="font-black text-[0.92rem]">
              {t('score_label', lang)} <span>{score}</span>
            </div>
          </div>
        </div>

        {/* Timer bar */}
        {timeLimitEnabled && (
          <div className="h-3 border-[3px] border-ink rounded-[8px] bg-white overflow-hidden mb-4">
            <div
              className="h-full bg-accent transition-none"
              style={{ width: `${timerPct * 100}%` }}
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
            <button
              key={i}
              ref={el => { optionBtnsRef.current[i] = el }}
              onClick={() => answerByIndex(i)}
              className={`opt-btn ${opt.state}`}
              disabled={answered}
            >
              <span className="absolute top-[3px] left-[6px] text-[0.6rem] opacity-35">{i + 1}</span>
              {opt.text}
            </button>
          ))}
        </div>

        {/* Combo bar */}
        <div className="mt-[14px]">
          <div className="h-[10px] border-[3px] border-ink rounded-[8px] overflow-hidden bg-white">
            <div
              className="h-full bg-secondary transition-all duration-200"
              style={{ width: `${comboPct}%` }}
            />
          </div>
          <div className="text-[0.75rem] mt-1 opacity-70">{comboText}</div>
        </div>

        {/* Example sentence */}
        <div
          className="mt-3 text-[0.78rem] leading-relaxed border-t-2 border-dashed border-black/[0.13] pt-2"
          style={{ opacity: showExample ? 0.85 : 0, transition: 'opacity .25s ease' }}
        >
          <div className="font-bold">{currentWord?.ex}</div>
          <div className="opacity-75">{currentWord?.exKo}</div>
        </div>
      </Card>
    </div>
  )
}
