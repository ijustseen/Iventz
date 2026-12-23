import { ExternalLink } from 'lucide-react'
import { useI18n } from './i18n'

export function EventSources({
  source,
  sources = [],
  deadlineSource,
}: {
  source: string
  sources?: string[]
  deadlineSource?: string | null
}) {
  const { t } = useI18n()
  const urls = [...new Set([source, ...sources])]
  return (
    <div className="event-sources">
      <strong>{urls.length === 1 ? t.post.original : t.post.sources}</strong>
      {urls.map((url) => (
        <a key={url} target="_blank" rel="ugc nofollow noopener noreferrer" href={url}>
          {new URL(url).hostname.replace(/^www\./, '')}
          {url === deadlineSource && <span>{t.post.deadline}</span>}
          <ExternalLink size={13} />
        </a>
      ))}
    </div>
  )
}
