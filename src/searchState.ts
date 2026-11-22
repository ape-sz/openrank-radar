import type {BrowseRecord, CustomSource, ResultFilters, SearchResult, SearchSnapshot, Source} from './types'

export const CUSTOM_SOURCE_KEY = 'openrank.custom-sources.v1'
export const RECENT_SEARCH_KEY = 'openrank.recent-searches.v1'
export const SAVED_SEARCH_KEY = 'openrank.saved-searches.v1'
export const BROWSE_HISTORY_KEY = 'openrank.browse-history.v1'
export const DEFAULT_FILTERS: ResultFilters = {
  sort: 'popularity',
  ranking: 'raw',
  source: '',
  minPopularity: 0,
  languages: [],
  includeArchived: false,
}

const unsafePathKeys = new Set(['__proto__', 'prototype', 'constructor'])

export function parsePath(path: string): string[] {
  if (!path.trim()) return []
  const normalized = path.replace(/\[(\d+)\]/g, '.$1')
  if (!/^[A-Za-z0-9_$]+(?:\.[A-Za-z0-9_$]+)*$/.test(normalized)) {
    throw new Error('字段路径只支持点号和数组索引')
  }
  const parts = normalized.split('.')
  if (parts.some((part) => unsafePathKeys.has(part))) throw new Error('字段路径包含不安全键')
  return parts
}

export function readPath(value: unknown, path: string): unknown {
  return parsePath(path).reduce<unknown>((current, part) => {
    if (current === null || typeof current !== 'object') return undefined
    return Object.prototype.hasOwnProperty.call(current, part)
      ? (current as Record<string, unknown>)[part]
      : undefined
  }, value)
}

export function validateCustomSource(source: CustomSource): string[] {
  const errors: string[] = []
  if (!source.id.startsWith('custom:') || source.id.length > 100) errors.push('来源 ID 无效')
  if (!source.name.trim()) errors.push('请输入显示名称')
  if (!source.metric.trim()) errors.push('请输入热度指标')
  if (!source.endpointTemplate.includes('{query}')) errors.push('URL 模板必须包含 {query}')
  try {
    const url = new URL(source.endpointTemplate.replace('{query}', 'open%20source').replace('{limit}', '3'))
    if (url.protocol !== 'https:') errors.push('仅允许 HTTPS API')
    if (url.username || url.password) errors.push('URL 不得包含用户名或密码')
  } catch {
    errors.push('URL 模板格式无效')
  }
  if (source.name.length > 60 || source.tier.length > 40 || source.metric.length > 30 || source.description.length > 200 || source.endpointTemplate.length > 2000) {
    errors.push('来源字段长度超过限制')
  }
  for (const path of Object.values(source.paths).filter((path): path is string => Boolean(path))) {
    if (path.length > 200) { errors.push('字段路径过长'); continue }
    try { parsePath(path) } catch (error) { errors.push((error as Error).message) }
  }
  return [...new Set(errors)]
}

export function customSourceHomepage(endpointTemplate: string): string | undefined {
  try {
    const url = new URL(endpointTemplate.replaceAll('{query}', 'open%20source').replaceAll('{limit}', '3'))
    return url.protocol === 'https:' ? url.origin : undefined
  } catch {
    return undefined
  }
}

export function loadStoredArray<T>(key: string): T[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

export function saveCustomSources(sources: CustomSource[]) {
  try {
    localStorage.setItem(CUSTOM_SOURCE_KEY, JSON.stringify(sources.slice(0, 10)))
  } catch {
    // Local persistence is optional; the active session keeps the updated source list.
  }
}

export function selectVisibleSources(selected: string[], visibleIds: string[]) {
  return [...new Set([...selected, ...visibleIds])]
}

export function clearSelectedSources() {
  return [] as string[]
}

export function addRecentSearch(snapshot: SearchSnapshot) {
  const current = loadStoredArray<SearchSnapshot>(RECENT_SEARCH_KEY)
  const key = `${snapshot.query.trim().toLowerCase()}\u0000${[...snapshot.sources].sort().join(',')}`
  const next = [snapshot, ...current.filter((item) =>
    `${item.query.trim().toLowerCase()}\u0000${[...item.sources].sort().join(',')}` !== key,
  )].slice(0, 8)
  try {
    localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next))
  } catch {
    // Search results remain valid when browser storage is unavailable or full.
  }
  return next
}

export function addBrowseRecord(record: BrowseRecord) {
  const current = loadStoredArray<BrowseRecord>(BROWSE_HISTORY_KEY)
  const recordUrl = canonicalUrl(record.url)
  const next = [
    record,
    ...current.filter((item) => canonicalUrl(item.url) !== recordUrl),
  ].slice(0, 20)
  try {
    localStorage.setItem(BROWSE_HISTORY_KEY, JSON.stringify(next))
  } catch {
    // Browsing continues normally when browser storage is unavailable or full.
  }
  return next
}

