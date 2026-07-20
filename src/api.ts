import type { SearchResponse, Source } from './types'

export async function getSources(signal?: AbortSignal): Promise<Source[]> {
  const response = await fetch('/api/sources', { signal })
  if (!response.ok) throw new Error(`无法读取索引源（HTTP ${response.status}）`)
  const data = (await response.json()) as { sources?: Source[] }
  if (!Array.isArray(data.sources)) throw new Error('索引源响应格式无效')
  return data.sources
}

export async function searchRepositories(
  body: { query: string; sources: string[]; limit: number; tokens?: Record<string, string> },
  signal?: AbortSignal,
): Promise<SearchResponse> {
  const response = await fetch('/api/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    const message = data && typeof data.error === 'string' ? data.error : `搜索失败（HTTP ${response.status}）`
    throw new Error(message)
  }
  return (await response.json()) as SearchResponse
}
