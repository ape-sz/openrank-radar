import type { SearchResult, Source, SourceStatus } from './types'

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

export function buildMarkdown(args: {
  query: string
  searchedAt: string
  sources: Source[]
  statuses: SourceStatus[]
  results: SearchResult[]
}): string {
  const sourceName = new Map(args.sources.map((source) => [source.id, source.name]))
  const lines = [
    `# “${args.query}”开源线索搜索结果`,
    '',
    `- 搜索时间：${new Date(args.searchedAt).toLocaleString('zh-CN')}`,
    `- 本次返回：${args.results.length} 条结果`,
    '',
    '## 索引状态',
    '',
    ...args.statuses.map((status) => {
      const name = sourceName.get(status.source) ?? status.source
      return status.status === 'success'
        ? `- ${name}：成功，返回 ${status.count} 条结果`
        : `- ${name}：失败${status.error ? `（${status.error}）` : ''}`
    }),
    '',
    '## 开源线索',
    '',
    '| # | 标题与链接 | 社区或平台 | 原生热度 | 语言 | 内容概述 |',
    '|---:|---|---|---:|---|---|',
    ...args.results.map((result, index) =>
      [
        `| ${index + 1}`,
        `[${escapeCell(result.fullName || result.name)}](${result.url})`,
        escapeCell(sourceName.get(result.source) ?? result.source),
        `${result.stars} ${escapeCell(result.metric)}`,
        escapeCell(result.language ?? '—'),
        `${escapeCell(result.description || '暂无内容概述')} |`,
      ].join(' | '),
    ),
    '',
  ]
  return lines.join('\n')
}
