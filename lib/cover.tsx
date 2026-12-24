// The first two inks are also the background and text on narrow cards.
const palettes = [
  ['#283dd3', '#f4ffbd', '#a6dcff', '#ff6545'],
  ['#ffbd32', '#35213e', '#ff6235', '#fff3cb'],
  ['#162f2c', '#ccff71', '#41baa6', '#ffb7d5'],
  ['#f8b0ce', '#4b1e61', '#fb5440', '#fff5c3'],
  ['#4b1b93', '#fff2d6', '#ad8cff', '#ff854e'],
  ['#fc6748', '#301447', '#ffb4de', '#fff08a'],
  ['#9cdde6', '#103161', '#137d9b', '#fff098'],
  ['#24243b', '#ffc9ee', '#7989fc', '#e2fc72'],
  ['#c3ee68', '#13392f', '#29a57c', '#fff8da'],
  ['#ffeacc', '#201d5a', '#ff6d42', '#79bbe3'],
  ['#2055b5', '#fff7df', '#61c5cc', '#ffdc51'],
  ['#d6c1ff', '#421c76', '#7264e9', '#fffa8f'],
] as const

// A stable seed keeps every session of a post identical across SSR, hydration and previews.
// Mix the whole ID: fixture IDs and time-ordered IDs can differ only at one end.
export function coverDesign(id: string) {
  let seed = 2166136261
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619)
  // Take the silhouette from the original hash, independently of the palette and geometry.
  const motif = (seed >>> 0) % 6
  function pick(max: number) {
    seed = (seed + 0x6d2b79f5) | 0
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value)
    return Math.floor((((value ^ (value >>> 14)) >>> 0) / 4294967296) * max)
  }
  const [paper, ink, secondary, accent] = palettes[pick(palettes.length)]
  return {
    paper,
    ink,
    secondary,
    accent,
    motif,
    rotation: pick(61) - 30,
    count: 7 + pick(8),
    x: 61 + pick(39),
    y: 54 + pick(41),
    radius: 21 + pick(16),
    mirror: pick(2) === 1,
  }
}

type Design = ReturnType<typeof coverDesign>
const repeat = (count: number, draw: (index: number) => React.ReactNode) =>
  Array.from({ length: count }, (_, i) => draw(i))

function pattern({ paper, ink, secondary, accent, motif, rotation, count, x, y, radius }: Design) {
  switch (motif) {
    case 0: // Sunset over rolling hills
      return (
        <g>
          <circle cx={x} cy={y - 11} r={radius + 9} fill={accent} />
          {repeat(9, (i) => (
            <path
              key={i}
              fill={i % 3 === 0 ? secondary : i % 3 === 1 ? ink : paper}
              d={`M-8 ${y + i * 10} Q${x / 2} ${y - 70 + i * 15} ${x} ${y + i * 10} T190 ${y - 22 + i * 8} V205 H-8Z`}
            />
          ))}
        </g>
      )
    case 1: // A cut-paper rosette with contrasting petals
      return (
        <g transform={`translate(${x} ${y}) rotate(${rotation})`}>
          {repeat(count, (i) => (
            <ellipse
              key={i}
              cy="-47"
              cx="0"
              ry={radius + 9}
              rx={Math.round(132 / count)}
              transform={`rotate(${Math.round((360 * i) / count)})`}
              fill={i % 3 === 0 ? ink : secondary}
            />
          ))}
          <circle r={radius} fill={accent} />
          <circle r={Math.round(radius / 2)} fill={ink} />
        </g>
      )
    case 2: // Orbit lines
      return (
        <g transform={`translate(${x} ${y}) rotate(${rotation})`}>
          {repeat(count * 2, (i) => (
            <ellipse
              key={i}
              rx={74 + (i % 3)}
              ry={radius + i / 2}
              cx="0"
              cy="0"
              fill="none"
              transform={`rotate(${Math.round((180 * i) / (count * 2))})`}
              stroke={i % 4 ? ink : secondary}
              strokeWidth="1.6"
            />
          ))}
          <circle r={radius - 8} fill={accent} />
        </g>
      )
    case 3: // Parallel bands turning a corner
      return (
        <g transform={`rotate(${rotation} 80 80)`}>
          {repeat(14, (i) => (
            <path
              key={i}
              d={`M${x - 8 - i * 11} 220 V${y} a${8 + i * 11} ${8 + i * 11} 0 0 1 ${8 + i * 11} -${8 + i * 11} H226`}
              stroke={[ink, secondary, accent, secondary][i % 4]}
              fill="none"
              strokeWidth={count / 2 + 2}
            />
          ))}
          <circle cx={x + radius} cy={y + radius} r={radius - 3} fill={accent} />
        </g>
      )
    case 4: // Stacked, twisting frames
      return (
        <g transform={`translate(${x} ${y}) rotate(${rotation})`}>
          {repeat(16, (i) => {
            const size = 92 - i * 5
            return (
              <rect
                key={i}
                x={-size}
                y={-size}
                width={2 * size}
                height={2 * size}
                rx={radius - 16}
                transform={`rotate(${(i * count) / 2})`}
                fill={i === 15 ? accent : [secondary, paper, ink, paper][i % 4]}
              />
            )
          })}
        </g>
      )
    default: // Rising sun and offset stripes
      return (
        <g transform={`rotate(${rotation} 80 80)`}>
          <circle cx={x} cy={y} r={radius + 33} fill={secondary} />
          <circle cx={x} cy={y} r={radius} fill={accent} />
          {repeat(12, (i) => (
            <path
              key={i}
              d={`M-60 ${y + 9 * i} H${x - 20} l40 -${count * 2} H215`}
              fill="none"
              stroke={i % 3 ? ink : paper}
              strokeWidth={5 + (i % 2)}
            />
          ))}
        </g>
      )
  }
}

// Return a plain SVG tree so the same drawing works in next/og and in the browser.
export function coverSvg(design: Design, size = 160) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 160 160"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect width="160" height="160" fill={design.paper} />
      <g transform={design.mirror ? 'translate(160 0) scale(-1 1)' : undefined}>
        {pattern(design)}
      </g>
    </svg>
  )
}
