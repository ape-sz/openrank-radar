import {describe, expect, it} from 'vitest'
import {summarizeDescription} from '../src/description.js'

describe('description summarization', () => {
  it('keeps short descriptions and normalizes whitespace', () => {
    expect(summarizeDescription('  一个   简短\n概述。 ')).toBe('一个 简短 概述。')
    expect(summarizeDescription(null)).toBeNull()
  })

  it('prefers a complete sentence near the 50-character limit', () => {
    const input = '这是第一段项目说明，介绍核心能力和主要用途。这是后续补充内容，用来解释更多实现细节和使用场景，还包含部署方式、兼容范围与扩展建议。'
    expect(summarizeDescription(input)).toBe('这是第一段项目说明，介绍核心能力和主要用途。')
  })

  it('never exceeds 50 Unicode characters', () => {
    const result = summarizeDescription('开源项目'.repeat(20))
    expect(Array.from(result ?? '')).toHaveLength(50)
    expect(result?.endsWith('…')).toBe(true)
  })
})
