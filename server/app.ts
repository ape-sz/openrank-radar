import express from 'express'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {aggregateSearch} from './search.js'
import {sources} from './sources.js'
import {sourceIds, type SearchPayload, type SourceId} from './types.js'
import {validateCustomSource} from '../src/searchState.js'
import type {CustomSource} from '../src/types.js'
import {redditAuthMode} from './redditAuth.js'
import {monitorAgentReach} from './agentReach.js'

const maxJsonSize = '32kb'

function isCustomSource(value: unknown): value is CustomSource {
  if (!value || typeof value !== 'object') return false
  const source = value as Record<string, unknown>
  const paths = source.paths
  return typeof source.id === 'string'
    && source.id.startsWith('custom:')
    && typeof source.name === 'string'
    && typeof source.tier === 'string'
    && typeof source.metric === 'string'
    && typeof source.description === 'string'
    && typeof source.endpointTemplate === 'string'
    && Boolean(paths && typeof paths === 'object')
    && ['items', 'name', 'url', 'score'].every((key) => typeof (paths as Record<string, unknown>)[key] === 'string')
    && ['description', 'language', 'updatedAt', 'topics'].every((key) => {
      const path = (paths as Record<string, unknown>)[key]
      return path === undefined || typeof path === 'string'
    })
}

export function validate(body: unknown): {payload?: SearchPayload; error?: string} {
  if (!body || typeof body !== 'object') return {error: '请求内容必须是 JSON 对象'}
  const value = body as Record<string, unknown>
  const query = typeof value.query === 'string' ? value.query.trim() : ''
  if (query.length < 2 || query.length > 100) return {error: '关键词长度需为 2 到 100 个字符'}

  const rawCustomSources = Array.isArray(value.customSources) ? value.customSources : []
  if (rawCustomSources.length > 10) return {error: '自定义搜索源最多保存 10 个'}
  const customSources = rawCustomSources.filter(isCustomSource)
  if (customSources.length !== rawCustomSources.length || customSources.some((source) => validateCustomSource(source).length > 0)) {
    return {error: '自定义搜索源配置无效'}
  }
  const customIds = new Set<string>(customSources.map((source) => source.id))
  if (customIds.size !== customSources.length) return {error: '自定义搜索源 ID 不得重复'}
  const requested = Array.isArray(value.sources) ? value.sources : []
  const selected = [...new Set(requested.filter((item): item is string =>
    typeof item === 'string' && (sourceIds.includes(item as SourceId) || customIds.has(item)),
  ))]
  if (selected.length === 0) return {error: '请至少选择一个开源社区'}
  if (selected.length !== requested.length) return {error: '请求包含未知的开源社区'}

  const limit = Number(value.limit ?? 20)
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) return {error: '每个社区的结果数需为 1 到 50'}

  const rawTokens = value.tokens && typeof value.tokens === 'object' ? (value.tokens as Record<string, unknown>) : {}
  const tokens = Object.fromEntries(
    selected
      .map((source) => [source, typeof rawTokens[source] === 'string' ? rawTokens[source] : ''])
      .filter(([, token]) => token),
  ) as SearchPayload['tokens']

  return {payload: {query, sources: selected, limit, tokens, customSources}}
}

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({limit: maxJsonSize}))

  app.get('/api/health', (_request, response) => {
    response.json({ok: true, service: 'OpenRank Radar'})
  })

  app.get('/api/sources', (_request, response) => {
    response.json({
      sources: sources.map(({tokenEnv: _tokenEnv, ...source}) => source),
    })
  })

  app.get('/api/integrations/reddit', (_request, response) => {
    response.json({mode: redditAuthMode()})
  })

  app.get('/api/integrations/agent-reach', async (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    response.json(await monitorAgentReach(request.query.probe === '1'))
  })

  app.post('/api/search', async (request, response) => {
    const {payload, error} = validate(request.body)
    if (!payload) {
      response.status(400).json({error})
      return
    }
    response.setHeader('Cache-Control', 'no-store')
    response.json(await aggregateSearch(payload))
  })

  if (process.env.NODE_ENV === 'production') {
    const here = path.dirname(fileURLToPath(import.meta.url))
    const dist = path.resolve(here, '../dist')
    app.use(express.static(dist))
    app.use((request, response, next) => {
      if (request.method !== 'GET' || request.path.startsWith('/api/')) return next()
      response.sendFile(path.join(dist, 'index.html'))
    })
  }

  app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    const message = error instanceof SyntaxError ? 'JSON 格式不正确' : '服务暂时不可用'
    response.status(error instanceof SyntaxError ? 400 : 500).json({error: message})
  })

  return app
}
