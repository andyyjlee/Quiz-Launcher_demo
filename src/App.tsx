import { useEffect } from 'react'
import { useApp } from './context/AppContext'
import LandingScreen from './components/screens/LandingScreen'
import SettingsScreen from './components/screens/SettingsScreen'
import ListScreen from './components/screens/ListScreen'
import UploadScreen from './components/screens/UploadScreen'
import AiDictScreen from './components/screens/AiDictScreen'
import LeaderboardScreen from './components/screens/LeaderboardScreen'
import StartScreen from './components/screens/StartScreen'
import GameScreen from './components/screens/GameScreen'
import ResultScreen from './components/screens/ResultScreen'
import WordReaderScreen from './components/screens/WordReaderScreen'
import { AppProvider } from './context/AppContext'

function AppInner() {
  const { screen, theme, lang } = useApp()
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    // Match the mobile browser chrome to the active theme's page background.
    // Collapsing the media-scoped tags to one keeps the toggle authoritative
    // over the OS `prefers-color-scheme` default.
    const bg = theme === 'vintage' ? '#000000' : '#E8EEF7'
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      m.removeAttribute('media')
      m.setAttribute('content', bg)
    })
  }, [theme])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  return (
    <>
      <div className="w-full max-w-full sm:max-w-[440px] relative" id="stage">
        {screen === 'landing'     && <LandingScreen />}
        {screen === 'settings'    && <SettingsScreen />}
        {screen === 'list'        && <ListScreen />}
        {screen === 'upload'      && <UploadScreen />}
        {screen === 'aidict'      && <AiDictScreen />}
        {screen === 'leaderboard' && <LeaderboardScreen />}
        {screen === 'start'       && <StartScreen />}
        {screen === 'game'        && <GameScreen />}
        {screen === 'result'      && <ResultScreen />}
        {screen === 'wordreader'  && <WordReaderScreen />}
      </div>
      {screen === 'settings' && (
        <p className="mt-4 text-[0.6rem] select-none tracking-wide" style={{ color: 'var(--footer-text)' }}>
          Created by YJ Lee
        </p>
      )}
    </>
  )
}

export default function App() {
  return (
    <AppProvider>
      <AppInner />
    </AppProvider>
  )
}
