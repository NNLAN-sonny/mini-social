import { useEffect, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { useLocation } from 'react-router'

/** Route feedback waits for visible queries' first result, excluding cover images. */
export function RouteProgress({ checkingSession }: { checkingSession: boolean }) {
  const location = useLocation()
  const pending = useIsFetching({ predicate: query =>
    query.getObserversCount() > 0 && query.state.data === undefined
      && !String(query.queryKey[0]).includes('cover'),
  })
  const route = location.pathname + location.search + location.hash
  const [transition, setTransition] = useState({ route, complete: false })

  useEffect(() => {
    setTransition({ route, complete: false })
  }, [route])

  useEffect(() => {
    if (checkingSession || pending > 0) return
    const timer = window.setTimeout(() => setTransition(current =>
      current.route === route ? { route, complete: true } : current), 250)
    return () => window.clearTimeout(timer)
  }, [route, checkingSession, pending])

  const complete = transition.route === route && transition.complete
  return <div key={route} className={`route-progress${complete ? ' route-progress-complete' : ''}`} aria-hidden="true">
    <div className="route-progress-line" />
  </div>
}
