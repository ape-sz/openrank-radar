import {
  ActionList,
  ActionMenu,
  Button,
  Checkbox,
  Flash,
  FormControl,
  IconButton,
  Label,
  Spinner,
  TextInput,
  Tooltip,
} from '@primer/react'
import {
  AlertIcon,
  ArchiveIcon,
  CheckCircleFillIcon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  LinkIcon,
  QuestionIcon,
  RepoIcon,
  SearchIcon,
  StopIcon,
  SyncIcon,
  XCircleFillIcon,
} from '@primer/octicons-react'
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getAgentReachIntegration, getRedditIntegration, getSources, isAbortedRequest, searchRepositories } from './api'
import type {AgentReachIntegration} from './api'
import {AgentReachPanel} from './AgentReachPanel'
import {CustomSourceManager} from './CustomSourceManager'
import {credentialCopy, localizeBuiltInSource, localizeKnownError, resultFilterCopy, useI18n} from './i18n'
import {LocaleMenu} from './LocaleMenu'
import {SearchLibraryMenu} from './SearchLibraryMenu'
import {SourceWebsiteLink} from './SourceWebsiteLink'
import { buildMarkdown } from './markdown'
import {addBrowseRecord, addRecentSearch, BROWSE_HISTORY_KEY, buildResultSourceOptions, customSourceHomepage, CUSTOM_SOURCE_KEY, DEFAULT_FILTERS, filterResults, loadStoredArray, normalizeResultFilters, readFilters, RECENT_SEARCH_KEY, saveCustomSources, validateCustomSource, writeFilters} from './searchState'
import type { BrowseRecord, CustomSource, DisplayStatus, ResultFilters, SearchResponse, SearchResult, SearchSnapshot, Source, SourceStatus } from './types'
import {clearRememberedCredentials, loadRememberedCredentials, loadRememberPreference, saveRememberedCredentials, setRememberPreference} from './credentialStore'

const DEFAULT_LIMIT = 20
const LIMITS = [10, 20, 30, 50]

function readUrlState() {
  const params = new URLSearchParams(window.location.search)
  const rawLimit = Number(params.get('limit'))
  return {
    query: params.get('q') ?? '',
    sourceIds: (params.get('sources') ?? '').split(',').filter(Boolean),
    limit: LIMITS.includes(rawLimit) ? rawLimit : DEFAULT_LIMIT,
    filters: readFilters(params),
  }
}

function sortResults(results: SearchResult[]) {
  return [...results].sort(
    (a, b) => b.stars - a.stars || a.source.localeCompare(b.source) || a.name.localeCompare(b.name),
  )
}

