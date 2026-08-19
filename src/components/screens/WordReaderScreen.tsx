import { useState } from 'react'
import { useApp } from '../../context/AppContext'
import { loadAllWordLists } from '../../utils/storage'
import type { WordList } from '../../types'
import BackButton from '../ui/BackButton'
import Card from '../ui/Card'

export default function WordReaderScreen() {
  const { lang, setScreen } = useApp()
  const [selectedList, setSelectedList] = useState<WordList | null>(null)

  const allLists = loadAllWordLists()

  if (!selectedList) {
    return (
      <Card>
        <BackButton
          onClick={() => setScreen('landing')}
          label={lang === 'ko' ? '◀ 뒤로' : '◀ Back'}
        />
        <h2 className="word-reader-title">
          {lang === 'ko' ? '단어장 선택' : 'Choose a Word List'}
        </h2>
        <div className="word-reader-list-items">
          {allLists.map(list => {
            const name = list.name ?? (lang === 'ko' ? '이름 없는 단어장' : 'Untitled List')
            return (
              <button
                key={list.id}
                className="word-reader-list-btn"
                onClick={() => setSelectedList(list)}
              >
                <div className="word-reader-list-info">
                  <span className="word-reader-list-name">{name}</span>
                  <span className="word-reader-list-count">
                    {list.words.length}{lang === 'ko' ? '개 단어' : ' words'}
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

  const displayName = selectedList.name ?? (lang === 'ko' ? '이름 없는 단어장' : 'Untitled List')

  return (
    <Card>
      <BackButton
        onClick={() => setSelectedList(null)}
        label={lang === 'ko' ? '◀ 뒤로' : '◀ Back'}
      />
      <h2 className="word-reader-title word-reader-title--sm">{displayName}</h2>
      <p className="word-reader-count">
        {selectedList.words.length}{lang === 'ko' ? '개 단어' : ' words'}
      </p>
      <div className="word-reader-scroll">
        {selectedList.words.map((w, i) => (
          <div key={i} className="word-reader-row">
            <div className="word-reader-left">
              <span className="word-reader-word">{w.word}</span>
              {w.reading && <span className="word-reader-reading">{w.reading}</span>}
            </div>
            <span className="word-reader-meaning">
              {lang === 'ko' ? w.meaning : (w.meaningEn ?? w.meaning)}
            </span>
          </div>
        ))}
      </div>
    </Card>
  )
}
