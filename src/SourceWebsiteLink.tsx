import {useI18n} from './i18n'

export function SourceWebsiteLink({name, homepageUrl}: {name: string; homepageUrl?: string}) {
  const {t} = useI18n()
  if (!homepageUrl) return <span className="source-title" translate="no">{name}</span>
  return (
    <a
      className="source-title source-website-link"
      href={homepageUrl}
      target="_blank"
      rel="noreferrer"
      aria-label={t('sourceWebsite', {name})}
      translate="no"
    >
      {name}
      <span className="sr-only">{t('opensNewTab')}</span>
    </a>
  )
}
