import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import robotsParser from 'robots-parser'
import { publicLink, assistedSource } from '../model'
import { publicAddress } from './linz'

const agent = 'IventzBot'
const redirects = [301, 302, 303, 307, 308]
type Page = { status: number; body: string; location?: string }

// Some sites, including Luma, send robots.txt without a content type. Its
// rules still apply.
export function expectedType(url: URL, robots: boolean, mime: string) {
  if (robots)
    return (
      ['', 'text/plain'].includes(mime) || (url.pathname !== '/robots.txt' && mime === 'text/html')
    )
  return ['text/html', 'application/xhtml+xml', 'text/calendar'].includes(mime)
}

// Each request has its own TLS connection. Pin to one validated A record while
// retaining the original hostname for Host, SNI and certificate verification.
export async function read(
  url: URL,
  robots: boolean,
  signal: AbortSignal,
  resolve: (host: string) => Promise<{ address: string }[]> = (host) =>
    lookup(host, { family: 4, all: true }),
): Promise<Page> {
  const addresses = await resolve(url.hostname)
  if (!addresses.length || addresses.some((x) => !publicAddress(x.address))) throw Error('Address')
  signal.throwIfAborted()
  const limit = robots ? 512 * 1024 : 2 * 1024 * 1024
  return new Promise((resolve, reject) => {
    const req = request(
      {
        hostname: url.hostname,
        servername: url.hostname,
        port: 443,
        path: url.pathname + url.search,
        signal,
        agent: false,
        family: 4,
        lookup: (_name, _opts, cb) => cb(null, addresses[0].address, 4),
        headers: {
          'User-Agent': agent + '/1.0',
          Accept: robots ? 'text/plain' : 'text/html, application/xhtml+xml, text/calendar;q=0.9',
          'Accept-Encoding': 'identity',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0
        const headers = res.headers
        res.on('error', reject)
        if (status !== 200) {
          res.destroy()
          resolve({ status, body: '', location: headers.location })
          return
        }
        const mime = (headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
        if (
          !expectedType(url, robots, mime) ||
          (headers['content-encoding'] ?? 'identity') !== 'identity' ||
          (!robots &&
            /noindex|nosnippet|noarchive|none/i.test(String(headers['x-robots-tag'] ?? ''))) ||
          Number(headers['content-length']) > limit
        ) {
          res.destroy()
          reject(Error('Unsupported response'))
          return
        }
        const chunks: Buffer[] = []
        let size = 0
        res.on('data', (chunk: Buffer) => {
          size += chunk.length
          if (size > limit) res.destroy(Error('Response too large'))
          else chunks.push(chunk)
        })
        res.on('end', () => {
          if (!res.complete) return reject(Error('Truncated'))
          resolve({ status, body: Buffer.concat(chunks).toString('utf8') })
        })
      },
    )
    req.on('error', reject)
    req.end()
  })
}

type Transport = (url: URL, robots: boolean, signal: AbortSignal) => Promise<Page>
export async function loadPage(input: string, transport: Transport = read) {
  const signal = AbortSignal.timeout(10000)
  const rules = new Map<string, ReturnType<typeof robotsParser>>()
  async function load() {
    let next = input
    for (let hop = 0; hop <= 2; hop++) {
      const link = publicLink(next)
      if (!link || assistedSource(link)) throw Error('Restricted')
      const url = new URL(link)
      url.hash = ''
      let policy = rules.get(url.origin)
      if (!policy) {
        const robots = new URL('/robots.txt', url)
        let dest = robots
        let r = await transport(dest, true, signal)
        for (let i = 0; i < 3 && redirects.includes(r.status) && r.location; i++) {
          const target = publicLink(new URL(r.location, dest).href)
          if (!target || new URL(target).origin !== robots.origin)
            throw Error('Restricted rules redirect')
          dest = new URL(target)
          r = await transport(dest, true, signal)
        }
        if (![200, 404, 410].includes(r.status)) throw Error('Unavailable rules')
        // Some hosts redirect missing paths to their home page. Apply all
        // parseable robots directives, ignoring unrelated markup.
        const directives =
          r.status === 200
            ? r.body
                .split(/\r?\n/)
                .filter((line) => /^\s*(user-agent|disallow|allow|crawl-delay)\s*:/i.test(line))
            : []
        // Bound wildcard expansion in untrusted rules.
        if (directives.some((line) => line.length > 2048 || line.split('*').length > 4))
          throw Error('Complex rules')
        policy = robotsParser(robots.href, directives.join('\n'))
        rules.set(url.origin, policy)
      }
      if (policy.isAllowed(url.href, agent) !== true || policy.getCrawlDelay(agent))
        throw Error('Restricted')
      const page = await transport(url, false, signal)
      if (page.status === 200) return page.body
      if (!redirects.includes(page.status) || !page.location) throw Error('Unavailable')
      next = new URL(page.location, url).href
    }
    throw Error('Redirect limit')
  }
  return Promise.race([
    load(),
    new Promise<never>((_, reject) =>
      signal.addEventListener('abort', () => reject(Error('Timeout')), { once: true }),
    ),
  ])
}
