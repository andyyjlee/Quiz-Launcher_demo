import { createContext, useContext, useState, type ReactNode } from 'react'
import type { Screen, Lang, ScreenMode, Word, WordList } from '../types'
import { loadSettings, saveSettings } from '../utils/storage'

interface GameResult {
  score: number
  bestStreakRun: number
  wrongLog: Word[]
  correctLog: Word[]
  timeLimitEnabled: boolean
  infiniteLivesEnabled: boolean
  newAchievements: string[]
  isNewHighScore: boolean
}

interface AppState {
  screen: Screen
  lang: Lang
  screenMode: ScreenMode
  currentList: WordList | null
  selectedMode: string
  timeLimitEnabled: boolean
  infiniteLivesEnabled: boolean
  muted: boolean
  theme: 'vintage' | 'clean'
  gameResult: GameResult | null

  setScreen: (s: Screen) => void
  setLang: (l: Lang) => void
  setScreenMode: (m: ScreenMode) => void
  setCurrentList: (l: WordList) => void
  setSelectedMode: (m: string) => void
  setTimeLimitEnabled: (v: boolean) => void
  setInfiniteLivesEnabled: (v: boolean) => void
  setMuted: (v: boolean) => void
  setTheme: (v: 'vintage' | 'clean') => void
  setGameResult: (r: GameResult) => void
}

const AppContext = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const initial = loadSettings()
  const [screen, setScreen] = useState<Screen>('landing')
  const [lang, setLangState] = useState<Lang>(initial.lang ?? 'ko')
  const [screenMode, setScreenMode] = useState<ScreenMode>('play')
  const [currentList, setCurrentListState] = useState<WordList | null>(null)
  const [selectedMode, setSelectedMode] = useState('all')
  const [timeLimitEnabled, setTimeLimitEnabledState] = useState(initial.timeLimitEnabled ?? true)
  const [infiniteLivesEnabled, setInfiniteLivesEnabledState] = useState(initial.infiniteLivesEnabled ?? false)
  const [muted, setMutedState] = useState<boolean>(initial.muted ?? false)
  const [theme, setThemeState] = useState<'vintage' | 'clean'>(initial.theme ?? 'clean')
  const [gameResult, setGameResult] = useState<GameResult | null>(null)

  // A category picked for one list may not exist in the next, which left the
  // game with no questions at all.
  function setCurrentList(l: WordList) {
    setCurrentListState(l)
    setSelectedMode('all')
  }

  function setLang(l: Lang) {
    setLangState(l)
    saveSettings({ lang: l })
  }

  function setMuted(v: boolean) {
    setMutedState(v)
    saveSettings({ muted: v })
  }

  function setTheme(v: 'vintage' | 'clean') {
    setThemeState(v)
    saveSettings({ theme: v })
  }

  function setTimeLimitEnabled(v: boolean) {
    setTimeLimitEnabledState(v)
    saveSettings({ timeLimitEnabled: v })
  }

  function setInfiniteLivesEnabled(v: boolean) {
    setInfiniteLivesEnabledState(v)
    saveSettings({ infiniteLivesEnabled: v })
  }

  return (
    <AppContext.Provider value={{
      screen, lang, screenMode, currentList, selectedMode, timeLimitEnabled, infiniteLivesEnabled, muted, theme, gameResult,
      setScreen, setLang, setScreenMode, setCurrentList, setSelectedMode, setTimeLimitEnabled, setInfiniteLivesEnabled, setMuted, setTheme, setGameResult,
    }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp(): AppState {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
