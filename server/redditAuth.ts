import {SourceRequestError} from './adapters.js'

type Environment = Record<string, string | undefined>

let cachedToken: {value: string; expiresAt: number} | null = null

export function redditAuthMode(env: Environment = process.env): 'access-token' | 'client-credentials' | 'unconfigured' {
  if (env.REDDIT_TOKEN?.trim()) return 'access-token'
  if (env.REDDIT_CLIENT_ID?.trim() && env.REDDIT_CLIENT_SECRET?.trim()) return 'client-credentials'
  return 'unconfigured'
}

export async function getRedditAccessToken({
  env = process.env,
  fetcher = fetch,
}: {env?: Environment; fetcher?: typeof fetch} = {}): Promise<string | undefined> {
  if (env.REDDIT_TOKEN?.trim()) return env.REDDIT_TOKEN.trim()
  if (redditAuthMode(env) !== 'client-credentials') return undefined
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value

  const clientId = env.REDDIT_CLIENT_ID!.trim()
  const clientSecret = env.REDDIT_CLIENT_SECRET!.trim()
  const userAgent = env.REDDIT_USER_AGENT?.trim() || 'OpenRank-Radar/0.1 (server-side community search)'
  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
  const response = await fetcher('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': userAgent,
    },
    body: new URLSearchParams({grant_type: 'client_credentials', scope: 'read'}),
  })
  if (!response.ok) throw new SourceRequestError('Reddit OAuth token request failed', response.status)
  const body = await response.json() as {access_token?: unknown; expires_in?: unknown}
  if (typeof body.access_token !== 'string' || !body.access_token) {
    throw new SourceRequestError('Reddit OAuth response did not include an access token', 401)
  }
  const expiresInSeconds = Number(body.expires_in)
  cachedToken = {
    value: body.access_token,
    expiresAt: Date.now() + (Number.isFinite(expiresInSeconds) ? expiresInSeconds : 3_600) * 1000,
  }
  return cachedToken.value
}

export function clearRedditTokenCache() {
  cachedToken = null
}
