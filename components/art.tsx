import Image from 'next/image'
import { useState } from 'react'

const names = ['Mira Novak', 'Sam Berger', 'Lena Kim', 'Tom Weber', 'Lea Wolf', 'Felix Mayer']
const palettes = [
  ['#512e30', '#f6b094', '#6046d9', '#ffc799'],
  ['#221f29', '#becbfc', '#24745c', '#ba744c'],
  ['#192232', '#b5d9c7', '#ffebe1', '#ffca98'],
  ['#673e26', '#f3d28b', '#404483', '#e8a16c'],
  ['#995032', '#badfe9', '#753753', '#ffe1b8'],
  ['#312641', '#f5c3cd', '#ca4c2d', '#dc9964'],
]
export function Avatar({ name, src }: { name: string; src?: string }) {
  const [failed, setFailed] = useState<string>()
  if (src && src !== failed)
    return (
      <span className="avatar" aria-hidden>
        <Image
          unoptimized
          width={320}
          height={320}
          alt=""
          src={src}
          onError={() => setFailed(src)}
        />
      </span>
    )
  const i = names.indexOf(name)
  if (i < 0) {
    const parts = name.trim().split(/\s+/)
    const letters = [parts[0], ...(parts.length > 1 ? [parts[parts.length - 1]] : [])]
      .map((p) => Array.from(p)[0])
      .join('')
      .toUpperCase()
    const hue = [220, 164, 262, 340, 23, 192][
      Array.from(name).reduce((h, c) => h + c.codePointAt(0)!, 0) % 6
    ]
    return (
      <span
        className="avatar"
        aria-hidden
        style={{
          background:
            'linear-gradient(140deg, hsl(' + hue + ' 84% 92%), hsl(' + (hue + 18) + ' 90% 82%))',
          color: 'hsl(' + hue + ' 72% 27%)',
        }}
      >
        {letters || '?'}
      </span>
    )
  }
  const [hair, bg, shirt, skin] = palettes[i]
  return (
    <span className="avatar" aria-hidden>
      <svg viewBox="0 0 64 64">
        <rect width="64" height="64" fill={bg} />
        {i % 2 === 0 ? (
          <g fill={hair}>
            <path d="M12 34Q10 9 21 8Q35 1 43 12Q51 16 51 42L54 53H9Z" />
            <circle cx="41" cy="12" r="9" />
          </g>
        ) : (
          <path d="M14 29Q9 8 21 10Q23 2 32 7Q46 2 49 14Q55 14 48 32Z" fill={hair} />
        )}
        <path d="M5 67Q8 48 31 48Q53 45 60 67" fill={shirt} />
        <g fill={skin}>
          <rect x="26" y="36" width="12" height="18" rx="6" />
          <ellipse cx="32" cy="30" rx="15" ry="18" />
          <circle cx="17" cy="31" r="4" />
          <circle cx="47" cy="31" r="4" />
        </g>
        <path
          d={
            i % 2 === 0
              ? 'M14 32Q10 10 30 10Q47 8 49 28Q40 26 35 17Q30 23 14 28Z'
              : 'M13 28Q12 9 32 9Q47 9 49 27L42 20Q32 25 23 20L17 28Z'
          }
          fill={hair}
        />
        <g fill="#241929">
          <ellipse cx="25.5" cy="31" rx="1.7" ry="2.5" />
          <ellipse cx="38.5" cy="31" rx="1.7" ry="2.5" />
        </g>
        <path
          d="M28 39q4 4 8 0"
          fill="none"
          stroke="#6c342f"
          strokeLinecap="round"
          strokeWidth="1.8"
        />
        {(i === 1 || i === 2) && (
          <g stroke="#282635" fill="none" strokeWidth="1.7">
            <circle cx="25" cy="31" r="6" />
            <circle cx="39" cy="31" r="6" />
            <path d="M31 30h2" />
          </g>
        )}
      </svg>
    </span>
  )
}

const swatches = ['#2747e3', '#f9be32', '#fc8673', '#192126', '#4b1f88']
export function Cover({ art, type }: { art: number; type: string }) {
  const index = swatches[art] ? art : 0
  return (
    <span className="cover" aria-hidden style={{ background: swatches[index] }}>
      <strong style={{ color: art === 1 || art === 2 ? '#351838' : '#efff99' }}>{type}</strong>
      <svg viewBox="0 0 150 150" preserveAspectRatio="xMidYMid slice" fill="none">
        {(index === 0 || index === 4) && (
          <>
            {Array.from({ length: 26 }, (_, i) => (
              <ellipse
                key={i}
                cx="75"
                cy="75"
                rx="67"
                ry={19 + i * 0.42}
                transform={'rotate(' + i * 7.1 + ' 75 75)'}
                stroke={index === 4 ? '#c8b8fc' : '#bcf2ff'}
                strokeWidth="1.25"
              />
            ))}
            <circle cx="75" cy="75" r="16" fill="#edff84" />
          </>
        )}
        {index === 1 && (
          <g transform="rotate(-20 75 75)">
            {Array.from({ length: 7 }, (_, i) => (
              <path
                key={i}
                transform={'translate(' + (i * 31 - 25) + ' 0)'}
                d="M0 -40h19v65l-24 24v10l24-24v70l-24 24v10l24-24v85h-19v-41l-21 21v-45l21-21V86l-21 21V54l21-21Z"
                fill={i % 2 ? '#fc5125' : '#23211b'}
              />
            ))}
          </g>
        )}
        {index === 2 && (
          <>
            {Array.from({ length: 18 }, (_, i) => (
              <path
                key={i}
                d={`M-50 ${27 + i * 6} Q15 ${-70 + i * 9} 66 ${60 + i * 5} T198 ${8 + i * 7}`}
                stroke="#461a50"
                strokeWidth="3"
              />
            ))}
            <circle cx="101" cy="46" r="24" fill="#fff0be" />
          </>
        )}
        {index === 3 &&
          Array.from({ length: 22 }, (_, i) => (
            <rect
              key={i}
              x={16 + i * 1.65}
              y={16 + i * 1.65}
              width={118 - i * 3.3}
              height={118 - i * 3.3}
              rx="8"
              transform={'rotate(' + i * 4.2 + ' 75 75)'}
              stroke={i % 3 ? '#b7ff91' : '#7b94ff'}
              strokeWidth="1.6"
            />
          ))}
      </svg>
    </span>
  )
}
