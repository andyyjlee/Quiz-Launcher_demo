import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { importSharedList, mergeBackup, parseDataFile, type Backup, type SharedList } from '../../utils/backup'
import Button from './Button'

const PREVIEW_WORDS = 5

/** Opens a backup or a shared list, shows what is inside, then adds it. */
export default function ImportFile({ label, onDone }: { label: string; onDone?: () => void }) {
  const { lang } = useApp()
  const [data, setData] = useState<Backup | SharedList | null>(null)
  const [status, setStatus] = useState<{ msg: string; ok: boolean } | null>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!data) return
    cancelRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setData(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [data])

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setStatus(null)
    const parsed = await file.text().then(parseDataFile, () => null)
    if (parsed) setData(parsed)
    else setStatus({ msg: t('import_error', lang), ok: false })
  }

  function confirm() {
    if (!data) return
    let msg: string | null
    if (data.type === 'backup') {
      msg = mergeBackup(data) ? t('import_backup_done', lang) : null
    } else {
      const name = importSharedList(data, t('untitled_list', lang))
      msg = name && t('import_list_done', lang).replace('{name}', () => name)
    }
    setStatus(msg ? { msg, ok: true } : { msg: t('save_failed', lang), ok: false })
    setData(null)
    if (msg) onDone?.()
  }

  return (
    <>
      <label className="btn-read cursor-pointer">
        {label}
        <input type="file" accept=".txt,.json,text/plain,application/json" onChange={handleFile} className="sr-only" />
      </label>
      {status && (
        <p
          role={status.ok ? 'status' : 'alert'}
          className="text-[0.8rem] font-bold mt-2"
          style={{ color: status.ok ? 'var(--color-primary)' : 'var(--color-danger)' }}
        >
          {status.msg}
        </p>
      )}
      {/* Portal: inside a card the fixed overlay could be clipped. */}
      {data && createPortal(
        <div className="modal-overlay modal-overlay--fixed" onClick={() => setData(null)}
             role="dialog" aria-modal="true" aria-labelledby="import-modal-title">
          <div className="modal-panel" onClick={e => e.stopPropagation()}>
            <div id="import-modal-title" className="modal-title">
              {t(data.type === 'backup' ? 'import_backup_title' : 'import_list_title', lang)}
            </div>
            <div className="modal-body">
              {data.type === 'backup' ? (
                t('import_backup_body', lang)
                  .replace('{lists}', String(data.lists.length))
                  .replace('{review}', String(data.review.length))
              ) : (
                <>
                  <span className="modal-target">{data.name || t('untitled_list', lang)}</span>
                  {data.words.length}{t('list_count_suffix', lang)}
                  {data.words.slice(0, PREVIEW_WORDS).map((w, i) => (
                    <div key={i} style={{ overflowWrap: 'anywhere' }}>{w.word} — {w.meaning}</div>
                  ))}
                  {data.words.length > PREVIEW_WORDS && <div>…</div>}
                </>
              )}
            </div>
            <div className="modal-actions">
              <Button ref={cancelRef} variant="plain" onClick={() => setData(null)}>
                {t('list_confirm_cancel', lang)}
              </Button>
              <Button onClick={confirm}>
                {t(data.type === 'backup' ? 'import_backup_btn' : 'import_list_btn', lang)}
              </Button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
