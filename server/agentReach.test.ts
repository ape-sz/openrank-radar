import {describe, expect, it, vi} from 'vitest'
import {createAgentReachMonitor, getAgentReachIntegration, parseAgentReachDoctor, parseAgentReachVersion} from './agentReach.js'

describe('Agent Reach integration', () => {
  it('parses the version and sanitizes doctor output to the supported contract', () => {
    expect(parseAgentReachVersion('Agent Reach v1.5.0')).toBe('1.5.0')
    expect(parseAgentReachDoctor(JSON.stringify({
      github: {status: 'ok', name: 'GitHub', message: 'ready', tier: 0, backends: ['gh CLI'], active_backend: 'gh CLI'},
      invalid: {status: 'unknown', name: 'Invalid'},
    }))).toEqual([{
      id: 'github', name: 'GitHub', status: 'ok', message: 'ready', backends: ['gh CLI'], activeBackend: 'gh CLI',
    }])
  })

  it('uses only fixed read-only commands for detection and probing', async () => {
    const runner = vi.fn()
      .mockResolvedValueOnce({stdout: 'Agent Reach v1.5.0'})
      .mockResolvedValueOnce({stdout: JSON.stringify({reddit: {status: 'warn', name: 'Reddit', message: 'login required', backends: ['OpenCLI']}})})

    const result = await getAgentReachIntegration(true, runner)

    expect(runner).toHaveBeenNthCalledWith(1, ['--version'], 5_000)
    expect(runner).toHaveBeenNthCalledWith(2, ['doctor', '--json'], 45_000)
    expect(result.installed).toBe(true)
    expect(result.channels[0]?.id).toBe('reddit')
  })

  it('reports a missing executable without throwing', async () => {
    const error = Object.assign(new Error('not found'), {code: 'ENOENT'})
    const result = await getAgentReachIntegration(false, vi.fn().mockRejectedValue(error))
    expect(result).toMatchObject({installed: false, channels: []})
  })

  it('does not report permission errors as a successful installation', async () => {
    const result = await getAgentReachIntegration(false, vi.fn().mockRejectedValue(Object.assign(new Error('denied'), {code: 'EPERM'})))
    expect(result.installed).toBeNull()
    expect(result.error).toBeTruthy()
  })

  it('keeps the verified version when doctor fails', async () => {
    const runner = vi.fn().mockResolvedValueOnce({stdout: 'Agent Reach v1.5.0'}).mockRejectedValueOnce(new Error('timed out'))
    expect(await getAgentReachIntegration(true, runner)).toMatchObject({installed: true, version: '1.5.0', channels: [], error: expect.any(String)})
  })

  it('merges concurrent probes, reuses their result, and expires the cache', async () => {
    let clock = 0
    const runner = vi.fn().mockImplementation(async (args: string[]) => ({stdout: args[0] === '--version' ? 'Agent Reach v1.5.0' : '{}'}))
    const monitor = createAgentReachMonitor(runner, () => clock)
    const [first, second] = await Promise.all([monitor(true), monitor(true)])
    expect(first).toBe(second)
    expect(runner).toHaveBeenCalledTimes(2)
    expect(await monitor(true)).toBe(first)
    clock = 30_001
    await monitor(true)
    expect(runner).toHaveBeenCalledTimes(4)
  })
})
