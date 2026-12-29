import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { isValid, parse } from 'ipaddr.js'
import { Temporal } from '@js-temporal/polyfill'
import { XMLParser, XMLValidator } from 'fast-xml-parser'
import { decodeHTML } from 'entities'
import { dayKey, shift, publicLink, type ImportDraft } from '../model'

export type Source = Omit<ImportDraft, 'method' | 'summary' | 'tags' | 'type' | 'topic'> & {
  body: string
  labels: string[]
  aliases: string[]
  conflict: boolean
}
type FeedSource = Source & { source: string }
const host = 'www.linztermine.at'
const maxBytes = 12 * 1024 * 1024
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  parseTagValue: false,
  parseAttributeValue: false,
  processEntities: false,
  isArray: (name) => ['event', 'tag', 'link', 'date'].includes(name),
})
type NodeText = string | { '#text'?: string }
type Raw = {
  '@id': string
  '@freeofcharge'?: string
  title: NodeText
  location: NodeText
  organizer?: NodeText
  date?: { '@dFrom': string; '@dTo'?: string }[]
  description?: NodeText
  tags?: { tag?: NodeText[] }
  links?: { link?: { url?: string }[] }
}

function plain(node?: NodeText) {
  const value = typeof node === 'string' ? node : node?.['#text']
  if (typeof value !== 'string') return ''
  return decodeHTML(decodeHTML(value))
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\bhttps?:\/\/\S+|\S+@\S+|\+?\d[\d ()/-]{7,}\d/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function vienna(value?: string) {
  if (!value || !/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d$/.test(value)) return null
  try {
    return Temporal.PlainDateTime.from(value)
      .toZonedDateTime('Europe/Vienna', { disambiguation: 'reject' })
      .toInstant()
      .toString()
  } catch {
    return null
  }
}

export function readLinz(bytes: Uint8Array) {
  if (bytes.byteLength > maxBytes) throw Error('Feed size')
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  if (/<!DOCTYPE|<!ENTITY/i.test(xml) || XMLValidator.validate(xml) !== true)
    throw Error('Invalid XML')
  const root = parser.parse(xml)
  const records: Raw[] = (root.events ?? root.eventExport)?.event
  if (!Array.isArray(records) || !records.length) throw Error('Unexpected feed')
  const result = new Map<string, FeedSource>()
  for (const raw of records) {
    const key = raw['@id']
    if (!/^[0-9]{1,12}$/.test(key)) continue
    const source = `https://www.linztermine.at/event/${key}`
    const title = plain(raw.title),
      venue = plain(raw.location)
    const row: FeedSource = result.get(source) ?? {
      source,
      city: 'Linz',
      title,
      venue,
      body: plain(raw.description).slice(0, 6000),
      organizer: plain(raw.organizer),
      labels: (raw.tags?.tag ?? []).map(plain).filter(Boolean).slice(0, 15),
      price: raw['@freeofcharge'] === '1' ? 0 : null,
      aliases: [],
      slots: [],
      conflict: false,
    }
    if (
      row.title !== title ||
      row.venue !== venue ||
      !venue ||
      !title ||
      title.length > 300 ||
      venue.length > 240
    )
      row.conflict = true
    for (const item of raw.links?.link ?? []) {
      const alias = typeof item.url === 'string' && publicLink(decodeHTML(item.url))
      if (alias && alias !== source && new URL(alias).pathname !== '/') row.aliases.push(alias)
    }
    for (const date of raw.date ?? []) {
      const start = vienna(date['@dFrom']),
        end = vienna(date['@dTo'])
      if (!start || (date['@dTo'] && (!end || Date.parse(end) < Date.parse(start)))) {
        row.conflict = true
        continue
      }
      const old = row.slots.find((s) => s.start === start)
      const until = end === start ? null : end
      if (!old) row.slots.push({ start, end: until })
      else if (old.end !== until) row.conflict = true
    }
    result.set(source, row)
  }
  if (!result.size) throw Error('No records')
  for (const row of result.values()) row.slots.sort((a, b) => a.start.localeCompare(b.start))
  return [...result.values()]
}

// Only routable IPv4 destinations. The XML adapter uses a fixed host.
export function publicAddress(ip: string) {
  return isValid(ip) && parse(ip).kind() === 'ipv4' && parse(ip).range() === 'unicast'
}
async function download(day: string) {
  const signal = AbortSignal.timeout(18000)
  const ips = await lookup(host, { family: 4, all: true })
  if (!ips.length || ips.some((x) => !publicAddress(x.address))) throw Error('Invalid address')
  const from = day + ' 00:00:00',
    until = shift(day, 27) + ' 23:59:59'
  const path =
    '/schnittstelle/downloads/events_xml.php?lt_datefrom=' +
    encodeURIComponent(from) +
    '&lt_dateuntil=' +
    encodeURIComponent(until)
  return new Promise<Buffer>((resolve, reject) => {
    const req = request(
      {
        host,
        servername: host,
        port: 443,
        path,
        signal,
        agent: false,
        family: 4,
        lookup: (_name, _opts, cb) => cb(null, ips[0].address, 4),
        headers: { accept: 'application/xml, text/xml', 'accept-encoding': 'identity' },
      },
      (res) => {
        if (
          res.statusCode !== 200 ||
          !/^(text|application)\/xml\b/i.test(res.headers['content-type'] ?? '') ||
          Number(res.headers['content-length']) > maxBytes
        ) {
          res.destroy()
          reject(Error('Unavailable feed'))
          return
        }
        const chunks: Buffer[] = []
        let size = 0
        res.on('error', reject)
        res.on('data', (chunk: Buffer) => {
          size += chunk.length
          if (size > maxBytes) {
            res.destroy(Error('Feed size'))
            return
          }
          chunks.push(chunk)
        })
        res.on('end', () => resolve(Buffer.concat(chunks)))
      },
    )
    req.on('error', reject)
    req.end()
  })
}

let cache: { day: string; expires: number; data: Promise<FeedSource[]> } | undefined
export function loadLinz(now = Date.now()) {
  const day = dayKey(new Date(now))
  if (cache?.day === day && cache.expires > now) return cache.data
  const data = download(day).then(readLinz)
  cache = { day, expires: now + 15 * 60_000, data }
  void data.catch(() => {
    if (cache?.data === data) cache.expires = Date.now() + 60_000
  })
  return data
}
