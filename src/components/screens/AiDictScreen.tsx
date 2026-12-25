import { useState, useRef, useEffect } from 'react'
import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { WORD_LANGUAGES, wordLanguageLabel } from '../../utils/wordLanguages'
import { loadCustomWordLists, createAiWordList, addWordToList } from '../../utils/storage'
import { requestDefinition, type DefineOutcome, type DefineErrorReason } from '../../lib/defineClient'
import {
  remainingToday,
  recordLookup,
  markLookup,
  lastLookupAt,
  msUntilNextAllowed,
  MIN_GAP_MS,
} from '../../lib/aidictLimits'
import type { Word } from '../../types'
import Card from '../ui/Card'
import Button from '../ui/Button'
import BackButton from '../ui/BackButton'

type Phase = 'idle' | 'loading' | 'result' | 'error'
type OkResult = Extract<DefineOutcome, { ok: true }>

const NEW_LIST = '__new__'

const ERR_KEY: Record<DefineErrorReason, string> = {
  quota: 'aidict_err_quota',
  not_a_word: 'aidict_err_not_a_word',
  bad_response: 'aidict_err_bad_response',
  server: 'aidict_err_server',
  network: 'aidict_err_network',
  timeout: 'aidict_err_timeout',
}

export default function AiDictScreen() {
  const { lang, setScreen } = useApp()

  const [word, setWord] = useState('')
  const [langCode, setLangCode] = useState<string>('ja')
  const [customLang, setCustomLang] = useState('')

  const [phase, setPhase] = useState<Phase>('idle')
  const [result, setResult] = useState<OkResult | null>(null)
  const [errReason, setErrReason] = useState<DefineErrorReason>('bad_response')

  // Bumped after a new list is created so the target dropdown re-reads storage.
  const [, setListVersion] = useState(0)
  const customLists = loadCustomWordLists()

  const [target, setTarget] = useState<string>(NEW_LIST)
  const [newName, setNewName] = useState('')
  const [saveMsg, setSaveMsg] = useState('')
  const [dupPending, setDupPending] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  // What the shown result is for; the input may have been edited since.
  const [looked, setLooked] = useState({ word: '', lang: 'ja' })

  // Quota guards for the shared free-tier key.
  const [dailyLeft, setDailyLeft] = useState(() => remainingToday())
  // Spacing gate for the shared ~15 RPM budget. Seeded from a persisted
  // timestamp so leaving the screen and coming back cannot skip the wait.
  const [cooldownMs, setCooldownMs] = useState(() => msUntilNextAllowed(lastLookupAt()))
  const cooldown = cooldownMs > 0
  const cooldownTimer = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (cooldownMs <= 0) return
    cooldownTimer.current = window.setTimeout(() => setCooldownMs(0), cooldownMs)
    return () => window.clearTimeout(cooldownTimer.current)
  }, [cooldownMs])

  const effectiveLang = langCode === 'other' ? customLang.trim() : langCode
  const outOfQuota = dailyLeft <= 0
  const canLookup =
    word.trim().length > 0 &&
    phase !== 'loading' &&
    !cooldown &&
    !outOfQuota &&
    (langCode !== 'other' || customLang.trim().length > 0)

  async function doLookup() {
    if (!canLookup) return
    setPhase('loading')
    setSaveMsg('')
    setDupPending(false)
    setSaveFailed(false)
    setResult(null)
    const query = { word: word.trim(), lang: effectiveLang }
    setLooked(query)

    // Start the spacing timer as soon as the request goes out, and persist the
    // timestamp so the gap outlives a screen change.
    markLookup()
    setCooldownMs(MIN_GAP_MS)

    const outcome = await requestDefinition({
      word: query.word,
      wordLang: query.lang,
      uiLang: lang,
    })

    // A dropped connection never reached Gemini, so it does not count.
    if (!(outcome.ok === false && outcome.reason === 'network')) {
      recordLookup()
      setDailyLeft(remainingToday())
    }

    if (outcome.ok) {
      setResult(outcome)
      setPhase('result')
    } else {
      setErrReason(outcome.reason)
      setPhase('error')
    }
  }

  function builtWord(): Word {
    return {
      word: looked.word,
      meaning: result!.meaning,
      pos: result!.pos,
      ex: result!.ex,
      exKo: result!.exTrans,
    }
  }

  function announceSaved() {
    setSaveMsg(t('aidict_saved', lang).replace('{word}', looked.word))
    setDupPending(false)
  }

  function doSave() {
    if (!result) return
    setSaveFailed(false)
    if (target === NEW_LIST) {
      const name = newName.trim()
      if (!name) {
        setSaveMsg(t('aidict_new_name_required', lang))
        return
      }
      const created = createAiWordList(name, looked.lang, builtWord())
      if (!created) {
        setSaveMsg('')
        setSaveFailed(true)
        return
      }
      setListVersion(v => v + 1)
      setNewName('')
      setTarget(created.id)
      announceSaved()
      return
    }
    const outcome = addWordToList(target, builtWord(), { overwrite: false })
    if (outcome === 'duplicate') {
      setDupPending(true)
      return
    }
    if (outcome === 'failed') setSaveFailed(true)
    else announceSaved()
  }

  function doOverwrite() {
    setSaveFailed(false)
    if (addWordToList(target, builtWord(), { overwrite: true }) === 'failed') setSaveFailed(true)
    else announceSaved()
  }

  function lookupAnother() {
    setWord('')
    setResult(null)
    setPhase('idle')
    setSaveMsg('')
    setDupPending(false)
  }

  const inputClass =
    'w-full px-[10px] py-[10px] border-[3px] border-ink rounded-[8px] font-sans text-[0.9rem] box-border'

  const footer = (
    <>
      <Button disabled={!canLookup} onClick={doLookup}>
        {phase === 'loading'
          ? t('aidict_loading', lang)
          : cooldown
            ? t('aidict_quota_cooldown', lang)
            : t('aidict_lookup_btn', lang)}
      </Button>

      <p className="text-[0.76rem] mt-2" style={{ color: outOfQuota ? 'var(--color-danger)' : 'var(--ink-muted)' }}>
        {outOfQuota
          ? t('aidict_quota_daily_none', lang)
          : t('aidict_quota_daily_left', lang).replace('{n}', String(dailyLeft))}
      </p>
    </>
  )

  return (
    <Card footer={footer}>
      <BackButton onClick={() => setScreen('landing')} label={t('back', lang)} />
      <h1 className="font-black text-[1.35rem] mb-1 tracking-tight">{t('aidict_title', lang)}</h1>
      <p className="text-[0.86rem] leading-snug mb-4" style={{ color: 'var(--ink-muted)' }}>
        {t('aidict_desc', lang)}
      </p>

      <label className="block text-[0.8rem] font-bold mb-1">{t('aidict_word_label', lang)}</label>
      <input
        type="text"
        value={word}
        maxLength={100}
        onChange={e => setWord(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') doLookup() }}
        placeholder={t('aidict_word_placeholder', lang)}
        className={`${inputClass} mb-3`}
      />

      <label className="block text-[0.8rem] font-bold mb-1">{t('aidict_lang_label', lang)}</label>
      <select
        value={langCode}
        onChange={e => setLangCode(e.target.value)}
        className={`${inputClass} mb-2`}
      >
        {WORD_LANGUAGES.map(code => (
          <option key={code} value={code}>{wordLanguageLabel(code, lang)}</option>
        ))}
        <option value="other">{t('lang_word_other', lang)}</option>
      </select>
      {langCode === 'other' && (
        <input
          type="text"
          value={customLang}
          maxLength={50}
          onChange={e => setCustomLang(e.target.value)}
          placeholder={t('upload_language_other_placeholder', lang)}
          className={`${inputClass} mb-3`}
        />
      )}

      {phase === 'error' && (
        <div
          className="mt-3 text-[0.82rem] font-bold px-3 py-2 rounded-[8px] border-2"
          role="alert"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--color-danger)', background: 'var(--badge-bg)' }}
        >
          {t(ERR_KEY[errReason], lang)}
          <button className="btn-read mt-2" onClick={doLookup}>{t('aidict_retry', lang)}</button>
        </div>
      )}

      {phase === 'result' && result && (
        <div
          className="mt-4 px-3 py-3 rounded-[10px] border-[3px]"
          style={{ background: 'var(--surface)', borderColor: 'var(--border-strong)', boxShadow: 'var(--shadow-md)' }}
        >
          <div className="font-black text-[1.15rem] mb-2">{looked.word}</div>

          <dl className="text-[0.86rem] leading-relaxed">
            <dt className="font-bold inline">{t('aidict_result_meaning', lang)}: </dt>
            <dd className="inline">{result.meaning}</dd>
            <br />
            <dt className="font-bold inline">{t('aidict_result_pos', lang)}: </dt>
            <dd className="inline">{result.pos}</dd>
            <br />
            <dt className="font-bold inline">{t('aidict_result_example', lang)}: </dt>
            <dd className="inline">{result.ex}</dd>
            <br />
            <dt className="font-bold inline">{t('aidict_result_example_trans', lang)}: </dt>
            <dd className="inline" style={{ color: 'var(--ink-muted)' }}>{result.exTrans}</dd>
          </dl>

          <label className="block text-[0.8rem] font-bold mt-4 mb-1">{t('aidict_target_label', lang)}</label>
          <select
            value={target}
            onChange={e => { setTarget(e.target.value); setSaveMsg(''); setSaveFailed(false); setDupPending(false) }}
            className={`${inputClass} mb-2`}
          >
            <option value={NEW_LIST}>{t('aidict_target_new', lang)}</option>
            {customLists.map(l => (
              <option key={l.id} value={l.id}>
                {l.name ?? t('untitled_list', lang)} ({l.words.length}{t('list_count_suffix', lang)})
              </option>
            ))}
          </select>
          {target === NEW_LIST && (
            <input
              type="text"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder={t('aidict_new_name_placeholder', lang)}
              className={`${inputClass} mb-2`}
            />
          )}

          {dupPending ? (
            <div
              className="mt-1 text-[0.82rem] font-bold px-3 py-2 rounded-[8px] border-2"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--badge-bg)' }}
            >
              {t('aidict_dup_body', lang).replace('{word}', looked.word)}
              <div className="flex gap-2 mt-2">
                <Button variant="danger" className="!py-[8px] !text-[0.8rem]" onClick={doOverwrite}>
                  {t('aidict_dup_overwrite', lang)}
                </Button>
                <Button variant="plain" className="!py-[8px] !text-[0.8rem]" onClick={() => setDupPending(false)}>
                  {t('aidict_dup_cancel', lang)}
                </Button>
              </div>
            </div>
          ) : (
            <Button onClick={doSave} className="!py-[10px] !text-[0.85rem]">
              {t('aidict_save_btn', lang)}
            </Button>
          )}

          {saveFailed && (
            <p role="alert" className="mt-3 text-[0.82rem] font-bold" style={{ color: 'var(--color-danger)' }}>
              {t('save_failed', lang)}
            </p>
          )}
          {saveMsg && (
            <div className="mt-3" role="status">
              <div className="text-[0.82rem] font-bold" style={{ color: 'var(--color-primary)' }}>
                {saveMsg}
              </div>
              <div className="flex gap-2 mt-2">
                <button className="btn-read" onClick={lookupAnother}>{t('aidict_save_another', lang)}</button>
                <button className="btn-read" onClick={() => setScreen('list')}>{t('aidict_go_lists', lang)}</button>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
