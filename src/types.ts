export type Source = {
  id: string
  name: string
  tier: string
  metric: string
  description: string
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
}

export type SourceStatus = {
  source: string
  status: 'success' | 'error'
  count: number
  error?: string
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
