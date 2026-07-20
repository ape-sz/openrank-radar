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
export type PopularityMetric = 'Stars' | 'Likes' | 'Upvotes' | 'Points' | 'Votes' | 'Reactions'

export interface SourceDefinition {
  id: SourceId
  name: string
  tier: '代码托管' | 'AI 开源' | '开发者社区'
  metric: PopularityMetric
  description: string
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
  source: SourceId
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
  source: SourceId
  status: 'success' | 'error'
  count: number
  error?: string
  rateLimitReset?: string
}

export interface SearchPayload {
  query: string
  sources: SourceId[]
  limit: number
  tokens?: Partial<Record<SourceId, string>>
}
