import { useState } from 'react'
import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import {
  loadAllWordLists, loadCustomWordLists, saveCustomWordLists,
  deleteProgress, removeScoresForList,
} from '../../utils/storage'
import type { WordList } from '../../types'
import Card from '../ui/Card'
import Button from '../ui/Button'
import BackButton from '../ui/BackButton'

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
  const lists = loadAllWordLists()
  const hasCustom = lists.some(l => !l.builtin)

  const [isManaging, setIsManaging] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)

  function listDisplayName(list: WordList) {
    return list.builtin ? t('builtin_list_name', lang) : (list.name ?? '')
  }

  function handlePlay(list: WordList) {
    setCurrentList(list)
    setScreen('start')
  }

  function confirmDelete(id: string) {
    setDeleteTarget(id)
  }

  function doDelete(id: string) {
    const remaining = loadCustomWordLists().filter(l => l.id !== id)
    saveCustomWordLists(remaining)
    deleteProgress(id)
    removeScoresForList(id)
    if (remaining.length === 0) setIsManaging(false)
    setScreen('landing')
    setTimeout(() => setScreen('list'), 0)
  }

  return (
    <>
      {/* 삭제 확인 모달 — fixed로 전체 화면 오버레이 */}
      {deleteTarget && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}
          onClick={() => setDeleteTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div
            className="bg-bg border-[3px] border-ink rounded-[16px] px-6 py-5 text-center"
            style={{ width: 'min(280px, 90vw)', boxShadow: 'var(--shadow-lg)' }}
            onClick={e => e.stopPropagation()}
          >
            <div id="delete-modal-title" className="font-black text-[1rem] mb-1">
              {t('list_confirm_delete_title', lang)}
            </div>
            <div className="text-[0.8rem] opacity-60 mb-5">{t('list_confirm_delete', lang)}</div>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                className="btn-neo bg-white text-ink"
                style={{ flex: 1, padding: '10px', fontSize: '0.85rem', borderColor: 'var(--color-ink)' }}
              >
                {t('list_confirm_cancel', lang)}
              </button>
              <button
                onClick={() => { doDelete(deleteTarget); setDeleteTarget(null) }}
                className="btn-neo bg-danger text-white"
                style={{ flex: 1, padding: '10px', fontSize: '0.85rem' }}
              >
                {t('list_delete_btn', lang)}
              </button>
            </div>
          </div>
        </div>
      )}

      <Card scrollable>
        <BackButton onClick={() => setScreen('landing')} label={t('back', lang)} />

        {/* 헤더: 제목 + 관리 토글 */}
        <div className="flex items-center justify-between mb-4">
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

        {lists.length === 0 && (
          <p className="text-[0.86rem] opacity-75 mb-4">{t('list_empty', lang)}</p>
        )}

        {lists.map(list => (
          <div
            key={list.id}
            className="border-[3px] border-ink rounded-[10px] px-3 py-[10px] mb-[10px] bg-white"
            style={{ boxShadow: 'var(--shadow-md)' }}
          >
            <div className="font-bold mb-[2px]">
              {listDisplayName(list)}
              {list.builtin && (
                <span
                  className="inline-block bg-secondary text-white text-[0.68rem] font-bold px-2 py-0 rounded-full border-2 border-ink ml-2"
                  style={{ fontSize: '0.68rem', padding: '3px 9px' }}
                >
                  {t('list_builtin_tag', lang)}
                </span>
              )}
            </div>
            <div className="text-[0.76rem] opacity-70 mb-2">
              {list.words.length}{t('list_count_suffix', lang)}
              {list.createdAt ? ` · ${formatDate(list.createdAt, lang)}` : ''}
            </div>
            <div className="flex gap-2">
              {!isManaging && (
                <Button className="!py-2 !text-[0.82rem]" onClick={() => handlePlay(list)}>
                  {t('list_play_btn', lang)}
                </Button>
              )}
              {isManaging && !list.builtin && (
                <Button
                  variant="danger"
                  className="!py-2 !text-[0.82rem]"
                  onClick={() => confirmDelete(list.id)}
                >
                  {t('list_delete_btn', lang)}
                </Button>
              )}
              {isManaging && list.builtin && (
                <span className="text-[0.76rem] opacity-40 py-2">
                  {lang === 'ko' ? '기본 제공 목록은 삭제할 수 없어요' : 'Built-in lists cannot be deleted'}
                </span>
              )}
            </div>
          </div>
        ))}

        <button className="btn-read mt-1" onClick={() => setScreen('upload')}>
          {t('list_add_btn', lang)}
        </button>
      </Card>
    </>
  )
}
