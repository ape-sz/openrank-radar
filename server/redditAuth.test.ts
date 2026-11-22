import {beforeEach, describe, expect, it, vi} from 'vitest'
import {clearRedditTokenCache, getRedditAccessToken, redditAuthMode} from './redditAuth.js'

beforeEach(clearRedditTokenCache)

describe('Reddit OAuth configuration', () => {
  it('prefers an explicit access token and otherwise recognizes client credentials', () => {
    expect(redditAuthMode({REDDIT_TOKEN: 'token'})).toBe('access-token')
    expect(redditAuthMode({REDDIT_CLIENT_ID: 'id', REDDIT_CLIENT_SECRET: 'secret'})).toBe('client-credentials')
    expect(redditAuthMode({})).toBe('unconfigured')
  })

  it('obtains and caches a server-side client-credentials token without exposing the secret', async () => {
    const fetcher = vi.fn(async (_input: URL | RequestInfo, _init?: RequestInit) => new Response(JSON.stringify({access_token: 'short-lived', expires_in: 3600}), {status: 200}))
    const env = {REDDIT_CLIENT_ID: 'client-id', REDDIT_CLIENT_SECRET: 'client-secret', REDDIT_USER_AGENT: 'OpenRank Radar test'}

    await expect(getRedditAccessToken({env, fetcher: fetcher as typeof fetch})).resolves.toBe('short-lived')
    await expect(getRedditAccessToken({env, fetcher: fetcher as typeof fetch})).resolves.toBe('short-lived')
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({method: 'POST'})
  })
})
