export type Source = {
  id: string
  name: string
  tier: string
  metric: string
  description: string
  homepageUrl?: string
  tokenLabel?: string
}

export type SearchResult = {
  id: string
  name: string
  fullName: string
  url: string
  description?: string | null
  stars: number
  metric: string
  source: string
  language?: string | null
  topics?: string[]
  updatedAt: string | null
  archived: boolean
  relatedSources?: string[]
}

export type SourceStatus = {
  source: string
  status: 'success' | 'error'
  count: number
  error?: string
  errorCode?: 'access_denied' | 'rate_limited' | 'request_failed' | 'timed_out' | 'stopped' | 'unavailable' | 'custom_source_failed'
  rateLimitReset?: string
}

export type SearchResponse = {
  query: string
  results: SearchResult[]
  statuses: SourceStatus[]
  searchedAt: string
}

export type ProgressState = 'waiting' | 'searching' | 'success' | 'error'

export type DisplayStatus = SourceStatus & {
  state: ProgressState
}

export type CustomSource = {
  id: `custom:${string}`
  name: string
  tier: string
  metric: string
  description: string
  endpointTemplate: string
  paths: {
    items: string
    name: string
    url: string
    score: string
    description?: string
    language?: string
    updatedAt?: string
    topics?: string
  }
}

export type ResultFilters = {
  sort: 'popularity' | 'popularity-asc' | 'updated' | 'updated-asc'
  ranking: 'raw' | 'source-relative'
  source: string
  minPopularity: number
  languages: string[]
  includeArchived: boolean
}

export type SearchSnapshot = {
  id: string
  name?: string
  query: string
  sources: string[]
  limit: number
  filters: ResultFilters
  createdAt: string
}

export type BrowseRecord = {
  id: string
  title: string
  url: string
  sourceName: string
  visitedAt: string
}
