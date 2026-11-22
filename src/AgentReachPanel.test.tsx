import {renderToStaticMarkup} from 'react-dom/server'
import {describe, expect, it, vi} from 'vitest'
import type {ReactNode} from 'react'
import {AgentReachPanel} from './AgentReachPanel'
import {I18nProvider} from './i18n'
import type {AgentReachIntegration} from './api'

// Keep the component's state presentation test independent of Primer's CSS loader.
vi.mock('@primer/react', () => ({
  Button: ({children, onClick}: {children: ReactNode; onClick: () => void}) => <button onClick={onClick}>{children}</button>,
  Label: ({children}: {children: ReactNode}) => <span>{children}</span>,
  Spinner: ({srText}: {srText: string}) => <span>{srText}</span>,
}))

function markup(status: AgentReachIntegration | null) {
  return renderToStaticMarkup(<I18nProvider><AgentReachPanel status={status} loading={false} onCheck={() => undefined} /></I18nProvider>)
}

describe('Agent Reach diagnostic panel', () => {
  it('offers retry even when the integration has not responded', () => {
    expect(markup(null)).toContain('<button')
    expect(markup({installed: false, channels: [], checkedAt: ''})).toContain('<button')
  })

  it('shows complete diagnostic messages and textual status alongside the backend', () => {
    const html = markup({installed: true, checkedAt: '2026-11-22T00:00:00Z', channels: [
      {id: 'reddit', name: 'Reddit', status: 'warn', backends: ['OpenCLI'], activeBackend: 'OpenCLI', message: 'Please connect your browser extension'},
    ]})
    expect(html).toContain('Please connect your browser extension')
    expect(html).toContain('OpenCLI')
    expect(html).toContain('<time')
    expect(html).toContain('需配置或验证')
  })
})
