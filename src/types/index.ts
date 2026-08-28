export type Cat = 'noun' | 'verb' | 'i-adj' | 'na-adj' | 'adverb'

export interface Word {
  word: string
  reading?: string
  meaning: string
  meaningEn?: string
  cat?: Cat
  pos?: string
  ex?: string
  exKo?: string
}

export interface WordList {
  id: string
  name: string | null
  builtin: boolean
  hasCategories: boolean
  createdAt: string | null
  words: Word[]
  language?: string
}

export interface Progress {
  highScore: number
  plays: number
  bestStreak: number
  achievements: string[]
}

export interface ScoreEntry {
  score: number
  wordListId: string
  wordListName: string
  date: string
  timeLimit: boolean
}

export type Screen =
  | 'landing'
  | 'settings'
  | 'list'
  | 'upload'
  | 'aidict'
  | 'leaderboard'
  | 'start'
  | 'game'
  | 'result'
  | 'wordreader'

export type Lang = 'ko' | 'en'
export type ScreenMode = 'play' | 'manage'
