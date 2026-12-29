import { cardImage, homeCard } from '@/lib/og'

export { contentType, size } from '@/lib/og'
export const alt = 'Iventz · Find local and online events'

export default function Image() {
  return cardImage(homeCard)
}
