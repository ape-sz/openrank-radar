import {Button, Label, Spinner} from '@primer/react'
import {LinkExternalIcon, SyncIcon} from '@primer/octicons-react'
import {agentReachCopy, useI18n} from './i18n'
import type {AgentReachIntegration} from './api'

const installUrl = 'https://github.com/Panniantong/Agent-Reach#快速上手'

export function AgentReachPanel({status, loading, onCheck}: {
  status: AgentReachIntegration | null
  loading: boolean
  onCheck: () => void
}) {
  const {locale} = useI18n()
  const copy = agentReachCopy[locale]
  const active = status?.channels.filter((channel) => channel.status === 'ok').length ?? 0
  const checkedAt = status?.checkedAt ? new Date(status.checkedAt) : null

  return (
    <section className="agent-reach-panel" aria-labelledby="agent-reach-title">
      <div className="agent-reach-heading">
        <div>
          <h3 id="agent-reach-title">{copy.title}</h3>
          <p>{copy.description}</p>
        </div>
        {loading ? <Spinner size="small" srText={copy.checking} /> : (
          <Button type="button" leadingVisual={SyncIcon} onClick={onCheck}>{copy.check}</Button>
        )}
      </div>

      {!status && !loading && <p className="agent-reach-message">{copy.unavailable}</p>}
      {status && status.installed !== false && status.error && <p className="agent-reach-message" role="status">{copy.unavailable}</p>}
      {status?.installed === false && (
        <div className="agent-reach-message">
          <span>{copy.notInstalled}</span>
          <a href={installUrl} target="_blank" rel="noreferrer">{copy.installGuide} <LinkExternalIcon /></a>
        </div>
      )}
      {status?.installed && (
        <div className="agent-reach-status">
          <p><Label variant="success">{copy.installed}{status.version ? ` v${status.version}` : ''}</Label>{status.channels.length > 0 && <span>{copy.available(active, status.channels.length)}</span>}</p>
          {status.channels.length > 0 && (
            <details>
              <summary>{copy.details}</summary>
              <ul>
                {status.channels.map((channel) => (
                  <li key={channel.id}>
                    <span className={`agent-reach-dot status-${channel.status}`} aria-hidden="true" />
                    <div translate="no">
                      <strong>{channel.name} · {copy.channelStatus[channel.status]}</strong>
                      {channel.activeBackend && <span>{copy.activeBackend}: {channel.activeBackend}</span>}
                      {channel.message && <p>{channel.message}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {checkedAt && Number.isFinite(checkedAt.valueOf()) && (
        <p className="agent-reach-message">{copy.checkedAt}: <time dateTime={status!.checkedAt}>{checkedAt.toLocaleString(locale)}</time></p>
      )}
    </section>
  )
}
