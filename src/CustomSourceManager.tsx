import {Button, Dialog, Flash, FormControl, IconButton, TextInput} from '@primer/react'
import {PencilIcon, PlusIcon, TrashIcon} from '@primer/octicons-react'
import {useMemo, useRef, useState} from 'react'
import {validateCustomSource} from './searchState'
import {localizeValidationError, useI18n} from './i18n'
import type {CustomSource} from './types'

const emptySource = (tier: string): CustomSource => ({
  id: `custom:${crypto.randomUUID()}`,
  name: '',
  tier,
  metric: 'Score',
  description: '',
  endpointTemplate: '',
  paths: {items: 'items', name: 'name', url: 'url', score: 'score'},
})

export function CustomSourceManager({
  sources,
  onSave,
  onDelete,
  onTest,
}: {
  sources: CustomSource[]
  onSave: (source: CustomSource) => void
  onDelete: (id: string) => void
  onTest: (source: CustomSource) => Promise<number>
}) {
  const {t} = useI18n()
  const [editing, setEditing] = useState<CustomSource | null>(null)
  const returnFocusRef = useRef<HTMLButtonElement>(null)
  return (
    <div className="custom-source-manager">
      {sources.map((source) => (
        <div className="custom-source-actions" key={source.id}>
          <span title={new URL(source.endpointTemplate.replace('{query}', 'q').replace('{limit}', '1')).hostname}>{source.name}</span>
          <IconButton icon={PencilIcon} size="small" variant="invisible" aria-label={t('editSource', {name: source.name})} onClick={() => setEditing(source)} />
          <IconButton icon={TrashIcon} size="small" variant="invisible" aria-label={t('deleteSource', {name: source.name})} onClick={() => {
            if (window.confirm(t('deleteSourceConfirm', {name: source.name}))) onDelete(source.id)
          }} />
        </div>
      ))}
      <Button ref={returnFocusRef} size="small" leadingVisual={PlusIcon} disabled={sources.length >= 10} onClick={() => setEditing(emptySource(t('tier')))}>
        {t('addSource')}
      </Button>
      {editing && (
        <CustomSourceDialog
          source={editing}
          returnFocusRef={returnFocusRef}
          onClose={() => setEditing(null)}
          onSave={(source) => { onSave(source); setEditing(null) }}
          onTest={onTest}
        />
      )}
    </div>
  )
}

function CustomSourceDialog({
  source,
  returnFocusRef,
  onClose,
  onSave,
  onTest,
}: {
  source: CustomSource
  returnFocusRef: React.RefObject<HTMLButtonElement | null>
  onClose: () => void
  onSave: (source: CustomSource) => void
  onTest: (source: CustomSource) => Promise<number>
}) {
  const {locale, t} = useI18n()
  const [form, setForm] = useState(source)
  const [testedSignature, setTestedSignature] = useState('')
  const [testing, setTesting] = useState(false)
  const [message, setMessage] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)
  const signature = useMemo(() => JSON.stringify(form), [form])
  const errors = validateCustomSource(form).map((error) => localizeValidationError(error, locale))
  const setField = (field: keyof Omit<CustomSource, 'id' | 'paths'>, value: string) => setForm((current) => ({...current, [field]: value}))
  const setPath = (field: keyof CustomSource['paths'], value: string) => setForm((current) => ({...current, paths: {...current.paths, [field]: value}}))

  return (
    <Dialog title={source.name ? t('editSearchSource') : t('addSearchSource')} subtitle={t('customSourceSubtitle')} width="xlarge" height="large" onClose={onClose} returnFocusRef={returnFocusRef} initialFocusRef={nameRef}>
      <Dialog.Body>
        <div className="custom-source-form">
          <fieldset><legend>{t('basicInformation')}</legend>
            <SourceField name="source-name" label={t('displayName')} value={form.name} onChange={(value) => setField('name', value)} inputRef={nameRef} />
            <SourceField name="source-tier" label={t('tier')} value={form.tier} onChange={(value) => setField('tier', value)} />
            <SourceField name="source-metric" label={t('popularityMetric')} value={form.metric} onChange={(value) => setField('metric', value)} />
            <SourceField name="source-endpoint" type="url" label={t('requestUrlTemplate')} value={form.endpointTemplate} onChange={(value) => setField('endpointTemplate', value)} placeholder="https://api.example.com/search?q={query}&limit={limit}" />
          </fieldset>
          <fieldset><legend>{t('resultMapping')}</legend>
            <SourceField name="path-items" label={t('itemsPath')} value={form.paths.items} onChange={(value) => setPath('items', value)} />
            <SourceField name="path-name" label={t('itemNamePath')} value={form.paths.name} onChange={(value) => setPath('name', value)} />
            <SourceField name="path-url" label={t('itemUrlPath')} value={form.paths.url} onChange={(value) => setPath('url', value)} />
            <SourceField name="path-score" label={t('scorePath')} value={form.paths.score} onChange={(value) => setPath('score', value)} />
          </fieldset>
          <fieldset><legend>{t('optionalMapping')}</legend>
            <SourceField name="path-description" label={t('descriptionPath')} value={form.paths.description ?? ''} onChange={(value) => setPath('description', value)} />
            <SourceField name="path-language" label={t('languagePath')} value={form.paths.language ?? ''} onChange={(value) => setPath('language', value)} />
            <SourceField name="path-updated-at" label={t('updatedAtPath')} value={form.paths.updatedAt ?? ''} onChange={(value) => setPath('updatedAt', value)} />
            <SourceField name="path-topics" label={t('topicsPath')} value={form.paths.topics ?? ''} onChange={(value) => setPath('topics', value)} />
          </fieldset>
          {errors.length > 0 && <Flash variant="danger" role="alert">{errors[0]}</Flash>}
          {message && <Flash variant={testedSignature === signature ? 'success' : 'warning'} role="status" aria-live="polite">{message}</Flash>}
        </div>
      </Dialog.Body>
      <Dialog.Footer>
        <Button disabled={testing || errors.length > 0 || !navigator.onLine} onClick={async () => {
          setTesting(true); setMessage('')
          try { const count = await onTest(form); setTestedSignature(signature); setMessage(t('connectionSuccess', {count})) }
          catch (error) { setTestedSignature(''); setMessage(error instanceof Error ? error.message : t('connectionFailed')) }
          finally { setTesting(false) }
        }}>{testing ? t('testing') : t('testConnection')}</Button>
        <Button variant="primary" disabled={testedSignature !== signature || errors.length > 0} onClick={() => onSave(form)}>{t('saveSource')}</Button>
      </Dialog.Footer>
    </Dialog>
  )
}

function SourceField({name, type = 'text', label, value, onChange, placeholder, inputRef}: {
  name: string
  type?: 'text' | 'url'
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  inputRef?: React.RefObject<HTMLInputElement | null>
}) {
  return <FormControl><FormControl.Label>{label}</FormControl.Label><TextInput ref={inputRef} type={type} name={name} autoComplete="off" spellCheck={false} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} /></FormControl>
}