function compactNumber(value: number, locale: string) {
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

function formatDate(value: string, locale: string) {
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleDateString(locale)
}

function statusMessage(status: DisplayStatus, source: Source | undefined, t: ReturnType<typeof useI18n>['t']) {
  const name = source?.name ?? status.source
  if (status.state === 'waiting') return t('waiting', {name})
  if (status.state === 'searching') return t('searching', {name})
  if (status.state === 'success') return t('completed', {name, count: status.count})
  const errorKey = status.errorCode && sourceErrorMessages[status.errorCode]
  const error = errorKey ? t(errorKey) : status.error
  return t('failed', {name, detail: error ? t('errorDetail', {error}) : ''})
}

const sourceErrorMessages = {
  access_denied: 'sourceAccessDenied',
  rate_limited: 'sourceRateLimited',
  request_failed: 'sourceRequestFailed',
  timed_out: 'sourceTimedOut',
  stopped: 'sourceStopped',
  unavailable: 'sourceUnavailable',
  custom_source_failed: 'customSourceFailed',
} as const

const redditAuthMessages = {
  'access-token': 'redditAuthToken',
  'client-credentials': 'redditAuthCredentials',
  unconfigured: 'redditAuthunconfigured',
} as const

export default function App() {
  const {locale, t} = useI18n()
  const initial = useMemo(readUrlState, [])
  const [sources, setSources] = useState<Source[]>([])
  const [query, setQuery] = useState(initial.query)
  const [selected, setSelected] = useState<string[]>(initial.sourceIds)
  const [limit, setLimit] = useState(initial.limit)
  const [filters, setFilters] = useState<ResultFilters>(initial.filters)
  const [customSources, setCustomSources] = useState<CustomSource[]>(() => loadStoredArray<CustomSource>(CUSTOM_SOURCE_KEY).filter((source) => {
    try { return source.id?.startsWith('custom:') && validateCustomSource(source).length === 0 } catch { return false }
  }).slice(0, 10))
  const [recentSearches, setRecentSearches] = useState<SearchSnapshot[]>(() => loadStoredArray<SearchSnapshot>(RECENT_SEARCH_KEY).slice(0, 8))
  const [browseHistory, setBrowseHistory] = useState<BrowseRecord[]>(() => loadStoredArray<BrowseRecord>(BROWSE_HISTORY_KEY).slice(0, 20))
  const [tokens, setTokens] = useState<Record<string, string>>({})
  const [advanced, setAdvanced] = useState(false)
  const [loadingSources, setLoadingSources] = useState(true)
  const [loading, setLoading] = useState(false)
  const [statuses, setStatuses] = useState<DisplayStatus[]>([])
  const [response, setResponse] = useState<SearchResponse | null>(null)
  const [validation, setValidation] = useState<{ query?: string; sources?: string }>({})
  const [globalError, setGlobalError] = useState('')
  const [offline, setOffline] = useState(!navigator.onLine)
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)
  const [rememberCredentials, setRememberCredentials] = useState(loadRememberPreference)
  const [credentialsReady, setCredentialsReady] = useState(() => !loadRememberPreference())
  const [credentialStorageError, setCredentialStorageError] = useState(false)
  const [redditAuthMode, setRedditAuthMode] = useState<'access-token' | 'client-credentials' | 'unconfigured'>('unconfigured')
  const [agentReach, setAgentReach] = useState<AgentReachIntegration | null>(null)
  const [agentReachLoading, setAgentReachLoading] = useState(true)
  const abortRef = useRef<AbortController | null>(null)
  const queryRef = useRef<HTMLInputElement>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const hasInitialized = useRef(false)
  const tRef = useRef(t)

  function recordBrowse(result: SearchResult) {
    const sourceName = [...new Set([result.source, ...(result.relatedSources ?? [])])]
      .map((source) => sourceMap.get(source)?.name ?? source)
      .join(' · ')
    setBrowseHistory(addBrowseRecord({
      id: crypto.randomUUID(),
      title: result.fullName || result.name,
      url: result.url,
      sourceName,
      visitedAt: new Date().toISOString(),
    }))
  }

  useEffect(() => {
    tRef.current = t
  }, [t])

  useEffect(() => {
    let active = true
    if (!rememberCredentials) return () => { active = false }
    void loadRememberedCredentials()
      .then((stored) => {
        if (active) {
          setTokens((current) => ({...stored, ...current}))
          setCredentialsReady(true)
        }
      })
      .catch(() => {
        if (active) {
          setCredentialStorageError(true)
          setCredentialsReady(true)
        }
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!rememberCredentials || !credentialsReady) return
    void saveRememberedCredentials(tokens).catch(() => setCredentialStorageError(true))
  }, [credentialsReady, rememberCredentials, tokens])

  const allSources = useMemo<Source[]>(() => [
    ...sources.map((source) => localizeBuiltInSource(source, locale)),
    ...customSources.map((source) => ({...source, homepageUrl: customSourceHomepage(source.endpointTemplate)})),
  ], [sources, customSources, locale])
  const sourceMap = useMemo(() => new Map(allSources.map((source) => [source.id, source])), [allSources])
  const results = useMemo(() => filterResults(response?.results ?? [], filters), [response, filters])
  const failedStatuses = statuses.filter((status) => status.state === 'error')

  const runSearch = useCallback(
    async (
      sourceIds: string[],
      options?: { replaceFailedOnly?: boolean; updateUrl?: boolean; query?: string; limit?: number },
    ) => {
      const trimmed = (options?.query ?? query).trim()
      const activeLimit = options?.limit ?? limit
      const nextValidation: { query?: string; sources?: string } = {}
      if (trimmed.length < 2) nextValidation.query = t('queryTooShort')
      if (sourceIds.length === 0) nextValidation.sources = t('sourceRequired')
      setValidation(nextValidation)
      if (Object.keys(nextValidation).length) return
      if (offline) {
        setGlobalError(t('browserOffline'))
        return
      }

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setLoading(true)
      setGlobalError('')
      setCopied(false)
      const pending = sourceIds.map<DisplayStatus>((source) => ({
        source,
        status: 'success',
        count: 0,
        state: 'searching',
      }))
      setStatuses((current) =>
        options?.replaceFailedOnly
          ? [...current.filter((item) => !sourceIds.includes(item.source)), ...pending]
          : pending,
      )

      if (options?.updateUrl !== false) {
        const params = new URLSearchParams()
        params.set('q', trimmed)
        params.set('sources', sourceIds.join(','))
        params.set('limit', String(activeLimit))
        writeFilters(params, filters)
        window.history.pushState({}, '', `?${params.toString()}`)
      }

      try {
        const activeTokens = Object.fromEntries(
          sourceIds.filter((id) => tokens[id]?.trim()).map((id) => [id, tokens[id].trim()]),
        )
        const data = await searchRepositories(
          { query: trimmed, sources: sourceIds, limit: activeLimit, customSources: customSources.filter((source) => sourceIds.includes(source.id)), ...(Object.keys(activeTokens).length && { tokens: activeTokens }) },
          controller.signal,
        )
        if (isAbortedRequest(undefined, controller.signal) || abortRef.current !== controller) return
        const nextStatuses = data.statuses.map<DisplayStatus>((status) => ({ ...status, state: status.status }))
        setStatuses((current) =>
          options?.replaceFailedOnly
            ? [...current.filter((item) => !sourceIds.includes(item.source)), ...nextStatuses]
            : nextStatuses,
        )
        setResponse((current) => {
          if (!options?.replaceFailedOnly || !current) return { ...data, results: sortResults(data.results) }
          return {
            ...data,
            results: sortResults([
              ...current.results.filter((item) => !sourceIds.includes(item.source)),
              ...data.results,
            ]),
            statuses: [
              ...current.statuses.filter((item) => !sourceIds.includes(item.source)),
              ...data.statuses,
            ],
          }
        })
        const allFailed = data.statuses.length > 0 && data.statuses.every((status) => status.status === 'error')
        if (allFailed && !options?.replaceFailedOnly) {
          setGlobalError(t('allSourcesFailed'))
          window.requestAnimationFrame(() => errorRef.current?.focus())
        }
        if (!allFailed && !options?.replaceFailedOnly) setRecentSearches(addRecentSearch({id: crypto.randomUUID(), query: trimmed, sources: sourceIds, limit: activeLimit, filters, createdAt: new Date().toISOString()}))
      } catch (error) {
        if (isAbortedRequest(error, controller.signal) || abortRef.current !== controller) return
        const message = error instanceof Error ? localizeKnownError(error.message, t) : t('searchFailed')
        setStatuses((current) =>
          current.map((status) =>
            sourceIds.includes(status.source)
              ? { ...status, status: 'error', state: 'error', error: message }
              : status,
          ),
        )
        setGlobalError(message)
        window.requestAnimationFrame(() => errorRef.current?.focus())
      } finally {
        if (abortRef.current === controller) {
          setLoading(false)
          abortRef.current = null
        }
      }
    },
    [customSources, filters, limit, offline, query, selected, t, tokens],
  )

  useEffect(() => {
    const controller = new AbortController()
    getSources(controller.signal)
      .then((data) => {
        setSources(data)
        const allowed = new Set([...data, ...customSources].map((source) => source.id))
        const validRequested = initial.sourceIds.filter((id) => allowed.has(id))
        setSelected(validRequested.length ? validRequested : [...data, ...customSources].map((source) => source.id))
      })
      .catch((error) => {
        if (isAbortedRequest(error, controller.signal)) return
        throw error
      })
      .catch((error) => setGlobalError(error instanceof Error ? localizeKnownError(error.message, tRef.current) : tRef.current('cannotReadSources')))
      .finally(() => setLoadingSources(false))
    return () => controller.abort()
  }, [initial.sourceIds])

  useEffect(() => {
    const controller = new AbortController()
    getRedditIntegration(controller.signal).then(setRedditAuthMode).catch(() => undefined)
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    getAgentReachIntegration(false, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setAgentReach(result) })
      .catch(() => { if (!controller.signal.aborted) setAgentReach(null) })
      .finally(() => { if (!controller.signal.aborted) setAgentReachLoading(false) })
    return () => controller.abort()
  }, [])

  async function checkAgentReach() {
    setAgentReachLoading(true)
    try {
      setAgentReach(await getAgentReachIntegration(true))
    } catch {
      setAgentReach(null)
    } finally {
      setAgentReachLoading(false)
    }
  }

  useEffect(() => {
    if (loadingSources || hasInitialized.current) return
    hasInitialized.current = true
    queryRef.current?.focus()
    if (initial.query.trim().length >= 2) void runSearch(selected, { updateUrl: false })
  }, [initial.query, loadingSources, runSearch, selected])

  useEffect(() => {
    const handleOnline = () => setOffline(false)
    const handleOffline = () => setOffline(true)
    const handlePopState = () => {
      const state = readUrlState()
      setQuery(state.query)
      setLimit(state.limit)
      setFilters(state.filters)
      setSelected(state.sourceIds.length ? state.sourceIds : allSources.map((source) => source.id))
      setValidation({})
      if (state.query.trim().length >= 2) {
        window.setTimeout(() => void runSearch(
          state.sourceIds.length ? state.sourceIds : allSources.map((s) => s.id),
          { updateUrl: false, query: state.query, limit: state.limit },
        ))
      }
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('popstate', handlePopState)
    }
  }, [allSources, runSearch])

  function submit(event: FormEvent) {
    event.preventDefault()
    void runSearch(selected)
  }

  function toggleSource(id: string) {
    setSelected((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
      setValidation((errors) => ({ ...errors, sources: next.length ? undefined : t('sourceRequired') }))
      return next
    })
  }

  function toggleRememberCredentials(remember: boolean) {
    setRememberCredentials(remember)
    setRememberPreference(remember)
    setCredentialsReady(true)
    setCredentialStorageError(false)
    if (!remember) clearRememberedCredentials()
  }

  function saveCustomSource(source: CustomSource) {
    setCustomSources((current) => {
      const next = current.some((item) => item.id === source.id)
        ? current.map((item) => item.id === source.id ? source : item)
        : [...current, source].slice(0, 10)
      saveCustomSources(next)
      return next
    })
    setSelected((current) => current.includes(source.id) ? current : [...current, source.id])
  }

  function deleteCustomSource(id: string) {
    setCustomSources((current) => {
      const next = current.filter((source) => source.id !== id)
      saveCustomSources(next)
      return next
    })
    setSelected((current) => current.filter((sourceId) => sourceId !== id))
  }

  function updateFilters(next: ResultFilters) {
    setFilters(next)
    const params = new URLSearchParams(window.location.search)
    writeFilters(params, next)
    window.history.replaceState({}, '', `?${params.toString()}`)
  }

  function restoreSearch(snapshot: SearchSnapshot) {
    const restoredFilters = normalizeResultFilters(snapshot.filters)
    setQuery(snapshot.query)
    setSelected(snapshot.sources.filter((id) => sourceMap.has(id)))
    setLimit(snapshot.limit)
    setFilters(restoredFilters)
    const params = new URLSearchParams({q: snapshot.query, sources: snapshot.sources.join(','), limit: String(snapshot.limit)})
    writeFilters(params, restoredFilters)
    window.history.pushState({}, '', `?${params.toString()}`)
    setValidation({})
    queryRef.current?.focus()
  }

  async function testCustomSource(source: CustomSource) {
    const data = await searchRepositories({query: 'open source', sources: [source.id], limit: 3, customSources: [source]})
    const failed = data.statuses.find((status) => status.status === 'error')
    if (failed) throw new Error(failed.error ?? t('connectionFailed'))
    return data.results.length
  }

  function stopSearch() {
    abortRef.current?.abort()
    setLoading(false)
    setStatuses((current) => current.map((status) => ({ ...status, state: 'waiting' })))
  }

  function markdown() {
    return buildMarkdown({
      query: response?.query ?? query.trim(),
      searchedAt: response?.searchedAt ?? new Date().toISOString(),
      sources: allSources,
      statuses: (response?.statuses ?? statuses) as SourceStatus[],
      results,
    })
  }

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(markdown())
      setCopyError(false)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      showCopyError()
    }
  }

  function showCopyError() {
    setCopied(false)
    setCopyError(true)
    window.setTimeout(() => setCopyError(false), 4000)
  }

  function downloadMarkdown() {
    downloadFile(markdown(), 'text/markdown;charset=utf-8', 'md')
  }

  function downloadCsv() {
    const rows = [
      ['Name', 'URL', 'Sources', 'Popularity', 'Metric', 'Language', 'Updated at', 'Description'],
      ...results.map((result) => [
        result.fullName || result.name,
        result.url,
        [...new Set([result.source, ...(result.relatedSources ?? [])])].map((source) => sourceMap.get(source)?.name ?? source).join('; '),
        String(result.stars),
        result.metric,
        result.language ?? '',
        result.updatedAt ?? '',
        result.description ?? '',
      ]),
    ]
    downloadFile(rows.map((row) => row.map(escapeCsv).join(',')).join('\n'), 'text/csv;charset=utf-8', 'csv')
  }

  function downloadJson() {
    downloadFile(JSON.stringify({query: response?.query ?? query.trim(), searchedAt: response?.searchedAt, results}, null, 2), 'application/json;charset=utf-8', 'json')
  }

  function downloadFile(content: string, type: string, extension: string) {
    const blob = new Blob(['\uFEFF', content], { type })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `openrank-${(response?.query ?? query).trim().replace(/[^\p{L}\p{N}-]+/gu, '-') || 'results'}.${extension}`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace-main">{t('skipToMain')}</a>
      <header className="masthead">
        <div className="masthead-inner">
          <a className="brand" href="/" aria-label={t('brandHome')}>
            <RepoIcon size={20} />
            <span translate="no">OpenRank Radar</span>
          </a>
          <LocaleMenu />
          <p>{t('tagline')}</p>
        </div>
      </header>

      <main id="workspace-main" className="workspace" tabIndex={-1}>
        <aside className="source-rail" aria-label={t('sourceSelection')}>
          <SourceSelector
            sources={allSources}
            selected={selected}
            loading={loadingSources}
            error={validation.sources}
            onToggle={toggleSource}
            customSources={customSources}
            onSaveCustom={saveCustomSource}
            onDeleteCustom={deleteCustomSource}
            onTestCustom={testCustomSource}
          />
        </aside>

        <section className="main-column">
          <div className="search-desk">
            <div className="search-intro">
              <h1 id="search-heading">{t('searchHeading')}</h1>
              <p>{t('searchDescription')}</p>
            </div>

            {offline && (
              <Flash variant="warning" className="notice">
                <AlertIcon /> {t('offline')}
              </Flash>
            )}

            <form onSubmit={submit} noValidate>
              <FormControl required>
                <FormControl.Label>{t('searchKeyword')}</FormControl.Label>
                <TextInput
                  ref={queryRef}
                  className="query-input"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    if (event.target.value.trim().length >= 2) setValidation((value) => ({ ...value, query: undefined }))
                  }}
                  leadingVisual={SearchIcon}
                  placeholder={t('searchPlaceholder')}
                  name="query"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={Boolean(validation.query)}
                  aria-describedby={validation.query ? 'query-error' : 'query-note'}
                />
                <FormControl.Caption id="query-note">{t('minimumQuery')}</FormControl.Caption>
                {validation.query && <FormControl.Validation id="query-error" variant="error">{validation.query}</FormControl.Validation>}
              </FormControl>

              <div className="search-library">
                <SearchLibraryMenu
                  recent={recentSearches}
                  browsed={browseHistory}
                  current={query.trim().length >= 2 ? {id: 'current', query: query.trim(), sources: selected, limit, filters, createdAt: new Date().toISOString()} : null}
                  onRestore={restoreSearch}
                />
              </div>

              <div className="mobile-sources">
                <SourceSelector
                  sources={allSources}
                  selected={selected}
                  loading={loadingSources}
                  error={validation.sources}
                  onToggle={toggleSource}
                  customSources={customSources}
                  onSaveCustom={saveCustomSource}
                  onDeleteCustom={deleteCustomSource}
                  onTestCustom={testCustomSource}
                />
              </div>

              <div className="search-actions">
                <Button
                  type="button"
                  variant="invisible"
                  leadingVisual={SyncIcon}
                  onClick={() => {
                    setQuery('')
                    setValidation({})
                    queryRef.current?.focus()
                  }}
                >
                  {t('clear')}
                </Button>
                <Button
                  type="button"
                  variant="invisible"
                  onClick={() => setAdvanced((value) => !value)}
                  aria-expanded={advanced}
                  aria-controls="advanced-options"
                >
                  {t('advanced')}
                </Button>
                {loading ? (
                  <Button type="button" variant="danger" leadingVisual={StopIcon} onClick={stopSearch}>
                    {t('stop')}
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    variant="primary"
                    leadingVisual={SearchIcon}
                    disabled={query.trim().length < 2 || selected.length === 0 || offline}
                  >
                    {t('search')}
                  </Button>
                )}
              </div>

              {advanced && (
                <div id="advanced-options" className="advanced-options">
                  <FormControl>
                    <FormControl.Label>{t('resultLimit')}</FormControl.Label>
                    <ActionMenu>
                      <ActionMenu.Button>{t('resultCount', {count: limit})}</ActionMenu.Button>
                      <ActionMenu.Overlay width="small">
                        <ActionList selectionVariant="single">
                          {LIMITS.map((value) => (
                            <ActionList.Item key={value} selected={value === limit} onSelect={() => setLimit(value)}>
                              {t('resultCount', {count: value})}
                            </ActionList.Item>
                          ))}
                        </ActionList>
                      </ActionMenu.Overlay>
                    </ActionMenu>
                  </FormControl>
                  {allSources.filter((source) => source.tokenLabel).map((source) => (
                    <FormControl key={source.id}>
                      <FormControl.Label>{source.tokenLabel}</FormControl.Label>
                      <TextInput
                        type="password"
                        value={tokens[source.id] ?? ''}
                        onChange={(event) => setTokens((current) => ({ ...current, [source.id]: event.target.value }))}
                        name={`token-${source.id}`}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={t('optionalMemoryToken')}
                      />
                    </FormControl>
                  ))}
                  {allSources.some((source) => source.tokenLabel) && (
                    <div className="credential-persistence">
                      <label>
                        <Checkbox checked={rememberCredentials} onChange={(event) => toggleRememberCredentials(event.target.checked)} />
                        <span>{credentialCopy[locale].remember}</span>
                      </label>
                      <p>{credentialCopy[locale].warning}</p>
                      {credentialStorageError && <p className="field-error" role="alert">{credentialCopy[locale].storageUnavailable}</p>}
                    </div>
                  )}
                  <p className="token-status">{t('redditOAuthStatus', {status: t(redditAuthMessages[redditAuthMode])})}</p>
                  <AgentReachPanel status={agentReach} loading={agentReachLoading} onCheck={() => void checkAgentReach()} />
                </div>
              )}
            </form>
          </div>

          {statuses.length > 0 && (
            <SourceStatusStrip
              statuses={statuses}
              sources={sourceMap}
              onRetry={(id) => void runSearch([id], { replaceFailedOnly: true, updateUrl: false })}
            />
          )}

          {globalError && (
            <div ref={errorRef} className="error-summary" role="alert" tabIndex={-1}>
              <XCircleFillIcon size={20} />
              <div>
                <strong>{t('searchIncomplete')}</strong>
                <p>{globalError}</p>
              </div>
              {!offline && (
                <Button size="small" onClick={() => void runSearch(selected)}>
                  {t('retry')}
                </Button>
              )}
            </div>
          )}

          <section className="results-section" aria-labelledby="results-heading">
            <ExportBar
              resultCount={results.length}
              sourceCount={selected.length}
              copied={copied}
              onCopy={() => void copyMarkdown()}
              onDownload={downloadMarkdown}
              onDownloadCsv={downloadCsv}
              onDownloadJson={downloadJson}
            />
            {copyError && <Flash variant="danger" className="notice" role="alert">{t('copyFailed')}</Flash>}
            {response && (
              <ResultFilterBar
                filters={filters}
                onChange={updateFilters}
                sourceOptions={buildResultSourceOptions(response.results, allSources)}
                languages={[...new Set(response.results.map((result) => result.language).filter((value): value is string => Boolean(value)))].sort()}
                visibleCount={results.length}
                totalCount={response.results.length}
              />
            )}
            <h2 id="results-heading" className="sr-only">{t('results')}</h2>
            {loading ? (
              <LoadingRows />
            ) : response && results.length === 0 ? (
              <div className="empty-state">
                <RepoIcon size={24} />
                <h3>{t('noResults')}</h3>
                <p>{t('noResultsForQuery', {query: response.query})}</p>
              </div>
            ) : results.length > 0 ? (
              <ResultList results={results} sourceMap={sourceMap} onCopyError={showCopyError} onVisit={recordBrowse} />
            ) : (
              <div className="initial-state">
                <h3>{t('initialTitle')}</h3>
                <p>{t('initialDescription')}</p>
              </div>
            )}
          </section>

          <div className="sr-only" aria-live="polite">
            {statuses.filter((status) => status.state === 'success').map((status) => statusMessage(status, sourceMap.get(status.source), t)).join(t('listSeparator'))}
            {failedStatuses.length ? `${statuses.some((status) => status.state === 'success') ? t('listSeparator') : ''}${t('failedCommunities', {count: failedStatuses.length})}` : ''}
          </div>
          <div className="sr-only" aria-live="polite">{copied ? t('copiedAnnouncement') : ''}</div>
        </section>
      </main>
    </div>
  )
}

