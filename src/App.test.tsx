import {readFileSync} from 'node:fs'
import {describe, expect, it} from 'vitest'

describe('App startup', () => {
  it('uses an interactive Primer control for the source description tooltip', () => {
    const source = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8')
    const sourceTooltip = source.match(/<Tooltip text=\{source\.description\}[\s\S]{0,500}?<\/Tooltip>/)?.[0]

    expect(sourceTooltip).toContain('<IconButton')
    expect(sourceTooltip).not.toContain('<span className="metric-help"')
  })

  it('renders the GitHub-style sort menu before the source filter', () => {
    const source = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8')
    const filterBar = source.match(/function ResultFilterBar[\s\S]+?function ExportBar/)?.[0] ?? ''
    expect(filterBar).toContain("t('source', {value: selectedSourceName || t('all')})")
    expect(filterBar).toContain('{source.name}')
    expect(filterBar).toContain('{source.count}')
    expect(filterBar).toContain('className="sort-menu-button"')
    expect(filterBar).toContain('copy.leastPopular')
    expect(filterBar).toContain('copy.leastRecentlyUpdated')
    expect(filterBar.indexOf('className="sort-menu-button"')).toBeLessThan(filterBar.indexOf("t('source'"))
    expect(filterBar.indexOf("t('source'")).toBeLessThan(filterBar.indexOf("t('language'"))
  })

  it('uses a multiple-selection language menu backed by the unfiltered response', () => {
    const source = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8')
    const filterBar = source.match(/function ResultFilterBar[\s\S]+?function ExportBar/)?.[0] ?? ''

    expect(source).toContain('languages={[...new Set(response.results.map')
    expect(filterBar).toContain('selectionVariant="multiple"')
    expect(filterBar).toContain('filters.languages.includes(language)')
    expect(filterBar.match(/event\.preventDefault\(\)/g)).toHaveLength(2)
  })

  it('keeps source website navigation independent from checkbox selection', () => {
    const source = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8')
    const sourceItem = source.match(/<div className=\{`source-item[\s\S]+?<Tooltip text=\{source\.description\}/)?.[0] ?? ''
    expect(sourceItem).toContain("aria-label={t('sourceSearch', {name: source.name})}")
    expect(sourceItem).toContain('<SourceWebsiteLink name={source.name} homepageUrl={source.homepageUrl} />')
    expect(sourceItem).not.toContain('<label')
    expect(sourceItem.indexOf('</span>')).toBeLessThan(sourceItem.indexOf('<SourceWebsiteLink'))
  })

  it('keeps selected sources stable when the interface language changes', () => {
    const source = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8')
    const loadSourcesEffect = source.match(/useEffect\(\(\) => \{[\s\S]+?getSources\(controller\.signal\)[\s\S]+?\}, \[initial\.sourceIds\]\)/)?.[0] ?? ''

    expect(loadSourcesEffect).toContain('tRef.current')
    expect(loadSourcesEffect).not.toContain(', t]')
  })

  it('handles clipboard failures and provides a localized skip link', () => {
    const source = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8')

    expect(source).toContain("href=\"#workspace-main\"")
    expect(source).toContain("t('skipToMain')")
    expect(source).toContain("t('copyFailed')")
    expect(source).toContain('catch {\n      showCopyError()')
  })

  it('records result visits and provides search and browsing history', () => {
    const source = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8')
    const historyMenu = readFileSync(new URL('./SearchLibraryMenu.tsx', import.meta.url), 'utf8')

    expect(source).toContain('setRecentSearches(addRecentSearch(')
    expect(source).toContain('setBrowseHistory(addBrowseRecord({')
    expect(source).toContain('onClick={() => onVisit(result)}')
    expect(source).toContain('browsed={browseHistory}')
    expect(historyMenu).toContain('copy.browsingHistory')
    expect(historyMenu).toContain('<ActionList.LinkItem')
  })
})
