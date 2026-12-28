// In-memory freshness only; never persist a role/profile as proof of authentication.
export function createSessionCheckGate(ttlMs = 30_000, now = Date.now) {
  let verifiedAt: number | undefined
  let pending: {controller: AbortController; promise: Promise<void>} | undefined
  return {
    verified() { verifiedAt = now() },
    invalidate() {
      verifiedAt = undefined
      const previous = pending
      pending = undefined
      previous?.controller.abort()
    },
    run(force: boolean, operation: (signal: AbortSignal) => Promise<void>): Promise<void> {
      if (pending) return pending.promise
      if (!force && verifiedAt !== undefined && now() - verifiedAt >= 0 && now() - verifiedAt < ttlMs) return Promise.resolve()
      const flight = {controller: new AbortController(), promise: Promise.resolve()}
      flight.promise = Promise.resolve().then(() => operation(flight.controller.signal)).finally(() => {
        if (pending === flight) pending = undefined
      })
      pending = flight
      return flight.promise
    },
  }
}

// Bound the complete check, including a shared token refresh and response body.
export function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => {signal.removeEventListener('abort', abort);reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))}
    if (signal.aborted) abort()
    else signal.addEventListener('abort', abort, {once:true})
    operation.then(value => {signal.removeEventListener('abort', abort);resolve(value)}, error => {signal.removeEventListener('abort', abort);reject(error)})
  })
}

type CacheIdentity = {mode: string; remoteStatus: string; remoteUser?: {id: string; role: string; mustChangePassword: boolean}}
export function shouldClearSessionCache(next: CacheIdentity, previous: CacheIdentity) {
  return next.mode !== previous.mode || next.remoteUser?.id !== previous.remoteUser?.id ||
    next.remoteUser?.role !== previous.remoteUser?.role || next.remoteUser?.mustChangePassword !== previous.remoteUser?.mustChangePassword ||
    (next.remoteStatus !== previous.remoteStatus && ['signed-out', 'change-password'].includes(next.remoteStatus))
}
