import Link from 'next/link'

export default function NotFound() {
  return (
    <main id="main-content" className="empty justify-center">
      <h1>Page not found</h1>
      <p className="helper">This link may be outdated or incomplete.</p>
      <Link href="/" className="primary">
        Back to Iventz
      </Link>
    </main>
  )
}
