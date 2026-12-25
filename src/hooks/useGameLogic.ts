import { useState, useRef, useEffect } from 'react'
import type { Word, WordList, Lang } from '../types'
import { shuffle } from '../utils/shuffle'
import { getMeaning } from '../utils/wordUtils'

export interface OptionState {
  text: string
  state: 'idle' | 'correct' | 'wrong' | 'hint'
}

interface Callbacks {
  onGameOver: (result: {
    score: number
    bestStreakRun: number
    wrongLog: Word[]
    correctLog: Word[]
    timeLimitEnabled: boolean
    infiniteLivesEnabled: boolean
  }) => void
  onCorrect: (btnEl: HTMLElement | null) => void
  onWrong: () => void
  onWrongWord?: (word: Word) => void
  onLevelUp: () => void
  onDanger: () => void
  onShake: () => void
  onShakeBig: () => void
}

interface UseGameLogicOptions extends Callbacks {
  wordList: WordList
  selectedMode: string
  timeLimitEnabled: boolean
  infiniteLivesEnabled: boolean
  lang: Lang
  /** Freezes the countdown and ignores answers. */
  paused: boolean
  /** Spaced review: a missed word returns at the end until it is answered. */
  review: boolean
  /** Source of wrong options when the played words alone can't fill them. */
  distractorWords: Word[]
}

