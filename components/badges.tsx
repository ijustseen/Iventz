import { useState } from 'react'
import { Award, Check, Compass, MapPinned, Heart, Layers, Sparkles } from 'lucide-react'
import { communityBadges } from '@/lib/badges'
import type { Listing } from '@/lib/model'
import { Modal } from './dialogs'

const icons = {
  first: Sparkles,
  cities: MapPinned,
  topics: Layers,
  curator: Compass,
  favorite: Heart,
}

export function ProfileBadges({
  posts,
  likes,
  owner,
}: {
  posts: Listing[]
  likes: number
  owner: boolean
}) {
  const [open, show] = useState(false)
  const badges = communityBadges(posts, likes)
  const earned = badges.filter((b) => b.value >= b.goal)
  if (!owner && !earned.length) return null
  return (
    <>
      <div className="badge-strip">
        {earned.map((b) => {
          const Icon = icons[b.id]
          return (
            <button
              type="button"
              className={'badge badge-' + b.id}
              key={b.id}
              title={b.rule}
              aria-haspopup="dialog"
              onClick={() => show(true)}
            >
              <Icon size={14} />
              {b.name}
            </button>
          )
        })}
        {owner && (
          <button
            type="button"
            className="badge-more"
            aria-haspopup="dialog"
            onClick={() => show(true)}
          >
            <Award size={15} /> All badges · {earned.length}/{badges.length}
          </button>
        )}
      </div>
      {open && (
        <Modal title={owner ? 'My badges' : 'Community badges'} close={() => show(false)}>
          <p className="helper">
            Badges update with public posts and likes. Each event counts once, even if it has
            several dates.
          </p>
          <ul className="badge-list">
            {(owner ? badges : earned).map((b) => {
              const Icon = icons[b.id]
              const done = b.value >= b.goal
              return (
                <li key={b.id}>
                  <span className={'badge badge-' + b.id}>
                    <Icon size={21} />
                  </span>
                  <div>
                    <div className="badge-heading">
                      <strong>{b.name}</strong>
                      {done ? (
                        <span>
                          <Check size={14} /> Earned
                        </span>
                      ) : (
                        <small>
                          {b.value} / {b.goal}
                        </small>
                      )}
                    </div>
                    <p className="helper">{b.rule}</p>
                    {!done && <progress aria-label={b.name} value={b.value} max={b.goal} />}
                  </div>
                </li>
              )
            })}
          </ul>
        </Modal>
      )}
    </>
  )
}
