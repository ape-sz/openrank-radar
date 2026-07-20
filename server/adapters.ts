import type {SearchOptions, SearchResult, SourceId} from './types.js'

type JsonRecord = Record<string, unknown>

export class SourceRequestError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly rateLimitReset?: string,
  ) {
    super(message)
  }
}

async function requestJson(
  url: URL,
  options: SearchOptions,
  headers: HeadersInit = {},
): Promise<{data: unknown; headers: Headers}> {
  const fetcher = options.fetcher ?? fetch
  const response = await fetcher(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'OpenRank-Radar/0.1',
      ...headers,
    },
    signal: options.signal,
  })

  if (!response.ok) {
    const reset = response.headers.get('x-ratelimit-reset') ?? response.headers.get('ratelimit-reset') ?? undefined
    let detail = ''
    try {
      const body = (await response.json()) as JsonRecord
      detail = String(body.message ?? body.error ?? '')
    } catch {
      // The status text remains the useful fallback for non-JSON responses.
    }
    throw new SourceRequestError(detail || `上游返回 ${response.status}`, response.status, reset)
  }

  return {data: await response.json(), headers: response.headers}
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function number(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

function list(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, 8) : []
}

function decodeHtml(value: string): string {
  const named: Record<string, string> = {
    amp: '&',
    apos: "'",
    gt: '>',
    lt: '<',
    quot: '"',
    '#39': "'",
  }
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith('#x')) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16))
    if (entity.startsWith('#')) return String.fromCodePoint(Number.parseInt(entity.slice(1), 10))
    return named[entity.toLowerCase()] ?? match
  })
}

function plainText(value: unknown, maxLength = 420): string | null {
  const raw = text(value)
  if (!raw) return null
  const clean = decodeHtml(raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim())
  return clean.length > maxLength ? `${clean.slice(0, maxLength - 1)}…` : clean
}

export async function searchGitHub(options: SearchOptions): Promise<SearchResult[]> {
  const url = new URL('https://api.github.com/search/repositories')
  url.search = new URLSearchParams({
    q: options.query,
    sort: 'stars',
    order: 'desc',
    per_page: String(options.limit),
  }).toString()
  const headers: Record<string, string> = {'X-GitHub-Api-Version': '2022-11-28'}
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  const {data} = await requestJson(url, options, headers)
  const items = (data as JsonRecord).items
  if (!Array.isArray(items)) return []

  return items.map((item) => {
    const repo = item as JsonRecord
    return {
      id: `github:${String(repo.id)}`,
      name: String(repo.name ?? ''),
      fullName: String(repo.full_name ?? repo.name ?? ''),
      url: String(repo.html_url ?? ''),
      description: text(repo.description),
      stars: number(repo.stargazers_count),
      metric: 'Stars',
      source: 'github',
      language: text(repo.language),
      topics: list(repo.topics),
      updatedAt: text(repo.updated_at),
      archived: Boolean(repo.archived),
    }
  })
}

export async function searchGitLab(options: SearchOptions): Promise<SearchResult[]> {
  const url = new URL('https://gitlab.com/api/v4/projects')
  url.search = new URLSearchParams({
    search: options.query,
    simple: 'true',
    order_by: 'star_count',
    sort: 'desc',
    visibility: 'public',
    per_page: String(options.limit),
  }).toString()
  const headers: Record<string, string> = {}
  if (options.token) headers['PRIVATE-TOKEN'] = options.token
  const {data} = await requestJson(url, options, headers)
  if (!Array.isArray(data)) return []

  return data.map((item) => {
    const repo = item as JsonRecord
    return {
      id: `gitlab:${String(repo.id)}`,
      name: String(repo.name ?? ''),
      fullName: String(repo.path_with_namespace ?? repo.name_with_namespace ?? repo.name ?? ''),
      url: String(repo.web_url ?? ''),
      description: text(repo.description),
      stars: number(repo.star_count),
      metric: 'Stars',
      source: 'gitlab',
      language: null,
      topics: list(repo.topics ?? repo.tag_list),
      updatedAt: text(repo.last_activity_at ?? repo.updated_at),
      archived: Boolean(repo.archived),
    }
  })
}

export async function searchCodeberg(options: SearchOptions): Promise<SearchResult[]> {
  const url = new URL('https://codeberg.org/api/v1/repos/search')
  url.search = new URLSearchParams({
    q: options.query,
    includeDesc: 'true',
    sort: 'stars',
    order: 'desc',
    limit: String(options.limit),
  }).toString()
  const headers: Record<string, string> = {}
  if (options.token) headers.Authorization = `token ${options.token}`
  const {data} = await requestJson(url, options, headers)
  const items = (data as JsonRecord).data
  if (!Array.isArray(items)) return []

  return items.map((item) => {
    const repo = item as JsonRecord
    const owner = repo.owner as JsonRecord | undefined
    const fullName = text(repo.full_name) ?? `${String(owner?.login ?? '')}/${String(repo.name ?? '')}`
    return {
      id: `codeberg:${String(repo.id)}`,
      name: String(repo.name ?? ''),
      fullName,
      url: String(repo.html_url ?? `https://codeberg.org/${fullName}`),
      description: text(repo.description),
      stars: number(repo.stars_count),
      metric: 'Stars',
      source: 'codeberg',
      language: text(repo.language),
      topics: list(repo.topics),
      updatedAt: text(repo.updated_at),
      archived: Boolean(repo.archived),
    }
  })
}

