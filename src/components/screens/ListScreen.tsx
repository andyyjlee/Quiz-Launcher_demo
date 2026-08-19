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
  const { lang, screenMode, setScreen, setCurrentList } = useApp()
  const lists = loadAllWordLists()

  function listDisplayName(list: WordList) {
    return list.builtin ? t('builtin_list_name', lang) : (list.name ?? '')
  }

  function handlePlay(list: WordList) {
    setCurrentList(list)
    setScreen('start')
  }

  function handleDelete(id: string) {
    if (!confirm(t('list_confirm_delete', lang))) return
    const remaining = loadCustomWordLists().filter(l => l.id !== id)
    saveCustomWordLists(remaining)
    deleteProgress(id)
    removeScoresForList(id)
    // force re-render by navigating away and back
    setScreen('landing')
    setTimeout(() => setScreen('list'), 0)
  }

  function goToUpload() {
    setScreen('upload')
  }

  return (
    <Card scrollable>
      <BackButton onClick={() => setScreen('landing')} label={t('back', lang)} />
      <h1 className="font-black text-[1.35rem] mb-4 tracking-tight">
        {screenMode === 'manage' ? t('list_title_manage', lang) : t('list_title_play', lang)}
      </h1>

      {lists.length === 0 && (
        <p className="text-[0.86rem] opacity-75 mb-4">{t('list_empty', lang)}</p>
      )}

      {lists.map(list => (
        <div
          key={list.id}
          className="border-[3px] border-ink rounded-[10px] px-3 py-[10px] mb-[10px] bg-white"
          style={{ boxShadow: '3px 3px 0 #14181F' }}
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
            <Button className="!py-2 !text-[0.82rem]" onClick={() => handlePlay(list)}>
              {t('list_play_btn', lang)}
            </Button>
            {!list.builtin && screenMode === 'manage' && (
              <Button
                variant="danger"
                className="!py-2 !text-[0.82rem]"
                onClick={() => handleDelete(list.id)}
              >
                {t('list_delete_btn', lang)}
              </Button>
            )}
          </div>
        </div>
      ))}

      <Button className="mt-1" onClick={goToUpload}>
        {t('list_add_btn', lang)}
      </Button>
    </Card>
  )
}
