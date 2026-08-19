import { useApp } from './context/AppContext'
import LandingScreen from './components/screens/LandingScreen'
import SettingsScreen from './components/screens/SettingsScreen'
import ListScreen from './components/screens/ListScreen'
import UploadScreen from './components/screens/UploadScreen'
import LeaderboardScreen from './components/screens/LeaderboardScreen'
import StartScreen from './components/screens/StartScreen'
import GameScreen from './components/screens/GameScreen'
import ResultScreen from './components/screens/ResultScreen'
import { AppProvider } from './context/AppContext'

function AppInner() {
  const { screen } = useApp()
  return (
    <>
      <div className="w-full max-w-[440px] relative" id="stage">
        {screen === 'landing'     && <LandingScreen />}
        {screen === 'settings'    && <SettingsScreen />}
        {screen === 'list'        && <ListScreen />}
        {screen === 'upload'      && <UploadScreen />}
        {screen === 'leaderboard' && <LeaderboardScreen />}
        {screen === 'start'       && <StartScreen />}
        {screen === 'game'        && <GameScreen />}
        {screen === 'result'      && <ResultScreen />}
      </div>
      <p className="mt-4 text-[0.6rem] text-white/20 select-none tracking-wide">
        Created by YJ Lee
      </p>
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
