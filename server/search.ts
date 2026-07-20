import {adapters, compareResults, SourceRequestError} from './adapters.js'
import {sources} from './sources.js'
import type {SearchPayload, SearchResult, SourceStatus} from './types.js'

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

export async function aggregateSearch(payload: SearchPayload) {
  const definitions = new Map(sources.map((source) => [source.id, source]))
  const tasks = payload.sources.map(async (sourceId) => {
    const definition = definitions.get(sourceId)!
    const envToken = definition.tokenEnv ? process.env[definition.tokenEnv] : undefined
    const signal = AbortSignal.timeout(timeoutMs)
    try {
      const results = await adapters[sourceId]({
        query: payload.query,
        limit: payload.limit,
        token: payload.tokens?.[sourceId]?.trim() || envToken,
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
        rateLimitReset: error instanceof SourceRequestError ? error.rateLimitReset : undefined,
      }
      return {results: [] as SearchResult[], status}
    }
  })

  const settled = await Promise.all(tasks)
  return {
    query: payload.query,
    results: settled.flatMap((item) => item.results).sort(compareResults),
    statuses: settled.map((item) => item.status),
    searchedAt: new Date().toISOString(),
  }
}
