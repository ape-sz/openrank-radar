import {describe, expect, it} from 'vitest'
import {buildMarkdown} from './markdown'

describe('Markdown export', () => {
  it('includes links, descriptions, metrics and source failures', () => {
    const output = buildMarkdown({
      query: 'vector database',
      searchedAt: '2026-07-15T00:00:00.000Z',
      sources: [
        {id: 'github', name: 'GitHub', tier: '代码托管', metric: 'Stars', description: 'source'},
        {id: 'codeberg', name: 'Codeberg', tier: '代码托管', metric: 'Stars', description: 'source'},
      ],
      statuses: [
        {source: 'github', status: 'success', count: 1},
        {source: 'codeberg', status: 'error', count: 0, error: '限流'},
      ],
      results: [{
        id: 'github:1',
        name: 'radar',
        fullName: 'open/radar',
        url: 'https://github.com/open/radar',
        description: 'Search | rank',
        stars: 42,
        metric: 'Stars',
        source: 'github',
        language: 'TypeScript',
        topics: [],
        updatedAt: null,
        archived: false,
      }],
    })

    expect(output).toContain('[open/radar](https://github.com/open/radar)')
    expect(output).toContain('42 Stars')
    expect(output).toContain('Search \\| rank')
    expect(output).toContain('Codeberg：失败（限流）')
  })
})
