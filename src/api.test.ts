import {afterEach, describe, expect, it, vi} from 'vitest'
import {getAgentReachIntegration, isAbortedRequest, searchRepositories} from './api'
import type {SearchResponse} from './types'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('request cancellation', () => {
  it('recognizes StrictMode effect cleanup aborts without surfacing an error', () => {
    const controller = new AbortController()
    controller.abort()
    expect(isAbortedRequest(new Error('signal is aborted without reason'), controller.signal)).toBe(true)
    expect(isAbortedRequest(new DOMException('aborted', 'AbortError'))).toBe(true)
    expect(isAbortedRequest(new Error('network failed'))).toBe(false)
  })
})

describe('searchRepositories', () => {
  it('limits descriptions received by the browser to 50 Unicode characters', async () => {
    const apiResponse: SearchResponse = {
      query: 'books',
      results: [
        {
          id: 'github:example/books',
          name: 'books',
          fullName: 'example/books',
          url: 'https://github.com/example/books',
          description: '开源书籍项目概述'.repeat(20),
          stars: 100,
          metric: 'Stars',
          source: 'github',
          updatedAt: null,
          archived: false,
        },
      ],
      statuses: [{source: 'github', status: 'success', count: 1}],
      searchedAt: '2026-07-15T00:00:00.000Z',
    }

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(apiResponse), {
          status: 200,
          headers: {'Content-Type': 'application/json'},
        }),
      ),
    )

    const response = await searchRepositories({query: 'books', sources: ['github'], limit: 20})

    expect(Array.from(response.results[0].description ?? '')).toHaveLength(50)
    expect(response.results[0].description?.endsWith('…')).toBe(true)
  })
})

describe('Agent Reach integration', () => {
  it('requests an explicit channel probe without sending credentials', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      installed: true,
      version: '1.5.0',
      checkedAt: '2026-08-22T00:00:00.000Z',
      channels: [],
    }), {status: 200, headers: {'Content-Type': 'application/json'}}))
    vi.stubGlobal('fetch', fetchMock)

    await getAgentReachIntegration(true)

    expect(fetchMock).toHaveBeenCalledWith('/api/integrations/agent-reach?probe=1', {signal: undefined})
  })
})