function SourceSelector({
  sources,
  selected,
  loading,
  error,
  onToggle,
  customSources,
  onSaveCustom,
  onDeleteCustom,
  onTestCustom,
}: {
  sources: Source[]
  selected: string[]
  loading: boolean
  error?: string
  onToggle: (id: string) => void
  customSources: CustomSource[]
  onSaveCustom: (source: CustomSource) => void
  onDeleteCustom: (id: string) => void
  onTestCustom: (source: CustomSource) => Promise<number>
}) {
  const {t} = useI18n()
  const [filter, setFilter] = useState('')
  const normalizedFilter = filter.trim().toLocaleLowerCase()
  const visibleSources = sources.filter((source) => source.name.toLocaleLowerCase().includes(normalizedFilter))
  const visibleIds = visibleSources.map((source) => source.id)
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.includes(id))
  return (
    <fieldset className="source-selector" aria-describedby={error ? 'source-error' : undefined}>
      <legend>{t('targetIndex')}</legend>
      <p className="source-count">{t('selectedCount', {selected: selected.length, total: sources.length})}</p>
      <div className="source-toolbar">
        <TextInput value={filter} onChange={(event) => setFilter(event.target.value)} leadingVisual={SearchIcon} placeholder={t('sourceFilter')} aria-label={t('sourceFilterAria')} name="source-filter" autoComplete="off" spellCheck={false} />
        <div>
          <Button size="small" disabled={allVisibleSelected || visibleIds.length === 0} onClick={() => visibleIds.filter((id) => !selected.includes(id)).forEach(onToggle)}>{normalizedFilter ? t('selectVisible') : t('selectAll')}</Button>
          <Button size="small" disabled={selected.length === 0} onClick={() => selected.forEach(onToggle)}>{t('clear')}</Button>
        </div>
      </div>
      <span className="sr-only" aria-live="polite">{t('sourceSelectionStatus', {selected: selected.length, total: sources.length})}</span>
      {loading ? (
        <div className="source-loading"><Spinner size="small" /> {t('loadingSources')}</div>
      ) : (
        <div className="source-list">
          {visibleSources.map((source) => {
            const noteId = `source-${source.id}-note`
            return (
              <div className={`source-item ${selected.includes(source.id) ? 'selected' : ''}`} key={source.id}>
                <span className="source-checkbox">
                  <Checkbox
                  id={`source-${source.id}`}
                  checked={selected.includes(source.id)}
                  onChange={() => onToggle(source.id)}
                  aria-describedby={noteId}
                  aria-label={t('sourceSearch', {name: source.name})}
                  />
                </span>
                <div className="source-copy">
                  <SourceWebsiteLink name={source.name} homepageUrl={source.homepageUrl} />
                  <span id={noteId} className="source-note">
                    <Label variant="secondary" size="small">{source.tier}</Label>
                    <span>{source.metric}</span>
                  </span>
                </div>
                <Tooltip text={source.description} direction="e">
                  <IconButton
                    className="metric-help"
                    icon={QuestionIcon}
                    size="small"
                    variant="invisible"
                    aria-label={t('sourceInfo', {name: source.name, description: source.description})}
                  />
                </Tooltip>
              </div>
            )
          })}
          {visibleSources.length === 0 && <p className="source-filter-empty">{t('noMatchingSources')}</p>}
        </div>
      )}
      {error && <p className="field-error" id="source-error">{error}</p>}
      {!loading && <CustomSourceManager sources={customSources} onSave={onSaveCustom} onDelete={onDeleteCustom} onTest={onTestCustom} />}
    </fieldset>
  )
}

