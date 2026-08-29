import { useMemo, useState } from 'react'
import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { loadAllWordLists, loadKnownWords, saveKnownWords, clearKnownWords } from '../../utils/storage'
import { shuffle } from '../../utils/shuffle'
import type { WordList } from '../../types'
import BackButton from '../ui/BackButton'
import Button from '../ui/Button'
import Card from '../ui/Card'
import ModeButton from '../ui/ModeButton'

export default function WordReaderScreen() {
  const { lang, setScreen } = useApp()
  const [selectedList, setSelectedList] = useState<WordList | null>(null)
  const [meaningHidden, setMeaningHidden] = useState(false)
  const [shuffled, setShuffled] = useState(false)
  const [shuffleSeed, setShuffleSeed] = useState(0)
  const [hideKnown, setHideKnown] = useState(false)
  const [knownWords, setKnownWords] = useState<Set<string>>(() => new Set())
  const [showResetConfirm, setShowResetConfirm] = useState(false)

  const allLists = loadAllWordLists()

  // The built-in list has name === null; List and Start screens show it by its
  // i18n title, so match that here instead of falling through to "Untitled".
  const listLabel = (list: WordList) =>
    list.builtin ? t('builtin_list_name', lang) : (list.name ?? t('untitled_list', lang))

  // useMemo must run unconditionally on every render (Rules of Hooks), so it
  // sits above the early return below and guards for a null selectedList itself.
  const orderedWords = useMemo(() => {
    if (!selectedList) return []
    const indexed = selectedList.words.map((w, i) => ({ w, i }))
    const ordered = shuffled ? shuffle(indexed) : indexed
    return hideKnown ? ordered.filter(({ w }) => !knownWords.has(w.word)) : ordered
  }, [selectedList, shuffled, shuffleSeed, hideKnown, knownWords])

  if (!selectedList) {
    return (
      <Card scrollable>
        <BackButton
          onClick={() => setScreen('landing')}
          label={t('back', lang)}
        />
        <h1 className="word-reader-title">
          {t('list_title_play', lang)}
        </h1>
        <div className="word-reader-list-items">
          {allLists.map(list => {
            const name = listLabel(list)
            return (
              <button
                key={list.id}
                className="word-reader-list-btn"
                onClick={() => {
                  setSelectedList(list)
                  setMeaningHidden(false)
                  setShuffled(false)
                  setHideKnown(false)
                  setKnownWords(loadKnownWords(list.id))
                }}
              >
                <div className="word-reader-list-info">
                  <span className="word-reader-list-name">{name}</span>
                  <span className="word-reader-list-count">
                    {list.words.length}{t('list_count_suffix', lang)}
                  </span>
                </div>
                <span className="word-reader-list-arrow">›</span>
              </button>
            )
          })}
        </div>
      </Card>
    )
  }

  const displayName = listLabel(selectedList)
  const listId = selectedList.id

  function toggleKnown(word: string) {
    const next = new Set(knownWords)
    if (next.has(word)) next.delete(word)
    else next.add(word)
    setKnownWords(next)
    saveKnownWords(listId, next)
  }

  const allKnownAndHidden = hideKnown && orderedWords.length === 0 && selectedList.words.length > 0

  return (
    <>
      <Card>
        <BackButton
          onClick={() => setSelectedList(null)}
          label={t('back', lang)}
        />
        <h1 className="word-reader-title word-reader-title--sm">{displayName}</h1>
        <p className="word-reader-count">
          {selectedList.words.length}{t('list_count_suffix', lang)}
        </p>
        <div className="word-reader-toolbar">
          <ModeButton active={meaningHidden} onClick={() => setMeaningHidden(v => !v)}>
            {t('word_reader_hide_meaning', lang)}
          </ModeButton>
          <ModeButton active={shuffled} onClick={() => setShuffled(v => !v)}>
            {t('word_reader_shuffle', lang)}
          </ModeButton>
          {shuffled && (
            <button
              type="button"
              className="word-reader-reshuffle-btn"
              onClick={() => setShuffleSeed(s => s + 1)}
            >
              {t('word_reader_reshuffle', lang)}
            </button>
          )}
          <span className="word-reader-toolbar-spacer" />
          <span className="word-reader-progress">
            {t('word_reader_known_progress', lang)
              .replace('{done}', String(knownWords.size))
              .replace('{total}', String(selectedList.words.length))}
          </span>
          <label className="word-reader-hide-known">
            <input
              type="checkbox"
              checked={hideKnown}
              onChange={e => setHideKnown(e.target.checked)}
            />
            {t('word_reader_hide_known', lang)}
          </label>
        </div>
        {knownWords.size > 0 && (
          <button
            type="button"
            className="word-reader-reset-link"
            onClick={() => setShowResetConfirm(true)}
          >
            {t('word_reader_reset_known', lang)}
          </button>
        )}
        {allKnownAndHidden ? (
          <div className="word-reader-empty-known">
            <p>{t('word_reader_all_known', lang)}</p>
            <Button variant="plain" onClick={() => setHideKnown(false)}>
              {t('word_reader_show_all', lang)}
            </Button>
          </div>
        ) : (
          <div className="word-reader-scroll">
            {orderedWords.map(({ w, i }) => {
              const isKnown = knownWords.has(w.word)
              return (
                <div key={i} className={`word-reader-row ${isKnown ? 'known' : ''}`}>
                  <button
                    type="button"
                    className={`word-reader-check ${isKnown ? 'known' : ''}`}
                    onClick={() => toggleKnown(w.word)}
                    aria-pressed={isKnown}
                    aria-label={w.word}
                  >
                    {isKnown ? '✓' : ''}
                  </button>
                  <div className="word-reader-row-main">
                    <div className="word-reader-left">
                      <span className="word-reader-word">{w.word}</span>
                      {w.reading && <span className="word-reader-reading">{w.reading}</span>}
                    </div>
                    <span className={`word-reader-meaning ${meaningHidden ? 'word-reader-meaning--masked' : ''}`}>
                      {meaningHidden ? '······' : (lang === 'ko' ? w.meaning : (w.meaningEn ?? w.meaning))}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>
      {showResetConfirm && (
        <div
          className="modal-overlay modal-overlay--fixed"
          onClick={() => setShowResetConfirm(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-known-modal-title"
        >
          <div className="modal-panel" onClick={e => e.stopPropagation()}>
            <div id="reset-known-modal-title" className="modal-title">
              {t('word_reader_reset_known', lang)}
            </div>
            <div className="modal-body">
              {t('word_reader_reset_confirm', lang)}
            </div>
            <div className="modal-actions">
              <Button variant="plain" onClick={() => setShowResetConfirm(false)}>
                {t('list_confirm_cancel', lang)}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setKnownWords(new Set())
                  clearKnownWords(selectedList.id)
                  setShowResetConfirm(false)
                }}
              >
                {t('word_reader_reset_known', lang)}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
