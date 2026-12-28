/** Constructing the gate is local only. Calls share one in-flight request and retry the same ID. */
export function createDraftGate<T>(id: string, create: (id: string) => Promise<T>) {
  let request: Promise<T> | undefined
  let result: T | undefined
  let state: 'idle' | 'creating' | 'ready' | 'error' = 'idle'
  return {
    id,
    get state() { return state },
    ensure(): Promise<T> {
      if (state === 'ready') return Promise.resolve(result!)
      if (request) return request
      state = 'creating'
      request = Promise.resolve().then(() => create(id)).then(value => {
        result = value; state = 'ready'; return value
      }, error => {
        state = 'error'; request = undefined; throw error
      })
      return request
    },
  }
}
