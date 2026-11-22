import {ActionList, ActionMenu} from '@primer/react'
import {BookmarkIcon, ClockIcon, LinkExternalIcon} from '@primer/octicons-react'
import {useState} from 'react'
import {loadStoredArray, SAVED_SEARCH_KEY} from './searchState'
import {historyCopy, useI18n} from './i18n'
import type {BrowseRecord, SearchSnapshot} from './types'

function formatHistoryDate(value: string, locale: string) {
  const date = new Date(value)
  return Number.isNaN(date.valueOf())
    ? ''
    : new Intl.DateTimeFormat(locale, {dateStyle: 'short', timeStyle: 'short'}).format(date)
}

export function SearchLibraryMenu({recent, browsed, current, onRestore}: {
  recent: SearchSnapshot[]
  browsed: BrowseRecord[]
  current: SearchSnapshot | null
  onRestore: (snapshot: SearchSnapshot) => void
}) {
  const {locale, t} = useI18n()
  const copy = historyCopy[locale]
  const [saved, setSaved] = useState<SearchSnapshot[]>(() => loadStoredArray<SearchSnapshot>(SAVED_SEARCH_KEY).slice(0, 12))
  function saveCurrent() {
    if (!current) return
    const name = window.prompt(t('saveSearchPrompt'))?.trim()
    if (!name) return
    const next = [{...current, id: crypto.randomUUID(), name}, ...saved].slice(0, 12)
    try {
      localStorage.setItem(SAVED_SEARCH_KEY, JSON.stringify(next))
      setSaved(next)
    } catch {
      // Saved searches are optional; keep the current search usable if storage is unavailable.
    }
  }
  return (
    <ActionMenu>
      <ActionMenu.Button>{copy.history}</ActionMenu.Button>
      <ActionMenu.Overlay width="medium">
        <ActionList>
          <ActionList.Group><ActionList.GroupHeading>{t('recentSearches')}</ActionList.GroupHeading>
            {recent.map((item) => <ActionList.Item key={item.id} onSelect={() => onRestore(item)}><ActionList.LeadingVisual><ClockIcon /></ActionList.LeadingVisual>{item.query}<ActionList.Description variant="block">{t('sourcesCount', {count: item.sources.length})} · {formatHistoryDate(item.createdAt, locale)}</ActionList.Description></ActionList.Item>)}
            {recent.length === 0 && <ActionList.Item disabled>{t('recentSearchEmpty')}</ActionList.Item>}
          </ActionList.Group>
          <ActionList.Divider />
          <ActionList.Group><ActionList.GroupHeading>{copy.browsingHistory}</ActionList.GroupHeading>
            {browsed.map((item) => (
              <ActionList.LinkItem key={item.id} href={item.url} target="_blank" rel="noreferrer">
                <ActionList.LeadingVisual><LinkExternalIcon /></ActionList.LeadingVisual>
                <span translate="no">{item.title}</span>
                <ActionList.Description variant="block">{item.sourceName} · {formatHistoryDate(item.visitedAt, locale)}</ActionList.Description>
              </ActionList.LinkItem>
            ))}
            {browsed.length === 0 && <ActionList.Item disabled>{copy.browsingEmpty}</ActionList.Item>}
          </ActionList.Group>
          <ActionList.Divider />
          <ActionList.Group><ActionList.GroupHeading>{t('savedSearches')}</ActionList.GroupHeading>
            {saved.map((item) => <ActionList.Item key={item.id} onSelect={() => onRestore(item)}><ActionList.LeadingVisual><BookmarkIcon /></ActionList.LeadingVisual>{item.name}<ActionList.Description variant="block">{item.query}</ActionList.Description></ActionList.Item>)}
            <ActionList.Item disabled={!current} onSelect={saveCurrent}>{t('saveCurrentSearch')}</ActionList.Item>
          </ActionList.Group>
        </ActionList>
      </ActionMenu.Overlay>
    </ActionMenu>
  )
}
