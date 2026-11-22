import {describe, expect, it, vi} from 'vitest'
import {
  compareResults,
  searchDevTo,
  searchGitHub,
  searchHackerNews,
  searchHuggingFace,
  searchReddit,
  searchStackOverflow,
} from './adapters.js'
import type {SearchResult} from './types.js'

function response(data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {'content-type': 'application/json'},
  })
}

describe('repository adapters', () => {
  it('normalizes GitHub data and sends descending star sort', async () => {
    let requested = ''
    const fetcher = vi.fn(async (input: URL | RequestInfo) => {
      requested = String(input)
      return response({
        items: [
          {
            id: 7,
            name: 'radar',
            full_name: 'open/radar',
            html_url: 'https://github.com/open/radar',
            description: 'Repository radar',
            stargazers_count: 42,
            language: 'TypeScript',
            topics: ['search'],
            updated_at: '2026-01-01T00:00:00Z',
            archived: false,
          },
        ],
      })
    })

    const results = await searchGitHub({query: 'radar', limit: 10, fetcher: fetcher as typeof fetch})
    const requestedUrl = new URL(requested)
    expect(requestedUrl.searchParams.get('sort')).toBe('stars')
    expect(requestedUrl.searchParams.get('order')).toBe('desc')
    expect(results[0]).toMatchObject({fullName: 'open/radar', stars: 42, source: 'github'})
  })

  it('combines Hugging Face repository kinds and ranks them by likes', async () => {
    const fetcher = vi.fn(async (input: URL | RequestInfo) => {
      const url = new URL(String(input))
      if (url.pathname.endsWith('/models')) return response([{id: 'org/model', likes: 12, tags: ['text']}])
      if (url.pathname.endsWith('/datasets')) return response([{id: 'org/data', likes: 30, tags: ['dataset']}])
      return response([{id: 'org/demo', likes: 8, tags: ['space']}])
    })

    const results = await searchHuggingFace({query: 'org', limit: 9, fetcher: fetcher as typeof fetch})
    expect(results.map((item) => item.fullName)).toEqual(['org/data', 'org/model', 'org/demo'])
    expect(results.every((item) => item.metric === 'Likes')).toBe(true)
  })

  it('keeps successful Hugging Face kinds when one sub-index fails', async () => {
    const fetcher = vi.fn(async (input: URL | RequestInfo) => {
      const url = new URL(String(input))
      if (url.pathname.endsWith('/datasets')) throw new TypeError('fetch failed')
      if (url.pathname.endsWith('/models')) return response([{id: 'org/model', likes: 12}])
      return response([{id: 'org/demo', likes: 8}])
    })

    const results = await searchHuggingFace({query: 'org', limit: 9, fetcher: fetcher as typeof fetch})
    expect(results.map((item) => item.fullName)).toEqual(['org/model', 'org/demo'])
  })

  it('uses a stable global popularity order', () => {
    const base = {
      id: '1',
      name: 'x',
      url: 'https://example.com',
      description: null,
      metric: 'Stars' as const,
      language: null,
      topics: [],
      updatedAt: null,
      archived: false,
    }
    const items: SearchResult[] = [
      {...base, fullName: 'b', stars: 10, source: 'gitlab'},
      {...base, fullName: 'a', stars: 20, source: 'github'},
      {...base, fullName: 'a', stars: 10, source: 'codeberg'},
    ]
    expect(items.sort(compareResults).map((item) => item.stars)).toEqual([20, 10, 10])
    expect(items[1]?.source).toBe('codeberg')
  })

  it('normalizes Reddit top posts with native Upvotes', async () => {
    const fetcher = vi.fn(async (_input: URL | RequestInfo) => response({data: {children: [{data: {
      id: 'abc',
      title: 'Open source radar',
      permalink: '/r/opensource/comments/abc/radar/',
      subreddit_name_prefixed: 'r/opensource',
      score: 91,
      selftext: 'A useful project.',
      created_utc: 1_700_000_000,
    }}]}}))

    const results = await searchReddit({query: 'radar', limit: 10, token: 'approved-token', fetcher: fetcher as typeof fetch})
    expect(results[0]).toMatchObject({source: 'reddit', stars: 91, metric: 'Upvotes'})
    expect(results[0]?.url).toContain('/r/opensource/comments/abc/')
    expect(String(fetcher.mock.calls[0]?.[0])).toContain('oauth.reddit.com')
  })

  it('sorts Hacker News matches locally by Points', async () => {
    const fetcher = vi.fn(async () => response({hits: [
      {objectID: '1', title: 'Lower', points: 2, created_at: '2026-01-01T00:00:00Z'},
      {objectID: '2', title: 'Higher', points: 20, created_at: '2026-01-02T00:00:00Z'},
    ]}))

    const results = await searchHackerNews({query: 'radar', limit: 10, fetcher: fetcher as typeof fetch})
    expect(results.map((item) => item.name)).toEqual(['Higher', 'Lower'])
    expect(results[0]?.metric).toBe('Points')
  })

  it('normalizes Stack Overflow votes and answer state', async () => {
    const fetcher = vi.fn(async () => response({items: [{
      question_id: 9,
      title: 'How to search repositories?',
      link: 'https://stackoverflow.com/questions/9',
      score: 15,
      answer_count: 3,
      is_answered: true,
      tags: ['github-api'],
      last_activity_date: 1_700_000_000,
    }]}))

    const results = await searchStackOverflow({query: 'repository search', limit: 10, fetcher: fetcher as typeof fetch})
    expect(results[0]).toMatchObject({source: 'stackoverflow', stars: 15, metric: 'Votes'})
    expect(results[0]?.description).toContain('3 个回答')
  })

  it('uses a normalized DEV tag and reaction count', async () => {
    let requested = ''
    const fetcher = vi.fn(async (input: URL | RequestInfo) => {
      requested = String(input)
      return response([{id: 5, title: 'Vector search', url: 'https://dev.to/a', public_reactions_count: 7}])
    })

    const results = await searchDevTo({query: 'Vector Database', limit: 10, fetcher: fetcher as typeof fetch})
    expect(new URL(requested).searchParams.get('tag')).toBe('vectordatabase')
    expect(results[0]).toMatchObject({source: 'devto', stars: 7, metric: 'Reactions'})
  })
})
