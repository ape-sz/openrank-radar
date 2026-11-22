import {ActionList, ActionMenu} from '@primer/react'
import {GlobeIcon} from '@primer/octicons-react'
import {type Locale, useI18n} from './i18n'

const locales: Locale[] = ['zh-CN', 'zh-TW', 'en']

export function LocaleMenu() {
  const {locale, setLocale, t} = useI18n()
  return (
    <ActionMenu>
      <ActionMenu.Button aria-label={t('changeLanguage')} leadingVisual={GlobeIcon}>{t('localeName')}</ActionMenu.Button>
      <ActionMenu.Overlay width="small">
        <ActionList selectionVariant="single">
          {locales.map((option) => (
            <ActionList.Item key={option} selected={locale === option} onSelect={() => setLocale(option)}>
              {option === 'zh-CN' ? '简体中文' : option === 'zh-TW' ? '繁體中文' : 'English'}
            </ActionList.Item>
          ))}
        </ActionList>
      </ActionMenu.Overlay>
    </ActionMenu>
  )
}
