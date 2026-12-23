'use client'

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main id="main-content" className="empty justify-center">
      <h1>We couldn’t load this page</h1>
      <p className="helper">Please try again in a moment.</p>
      <button className="primary" onClick={() => retry()}>
        Try again
      </button>
    </main>
  )
}
