import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import { deliverFile, serializeBackup } from '../../utils/backup'
import { localDay } from '../../lib/aidictLimits'
import Card from '../ui/Card'
import BackButton from '../ui/BackButton'
import ModeButton from '../ui/ModeButton'
import ImportFile from '../ui/ImportFile'

export default function SettingsScreen() {
  const { lang, setLang, muted, setMuted, theme, setTheme, setScreen } = useApp()

  return (
    <Card scrollable>
      <BackButton onClick={() => setScreen('landing')} label={t('back', lang)} />
      <h1 className="font-black text-[1.35rem] mb-4 tracking-tight">{t('settings_title', lang)}</h1>

      <p className="text-[0.86rem] leading-snug mb-2" style={{ color: 'var(--ink-muted)' }}>{t('settings_lang_label', lang)}</p>
      <div className="flex gap-2 mb-5">
        <ModeButton active={lang === 'ko'} onClick={() => setLang('ko')}>
          {t('lang_ko', lang)}
        </ModeButton>
        <ModeButton active={lang === 'en'} onClick={() => setLang('en')}>
          {t('lang_en', lang)}
        </ModeButton>
      </div>

      <p className="text-[0.86rem] leading-snug mb-2" style={{ color: 'var(--ink-muted)' }}>{t('settings_mute_label', lang)}</p>
      <div className="flex gap-2 mb-5">
        <ModeButton active={!muted} onClick={() => setMuted(false)}>
          {t('settings_mute_on', lang)}
        </ModeButton>
        <ModeButton active={muted} onClick={() => setMuted(true)}>
          {t('settings_mute_off', lang)}
        </ModeButton>
      </div>

      <p className="text-[0.86rem] leading-snug mb-2" style={{ color: 'var(--ink-muted)' }}>{t('settings_theme_label', lang)}</p>
      <div className="flex gap-2">
        <ModeButton active={theme === 'clean'} onClick={() => setTheme('clean')}>
          {t('settings_theme_clean', lang)}
        </ModeButton>
        <ModeButton active={theme === 'vintage'} onClick={() => setTheme('vintage')}>
          {t('settings_theme_vintage', lang)}
        </ModeButton>
      </div>

      <p className="text-[0.86rem] leading-snug mt-5 mb-1" style={{ color: 'var(--ink-muted)' }}>{t('settings_backup_label', lang)}</p>
      <p className="text-[0.76rem] leading-snug mb-2" style={{ color: 'var(--ink-muted)' }}>{t('settings_backup_desc', lang)}</p>
      <div className="flex flex-col gap-2">
        <button
          className="btn-read"
          onClick={() => deliverFile(`QuizLauncher-${localDay(new Date())}`, serializeBackup())}
        >
          {t('backup_save_btn', lang)}
        </button>
        <ImportFile label={t('backup_load_btn', lang)} />
      </div>
    </Card>
  )
}
