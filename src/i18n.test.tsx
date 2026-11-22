// @vitest-environment jsdom
import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeEach, describe, expect, it} from 'vitest'
import {I18nProvider, LOCALE_STORAGE_KEY, resolveLocale, useI18n} from './i18n'

function LanguageProbe() {
  const {locale, setLocale, t} = useI18n()
  return <>
    <button onClick={() => setLocale('en')}>{t('search')}</button>
    <button onClick={() => setLocale('zh-TW')}>繁體中文</button>
    <span>{locale}</span>
  </>
}

beforeEach(() => localStorage.clear())

describe('localization', () => {
  it('uses stored choices, browser fallbacks, and Simplified Chinese by default', () => {
    expect(resolveLocale('en', 'zh-CN')).toBe('en')
    expect(resolveLocale(null, 'zh-HK')).toBe('zh-TW')
    expect(resolveLocale(null, 'en-GB')).toBe('en')
    expect(resolveLocale(null, 'ja-JP')).toBe('zh-CN')
  })

  it('persists selection, updates document language, and renders English and Traditional Chinese', async () => {
    const user = userEvent.setup()
    render(<I18nProvider><LanguageProbe /></I18nProvider>)

    await user.click(screen.getByRole('button', {name: 'Search'}))
    expect(document.documentElement.lang).toBe('en')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en')
    expect(screen.getByRole('button', {name: 'Search'})).toBeTruthy()

    await user.click(screen.getByRole('button', {name: '繁體中文'}))
    expect(document.documentElement.lang).toBe('zh-TW')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('zh-TW')
    expect(screen.getByRole('button', {name: '搜尋'})).toBeTruthy()
  })
})
