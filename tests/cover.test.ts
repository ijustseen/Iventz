import assert from 'node:assert/strict'
import test from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { coverDesign, coverSvg } from '../lib/cover'
import { samples } from '../lib/samples'
import { eventCard } from '../lib/og'
import { eventPath } from '../lib/discovery'
import { currentTheme } from '../lib/preferences'

test('procedural covers are deterministic, varied and self-contained', () => {
  const pictures = new Set<string>()
  const motifs = new Set<number>()
  const palettes = new Set<string>()
  for (let n = 0; n < 120; n++) {
    const id = '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
    const design = coverDesign(id)
    const svg = renderToStaticMarkup(coverSvg(design))
    assert.equal(renderToStaticMarkup(coverSvg(coverDesign(id))), svg)
    assert.doesNotMatch(svg, /NaN|Infinity|undefined|href=|<script/)
    pictures.add(svg)
    motifs.add(design.motif)
    palettes.add(design.paper)
  }
  assert.equal(pictures.size, 120)
  assert.equal(motifs.size, 6)
  assert.equal(palettes.size, 12)
})

test('sharing any date of the same event uses its original cover', () => {
  const { events } = samples(Date.now())
  assert.equal(new Set(events.map((item) => coverDesign(item.id).motif)).size, 6)
  const event = events[0]
  for (const slot of event.slots) {
    const slug = eventPath({ event, slot }).split('/').pop()!
    assert.deepEqual(eventCard(events, slug)?.design, coverDesign(event.id))
  }
})

test('unrecognized or missing theme preferences follow the device', () => {
  assert.equal(currentTheme('light'), 'light')
  assert.equal(currentTheme('dark'), 'dark')
  assert.equal(currentTheme('neon'), 'system')
  assert.equal(currentTheme(), 'system')
})
