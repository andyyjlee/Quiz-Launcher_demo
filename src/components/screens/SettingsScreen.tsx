import { useApp } from '../../context/AppContext'
import { t } from '../../i18n'
import Card from '../ui/Card'
import BackButton from '../ui/BackButton'
import ModeButton from '../ui/ModeButton'

export default function SettingsScreen() {
  const { lang, setLang, setScreen } = useApp()

  return (
    <Card>
      <BackButton onClick={() => setScreen('landing')} label={t('back', lang)} />
      <h1 className="font-black text-[1.35rem] mb-1 tracking-tight">{t('settings_title', lang)}</h1>
      <p className="text-[0.86rem] opacity-75 leading-snug mb-4">{t('settings_lang_label', lang)}</p>
      <div className="flex gap-2">
        <ModeButton active={lang === 'ko'} onClick={() => setLang('ko')}>
          {t('lang_ko', lang)}
        </ModeButton>
        <ModeButton active={lang === 'en'} onClick={() => setLang('en')}>
          {t('lang_en', lang)}
        </ModeButton>
      </div>
    </Card>
  )
}
