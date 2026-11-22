import {describe, expect, it, vi} from 'vitest'
import {assertPublicHttpsUrl, isPrivateAddress, mapCustomResults, searchCustomSource} from './customSource.js'
import type {CustomSource} from '../src/types.js'

const source: CustomSource = {
  id: 'custom:test', name: 'Example', tier: 'API', metric: 'Points', description: '',
  endpointTemplate: 'https://api.example.com/search?q={query}&limit={limit}',
  paths: {items: 'data.items', name: 'repo.name', url: 'repo.url', score: 'stats.points', description: 'summary', language: 'language', topics: 'topics'},
}

describe('custom source mapping', () => {
  it('maps configured paths, skips invalid rows and defaults missing score to zero', () => {
    const results = mapCustomResults(source, {data: {items: [
      {repo: {name: 'One', url: 'https://example.com/one'}, stats: {points: 9}, summary: 'Useful project', language: 'Rust', topics: ['cli']},
      {repo: {name: 'Two', url: 'https://example.com/two'}},
      {repo: {name: '', url: 'https://example.com/missing'}},
    ]}}, 10)
    expect(results).toHaveLength(2)
    expect(results[0]).toMatchObject({name: 'One', stars: 9, metric: 'Points', language: 'Rust'})
    expect(results[1].stars).toBe(0)
  })
})

describe('custom source SSRF protection', () => {
  it.each(['127.0.0.1', '10.0.0.1', '169.254.1.1', '192.168.1.1', '198.18.0.1', '192.0.2.1', '203.0.113.1', '::1', '2001:db8::1'])('blocks non-public address %s', (address) => {
    expect(isPrivateAddress(address)).toBe(true)
  })

  it('blocks localhost and credentials before a request', async () => {
    await expect(assertPublicHttpsUrl(new URL('https://localhost/search'))).rejects.toThrow(/本地/)
    await expect(assertPublicHttpsUrl(new URL('https://user:pass@example.com/search'))).rejects.toThrow(/用户名/)
  })

  it('validates every redirect target and blocks a redirect to private IP', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(null, {status: 302, headers: {location: 'https://127.0.0.1/private'}}))
    const resolver = vi.fn().mockResolvedValue([{address: '93.184.216.34', family: 4}])
    await expect(searchCustomSource(source, 'open source', 3, fetcher as typeof fetch, resolver)).rejects.toThrow(/私网|回环/)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})
