// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import App from './App'

const LISTS = 'vocabgame_wordlists_v1'
const WRONG = 'vocabgame_wrongwords_v1'
const SETTINGS = 'vocabgame_settings_v1'
const stored = (k: string) => JSON.parse(localStorage.getItem(k) ?? 'null')
const buttons = () => [...document.querySelectorAll('button')]
const button = (s: string) => {
  const b = buttons().find(x => x.textContent!.includes(s))
  if (!b) throw new Error(`no button "${s}" in: ${document.body.textContent}`)
  return b
}
const click = (s: string) => act(async () => button(s).click())
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const playList = (i: number) => act(async () => buttons().filter(b => b.textContent!.includes('▶ '))[i].click())
const options = () => [...document.querySelectorAll<HTMLButtonElement>('.opt-btn')]
const lives = () => document.querySelector('[role=img]')!.getAttribute('aria-label')
const type = (i: number, v: string) => act(async () => {
  const el = document.querySelectorAll<HTMLInputElement>('input')[i]
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
const answer = (right: boolean) => act(async () => {
  const words = [...stored(LISTS)[0].words, ...(stored(WRONG) ?? [])] as { word: string; meaning: string }[]
  const meaning = words.find(w => document.querySelector('.text-\\[2rem\\]')!.textContent === w.word)!.meaning
  options().find(o => (o.lastChild!.textContent === meaning) === right)!.click()
})

let root: Root
async function mount(settings = {}) {
  localStorage.setItem(SETTINGS, JSON.stringify({ muted: true, ...settings }))
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.getElementById('root')!)
  await act(async () => root.render(<App />))
}
async function startCustom(settings = {}) {
  await mount(settings)
  await click(('lang' in settings) ? 'Start' : '새 게임')
  await playList(1)
  await click(('lang' in settings) ? 'Start' : '시작하기')
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal('AudioContext', class { state = 'running' })
  HTMLCanvasElement.prototype.getContext = (() => null) as never
  localStorage.clear()
  localStorage.setItem(LISTS, JSON.stringify([{
    id: 'wl_c', name: 'MINE', builtin: false, hasCategories: false, createdAt: null, language: 'en',
    words: [1, 2, 3, 4, 5, 6].map(i => ({ word: `w${i}`, meaning: `m${i}`, meaningEn: `e${i}` })),
  }]))
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('a category picked for one list does not empty the next', async () => {
  await mount()
  await click('새 게임'); await playList(0); await click('명사'); await click('뒤로')
  await playList(1); await click('시작하기')
  expect(options()).toHaveLength(4)
})

test('the clock stops in the quit dialog and answers are ignored', async () => {
  await startCustom()
  await click('나가기')
  await wait(20000)
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' })) })
  expect(lives()).toContain('3')
  await click('계속하기')
  await wait(7000)
  expect(lives()).toContain('2')
})

test('leaving the app shows a pause screen', async () => {
  await startCustom()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
  await wait(20000)
  expect(document.body.textContent).toContain('잠시 멈췄어요')
  expect(lives()).toContain('3')
})

test('finishing right after an answer really ends the run', async () => {
  await startCustom({ infiniteLivesEnabled: true })
  await answer(false)
  await click('결과 보기'); await click('홈으로')
  const wrong = stored(WRONG).length
  await wait(60000)
  expect(document.body.textContent).toContain('새 게임')
  expect(stored('vocabgame_progress_v1').wl_c.plays).toBe(1)
  expect(stored(WRONG)).toHaveLength(wrong)
})

test('quitting keeps the missed word but not the score', async () => {
  await startCustom()
  await answer(false)
  await click('나가기')
  await act(async () => document.querySelector<HTMLButtonElement>('.modal-panel .btn-neo--danger')!.click())
  expect(stored(WRONG)).toHaveLength(1)
  expect(stored('vocabgame_scores_v1')).toBeNull()
  expect(document.body.textContent).toContain('다음 복습: 내일 1개')
})

test('the hint never fades the correct answer in English', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  await startCustom({ lang: 'en', infiniteLivesEnabled: true, timeLimitEnabled: false })
  for (let i = 0; i < 6; i++) {
    const right = document.querySelector('.text-\\[2rem\\]')!.textContent!.replace('w', 'e')
    const hint = document.querySelector('.opt-btn.hint')
    if (i >= 2) expect(hint).not.toBeNull()
    expect(hint?.lastChild!.textContent).not.toBe(right)
    await act(async () => options().find(o => o.lastChild!.textContent !== right)!.click())
    if (i < 5) await wait(1300)
  }
})

test('review: opens with one word, repeats a miss, keeps no score, reschedules', async () => {
  localStorage.setItem(WRONG, JSON.stringify([{ word: 'w1', meaning: 'm1' }]))
  await mount({ timeLimitEnabled: false })
  await click('오늘 복습'); await click('시작하기')
  expect(new Set(options().map(o => o.textContent)).size).toBe(4)
  await answer(false); await wait(1300)
  expect(options()).toHaveLength(4)
  await answer(true); await wait(1300)
  expect(document.body.textContent).toContain('오늘 복습을 마쳤어요')
  expect(stored(WRONG)).toMatchObject([{ word: 'w1', stage: 0 }])
  expect(stored('vocabgame_scores_v1')).toBeNull()
})

const lookUp = async () => {
  vi.stubGlobal('fetch', async () => ({ status: 200, json: async () => ({ ok: true, meaning: '개', pos: '명사', ex: 'x', exTrans: 'y' }) }))
  await mount()
  await click('AI로'); await type(0, 'dog'); await click('AI에게'); await wait(10)
  await type(1, 'NEW')
}
test('an AI result is saved under the word it was made for', async () => {
  await lookUp()
  await type(0, 'cat')
  await click('단어장에 저장')
  expect(stored(LISTS)[1].words[0]).toMatchObject({ word: 'dog', meaning: '개' })
})

test('a refused save says so', async () => {
  await lookUp()
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
  await click('단어장에 저장')
  expect(document.body.textContent).toContain('저장하지 못했어요')
  expect(document.body.textContent).not.toContain('저장 완료')
})

test('a shared file is previewed first, then added', async () => {
  await mount()
  await click('새 게임')
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!
  const open = (body: string) => act(async () => {
    Object.defineProperty(input, 'files', { configurable: true, value: [{ text: async () => body }] })
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await open('not ours')
  expect(document.body.textContent).toContain('손상됐어요')
  await open(JSON.stringify({ app: 'quiz-launcher', version: 1, type: 'list', name: 'MINE', words: [{ word: 'a', meaning: 'b' }] }))
  expect(document.querySelector('.modal-panel')!.textContent).toContain('a — b')
  expect(stored(LISTS)).toHaveLength(1)
  await click('추가')
  expect(stored(LISTS)[1].name).toBe('MINE (2)')
  expect(document.body.textContent).toContain('‘MINE (2)’ 단어장을 추가했어요')
})
