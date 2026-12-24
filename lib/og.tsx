import { ImageResponse } from 'next/og'
import { coverDesign, coverSvg } from './cover'
import { eventBySlug } from './discovery'
import { listingAt, listingEvents, listingHeading, type Scope } from './listings'
import type { Listing } from './model'
import { postPreview } from './share'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
const tones = ['#2747e3', '#f9be32', '#fc8673', '#192126', '#4b1f88']

// Shown as plain text in the picture, so long titles are cut rather than shrunk until unreadable.
export const fit = (text: string, max: number) => {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? clean.slice(0, max - 1).trimEnd() + '…' : clean
}

export type Card = {
  label: string
  title: string
  facts: string[]
  tone?: number
  design?: ReturnType<typeof coverDesign>
}

export function eventCard(events: Listing[], slug: string): Card | undefined {
  const choice = eventBySlug(events, slug)
  if (!choice) return
  const { event } = choice
  return {
    label: [event.topic, event.type].filter((v) => v && v !== 'Other').join(' · ') || 'Event',
    title: event.title,
    facts: [
      postPreview(choice).description,
      [event.organizer, event.price === 0 ? 'Free' : ''].filter(Boolean).join(' · '),
    ].filter(Boolean),
    design: coverDesign(event.id),
  }
}

export function listingCard(events: Listing[], now: number, path: string): Card | undefined {
  const scope: Scope | undefined = listingAt(events, now, path)
  if (!scope) return
  const found = listingEvents(events, scope, now)
  return {
    label: found.length + (found.length === 1 ? ' upcoming event' : ' upcoming events'),
    title: listingHeading(scope),
    facts: [
      found
        .slice(0, 3)
        .map((event) => fit(event.title, 40))
        .join(' · '),
    ],
    tone: scope.topic ? 4 : 0,
  }
}

export const homeCard: Card = {
  label: 'Community event feed',
  title: 'Events in Linz and across Austria',
  facts: ['Meetups, workshops and conferences with dates, venues and registration deadlines'],
}

export function cardImage({ label, title, facts, tone = 0, design }: Card) {
  const background = design?.paper ?? tones[tone] ?? tones[0]
  const light = tone === 1 || tone === 2
  const ink = design?.ink ?? (light ? '#351838' : '#ffffff')
  const accent = design?.ink ?? (light ? '#351838' : '#efff99')
  const heading = fit(title, 90)
  const [small, medium, large] = design ? [48, 60, 78] : [60, 74, 92]
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 72,
        background,
        color: ink,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', fontSize: 34 }}>
        <svg width="56" height="56" viewBox="0 0 32 32" fill={accent}>
          <path d="M3 10H10L15 24 11.9 30ZM12 10h7l3 7-4 8ZM23 2h7l-6 13-3.5-8Z" />
          <circle cx="6" cy="5" r="3" />
        </svg>
        <div style={{ marginLeft: 18, display: 'flex' }}>Iventz</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            display: 'flex',
            fontSize: 30,
            color: accent,
            marginBottom: 18,
            maxWidth: design ? 760 : 1056,
          }}
        >
          {fit(label, 60)}
        </div>
        <div
          style={{
            display: 'flex',
            maxWidth: design ? 760 : 1056,
            fontSize: heading.length > 60 ? small : heading.length > 32 ? medium : large,
            overflowWrap: 'break-word',
            lineHeight: 1.08,
            letterSpacing: -2,
          }}
        >
          {heading}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', fontSize: 32, lineHeight: 1.35 }}>
        {facts.slice(0, 2).map((fact) => (
          <div key={fact} style={{ display: 'flex' }}>
            {fit(fact, 68)}
          </div>
        ))}
      </div>
      {design && (
        <div
          style={{
            display: 'flex',
            position: 'absolute',
            top: 132,
            right: 42,
            overflow: 'hidden',
            borderRadius: 28,
            border: '2px solid ' + ink + '66',
          }}
        >
          {coverSvg(design, 300)}
        </div>
      )}
    </div>,
    { ...size, headers: { 'cache-control': 'public, max-age=3600, s-maxage=3600' } },
  )
}
