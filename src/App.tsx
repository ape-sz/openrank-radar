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
  RepoIcon,
  SearchIcon,
  StopIcon,
  SyncIcon,
  XCircleFillIcon,
} from '@primer/octicons-react'
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getSources, searchRepositories } from './api'
import { buildMarkdown } from './markdown'
import type { DisplayStatus, SearchResponse, SearchResult, Source, SourceStatus } from './types'

const DEFAULT_LIMIT = 20
const LIMITS = [10, 20, 30, 50]

function readUrlState() {
  const params = new URLSearchParams(window.location.search)
  const rawLimit = Number(params.get('limit'))
  return {
    query: params.get('q') ?? '',
    sourceIds: (params.get('sources') ?? '').split(',').filter(Boolean),
    limit: LIMITS.includes(rawLimit) ? rawLimit : DEFAULT_LIMIT,
  }
}

function sortResults(results: SearchResult[]) {
  return [...results].sort(
    (a, b) => b.stars - a.stars || a.source.localeCompare(b.source) || a.name.localeCompare(b.name),
  )
}

function compactNumber(value: number) {
  return new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleDateString('zh-CN')
}

function statusMessage(status: DisplayStatus, source?: Source) {
  const name = source?.name ?? status.source
  if (status.state === 'waiting') return `${name} 等待中`
  if (status.state === 'searching') return `${name} 搜索中`
  if (status.state === 'success') return `${name} 完成，返回 ${status.count} 条结果`
  return `${name} 失败${status.error ? `：${status.error}` : ''}`
}

