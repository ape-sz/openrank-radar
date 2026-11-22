import {adapters, compareResults, SourceRequestError} from './adapters.js'
import {sources} from './sources.js'
import type {SearchPayload, SearchResult, SourceStatus} from './types.js'
import {summarizeDescription} from '../src/description.js'
import {searchCustomSource} from './customSource.js'
import {getRedditAccessToken} from './redditAuth.js'

const timeoutMs = 12_000

function userMessage(sourceName: string, error: unknown): string {
  if (error instanceof SourceRequestError) {
    if (error.status === 401 || error.status === 403) return `${sourceName} 拒绝了请求，请检查 Token 或稍后重试`
    if (error.status === 429) return `${sourceName} 已达到请求限额`
    return `${sourceName} 搜索失败：${error.message}`
  }
  if (error instanceof DOMException && error.name === 'TimeoutError') return `${sourceName} 响应超时`
  if (error instanceof Error && error.name === 'AbortError') return `${sourceName} 搜索已停止`
  return `${sourceName} 暂时无法访问`
}

function userErrorCode(error: unknown): NonNullable<SourceStatus['errorCode']> {
  if (error instanceof SourceRequestError) {
    if (error.status === 401 || error.status === 403) return 'access_denied'
    if (error.status === 429) return 'rate_limited'
    return 'request_failed'
  }
  if (error instanceof DOMException && error.name === 'TimeoutError') return 'timed_out'
  if (error instanceof Error && error.name === 'AbortError') return 'stopped'
  return 'unavailable'
}

export async function aggregateSearch(payload: SearchPayload) {
  const definitions = new Map<string, (typeof sources)[number]>(sources.map((source) => [source.id, source]))
  const customDefinitions = new Map<string, (NonNullable<SearchPayload['customSources']>)[number]>((payload.customSources ?? []).map((source) => [source.id, source]))
  const tasks = payload.sources.map(async (sourceId) => {
    const customDefinition = customDefinitions.get(sourceId)
    if (customDefinition) {
      try {
        const results = await searchCustomSource(customDefinition, payload.query, payload.limit)
        const status: SourceStatus = {source: sourceId, status: 'success', count: results.length}
        return {results, status}
      } catch (error) {
        const status: SourceStatus = {
          source: sourceId,
          status: 'error',
          count: 0,
          error: `${customDefinition.name} 搜索失败：${error instanceof Error ? error.message : '暂时无法访问'}`,
          errorCode: 'custom_source_failed',
        }
        return {results: [] as SearchResult[], status}
      }
    }
    const definition = definitions.get(sourceId)!
    const builtInId = sourceId as keyof typeof adapters
    const envToken = definition.tokenEnv ? process.env[definition.tokenEnv] : undefined
    const signal = AbortSignal.timeout(timeoutMs)
    try {
      const token = payload.tokens?.[builtInId]?.trim() || envToken || (builtInId === 'reddit' ? await getRedditAccessToken() : undefined)
      const results = await adapters[builtInId]({
        query: payload.query,
        limit: payload.limit,
        token,
        signal,
      })
      const status: SourceStatus = {source: sourceId, status: 'success', count: results.length}
      return {results, status}
    } catch (error) {
      const status: SourceStatus = {
        source: sourceId,
        status: 'error',
        count: 0,
        error: userMessage(definition.name, error),
        errorCode: userErrorCode(error),
        rateLimitReset: error instanceof SourceRequestError ? error.rateLimitReset : undefined,
      }
      return {results: [] as SearchResult[], status}
    }
  })

  const settled = await Promise.all(tasks)
  return {
    query: payload.query,
    results: settled
      .flatMap((item) => item.results)
      .map((result) => ({...result, description: summarizeDescription(result.description)}))
      .sort(compareResults),
    statuses: settled.map((item) => item.status),
    searchedAt: new Date().toISOString(),
  }
}