function SourceStatusStrip({
  statuses,
  sources,
  onRetry,
}: {
  statuses: DisplayStatus[]
  sources: Map<string, Source>
  onRetry: (id: string) => void
}) {
  const {locale, t} = useI18n()
  return (
    <section className="status-strip" aria-label={t('searchStatus')}>
      <ul>
        {statuses.map((status) => {
          const source = sources.get(status.source)
          const icon = status.state === 'success'
            ? <CheckCircleFillIcon className="status-success" />
            : status.state === 'error'
              ? <XCircleFillIcon className="status-danger" />
              : status.state === 'searching'
                ? <Spinner size="small" />
                : <ClockIcon />
          return (
            <li key={status.source} className={`status-${status.state}`}>
              {icon}
              <div>
                <strong>{source?.name ?? status.source}</strong>
                <span>{status.state === 'success' ? t('resultCount', {count: status.count}) : statusMessage(status, source, t)}</span>
                {status.rateLimitReset && (
                  <span>{t('rateLimitReset', {date: formatDate(status.rateLimitReset, locale)})}</span>
                )}
              </div>
              {status.state === 'error' && (
                <Button size="small" leadingVisual={SyncIcon} onClick={() => onRetry(status.source)}>{t('retry')}</Button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function ResultFilterBar({filters, onChange, sourceOptions, languages, visibleCount, totalCount}: {
  filters: ResultFilters
  onChange: (filters: ResultFilters) => void
  sourceOptions: Array<{id: string; name: string; count: number}>
  languages: string[]
  visibleCount: number
  totalCount: number
}) {
  const {locale, t} = useI18n()
  const copy = resultFilterCopy[locale]
  const activeCount = Number(filters.sort !== DEFAULT_FILTERS.sort) + Number(filters.ranking !== DEFAULT_FILTERS.ranking) + Number(Boolean(filters.source)) + Number(filters.minPopularity > 0) + Number(filters.languages.length > 0) + Number(filters.includeArchived)
  const selectedSourceName = sourceOptions.find((source) => source.id === filters.source)?.name ?? filters.source
  const sortLabel = filters.sort === 'popularity' && filters.ranking === 'source-relative'
    ? copy.bestMatch
    : filters.sort === 'popularity'
      ? copy.mostPopular
      : filters.sort === 'popularity-asc'
        ? copy.leastPopular
        : filters.sort === 'updated'
          ? copy.recentlyUpdated
          : copy.leastRecentlyUpdated
  const languageLabel = filters.languages.length === 0
    ? t('all')
    : filters.languages.length === 1
      ? filters.languages[0]
      : copy.languagesSelected(filters.languages.length)
  const toggleLanguage = (language: string) => onChange({
    ...filters,
    languages: filters.languages.includes(language)
      ? filters.languages.filter((value) => value !== language)
      : [...filters.languages, language],
  })
  return (
    <div className="result-filter-bar" aria-label={t('filters')}>
      <div className="filter-summary">{t('visibleSummary', {visible: visibleCount, total: totalCount, active: activeCount > 0 ? t('activeFilters', {count: activeCount}) : ''})}</div>
      <div className="filter-controls">
        <ActionMenu>
          <ActionMenu.Button className="sort-menu-button"><span>{copy.sortBy}</span> <strong>{sortLabel}</strong></ActionMenu.Button>
          <ActionMenu.Overlay width="medium"><ActionList selectionVariant="single">
            <ActionList.Item selected={filters.sort === 'popularity' && filters.ranking === 'source-relative'} onSelect={() => onChange({...filters, sort: 'popularity', ranking: 'source-relative'})}>{copy.bestMatch}</ActionList.Item>
            <ActionList.Item selected={filters.sort === 'popularity' && filters.ranking === 'raw'} onSelect={() => onChange({...filters, sort: 'popularity', ranking: 'raw'})}>{copy.mostPopular}</ActionList.Item>
            <ActionList.Item selected={filters.sort === 'popularity-asc'} onSelect={() => onChange({...filters, sort: 'popularity-asc', ranking: 'raw'})}>{copy.leastPopular}</ActionList.Item>
            <ActionList.Item selected={filters.sort === 'updated'} onSelect={() => onChange({...filters, sort: 'updated', ranking: 'raw'})}>{copy.recentlyUpdated}</ActionList.Item>
            <ActionList.Item selected={filters.sort === 'updated-asc'} onSelect={() => onChange({...filters, sort: 'updated-asc', ranking: 'raw'})}>{copy.leastRecentlyUpdated}</ActionList.Item>
          </ActionList></ActionMenu.Overlay>
        </ActionMenu>
        <ActionMenu>
          <ActionMenu.Button>{t('source', {value: selectedSourceName || t('all')})}</ActionMenu.Button>
          <ActionMenu.Overlay width="small"><ActionList selectionVariant="single">
            <ActionList.Item selected={!filters.source} onSelect={() => onChange({...filters, source: ''})}>{t('all')}</ActionList.Item>
            {sourceOptions.map((source) => <ActionList.Item key={source.id} selected={filters.source === source.id} onSelect={() => onChange({...filters, source: source.id})}>{source.name}<ActionList.Description variant="inline">{source.count}</ActionList.Description></ActionList.Item>)}
          </ActionList></ActionMenu.Overlay>
        </ActionMenu>
        <TextInput className="min-popularity" type="number" min={0} value={filters.minPopularity} aria-label={t('minimumPopularity')} placeholder={t('minimumPopularity')} name="min-popularity" inputMode="numeric" autoComplete="off" onChange={(event) => onChange({...filters, minPopularity: Math.max(0, Number(event.target.value) || 0)})} />
        <ActionMenu>
          <ActionMenu.Button>{t('language', {value: languageLabel})}</ActionMenu.Button>
          <ActionMenu.Overlay width="small"><ActionList selectionVariant="multiple">
            <ActionList.Item selected={filters.languages.length === 0} onSelect={(event) => {
              event.preventDefault()
              onChange({...filters, languages: []})
            }}>{t('all')}</ActionList.Item>
            <ActionList.Divider />
            {languages.map((language) => <ActionList.Item key={language} selected={filters.languages.includes(language)} onSelect={(event) => {
              event.preventDefault()
              toggleLanguage(language)
            }}>{language}</ActionList.Item>)}
          </ActionList></ActionMenu.Overlay>
        </ActionMenu>
        <label className="archive-toggle"><Checkbox checked={filters.includeArchived} onChange={(event) => onChange({...filters, includeArchived: event.target.checked})} /> {t('includeArchived')}</label>
        {activeCount > 0 && <Button variant="invisible" onClick={() => onChange(DEFAULT_FILTERS)}>{t('clearFilters')}</Button>}
      </div>
    </div>
  )
}

function ExportBar({
  resultCount,
  sourceCount,
  copied,
  onCopy,
  onDownload,
  onDownloadCsv,
  onDownloadJson,
}: {
  resultCount: number
  sourceCount: number
  copied: boolean
  onCopy: () => void
  onDownload: () => void
  onDownloadCsv: () => void
  onDownloadJson: () => void
}) {
  const {t} = useI18n()
  return (
    <div className="export-bar">
      <div>
        <strong>{resultCount}</strong>
        <span> {t('resultCount', {count: resultCount})} · {t('sourcesCount', {count: sourceCount})}</span>
      </div>
      <div className="export-actions">
        <Button leadingVisual={CopyIcon} disabled={!resultCount} onClick={onCopy}>
          {copied ? t('copied') : t('copyMarkdown')}
        </Button>
        <Button leadingVisual={DownloadIcon} disabled={!resultCount} onClick={onDownload}>{t('exportMarkdown')}</Button>
        <Button disabled={!resultCount} onClick={onDownloadCsv}>{t('exportCsv')}</Button>
        <Button disabled={!resultCount} onClick={onDownloadJson}>{t('exportJson')}</Button>
      </div>
    </div>
  )
}

function escapeCsv(value: string) {
  return `"${value.replaceAll('"', '""')}"`
}

function LoadingRows() {
  const {t} = useI18n()
  return (
    <ol className="result-list loading-list" aria-label={t('loadingSearch')} aria-busy="true">
      {Array.from({ length: 6 }, (_, index) => (
        <li key={index} className="result-row skeleton-row">
          <div className="rank-rail"><span>{String(index + 1).padStart(2, '0')}</span></div>
          <div className="skeleton-content">
            <span className="skeleton-line wide" />
            <span className="skeleton-line" />
            <span className="skeleton-line short" />
          </div>
        </li>
      ))}
    </ol>
  )
}

function ResultList({ results, sourceMap, onCopyError, onVisit }: { results: SearchResult[]; sourceMap: Map<string, Source>; onCopyError: () => void; onVisit: (result: SearchResult) => void }) {
  const {locale, t} = useI18n()
  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      onCopyError()
    }
  }

  return (
    <ol className="result-list">
      {results.map((result, index) => {
        const sourceNames = [...new Set([result.source, ...(result.relatedSources ?? [])])]
          .map((source) => sourceMap.get(source)?.name ?? source)
          .join(' · ')
        return (
        <li className="result-row" key={`${result.source}-${result.id}`}>
          <div className="rank-rail" aria-label={t('rank', {rank: index + 1, score: result.stars, metric: result.metric})}>
            <span className="rank-number">{String(index + 1).padStart(2, '0')}</span>
            <span className="rank-popularity" aria-hidden="true">{compactNumber(result.stars, locale)}</span>
          </div>
          <article className="result-content" translate="no">
            <div className="result-heading">
              <div>
                <a href={result.url} target="_blank" rel="noreferrer" onClick={() => onVisit(result)}>{result.fullName || result.name}</a>
                {result.archived && <Label variant="secondary"><ArchiveIcon /> {t('archived')}</Label>}
              </div>
              <Tooltip text={t('copyResultLink')}>
                <IconButton
                  icon={LinkIcon}
                  aria-label={t('copyResultLinkAria', {name: result.fullName || result.name})}
                  variant="invisible"
                  onClick={() => void copyLink(result.url)}
                />
              </Tooltip>
            </div>
            <p className="result-description">{result.description || t('noDescription')}</p>
            <div className="result-meta">
              <span className="source-badge">{sourceNames}</span>
              <span aria-label={t('popularity', {score: result.stars, metric: result.metric})}>{compactNumber(result.stars, locale)} {result.metric}</span>
              {result.language && <span>{result.language}</span>}
              {result.updatedAt && <span>{t('updatedAt', {date: formatDate(result.updatedAt, locale)})}</span>}
            </div>
            {Boolean(result.topics?.length) && (
              <ul className="topics" aria-label={t('topics')}>
                {result.topics!.slice(0, 3).map((topic) => <li key={topic}>{topic}</li>)}
              </ul>
            )}
          </article>
        </li>
      )})}
    </ol>
  )
}
