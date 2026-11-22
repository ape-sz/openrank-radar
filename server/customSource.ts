import {lookup} from 'node:dns/promises'
import {isIP} from 'node:net'
import {summarizeDescription} from '../src/description.js'
import {readPath, validateCustomSource} from '../src/searchState.js'
import type {CustomSource} from '../src/types.js'
import type {SearchResult} from './types.js'

const maxBytes = 1024 * 1024
const maxRedirects = 3

export function isPrivateAddress(address: string): boolean {
  const value = address.toLowerCase().split('%')[0]
  if (value === '::1' || value === '::' || value.startsWith('fc') || value.startsWith('fd') || value.startsWith('fe8') || value.startsWith('fe9') || value.startsWith('fea') || value.startsWith('feb') || value.startsWith('2001:db8')) return true
  if (value.startsWith('::ffff:')) return isPrivateAddress(value.slice(7))
  if (isIP(value) !== 4) return false
  const [a, b] = value.split('.').map(Number)
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && (b === 0 || b === 2 || b === 168))
    || (a === 198 && (b === 18 || b === 19 || b === 51))
    || (a === 203 && b === 0)
}

export async function assertPublicHttpsUrl(url: URL, resolver = lookup) {
  if (url.protocol !== 'https:') throw new Error('仅允许 HTTPS API')
  if (url.username || url.password) throw new Error('URL 不得包含用户名或密码')
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) throw new Error('不允许本地网络地址')
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new Error('不允许私网或回环地址')
    return
  }
  const records = await resolver(host, {all: true})
  if (!records.length || records.some((record) => isPrivateAddress(record.address))) throw new Error('域名解析到受限地址')
}

async function readLimitedJson(response: Response): Promise<unknown> {
  const declared = Number(response.headers.get('content-length') ?? 0)
  if (declared > maxBytes) throw new Error('响应超过 1 MB')
  if (!response.body) return response.json()
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const {done, value} = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw new Error('响应超过 1 MB')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
  return JSON.parse(new TextDecoder().decode(bytes))
}

export function mapCustomResults(source: CustomSource, json: unknown, limit: number): SearchResult[] {
  const rawItems = readPath(json, source.paths.items)
  if (!Array.isArray(rawItems)) throw new Error('结果数组路径没有指向数组')
  return rawItems.slice(0, limit).flatMap((item, index) => {
    const name = readPath(item, source.paths.name)
    const url = readPath(item, source.paths.url)
    if (typeof name !== 'string' || !name.trim() || typeof url !== 'string') return []
    let parsedUrl: URL
    try { parsedUrl = new URL(url) } catch { return [] }
    if (!['https:', 'http:'].includes(parsedUrl.protocol)) return []
    const scoreValue = Number(readPath(item, source.paths.score))
    const description = source.paths.description ? readPath(item, source.paths.description) : null
    const language = source.paths.language ? readPath(item, source.paths.language) : null
    const updatedAt = source.paths.updatedAt ? readPath(item, source.paths.updatedAt) : null
    const topics = source.paths.topics ? readPath(item, source.paths.topics) : []
    return [{
      id: `${source.id}:${index}:${url}`,
      name: name.trim(),
      fullName: name.trim(),
      url,
      description: summarizeDescription(typeof description === 'string' ? description : null),
      stars: Number.isFinite(scoreValue) && scoreValue >= 0 ? scoreValue : 0,
      metric: source.metric,
      source: source.id,
      language: typeof language === 'string' ? language : null,
      topics: Array.isArray(topics) ? topics.filter((topic): topic is string => typeof topic === 'string') : [],
      updatedAt: typeof updatedAt === 'string' ? updatedAt : null,
      archived: false,
    }]
  })
}

export async function searchCustomSource(
  source: CustomSource,
  query: string,
  limit: number,
  fetcher: typeof fetch = fetch,
  resolver = lookup,
) {
  const errors = validateCustomSource(source)
  if (errors.length) throw new Error(errors[0])
  let url = new URL(source.endpointTemplate.replace('{query}', encodeURIComponent(query)).replace('{limit}', String(limit)))
  const signal = AbortSignal.timeout(12_000)
  for (let redirects = 0; redirects <= maxRedirects; redirects += 1) {
    await assertPublicHttpsUrl(url, resolver)
    const response = await fetcher(url, {signal, redirect: 'manual', headers: {accept: 'application/json'}})
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location || redirects === maxRedirects) throw new Error('重定向过多或缺少目标')
      url = new URL(location, url)
      continue
    }
    if (!response.ok) throw new Error(`API 返回 HTTP ${response.status}`)
    const contentType = response.headers.get('content-type') ?? ''
    if (!contentType.includes('json')) throw new Error('API 未返回 JSON')
    return mapCustomResults(source, await readLimitedJson(response), limit)
  }
  throw new Error('重定向过多')
}
