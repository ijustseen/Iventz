import { useState } from 'react'
import { Award, Check, Compass, MapPinned, Heart, Layers, Sparkles } from 'lucide-react'
import { communityBadges } from '@/lib/badges'
import type { Listing } from '@/lib/model'
import { Modal } from './dialogs'
import { useI18n } from './i18n'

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
  const { t } = useI18n()
  const x = t.badges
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
              title={x[b.id].rule}
              aria-haspopup="dialog"
              onClick={() => show(true)}
            >
              <Icon size={14} />
              {x[b.id].name}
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
            <Award size={15} /> {x.all} · {earned.length}/{badges.length}
          </button>
        )}
      </div>
      {open && (
        <Modal title={owner ? x.mine : x.community} close={() => show(false)}>
          <p className="helper">{x.hint}</p>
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
                      <strong>{x[b.id].name}</strong>
                      {done ? (
                        <span>
                          <Check size={14} /> {x.earned}
                        </span>
                      ) : (
                        <small>
                          {b.value} / {b.goal}
                        </small>
                      )}
                    </div>
                    <p className="helper">{x[b.id].rule}</p>
                    {!done && <progress aria-label={x[b.id].name} value={b.value} max={b.goal} />}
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