export default function App() {
  const initial = useMemo(readUrlState, [])
  const [sources, setSources] = useState<Source[]>([])
  const [query, setQuery] = useState(initial.query)
  const [selected, setSelected] = useState<string[]>(initial.sourceIds)
  const [limit, setLimit] = useState(initial.limit)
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
  const abortRef = useRef<AbortController | null>(null)
  const queryRef = useRef<HTMLInputElement>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const hasInitialized = useRef(false)

  const sourceMap = useMemo(() => new Map(sources.map((source) => [source.id, source])), [sources])
  const results = useMemo(() => sortResults(response?.results ?? []), [response])
  const failedStatuses = statuses.filter((status) => status.state === 'error')

  const runSearch = useCallback(
    async (
      sourceIds: string[],
      options?: { replaceFailedOnly?: boolean; updateUrl?: boolean; query?: string; limit?: number },
    ) => {
      const trimmed = (options?.query ?? query).trim()
      const activeLimit = options?.limit ?? limit
      const nextValidation: { query?: string; sources?: string } = {}
      if (trimmed.length < 2) nextValidation.query = '请输入至少 2 个字符。'
      if (sourceIds.length === 0) nextValidation.sources = '请至少选择一个索引源。'
      setValidation(nextValidation)
      if (Object.keys(nextValidation).length) return
      if (offline) {
        setGlobalError('浏览器当前离线。已有结果仍可查看，请恢复网络后重试。')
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
        params.set('sources', selected.join(','))
        params.set('limit', String(limit))
        window.history.pushState({}, '', `?${params.toString()}`)
      }

      try {
        const activeTokens = Object.fromEntries(
          sourceIds.filter((id) => tokens[id]?.trim()).map((id) => [id, tokens[id].trim()]),
        )
        const data = await searchRepositories(
          { query: trimmed, sources: sourceIds, limit: activeLimit, ...(Object.keys(activeTokens).length && { tokens: activeTokens }) },
          controller.signal,
        )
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
          setGlobalError('所有已选社区均搜索失败。请检查网络、令牌或稍后重试。')
          window.requestAnimationFrame(() => errorRef.current?.focus())
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
        const message = error instanceof Error ? error.message : '搜索失败，请稍后重试。'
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
    [limit, offline, query, selected, tokens],
  )

  useEffect(() => {
    const controller = new AbortController()
    getSources(controller.signal)
      .then((data) => {
        setSources(data)
        const allowed = new Set(data.map((source) => source.id))
        const validRequested = initial.sourceIds.filter((id) => allowed.has(id))
        setSelected(validRequested.length ? validRequested : data.map((source) => source.id))
      })
      .catch((error) => setGlobalError(error instanceof Error ? error.message : '无法读取索引源。'))
      .finally(() => setLoadingSources(false))
    return () => controller.abort()
  }, [initial.sourceIds])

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
      setSelected(state.sourceIds.length ? state.sourceIds : sources.map((source) => source.id))
      setValidation({})
      if (state.query.trim().length >= 2) {
        window.setTimeout(() => void runSearch(
          state.sourceIds.length ? state.sourceIds : sources.map((s) => s.id),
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
  }, [runSearch, sources])

  function submit(event: FormEvent) {
    event.preventDefault()
    void runSearch(selected)
  }

  function toggleSource(id: string) {
    setSelected((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
      setValidation((errors) => ({ ...errors, sources: next.length ? undefined : '请至少选择一个索引源。' }))
      return next
    })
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
      sources,
      statuses: (response?.statuses ?? statuses) as SourceStatus[],
      results,
    })
  }

  async function copyMarkdown() {
    await navigator.clipboard.writeText(markdown())
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  function downloadMarkdown() {
    const blob = new Blob(['\uFEFF', markdown()], { type: 'text/markdown;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `openrank-${(response?.query ?? query).trim().replace(/[^\p{L}\p{N}-]+/gu, '-') || 'results'}.md`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return (
    <div className="app-shell">
      <header className="masthead">
        <div className="masthead-inner">
          <a className="brand" href="/" aria-label="OpenRank Radar 首页">
            <RepoIcon size={20} />
            <span>OpenRank Radar</span>
          </a>
          <p>跨社区开源线索索引</p>
        </div>
      </header>

      <main className="workspace">
        <aside className="source-rail" aria-label="索引源选择">
          <SourceSelector
            sources={sources}
            selected={selected}
            loading={loadingSources}
            error={validation.sources}
            onToggle={toggleSource}
          />
        </aside>

        <section className="main-column">
          <div className="search-desk">
            <div className="search-intro">
              <h1 id="search-heading">找到值得关注的开源线索</h1>
              <p>一次检索代码托管、AI 开源与开发者社区。Stars、Likes、Upvotes、Points、Votes 均为各站原生热度指标，并按数值统一排序。</p>
            </div>

            {offline && (
              <Flash variant="warning" className="notice">
                <AlertIcon /> 浏览器当前离线。已有结果仍可查看，恢复网络后可重试。
              </Flash>
            )}

            <form onSubmit={submit} noValidate>
              <FormControl required>
                <FormControl.Label>搜索关键词</FormControl.Label>
                <TextInput
                  ref={queryRef}
                  className="query-input"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    if (event.target.value.trim().length >= 2) setValidation((value) => ({ ...value, query: undefined }))
                  }}
                  leadingVisual={SearchIcon}
                  placeholder="例如：vector database、agent、OCR"
                  aria-invalid={Boolean(validation.query)}
                  aria-describedby={validation.query ? 'query-error' : 'query-note'}
                />
                <FormControl.Caption id="query-note">至少输入 2 个字符</FormControl.Caption>
                {validation.query && <FormControl.Validation id="query-error" variant="error">{validation.query}</FormControl.Validation>}
              </FormControl>

              <div className="mobile-sources">
                <SourceSelector
                  sources={sources}
                  selected={selected}
                  loading={loadingSources}
                  error={validation.sources}
                  onToggle={toggleSource}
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
                  清除
                </Button>
                <Button
                  type="button"
                  variant="invisible"
                  onClick={() => setAdvanced((value) => !value)}
                  aria-expanded={advanced}
                  aria-controls="advanced-options"
                >
                  高级设置
                </Button>
                {loading ? (
                  <Button type="button" variant="danger" leadingVisual={StopIcon} onClick={stopSearch}>
                    停止
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    variant="primary"
                    leadingVisual={SearchIcon}
                    disabled={query.trim().length < 2 || selected.length === 0 || offline}
                  >
                    搜索
                  </Button>
                )}
              </div>

              {advanced && (
                <div id="advanced-options" className="advanced-options">
                  <FormControl>
                    <FormControl.Label>每个社区返回数量</FormControl.Label>
                    <ActionMenu>
                      <ActionMenu.Button>{limit} 条结果</ActionMenu.Button>
                      <ActionMenu.Overlay width="small">
                        <ActionList selectionVariant="single">
                          {LIMITS.map((value) => (
                            <ActionList.Item key={value} selected={value === limit} onSelect={() => setLimit(value)}>
                              {value} 条结果
                            </ActionList.Item>
                          ))}
                        </ActionList>
                      </ActionMenu.Overlay>
                    </ActionMenu>
                  </FormControl>
                  {sources.filter((source) => source.tokenLabel).map((source) => (
                    <FormControl key={source.id}>
                      <FormControl.Label>{source.tokenLabel}</FormControl.Label>
                      <TextInput
                        type="password"
                        value={tokens[source.id] ?? ''}
                        onChange={(event) => setTokens((current) => ({ ...current, [source.id]: event.target.value }))}
                        autoComplete="off"
                        placeholder="可选，仅保存在当前页面内存中"
                      />
                    </FormControl>
                  ))}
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
                <strong>本次搜索未完成</strong>
                <p>{globalError}</p>
              </div>
              {!offline && (
                <Button size="small" onClick={() => void runSearch(selected)}>
                  重试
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
            />
            <h2 id="results-heading" className="sr-only">搜索结果</h2>
            {loading ? (
              <LoadingRows />
            ) : response && results.length === 0 ? (
              <div className="empty-state">
                <RepoIcon size={24} />
                <h3>本次没有找到匹配结果</h3>
                <p>关键词“{response.query}”在所选社区暂无结果。请更换关键词或索引源。</p>
              </div>
            ) : results.length > 0 ? (
              <ResultList results={results} sourceMap={sourceMap} />
            ) : (
              <div className="initial-state">
                <h3>已索引多类开源社区</h3>
                <p>覆盖主流代码托管平台、重要 AI 模型社区与开发者社区。结果保留各站原生热度指标并统一降序排列，便于快速建立研究清单。</p>
              </div>
            )}
          </section>

          <div className="sr-only" aria-live="polite">
            {statuses.filter((status) => status.state === 'success').map((status) => statusMessage(status, sourceMap.get(status.source))).join('；')}
            {failedStatuses.length ? `；${failedStatuses.length} 个社区搜索失败` : ''}
          </div>
          <div className="sr-only" aria-live="polite">{copied ? 'Markdown 已复制' : ''}</div>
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
}: {
  sources: Source[]
  selected: string[]
  loading: boolean
  error?: string
  onToggle: (id: string) => void
}) {
  return (
    <fieldset className="source-selector" aria-describedby={error ? 'source-error' : undefined}>
      <legend>目标索引</legend>
      <p className="source-count">已选择 {selected.length}/{sources.length}</p>
      {loading ? (
        <div className="source-loading"><Spinner size="small" /> 正在读取社区…</div>
      ) : (
        <div className="source-list">
          {sources.map((source) => {
            const noteId = `source-${source.id}-note`
            return (
              <div className={`source-item ${selected.includes(source.id) ? 'selected' : ''}`} key={source.id}>
                <Checkbox
                  id={`source-${source.id}`}
                  checked={selected.includes(source.id)}
                  onChange={() => onToggle(source.id)}
                  aria-describedby={noteId}
                />
                <label htmlFor={`source-${source.id}`}>
                  <span className="source-title">
                    <span>{source.name}</span>
                    <Tooltip text={source.description} direction="e">
                      <span className="metric-help" tabIndex={0} aria-label={`${source.name}：${source.description}`}>?</span>
                    </Tooltip>
                  </span>
                  <span id={noteId} className="source-note">
                    <Label variant="secondary" size="small">{source.tier}</Label>
                    <span>{source.metric}</span>
                  </span>
                </label>
              </div>
            )
          })}
        </div>
      )}
      {error && <p className="field-error" id="source-error">{error}</p>}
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
  return (
    <section className="status-strip" aria-label="社区搜索状态">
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
                <span>{status.state === 'success' ? `${status.count} 条结果` : statusMessage(status, source)}</span>
                {status.rateLimitReset && (
                  <span>限额重置：{formatDate(status.rateLimitReset)}。可添加令牌后重试。</span>
                )}
              </div>
              {status.state === 'error' && (
                <Button size="small" leadingVisual={SyncIcon} onClick={() => onRetry(status.source)}>重试</Button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function ExportBar({
  resultCount,
  sourceCount,
  copied,
  onCopy,
  onDownload,
}: {
  resultCount: number
  sourceCount: number
  copied: boolean
  onCopy: () => void
  onDownload: () => void
}) {
  return (
    <div className="export-bar">
      <div>
        <strong>{resultCount}</strong>
        <span> 条结果 · {sourceCount} 个索引源</span>
      </div>
      <div className="export-actions">
        <Button leadingVisual={CopyIcon} disabled={!resultCount} onClick={onCopy}>
          {copied ? '已复制' : '复制 Markdown'}
        </Button>
        <Button leadingVisual={DownloadIcon} disabled={!resultCount} onClick={onDownload}>导出 .md</Button>
      </div>
    </div>
  )
}

function LoadingRows() {
  return (
    <ol className="result-list loading-list" aria-label="正在搜索" aria-busy="true">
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

function ResultList({ results, sourceMap }: { results: SearchResult[]; sourceMap: Map<string, Source> }) {
  async function copyLink(url: string) {
    await navigator.clipboard.writeText(url)
  }

  return (
    <ol className="result-list">
      {results.map((result, index) => (
        <li className="result-row" key={`${result.source}-${result.id}`}>
          <div className="rank-rail" aria-label={`第 ${index + 1} 名，热度 ${result.stars} ${result.metric}`}>
            <span className="rank-number">{String(index + 1).padStart(2, '0')}</span>
            <span className="rank-popularity" aria-hidden="true">{compactNumber(result.stars)}</span>
          </div>
          <article className="result-content">
            <div className="result-heading">
              <div>
                <a href={result.url} target="_blank" rel="noreferrer">{result.fullName || result.name}</a>
                {result.archived && <Label variant="secondary"><ArchiveIcon /> 已归档</Label>}
              </div>
              <Tooltip text="复制结果链接">
                <IconButton
                  icon={LinkIcon}
                  aria-label={`复制 ${result.fullName || result.name} 的链接`}
                  variant="invisible"
                  onClick={() => void copyLink(result.url)}
                />
              </Tooltip>
            </div>
            <p className="result-description">{result.description || '暂无内容概述'}</p>
            <div className="result-meta">
              <span className="source-badge">{sourceMap.get(result.source)?.name ?? result.source}</span>
              <span aria-label={`热度 ${result.stars} ${result.metric}`}>{compactNumber(result.stars)} {result.metric}</span>
              {result.language && <span>{result.language}</span>}
              {result.updatedAt && <span>更新于 {formatDate(result.updatedAt)}</span>}
            </div>
            {Boolean(result.topics?.length) && (
              <ul className="topics" aria-label="主题">
                {result.topics!.slice(0, 3).map((topic) => <li key={topic}>{topic}</li>)}
              </ul>
            )}
          </article>
        </li>
      ))}
    </ol>
  )
}
