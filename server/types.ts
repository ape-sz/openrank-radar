export const sourceIds = [
  'github',
  'gitlab',
  'codeberg',
  'gitee',
  'huggingface',
  'reddit',
  'hackernews',
  'stackoverflow',
  'devto',
] as const

export type SourceId = (typeof sourceIds)[number]
export type PopularityMetric = string

export interface SourceDefinition {
  id: SourceId
  name: string
  tier: '代码托管' | 'AI 开源' | '开发者社区'
  metric: PopularityMetric
  description: string
  homepageUrl?: string
  tokenLabel?: string
  tokenEnv?: string
}

export interface SearchResult {
  id: string
  name: string
  fullName: string
  url: string
  description: string | null
  stars: number
  metric: PopularityMetric
  source: string
  language: string | null
  topics: string[]
  updatedAt: string | null
  archived: boolean
}

export interface SearchOptions {
  query: string
  limit: number
  token?: string
  signal?: AbortSignal
  fetcher?: typeof fetch
}

export interface SourceStatus {
  source: string
  status: 'success' | 'error'
  count: number
  error?: string
  errorCode?: 'access_denied' | 'rate_limited' | 'request_failed' | 'timed_out' | 'stopped' | 'unavailable' | 'custom_source_failed'
  rateLimitReset?: string
}

export interface SearchPayload {
  query: string
  sources: string[]
  limit: number
  tokens?: Partial<Record<SourceId, string>>
  customSources?: import('../src/types.js').CustomSource[]
}
