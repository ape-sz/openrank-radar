import {renderToStaticMarkup} from 'react-dom/server'
import {describe, expect, it} from 'vitest'
import {SourceWebsiteLink} from './SourceWebsiteLink'
import {I18nProvider} from './i18n'

describe('SourceWebsiteLink', () => {
  it('renders an independent semantic link that opens in a new tab', () => {
    const markup = renderToStaticMarkup(<I18nProvider><SourceWebsiteLink name="GitHub" homepageUrl="https://github.com" /></I18nProvider>)
    expect(markup).toContain('<a')
    expect(markup).toContain('href="https://github.com"')
    expect(markup).toContain('target="_blank"')
    expect(markup).toContain('rel="noreferrer"')
    expect(markup).toContain('在新标签页打开官方网站')
  })

  it('falls back to plain text when no safe homepage is available', () => {
    const markup = renderToStaticMarkup(<I18nProvider><SourceWebsiteLink name="Custom" /></I18nProvider>)
    expect(markup).toContain('<span')
    expect(markup).not.toContain('<a')
  })
})
