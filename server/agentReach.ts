import {execFile} from 'node:child_process'

export type AgentReachChannel = {
  id: string
  name: string
  status: 'ok' | 'warn' | 'off' | 'error'
  message: string
  backends: string[]
  activeBackend?: string
}

export type AgentReachIntegration = {
  installed: boolean | null
  checkedAt: string
  version?: string
  channels: AgentReachChannel[]
  error?: string
}

type CommandResult = {stdout: string}
export type AgentReachRunner = (args: string[], timeoutMs: number) => Promise<CommandResult>

function runAgentReach(args: string[], timeoutMs: number): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    execFile(
      'agent-reach',
      args,
      {encoding: 'utf8', timeout: timeoutMs, windowsHide: true, maxBuffer: 1024 * 1024},
      (error, stdout) => error ? reject(error) : resolve({stdout}),
    )
  })
}

export function parseAgentReachVersion(output: string) {
  return output.match(/v?(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)/i)?.[1]
}

export function parseAgentReachDoctor(output: string): AgentReachChannel[] {
  const value: unknown = JSON.parse(output)
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Agent Reach doctor 返回格式无效')
  return Object.entries(value).flatMap(([id, raw]) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return []
    const item = raw as Record<string, unknown>
    const status = item.status
    if (status !== 'ok' && status !== 'warn' && status !== 'off' && status !== 'error') return []
    return [{
      id,
      name: typeof item.name === 'string' ? item.name : id,
      status,
      message: typeof item.message === 'string' ? item.message : '',
      backends: Array.isArray(item.backends) ? item.backends.filter((backend): backend is string => typeof backend === 'string') : [],
      ...(typeof item.active_backend === 'string' && item.active_backend ? {activeBackend: item.active_backend} : {}),
    }]
  })
}

export async function getAgentReachIntegration(probe = false, runner: AgentReachRunner = runAgentReach): Promise<AgentReachIntegration> {
  const checkedAt = new Date().toISOString()
  let version: string | undefined
  let installed: boolean | null = null
  try {
    const versionResult = await runner(['--version'], 5_000)
    version = parseAgentReachVersion(versionResult.stdout)
    if (!version) throw new Error('Invalid version output')
    installed = true
    if (!probe) return {installed: true, checkedAt, ...(version && {version}), channels: []}
    const doctorResult = await runner(['doctor', '--json'], 45_000)
    return {
      installed: true,
      checkedAt,
      ...(version && {version}),
      channels: parseAgentReachDoctor(doctorResult.stdout),
    }
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
    const notInstalled = code === 'ENOENT'
    return {
      installed: installed ?? (notInstalled ? false : null),
      checkedAt,
      ...(version && {version}),
      channels: [],
      error: notInstalled ? 'Agent Reach 未安装' : 'Agent Reach 检测失败，请在服务端运行 agent-reach doctor',
    }
  }
}

// Collapse concurrent requests and briefly reuse diagnostics to avoid spawning
// a full set of network probes for every browser refresh.
export function createAgentReachMonitor(runner: AgentReachRunner = runAgentReach, now = Date.now) {
  const cache = new Map<boolean, {result: AgentReachIntegration; expires: number}>()
  const pending = new Map<boolean, Promise<AgentReachIntegration>>()
  return (probe = false): Promise<AgentReachIntegration> => {
    const cached = cache.get(probe)
    if (cached && cached.expires > now()) return Promise.resolve(cached.result)
    const current = pending.get(probe)
    if (current) return current
    const request = getAgentReachIntegration(probe, runner).then((result) => {
      cache.set(probe, {result, expires: now() + (result.error ? 5_000 : 30_000)})
      return result
    }).finally(() => pending.delete(probe))
    pending.set(probe, request)
    return request
  }
}

export const monitorAgentReach = createAgentReachMonitor()
