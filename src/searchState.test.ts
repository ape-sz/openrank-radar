// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from 'vitest'
import {addBrowseRecord, BROWSE_HISTORY_KEY, buildResultSourceOptions, clearSelectedSources, customSourceHomepage, deduplicateResults, filterResults, loadStoredArray, parsePath, readFilters, saveCustomSources, selectVisibleSources, writeFilters} from './searchState'
import type {BrowseRecord, CustomSource, SearchResult} from './types'

const source: CustomSource = {
  id: 'custom:test', name: 'Test', tier: 'API', metric: 'Score', description: '',
  endpointTemplate: 'https://api.example.com/search?q={query}&limit={limit}',
  paths: {items: 'data.items', name: 'name', url: 'url', score: 'score'},
}

beforeEach(() => localStorage.clear())

describe('source management state', () => {
  it('selects all visible sources without losing hidden selections and can clear', () => {
    expect(selectVisibleSources(['github'], ['gitlab', 'github'])).toEqual(['github', 'gitlab'])
    expect(clearSelectedSources()).toEqual([])
  })

  it('persists at most ten sources and ignores corrupt storage', () => {
    saveCustomSources(Array.from({length: 12}, (_, index) => ({...source, id: `custom:${index}`})))
    expect(loadStoredArray<CustomSource>('openrank.custom-sources.v1')).toHaveLength(10)
    localStorage.setItem('broken', '{')
    expect(loadStoredArray('broken')).toEqual([])
  })

  it('rejects prototype paths', () => {
    expect(() => parsePath('items.__proto__.value')).toThrow(/不安全/)
  })

  it('derives only a safe origin from a custom endpoint template', () => {
    expect(customSourceHomepage('https://api.example.com/v1/search?q={query}&limit={limit}')).toBe('https://api.example.com')
    expect(customSourceHomepage('http://api.example.com/search?q={query}')).toBeUndefined()
    expect(customSourceHomepage('not a URL')).toBeUndefined()
  })
})

describe('local history', () => {
  it('keeps the most recent visit and deduplicates canonical project URLs', () => {
    const first: BrowseRecord = {
      id: 'first',
      title: 'Example',
      url: 'https://example.com/project?utm_source=test',
      sourceName: 'GitHub',
      visitedAt: '2026-07-18T01:00:00Z',
    }
    const revisited: BrowseRecord = {
      ...first,
      id: 'revisited',
      url: 'https://example.com/project',
      visitedAt: '2026-07-18T02:00:00Z',
    }
    const other: BrowseRecord = {
      ...first,
      id: 'other',
      title: 'Other',
      url: 'https://example.com/other',
      visitedAt: '2026-07-18T03:00:00Z',
    }

    addBrowseRecord(first)
    expect(addBrowseRecord(revisited)).toEqual([revisited])
    expect(addBrowseRecord(other).map((item) => item.id)).toEqual(['other', 'revisited'])
    expect(loadStoredArray<BrowseRecord>(BROWSE_HISTORY_KEY)).toHaveLength(2)
  })
})

describe('result filters', () => {
  const base: SearchResult = {id: '1', name: 'one', fullName: 'one', url: 'https://example.com/1', stars: 20, metric: 'Stars', source: 'github', language: 'TypeScript', topics: [], updatedAt: '2026-01-01T00:00:00Z', archived: false}
  const results = [base, {...base, id: '2', name: 'two', url: 'https://example.com/2', source: 'gitlab', stars: 10, language: 'Rust', updatedAt: '2026-06-01T00:00:00Z', archived: true}]

  it('combines popularity, language and archive filters', () => {
    expect(filterResults(results, {sort: 'popularity', ranking: 'raw', source: 'github', minPopularity: 15, languages: ['TypeScript'], includeArchived: false}).map((item) => item.id)).toEqual(['1'])
    expect(filterResults(results, {sort: 'updated', ranking: 'raw', source: '', minPopularity: 0, languages: [], includeArchived: true}).map((item) => item.id)).toEqual(['2', '1'])
    expect(filterResults(results, {sort: 'popularity', ranking: 'raw', source: '', minPopularity: 0, languages: ['TypeScript', 'Rust'], includeArchived: true}).map((item) => item.id)).toEqual(['1', '2'])
  })

  it('round-trips filters through URL parameters', () => {
    const params = new URLSearchParams()
    writeFilters(params, {sort: 'updated-asc', ranking: 'source-relative', source: 'gitlab', minPopularity: 7, languages: ['Rust', 'TypeScript'], includeArchived: true})
    expect(params.get('source')).toBe('gitlab')
    expect(params.getAll('lang')).toEqual(['Rust', 'TypeScript'])
    expect(params.has('sources')).toBe(false)
    expect(readFilters(params)).toEqual({sort: 'updated-asc', ranking: 'source-relative', source: 'gitlab', minPopularity: 7, languages: ['Rust', 'TypeScript'], includeArchived: true})
  })

  it('offers only sources with raw results in the configured source order', () => {
    const options = buildResultSourceOptions(results, [
      {id: 'gitlab', name: 'GitLab', tier: '代码托管', metric: 'Stars', description: ''},
      {id: 'codeberg', name: 'Codeberg', tier: '代码托管', metric: 'Stars', description: ''},
      {id: 'github', name: 'GitHub', tier: '代码托管', metric: 'Stars', description: ''},
    ])
    expect(options).toEqual([{id: 'gitlab', name: 'GitLab', count: 1}, {id: 'github', name: 'GitHub', count: 1}])
  })

  it('deduplicates canonical URLs and can interleave each source by its own rank', () => {
    const duplicate = {...base, id: 'duplicate', source: 'reddit', stars: 91, url: 'https://example.com/1?utm_source=reddit'}
    const deduplicated = deduplicateResults([base, duplicate])
    expect(deduplicated).toHaveLength(1)
    expect(deduplicated[0]?.relatedSources).toEqual(['github', 'reddit'])

    const ranked = filterResults([...results, {...base, id: '3', source: 'reddit', stars: 100, url: 'https://example.com/3'}], {sort: 'popularity', ranking: 'source-relative', source: '', minPopularity: 0, languages: [], includeArchived: true})
    expect(ranked.map((item) => item.id)).toEqual(['3', '1', '2'])
  })

  it('supports ascending popularity and oldest-update sorting', () => {
    expect(filterResults(results, {sort: 'popularity-asc', ranking: 'raw', source: '', minPopularity: 0, languages: [], includeArchived: true}).map((item) => item.id)).toEqual(['2', '1'])
    expect(filterResults(results, {sort: 'updated-asc', ranking: 'raw', source: '', minPopularity: 0, languages: [], includeArchived: true}).map((item) => item.id)).toEqual(['1', '2'])
  })
})
