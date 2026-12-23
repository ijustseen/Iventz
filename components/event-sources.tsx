import { ExternalLink } from 'lucide-react'

export function EventSources({
  source,
  sources = [],
  deadlineSource,
}: {
  source: string
  sources?: string[]
  deadlineSource?: string | null
}) {
  const urls = [...new Set([source, ...sources])]
  return (
    <div className="event-sources">
      <strong>{urls.length === 1 ? 'Original event' : 'Event sources'}</strong>
      {urls.map((url) => (
        <a key={url} target="_blank" rel="ugc nofollow noopener noreferrer" href={url}>
          {new URL(url).hostname.replace(/^www\./, '')}
          {url === deadlineSource && <span>Deadline</span>}
          <ExternalLink size={13} />
        </a>
      ))}
    </div>
  )
}
