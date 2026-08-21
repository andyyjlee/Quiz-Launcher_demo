import { useState, useRef } from 'react'
import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { parseFile } from '../../utils/fileParser'
import { loadCustomWordLists, saveCustomWordLists } from '../../utils/storage'
import type { Word } from '../../types'
import Card from '../ui/Card'
import Button from '../ui/Button'
import BackButton from '../ui/BackButton'

export default function UploadScreen() {
  const { lang, setScreen, setCurrentList } = useApp()
  const [nameVal, setNameVal] = useState('')
  const [status, setStatus] = useState<{ msg: string; ok: boolean } | null>(null)
  const [parsedWords, setParsedWords] = useState<Word[]>([])
  const [fileName, setFileName] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    setStatus({ msg: t('upload_parsing', lang), ok: true })
    setParsedWords([])
    setFileName(file.name)
    try {
      const words = await parseFile(file)
      if (words.length === 0) {
        setStatus({ msg: t('upload_error_no_words', lang), ok: false })
        return
      }
      if (words.length < 4) {
        setStatus({ msg: t('upload_error_empty', lang), ok: false })
        return
      }
      setParsedWords(words)
      setStatus({ msg: words.length + t('upload_parsed_count', lang), ok: true })
      if (!nameVal.trim()) setNameVal(file.name.replace(/\.[^.]+$/, ''))
    } catch {
      setStatus({ msg: t('upload_error_type', lang), ok: false })
    }
  }

  function handleSave() {
    if (parsedWords.length < 4) return
    const name = nameVal.trim()
    if (!name) { setStatus({ msg: t('upload_error_name', lang), ok: false }); return }

    const newList = {
      id: 'wl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      name,
      builtin: false,
      hasCategories: false,
      createdAt: new Date().toISOString(),
      words: parsedWords.map(w => ({ word: w.word, meaning: w.meaning })),
    }
    const custom = loadCustomWordLists()
    custom.push(newList)
    saveCustomWordLists(custom)
    setCurrentList(newList)
    setScreen('start')
  }

  return (
    <Card scrollable>
      <BackButton onClick={() => setScreen('list')} label={t('back', lang)} />
      <h1 className="font-black text-[1.35rem] mb-1 tracking-tight">{t('upload_title', lang)}</h1>
      <p className="text-[0.86rem] leading-snug mb-4" style={{ color: 'var(--ink-muted)' }}>{t('upload_desc', lang)}</p>

      <label className="block text-[0.8rem] font-bold mb-1">{t('upload_name_label', lang)}</label>
      <input
        type="text"
        value={nameVal}
        onChange={e => setNameVal(e.target.value)}
        placeholder={t('upload_name_placeholder', lang)}
        className="w-full px-[10px] py-[10px] border-[3px] border-ink rounded-[8px] font-sans text-[0.9rem] mb-3 box-border"
      />

      {/* The raw OS file input was the pivotal control of this whole flow
          at ~20px tall and in a foreign visual language. */}
      <label className="btn-read cursor-pointer">
        {fileName || t('upload_choose_file', lang)}
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.xlsx,.xls,.docx,.pdf"
          onChange={handleFile}
          className="sr-only"
        />
      </label>

      <div role="status" aria-live="polite" className="min-h-[18px] mb-[10px]">
        {status && (
          <div
            className="text-[0.8rem] font-bold"
            style={{ color: status.ok ? 'var(--color-primary)' : 'var(--color-danger)' }}
          >
            {status.msg}
          </div>
        )}
      </div>

      {parsedWords.length > 0 && (
        <table className="w-full border-collapse text-[0.78rem] mb-3">
          <thead>
            <tr>
              <th className="border-b border-black/10 px-[6px] py-1 text-left font-bold">{t('preview_word', lang)}</th>
              <th className="border-b border-black/10 px-[6px] py-1 text-left font-bold">{t('preview_meaning', lang)}</th>
            </tr>
          </thead>
          <tbody>
            {parsedWords.slice(0, 8).map((w, i) => (
              <tr key={i}>
                <td className="border-b border-black/10 px-[6px] py-1">{w.word}</td>
                <td className="border-b border-black/10 px-[6px] py-1">{w.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Button
        disabled={parsedWords.length < 4}
        onClick={handleSave}
        aria-describedby={parsedWords.length < 4 ? 'save-hint' : undefined}
      >
        {t('upload_save_btn', lang)}
      </Button>
      {/* The button used to look fully live while doing nothing. */}
      {parsedWords.length < 4 && (
        <p id="save-hint" className="text-[0.78rem] mt-2" style={{ color: 'var(--ink-muted)' }}>
          {t('upload_save_hint', lang)}
        </p>
      )}
    </Card>
  )
}
