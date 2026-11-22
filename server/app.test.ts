import {describe, expect, it} from 'vitest'
import {validate} from './app.js'
import type {CustomSource} from '../src/types.js'

const source: CustomSource = {
  id: 'custom:test', name: 'Example', tier: 'API', metric: 'Score', description: '',
  endpointTemplate: 'https://api.example.com/search?q={query}',
  paths: {items: 'items', name: 'name', url: 'url', score: 'score'},
}

describe('search payload validation', () => {
  it('accepts a selected validated custom source', () => {
    expect(validate({query: 'open source', sources: [source.id], limit: 3, customSources: [source]}).payload?.sources).toEqual([source.id])
  })

  it('rejects malformed custom source shapes and excessive source counts', () => {
    expect(validate({query: 'open source', sources: ['custom:bad'], customSources: [{id: 'custom:bad'}]}).error).toMatch(/无效/)
    expect(validate({query: 'open source', sources: [], customSources: Array.from({length: 11}, (_, index) => ({...source, id: `custom:${index}`}))}).error).toMatch(/最多/)
  })
})
