import type { CustomSource, SearchResponse, Source } from './types'
import {summarizeDescription} from './description'

export type RedditIntegrationMode = 'access-token' | 'client-credentials' | 'unconfigured'

export type AgentReachChannel = {
  id: string
  name: string
  status: 'ok' | 'warn' | 'off' | 'error'
  message: string
  backends: string[]
  activeBackend?: string
}

export type AgentReachIntegration = {
  installed: boolean | null
  checkedAt: string
  version?: string
  channels: AgentReachChannel[]
  error?: string
}

export function isAbortedRequest(error: unknown, signal?: AbortSignal) {
  return signal?.aborted === true || (error instanceof Error && error.name === 'AbortError')
}

export async function getSources(signal?: AbortSignal): Promise<Source[]> {
  const response = await fetch('/api/sources', { signal })
  if (!response.ok) throw new Error(`无法读取索引源（HTTP ${response.status}）`)
  const data = (await response.json()) as { sources?: Source[] }
  if (!Array.isArray(data.sources)) throw new Error('索引源响应格式无效')
  return data.sources
}

export async function getRedditIntegration(signal?: AbortSignal): Promise<RedditIntegrationMode> {
  const response = await fetch('/api/integrations/reddit', {signal})
  if (!response.ok) return 'unconfigured'
  const data = await response.json() as {mode?: unknown}
  return data.mode === 'access-token' || data.mode === 'client-credentials' ? data.mode : 'unconfigured'
}

export async function getAgentReachIntegration(probe = false, signal?: AbortSignal): Promise<AgentReachIntegration> {
  const response = await fetch(`/api/integrations/agent-reach${probe ? '?probe=1' : ''}`, {signal})
  if (!response.ok) throw new Error(`Agent Reach integration unavailable (HTTP ${response.status})`)
  const data = await response.json() as AgentReachIntegration
  if ((data.installed !== null && typeof data.installed !== 'boolean') || !Array.isArray(data.channels)) {
    throw new Error('Agent Reach integration response is invalid')
  }
  return data
}

export async function searchRepositories(
  body: { query: string; sources: string[]; limit: number; tokens?: Record<string, string>; customSources?: CustomSource[] },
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
  const data = (await response.json()) as SearchResponse
  return {
    ...data,
    results: data.results.map((result) => ({
      ...result,
      description: summarizeDescription(result.description),
    })),
  }
}