export async function searchGitee(options: SearchOptions): Promise<SearchResult[]> {
  const url = new URL('https://gitee.com/api/v5/search/repositories')
  const params = new URLSearchParams({
    q: options.query,
    sort: 'stars_count',
    order: 'desc',
    per_page: String(options.limit),
  })
  if (options.token) params.set('access_token', options.token)
  url.search = params.toString()
  const {data} = await requestJson(url, options)
  if (!Array.isArray(data)) return []

  return data.map((item) => {
    const repo = item as JsonRecord
    return {
      id: `gitee:${String(repo.id)}`,
      name: String(repo.name ?? ''),
      fullName: String(repo.full_name ?? repo.path ?? repo.name ?? ''),
      url: String(repo.html_url ?? ''),
      description: text(repo.description),
      stars: number(repo.stargazers_count ?? repo.stars_count),
      metric: 'Stars',
      source: 'gitee',
      language: text(repo.language),
      topics: list(repo.topics),
      updatedAt: text(repo.updated_at),
      archived: Boolean(repo.archived),
    }
  })
}

function mapHuggingFace(item: JsonRecord, kind: 'model' | 'dataset' | 'space'): SearchResult {
  const fullName = String(item.id ?? item.modelId ?? '')
  const name = fullName.split('/').pop() || fullName
  const kindLabel = kind === 'model' ? '模型' : kind === 'dataset' ? '数据集' : 'Space'
  return {
    id: `huggingface:${kind}:${fullName}`,
    name,
    fullName,
    url: `https://huggingface.co/${kind === 'model' ? '' : `${kind}s/`}${fullName}`,
    description: text(item.description) ?? text((item.cardData as JsonRecord | undefined)?.pretty_name),
    stars: number(item.likes),
    metric: 'Likes',
    source: 'huggingface',
    language: text(item.pipeline_tag),
    topics: [kindLabel, ...list(item.tags)].slice(0, 8),
    updatedAt: text(item.lastModified),
    archived: false,
  }
}

export async function searchHuggingFace(options: SearchOptions): Promise<SearchResult[]> {
  const headers: Record<string, string> = {}
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  const kinds = ['model', 'dataset', 'space'] as const
  const perKind = Math.max(5, Math.ceil(options.limit / kinds.length))
  const responses = await Promise.allSettled(
    kinds.map(async (kind) => {
      const url = new URL(`https://huggingface.co/api/${kind}s`)
      url.search = new URLSearchParams({
        search: options.query,
        sort: 'likes',
        direction: '-1',
        limit: String(perKind),
        full: 'true',
      }).toString()
      const {data} = await requestJson(url, options, headers)
      return Array.isArray(data) ? data.map((item) => mapHuggingFace(item as JsonRecord, kind)) : []
    }),
  )
  const successful = responses.flatMap((response) => response.status === 'fulfilled' ? response.value : [])
  if (successful.length === 0 && responses.every((response) => response.status === 'rejected')) {
    throw responses[0].reason
  }
  return successful.sort(compareResults).slice(0, options.limit)
}

export async function searchReddit(options: SearchOptions): Promise<SearchResult[]> {
  const authenticated = Boolean(options.token)
  const url = new URL(authenticated ? 'https://oauth.reddit.com/search' : 'https://www.reddit.com/search.json')
  url.search = new URLSearchParams({
    q: options.query,
    sort: 'top',
    t: 'all',
    limit: String(options.limit),
    restrict_sr: 'false',
    raw_json: '1',
  }).toString()
  const headers: Record<string, string> = {}
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  const {data} = await requestJson(url, options, headers)
  const root = data as JsonRecord
  const children = (root.data as JsonRecord | undefined)?.children
  if (!Array.isArray(children)) return []

  return children.map<SearchResult>((child) => {
    const post = ((child as JsonRecord).data ?? {}) as JsonRecord
    const title = decodeHtml(String(post.title ?? ''))
    const subreddit = String(post.subreddit_name_prefixed ?? `r/${String(post.subreddit ?? '')}`)
    const externalUrl = text(post.url_overridden_by_dest)
    const body = plainText(post.selftext)
    return {
      id: `reddit:${String(post.id ?? post.name ?? title)}`,
      name: title,
      fullName: title,
      url: `https://www.reddit.com${String(post.permalink ?? '')}`,
      description: body ?? (externalUrl ? `${subreddit} 分享链接：${externalUrl}` : subreddit),
      stars: number(post.score ?? post.ups),
      metric: 'Upvotes',
      source: 'reddit',
      language: null,
      topics: [subreddit, text(post.domain)].filter((item): item is string => Boolean(item)),
      updatedAt: number(post.created_utc) ? new Date(number(post.created_utc) * 1000).toISOString() : null,
      archived: Boolean(post.archived),
    }
  }).sort(compareResults)
}

