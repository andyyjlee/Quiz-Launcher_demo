import { useState, useRef, useMemo } from 'react'
import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { parseFile, analyzeTable, rowsToWords } from '../../utils/fileParser'
import { loadCustomWordLists, saveCustomWordLists } from '../../utils/storage'
import { WORD_LANGUAGES, wordLanguageLabel } from '../../utils/wordLanguages'
import Card from '../ui/Card'
import Button from '../ui/Button'
import BackButton from '../ui/BackButton'

export default function UploadScreen() {
  const { lang, setScreen, setCurrentList } = useApp()
  const [nameVal, setNameVal] = useState('')
  const [status, setStatus] = useState<{ msg: string; ok: boolean } | null>(null)
  const [fileName, setFileName] = useState('')
  const [rawRows, setRawRows] = useState<string[][]>([])
  const [colCount, setColCount] = useState(0)
  const [wordCol, setWordCol] = useState<number | null>(null)
  const [meaningCol, setMeaningCol] = useState<number | null>(null)
  const [skipHeader, setSkipHeader] = useState(false)
  const [language, setLanguage] = useState<string>('ja')
  const [customLanguage, setCustomLanguage] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const columnsChosen = wordCol != null && meaningCol != null
  const parsedWords = useMemo(() => {
    if (wordCol == null || meaningCol == null) return []
    return rowsToWords(rawRows, { wordCol, meaningCol }, skipHeader)
  }, [rawRows, wordCol, meaningCol, skipHeader])

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    setStatus({ msg: t('upload_parsing', lang), ok: true })
    setFileName(file.name)
    setRawRows([])
    setColCount(0)
    setWordCol(null)
    setMeaningCol(null)
    setSkipHeader(false)
    try {
      const rows = await parseFile(file)
      const analysis = analyzeTable(rows)
      setRawRows(rows)
      setColCount(analysis.colCount)
      setWordCol(analysis.wordCol)
      setMeaningCol(analysis.meaningCol)
      setSkipHeader(analysis.headerGuess)
      if (analysis.colCount < 2) {
        setStatus({ msg: t('upload_error_columns', lang), ok: false })
        return
      }
      setStatus(null)
      if (!nameVal.trim()) setNameVal(file.name.replace(/\.[^.]+$/, ''))
    } catch {
      setStatus({ msg: t('upload_error_type', lang), ok: false })
    }
  }

  function handleSave() {
    if (parsedWords.length < 4) return
    const name = nameVal.trim()
    if (!name) { setStatus({ msg: t('upload_error_name', lang), ok: false }); return }
    const finalLanguage = language === 'other' ? customLanguage.trim() : language
    if (language === 'other' && !finalLanguage) {
      setStatus({ msg: t('upload_error_language', lang), ok: false })
      return
    }

    const newList = {
      id: 'wl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      name,
      builtin: false,
      hasCategories: false,
      createdAt: new Date().toISOString(),
      language: finalLanguage,
      words: parsedWords.map(w => ({ word: w.word, meaning: w.meaning })),
    }
    const custom = loadCustomWordLists()
    custom.push(newList)
    if (!saveCustomWordLists(custom)) {
      setStatus({ msg: t('save_failed', lang), ok: false })
      return
    }
    setCurrentList(newList)
    setScreen('start')
  }

  const footer = (
    <>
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
    </>
  )

  return (
    <Card footer={footer}>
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

      <label className="block text-[0.8rem] font-bold mb-1">{t('upload_language_label', lang)}</label>
      <select
        value={language}
        onChange={e => setLanguage(e.target.value)}
        className="w-full px-[10px] py-[10px] border-[3px] border-ink rounded-[8px] font-sans text-[0.9rem] mb-2 box-border"
      >
        {WORD_LANGUAGES.map(code => (
          <option key={code} value={code}>{wordLanguageLabel(code, lang)}</option>
        ))}
        <option value="other">{t('lang_word_other', lang)}</option>
      </select>
      {language === 'other' && (
        <input
          type="text"
          value={customLanguage}
          onChange={e => setCustomLanguage(e.target.value)}
          placeholder={t('upload_language_other_placeholder', lang)}
          className="w-full px-[10px] py-[10px] border-[3px] border-ink rounded-[8px] font-sans text-[0.9rem] mb-3 box-border"
        />
      )}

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

      {rawRows.length > 0 && colCount >= 2 && (
        <div className="mt-3">
          {colCount >= 3 && (
            <div className="flex gap-2 mb-2">
              <div className="flex-1">
                <label className="block text-[0.78rem] font-bold mb-1">{t('upload_column_word_label', lang)}</label>
                <select
                  value={wordCol ?? ''}
                  onChange={e => setWordCol(e.target.value === '' ? null : Number(e.target.value))}
                  className="w-full px-2 py-2 border-[3px] border-ink rounded-[8px] text-[0.82rem] box-border"
                >
                  <option value="">{t('upload_column_select_placeholder', lang)}</option>
                  {Array.from({ length: colCount }, (_, i) => (
                    <option key={i} value={i} disabled={i === meaningCol}>
                      {rawRows[0]?.[i] || `#${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="block text-[0.78rem] font-bold mb-1">{t('upload_column_meaning_label', lang)}</label>
                <select
                  value={meaningCol ?? ''}
                  onChange={e => setMeaningCol(e.target.value === '' ? null : Number(e.target.value))}
                  className="w-full px-2 py-2 border-[3px] border-ink rounded-[8px] text-[0.82rem] box-border"
                >
                  <option value="">{t('upload_column_select_placeholder', lang)}</option>
                  {Array.from({ length: colCount }, (_, i) => (
                    <option key={i} value={i} disabled={i === wordCol}>
                      {rawRows[0]?.[i] || `#${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-[0.8rem] font-bold mb-2">
            <input
              type="checkbox"
              checked={skipHeader}
              onChange={e => setSkipHeader(e.target.checked)}
            />
            {t('upload_header_checkbox', lang)}
          </label>
        </div>
      )}

      <div role="status" aria-live="polite" className="min-h-[18px] mb-[10px]">
        {status && (
          <div
            className="text-[0.8rem] font-bold"
            style={{ color: status.ok ? 'var(--color-primary)' : 'var(--color-danger)' }}
          >
            {status.msg}
          </div>
        )}
        {!status && rawRows.length > 0 && colCount >= 2 && !columnsChosen && (
          <div className="text-[0.8rem] font-bold" style={{ color: 'var(--color-danger)' }}>
            {t('upload_error_pick_columns', lang)}
          </div>
        )}
        {!status && columnsChosen && (
          <div
            className="text-[0.8rem] font-bold"
            style={{ color: parsedWords.length >= 4 ? 'var(--color-primary)' : 'var(--color-danger)' }}
          >
            {parsedWords.length >= 4
              ? parsedWords.length + t('upload_parsed_count', lang)
              : t('upload_error_empty', lang)}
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

    </Card>
  )
}