export function useGameLogic({
  wordList, selectedMode, timeLimitEnabled, infiniteLivesEnabled, lang,
  paused, review, distractorWords,
  onGameOver, onCorrect, onWrong, onWrongWord, onLevelUp, onDanger, onShake, onShakeBig,
}: UseGameLogicOptions) {
  const langRef = useRef<Lang>(lang)
  langRef.current = lang
  const infiniteLivesRef = useRef(infiniteLivesEnabled)
  infiniteLivesRef.current = infiniteLivesEnabled
  const pausedRef = useRef(paused)
  pausedRef.current = paused

  // ── Always-fresh callbacks (no stale-closure risk) ──────────────────
  const cbRef = useRef<Callbacks>({ onGameOver, onCorrect, onWrong, onWrongWord, onLevelUp, onDanger, onShake, onShakeBig })
  cbRef.current = { onGameOver, onCorrect, onWrong, onWrongWord, onLevelUp, onDanger, onShake, onShakeBig }

  // ── Mutable game state in refs (survives re-renders without causing them) ─
  const poolRef        = useRef<Word[]>([])
  const orderRef       = useRef<number[]>([])
  const qIndexRef      = useRef(0)
  const scoreRef       = useRef(0)
  const livesRef       = useRef(3)
  const streakRef      = useRef(0)
  const bestStreakRef  = useRef(0)
  const missStreakRef  = useRef(0)
  const feverLeftRef   = useRef(0)
  const wrongLogRef    = useRef<Word[]>([])
  const correctLogRef  = useRef<Word[]>([])
  const answeredRef    = useRef(false)
  const timerRafRef    = useRef<number | null>(null)
  const nextStepRef    = useRef<number | undefined>(undefined)
  const timeLimitRef   = useRef(timeLimitEnabled)
  timeLimitRef.current = timeLimitEnabled

  // ── React state (only what needs to drive re-renders) ───────────────
  const [score,       setScore]       = useState(0)
  const [lives,       setLives]       = useState(3)
  const [streak,      setStreak]      = useState(0)
  const [feverLeft,   setFeverLeft]   = useState(0)
  const [currentWord, setCurrentWord] = useState<Word | null>(null)
  const [options,     setOptions]     = useState<OptionState[]>([])
  const [timerPct,    setTimerPct]    = useState(1)
  const [showExample, setShowExample] = useState(false)
  const [answered,    setAnswered]    = useState(false)
  const [questionKey, setQuestionKey] = useState(0)
  const [lastAnswerCorrect, setLastAnswerCorrect] = useState<boolean | null>(null)

  // ── nextQuestion stored in a ref so handleAnswer always calls the latest ─
  const nextQuestionRef = useRef<() => void>(() => {})
  const optionBtnsRef   = useRef<(HTMLButtonElement | null)[]>([])

  // Helpers
  // A leftover next-question timeout would keep the run playing after it ended.
  function cancelPending() {
    if (timerRafRef.current) cancelAnimationFrame(timerRafRef.current)
    window.clearTimeout(nextStepRef.current)
  }

  function buildPool(): Word[] {
    return selectedMode === 'all'
      ? wordList.words.slice()
      : wordList.words.filter(w => w.cat === selectedMode)
  }

  function refillOrder() {
    orderRef.current  = shuffle(poolRef.current.map((_, i) => i))
    qIndexRef.current = 0
  }

  function pickDistractors(item: Word, n: number): string[] {
    const correctMeaning = getMeaning(item, langRef.current)
    const meanings = [...shuffle(poolRef.current), ...shuffle(distractorWords)]
      .map(w => getMeaning(w, langRef.current))
      .filter(m => m !== correctMeaning)
    return [...new Set(meanings)].slice(0, n)
  }

  function countUpScore(from: number, to: number, duration: number) {
    const start = performance.now()
    function tick(now: number) {
      const t      = Math.min((now - start) / Math.max(duration, 1), 1)
      const eased  = 1 - Math.pow(1 - t, 3)
      setScore(Math.round(from + (to - from) * eased))
      if (t < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }

  // handleAnswer – uses cbRef and nextQuestionRef so it's never stale
  function handleAnswer(isCorrect: boolean, selectedIdx: number | null, item: Word) {
    if (answeredRef.current) return
    answeredRef.current = true
    setAnswered(true)
    setLastAnswerCorrect(isCorrect)
    if (timerRafRef.current) cancelAnimationFrame(timerRafRef.current)

    const correctText = getMeaning(item, langRef.current)
    setOptions(prev =>
      prev.map((o, i) => {
        if (o.text === correctText) return { ...o, state: 'correct' as const }
        if (!isCorrect && i === selectedIdx) return { ...o, state: 'wrong' as const }
        return o
      })
    )
    if (item.ex) setShowExample(true)

    if (isCorrect) {
      missStreakRef.current = 0
      streakRef.current++
      bestStreakRef.current = Math.max(bestStreakRef.current, streakRef.current)
      setStreak(streakRef.current)
      const mult   = feverLeftRef.current > 0 ? 2 : 1
      const gained = 100 * mult
      countUpScore(scoreRef.current, scoreRef.current + gained, 400)
      scoreRef.current += gained

      correctLogRef.current.push(item)
      const btnEl = selectedIdx !== null ? (optionBtnsRef.current[selectedIdx] ?? null) : null
      cbRef.current.onCorrect(btnEl)

      if (feverLeftRef.current > 0) {
        feverLeftRef.current--
        setFeverLeft(feverLeftRef.current)
      }
      if (streakRef.current % 5 === 0 && streakRef.current > 0 && feverLeftRef.current <= 0) {
        feverLeftRef.current = 3
        setFeverLeft(3)
        cbRef.current.onLevelUp()
        cbRef.current.onShake()
      }
    } else {
      missStreakRef.current++
      streakRef.current = 0
      setStreak(0)
      cbRef.current.onWrong()
      wrongLogRef.current.push(item)
      cbRef.current.onWrongWord?.(item)
      if (review) orderRef.current.push(orderRef.current[qIndexRef.current])
      if (!infiniteLivesRef.current) {
        livesRef.current--
        setLives(livesRef.current)
      }
    }

    nextStepRef.current = window.setTimeout(() => {
      qIndexRef.current++
      if (!infiniteLivesRef.current && livesRef.current <= 0) {
        cbRef.current.onShakeBig()
        nextStepRef.current = window.setTimeout(() => {
          cbRef.current.onGameOver({
            score: scoreRef.current,
            bestStreakRun: bestStreakRef.current,
            wrongLog: wrongLogRef.current,
            correctLog: correctLogRef.current,
            timeLimitEnabled: timeLimitRef.current,
            infiniteLivesEnabled: false,
          })
        }, 700)
        return
      }
      // An invincible run ends after one full pass through the list, so
      // the gentler mode still produces a result, a score and a record
      // instead of looping forever and discarding everything on Quit.
      if (infiniteLivesRef.current && qIndexRef.current >= orderRef.current.length) {
        cbRef.current.onGameOver({
          score: scoreRef.current,
          bestStreakRun: bestStreakRef.current,
          wrongLog: wrongLogRef.current,
          correctLog: correctLogRef.current,
          timeLimitEnabled: timeLimitRef.current,
          infiniteLivesEnabled: true,
        })
        return
      }
      nextQuestionRef.current()
    }, 1300)
  }

  // nextQuestion – defined as a plain function, ref always updated below
  function nextQuestion() {
    if (timerRafRef.current) cancelAnimationFrame(timerRafRef.current)
    setShowExample(false)
    answeredRef.current = false
    setAnswered(false)
    setLastAnswerCorrect(null)
    setQuestionKey(prev => prev + 1)

    if (qIndexRef.current >= orderRef.current.length) refillOrder()
    const item = poolRef.current[orderRef.current[qIndexRef.current]]
    if (!item) return

    setCurrentWord(item)

    const distractors = pickDistractors(item, 3)
    const rawOpts     = shuffle([getMeaning(item, langRef.current), ...distractors])
    const newOpts: OptionState[] = rawOpts.map(text => ({ text, state: 'idle' as const }))

    if (missStreakRef.current >= 2) {
      const wrongIdxs = newOpts.map((o, i) => ({ o, i })).filter(({ o }) => o.text !== getMeaning(item, langRef.current)).map(({ i }) => i)
      const hintIdx = shuffle(wrongIdxs)[0]
      if (hintIdx !== undefined) newOpts[hintIdx].state = 'hint'
    }

    setOptions(newOpts)
    setTimerPct(1)

    if (timeLimitRef.current) {
      const duration   = feverLeftRef.current > 0 ? 6500 : Math.max(3000, 6500 - streakRef.current * 150)
      let last    = performance.now()
      let elapsed = 0
      let dangerPlayed = false

      function tick(now: number) {
        if (answeredRef.current) return
        // Frames stop while the app is in the background; the cap keeps that
        // gap from being charged to the player in one jump.
        if (!pausedRef.current) elapsed += Math.max(0, Math.min(now - last, 250))
        last = now
        const pct     = Math.max(0, 1 - elapsed / duration)
        setTimerPct(pct)
        if (pct < 0.2 && !dangerPlayed) { dangerPlayed = true; cbRef.current.onDanger() }
        if (pct <= 0) { handleAnswer(false, null, item); return }
        timerRafRef.current = requestAnimationFrame(tick)
      }
      timerRafRef.current = requestAnimationFrame(tick)
    }
  }

  // Keep the ref pointing to the latest nextQuestion every render
  nextQuestionRef.current = nextQuestion

  function startGame() {
    cancelPending()
    poolRef.current      = buildPool()
    scoreRef.current     = 0
    livesRef.current     = 3
    streakRef.current    = 0
    bestStreakRef.current = 0
    missStreakRef.current = 0
    feverLeftRef.current  = 0
    wrongLogRef.current   = []
    correctLogRef.current = []
    setScore(0); setLives(3); setStreak(0); setFeverLeft(0)
    setCurrentWord(null); setOptions([]); setAnswered(false)
    refillOrder()
    nextQuestion()
  }

  // Ends the current run and reports it, instead of discarding it the way
  // a plain Quit does. Used by invincible mode's "finish" action.
  function finishRun() {
    cancelPending()
    answeredRef.current = true
    cbRef.current.onGameOver({
      score: scoreRef.current,
      bestStreakRun: bestStreakRef.current,
      wrongLog: wrongLogRef.current,
      correctLog: correctLogRef.current,
      timeLimitEnabled: timeLimitRef.current,
      infiniteLivesEnabled: infiniteLivesRef.current,
    })
  }

  function answerByIndex(idx: number) {
    if (answeredRef.current || pausedRef.current) return
    const opt = options[idx]
    if (!opt) return
    const currentItem = poolRef.current[orderRef.current[qIndexRef.current]]
    if (!currentItem) return
    const isCorrect = opt.text === getMeaning(currentItem, langRef.current)
    handleAnswer(isCorrect, idx, currentItem)
  }

  useEffect(() => {
    return cancelPending
  }, [])

  return {
    score, lives, streak, feverLeft, currentWord, options, timerPct, showExample, answered, questionKey,
    lastAnswerCorrect, totalQuestions: orderRef.current.length,
    startGame, answerByIndex, finishRun, optionBtnsRef,
  }
}
