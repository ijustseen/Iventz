import { cardImage, homeCard } from '@/lib/og'

export { contentType, size } from '@/lib/og'
export const alt = 'Iventz · Events in Linz and across Austria'

export default function Image() {
  return cardImage(homeCard)
}