export async function searchHackerNews(options: SearchOptions): Promise<SearchResult[]> {
  const url = new URL('https://hn.algolia.com/api/v1/search')
  url.search = new URLSearchParams({
    query: options.query,
    tags: 'story',
    hitsPerPage: String(Math.min(100, Math.max(options.limit * 3, 20))),
  }).toString()
  const {data} = await requestJson(url, options)
  const hits = (data as JsonRecord).hits
  if (!Array.isArray(hits)) return []

  return hits.map<SearchResult>((item) => {
    const story = item as JsonRecord
    const title = decodeHtml(String(story.title ?? story.story_title ?? ''))
    const objectId = String(story.objectID ?? story.story_id ?? '')
    const originalUrl = text(story.url)
    const storyText = plainText(story.story_text)
    return {
      id: `hackernews:${objectId}`,
      name: title,
      fullName: title,
      url: `https://news.ycombinator.com/item?id=${objectId}`,
      description: storyText ?? (originalUrl ? `原文：${originalUrl}` : `由 ${String(story.author ?? '社区用户')} 发布`),
      stars: number(story.points),
      metric: 'Points',
      source: 'hackernews',
      language: null,
      topics: title.toLowerCase().startsWith('show hn') ? ['Show HN'] : [],
      updatedAt: text(story.created_at),
      archived: false,
    }
  }).sort(compareResults).slice(0, options.limit)
}

export async function searchStackOverflow(options: SearchOptions): Promise<SearchResult[]> {
  const url = new URL('https://api.stackexchange.com/2.3/search/advanced')
  const params = new URLSearchParams({
    q: options.query,
    site: 'stackoverflow',
    sort: 'votes',
    order: 'desc',
    pagesize: String(options.limit),
  })
  if (options.token) params.set('key', options.token)
  url.search = params.toString()
  const {data} = await requestJson(url, options)
  const items = (data as JsonRecord).items
  if (!Array.isArray(items)) return []

  return items.map((item) => {
    const question = item as JsonRecord
    const title = decodeHtml(String(question.title ?? ''))
    const answerCount = number(question.answer_count)
    const answered = Boolean(question.is_answered)
    return {
      id: `stackoverflow:${String(question.question_id ?? title)}`,
      name: title,
      fullName: title,
      url: String(question.link ?? ''),
      description: `${answered ? '已有可用答案' : '等待可用答案'}，共 ${answerCount} 个回答`,
      stars: number(question.score),
      metric: 'Votes',
      source: 'stackoverflow',
      language: null,
      topics: list(question.tags),
      updatedAt: number(question.last_activity_date)
        ? new Date(number(question.last_activity_date) * 1000).toISOString()
        : null,
      archived: question.closed_date != null,
    }
  })
}

export async function searchDevTo(options: SearchOptions): Promise<SearchResult[]> {
  const tag = options.query.toLowerCase().replace(/[^a-z0-9+#]/g, '').slice(0, 30)
  if (!tag) return []
  const url = new URL('https://dev.to/api/articles')
  url.search = new URLSearchParams({
    tag,
    top: '3650',
    per_page: String(options.limit),
  }).toString()
  const {data} = await requestJson(url, options, {'Accept': 'application/vnd.forem.api-v1+json'})
  if (!Array.isArray(data)) return []

  return data.map<SearchResult>((item) => {
    const article = item as JsonRecord
    const title = decodeHtml(String(article.title ?? ''))
    return {
      id: `devto:${String(article.id ?? title)}`,
      name: title,
      fullName: title,
      url: String(article.url ?? ''),
      description: plainText(article.description),
      stars: number(article.public_reactions_count ?? article.positive_reactions_count),
      metric: 'Reactions',
      source: 'devto',
      language: null,
      topics: list(article.tag_list),
      updatedAt: text(article.published_timestamp ?? article.published_at),
      archived: false,
    }
  }).sort(compareResults)
}

export function compareResults(a: SearchResult, b: SearchResult): number {
  return b.stars - a.stars || a.source.localeCompare(b.source) || a.fullName.localeCompare(b.fullName)
}

export const adapters: Record<SourceId, (options: SearchOptions) => Promise<SearchResult[]>> = {
  github: searchGitHub,
  gitlab: searchGitLab,
  codeberg: searchCodeberg,
  gitee: searchGitee,
  huggingface: searchHuggingFace,
  reddit: searchReddit,
  hackernews: searchHackerNews,
  stackoverflow: searchStackOverflow,
  devto: searchDevTo,
}
