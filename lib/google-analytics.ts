export function measurementId(value = '') {
  return /^G-[A-Z0-9]{10}$/.test(value) ? value : ''
}

export const googleId = measurementId(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID)

// Return fixed public page groups only. Never copy user-controlled URLs or titles to GA.
export function analyticsPage({ pathname, searchParams }: URL) {
  if (
    ['code', 'access_token', 'member', 'token_hash', 'error'].some((key) => searchParams.has(key))
  )
    return null
  if (pathname === '/') {
    const view = searchParams.get('view')
    if (!view || view === 'feed') return { path: '/', title: 'Feed' }
    if (view === 'search') return { path: '/?view=search', title: 'Search' }
    return null
  }
  if (/^\/events\/in\/[^/]+$/.test(pathname)) return { path: '/events/in', title: 'City' }
  if (/^\/events\/topic\/[^/]+(?:\/in\/[^/]+)?$/.test(pathname))
    return { path: '/events/topic', title: 'Topic' }
  if (/^\/events\/[^/]+$/.test(pathname)) return { path: '/events/detail', title: 'Event' }
  return null
}