export function filterResults(results: SearchResult[], filters: ResultFilters): SearchResult[] {
  const filtered = deduplicateResults(results)
    .filter((result) => !filters.source || [result.source, ...(result.relatedSources ?? [])].includes(filters.source))
    .filter((result) => result.stars >= filters.minPopularity)
    .filter((result) => filters.languages.length === 0 || Boolean(result.language && filters.languages.includes(result.language)))
    .filter((result) => filters.includeArchived || !result.archived)
  if (filters.sort === 'updated' || filters.sort === 'updated-asc') {
    return filtered.sort((a, b) =>
      (filters.sort === 'updated'
        ? (Date.parse(b.updatedAt ?? '') || 0) - (Date.parse(a.updatedAt ?? '') || 0)
        : (Date.parse(a.updatedAt ?? '') || 0) - (Date.parse(b.updatedAt ?? '') || 0))
      || b.stars - a.stars)
  }
  if (filters.sort === 'popularity-asc') {
    return filtered.sort((a, b) => a.stars - b.stars || a.source.localeCompare(b.source) || a.name.localeCompare(b.name))
  }
  return filters.ranking === 'source-relative'
    ? sortBySourceRelativePopularity(filtered)
    : filtered.sort((a, b) => b.stars - a.stars || a.source.localeCompare(b.source) || a.name.localeCompare(b.name))
}

function canonicalUrl(value: string) {
  try {
    const url = new URL(value)
    url.hash = ''
    for (const key of [...url.searchParams.keys()]) if (key.startsWith('utm_')) url.searchParams.delete(key)
    return `${url.origin.toLowerCase()}${url.pathname.replace(/\/$/, '')}${url.search}`
  } catch {
    return value.trim().toLowerCase()
  }
}

export function deduplicateResults(results: SearchResult[]): SearchResult[] {
  const groups = new Map<string, SearchResult>()
  for (const result of results) {
    const key = canonicalUrl(result.url)
    const current = groups.get(key)
    if (!current) {
      groups.set(key, {...result, relatedSources: [...new Set([result.source, ...(result.relatedSources ?? [])])]})
      continue
    }
    const winner = result.stars > current.stars ? result : current
    const relatedSources = [...new Set([current.source, ...(current.relatedSources ?? []), result.source, ...(result.relatedSources ?? [])])]
    groups.set(key, {...winner, relatedSources})
  }
  return [...groups.values()]
}

function sortBySourceRelativePopularity(results: SearchResult[]): SearchResult[] {
  const ranks = new Map<string, number>()
  const groups = new Map<string, SearchResult[]>()
  for (const result of results) {
    const items = groups.get(result.source) ?? []
    items.push(result)
    groups.set(result.source, items)
  }
  for (const items of groups.values()) {
    items.sort((a, b) => b.stars - a.stars || a.name.localeCompare(b.name)).forEach((result, index) => ranks.set(result.id, index + 1))
  }
  return [...results].sort((a, b) => (ranks.get(a.id) ?? 0) - (ranks.get(b.id) ?? 0) || b.stars - a.stars || a.source.localeCompare(b.source))
}

export function buildResultSourceOptions(results: SearchResult[], sources: Source[]) {
  const counts = new Map<string, number>()
  for (const result of deduplicateResults(results)) {
    for (const source of new Set([result.source, ...(result.relatedSources ?? [])])) {
      counts.set(source, (counts.get(source) ?? 0) + 1)
    }
  }
  return sources.flatMap((source) => {
    const count = counts.get(source.id) ?? 0
    return count > 0 ? [{id: source.id, name: source.name, count}] : []
  })
}

export function readFilters(params: URLSearchParams): ResultFilters {
  const min = Number(params.get('min'))
  const rawSort = params.get('sort')
  const sort = rawSort === 'updated' || rawSort === 'updated-asc' || rawSort === 'popularity-asc'
    ? rawSort
    : 'popularity'
  return {
    sort,
    ranking: params.get('ranking') === 'source-relative' ? 'source-relative' : 'raw',
    source: params.get('source') ?? '',
    minPopularity: Number.isFinite(min) && min >= 0 ? min : 0,
    languages: [...new Set(params.getAll('lang').flatMap((value) => value.split(',')).filter(Boolean))],
    includeArchived: params.get('archived') === '1',
  }
}

export function writeFilters(params: URLSearchParams, filters: ResultFilters) {
  if (filters.sort !== 'popularity') params.set('sort', filters.sort); else params.delete('sort')
  if (filters.ranking !== 'raw') params.set('ranking', filters.ranking); else params.delete('ranking')
  if (filters.source) params.set('source', filters.source); else params.delete('source')
  if (filters.minPopularity > 0) params.set('min', String(filters.minPopularity)); else params.delete('min')
  params.delete('lang')
  for (const language of filters.languages) params.append('lang', language)
  if (filters.includeArchived) params.set('archived', '1'); else params.delete('archived')
}

export function normalizeResultFilters(filters: ResultFilters | (Omit<ResultFilters, 'languages'> & {language?: string; languages?: string[]})): ResultFilters {
  const legacyLanguage = 'language' in filters && typeof filters.language === 'string' ? filters.language : ''
  return {
    ...DEFAULT_FILTERS,
    ...filters,
    languages: Array.isArray(filters.languages) ? [...new Set(filters.languages.filter(Boolean))] : legacyLanguage ? [legacyLanguage] : [],
  }
}
