import {describe, expect, it} from 'vitest'
import {sources} from './sources.js'

describe('built-in source websites', () => {
  it('publishes the official homepage for all nine sources', () => {
    expect(Object.fromEntries(sources.map((source) => [source.id, source.homepageUrl]))).toEqual({
      github: 'https://github.com',
      gitlab: 'https://gitlab.com',
      codeberg: 'https://codeberg.org',
      gitee: 'https://gitee.com',
      huggingface: 'https://huggingface.co',
      reddit: 'https://www.reddit.com',
      hackernews: 'https://news.ycombinator.com',
      stackoverflow: 'https://stackoverflow.com',
      devto: 'https://dev.to',
    })
  })
})
