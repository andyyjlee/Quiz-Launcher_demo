import { useState, useEffect, useRef } from 'react'
import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import {
  loadAllWordLists, loadCustomWordLists, saveCustomWordLists,
  deleteProgress, removeScoresForList, removeReviewForList, clearKnownWords,
} from '../../utils/storage'
import { deliverFile, serializeList } from '../../utils/backup'
import type { WordList } from '../../types'
import { wordLanguageLabel } from '../../utils/wordLanguages'
import Card from '../ui/Card'
import Button from '../ui/Button'
import BackButton from '../ui/BackButton'
import ImportFile from '../ui/ImportFile'

// A quiz needs the correct answer plus 3 distractors; fewer words can't fill
// the options. Upload enforces this, but AI-dictionary lists can start with 1.
const MIN_PLAYABLE_WORDS = 4

function formatDate(iso: string | null, lang: string) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleDateString(lang === 'ko' ? 'ko-KR' : 'en-US', {
      year: 'numeric', month: '2-digit', day: '2-digit',
    })
  } catch { return '' }
}

export default function ListScreen() {
  const { lang, setScreen, setCurrentList } = useApp()
  // Bumped after a delete so the list re-reads storage without the
  // screen ping-pong that used to flash the Landing screen.
  const [, setVersion] = useState(0)
  const lists = loadAllWordLists()
  const hasCustom = lists.some(l => !l.builtin)

  const [filterLanguage, setFilterLanguage] = useState<string | null>(null)
  const languagesPresent = Array.from(
    new Set(lists.map(l => l.language).filter((l): l is string => !!l))
  )
  const visibleLists = filterLanguage ? lists.filter(l => l.language === filterLanguage) : lists

  const [isManaging, setIsManaging] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<WordList | null>(null)
  const [deletedName, setDeletedName] = useState<string | null>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  function listDisplayName(list: WordList) {
    return list.builtin ? t('builtin_list_name', lang) : (list.name ?? '')
  }

  // Escape closes the dialog, and focus starts on the non-destructive action.
  useEffect(() => {
    if (!deleteTarget) return
    cancelRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setDeleteTarget(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [deleteTarget])

  function handlePlay(list: WordList) {
    setCurrentList(list)
    setScreen('start')
  }

  function doDelete(list: WordList) {
    const remaining = loadCustomWordLists().filter(l => l.id !== list.id)
    saveCustomWordLists(remaining)
    deleteProgress(list.id)
    removeScoresForList(list.id)
    removeReviewForList(list.id)
    clearKnownWords(list.id)
    if (remaining.length === 0) setIsManaging(false)
    setDeletedName(listDisplayName(list))
    setDeleteTarget(null)
    setVersion(v => v + 1)
  }

  return (
    <>
      {deleteTarget && (
        <div
          className="modal-overlay modal-overlay--fixed"
          onClick={() => setDeleteTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="modal-panel" onClick={e => e.stopPropagation()}>
            <div id="delete-modal-title" className="modal-title">
              {t('list_confirm_delete_title', lang)}
            </div>
            <div className="modal-body">
              {t('list_confirm_delete', lang)}
              <span className="modal-target">{listDisplayName(deleteTarget)}</span>
            </div>
            <div className="modal-actions">
              <Button ref={cancelRef} variant="plain" onClick={() => setDeleteTarget(null)}>
                {t('list_confirm_cancel', lang)}
              </Button>
              <Button variant="danger" onClick={() => doDelete(deleteTarget)}>
                {t('list_delete_btn', lang)}
              </Button>
            </div>
          </div>
        </div>
      )}

      <Card
        footer={
          <div className="flex flex-col gap-2">
            <button className="btn-read" onClick={() => setScreen('upload')}>
              {t('list_add_btn', lang)}
            </button>
            <ImportFile label={t('import_list_open', lang)} onDone={() => setVersion(v => v + 1)} />
          </div>
        }
      >
        <BackButton onClick={() => setScreen('landing')} label={t('back', lang)} />

        {/* 헤더: 제목 + 관리 토글 */}
        <div className="flex items-center justify-between mb-4 gap-2">
          <h1 className="font-black text-[1.35rem] tracking-tight">
            {t(isManaging ? 'list_title_manage' : 'list_title_play', lang)}
          </h1>
          {hasCustom && (
            <button
              className={`list-manage-toggle${isManaging ? ' active' : ''}`}
              onClick={() => setIsManaging(v => !v)}
            >
              {isManaging ? t('list_manage_done', lang) : t('list_manage_btn', lang)}
            </button>
          )}
        </div>

        {deletedName && (
          <div
            role="status"
            className="text-[0.8rem] font-bold mb-3 px-3 py-2 rounded-[8px] border-2"
            style={{ borderColor: 'var(--border-strong)', background: 'var(--badge-bg)' }}
          >
            {t('list_deleted_notice', lang).replace('{name}', deletedName)}
          </div>
        )}

        {languagesPresent.length >= 2 && (
          <div className="flex flex-wrap gap-2 mb-3">
            <button
              className={`list-manage-toggle${filterLanguage === null ? ' active' : ''}`}
              onClick={() => setFilterLanguage(null)}
            >
              {t('list_filter_all_languages', lang)}
            </button>
            {languagesPresent.map(code => (
              <button
                key={code}
                className={`list-manage-toggle${filterLanguage === code ? ' active' : ''}`}
                onClick={() => setFilterLanguage(code)}
              >
                {wordLanguageLabel(code, lang)}
              </button>
            ))}
          </div>
        )}

        {lists.length === 0 && (
          <p className="text-[0.86rem] mb-4" style={{ color: 'var(--ink-muted)' }}>
            {t('list_empty', lang)}
          </p>
        )}

        {lists.length > 0 && visibleLists.length === 0 && (
          <p className="text-[0.86rem] mb-4" style={{ color: 'var(--ink-muted)' }}>
            {t('list_filter_empty', lang)}
          </p>
        )}

        {visibleLists.map(list => (
          <div
            key={list.id}
            className="border-[3px] rounded-[10px] px-3 py-[10px] mb-[10px]"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <div className="font-bold mb-[2px]">
              {listDisplayName(list)}
              {list.builtin && (
                <span
                  className="inline-block bg-secondary text-white text-[0.68rem] font-bold rounded-full border-2 border-ink ml-2"
                  style={{ fontSize: '0.68rem', padding: '3px 9px' }}
                >
                  {t('list_builtin_tag', lang)}
                </span>
              )}
            </div>
            <div className="text-[0.76rem] mb-2" style={{ color: 'var(--ink-muted)' }}>
              {list.words.length}{t('list_count_suffix', lang)}
              {list.createdAt ? ` · ${formatDate(list.createdAt, lang)}` : ''}
            </div>
            <div className="flex gap-2">
              {!isManaging && list.words.length >= MIN_PLAYABLE_WORDS && (
                <Button className="!py-[10px] !text-[0.82rem]" onClick={() => handlePlay(list)}>
                  {t('list_play_btn', lang)}
                </Button>
              )}
              {!isManaging && list.words.length < MIN_PLAYABLE_WORDS && (
                <span className="text-[0.76rem] py-2" style={{ color: 'var(--ink-muted)' }}>
                  {t('list_too_few', lang).replace('{n}', String(MIN_PLAYABLE_WORDS - list.words.length))}
                </span>
              )}
              {!isManaging && !list.builtin && (
                <Button
                  variant="plain"
                  className="!w-auto !py-[10px] !px-4 !text-[0.82rem] shrink-0"
                  onClick={() => deliverFile(listDisplayName(list) || t('untitled_list', lang), serializeList(list))}
                >
                  {t('list_share_btn', lang)}
                </Button>
              )}
              {isManaging && !list.builtin && (
                <Button
                  variant="danger"
                  className="!py-[10px] !text-[0.82rem]"
                  onClick={() => setDeleteTarget(list)}
                >
                  {t('list_delete_btn', lang)}
                </Button>
              )}
              {isManaging && list.builtin && (
                <span className="text-[0.76rem] py-2" style={{ color: 'var(--ink-muted)' }}>
                  {t('list_builtin_undeletable', lang)}
                </span>
              )}
            </div>
          </div>
        ))}

      </Card>
    </>
  )
}
