export type ApiTiming = { kind: 'api'; route: string; method: string; status: number; totalMs: number; transport?: 'rpc'|'edge'|'local'; authMs?: number; rpcMs?: number; edgeMs?: number }
type UiTiming = { kind: 'ui'; route: string; totalMs: number }
type Sample = ApiTiming | UiTiming
const samples: Sample[] = []
const pending = new Map<string, number>()
function record(sample: Sample) {
  samples.push(sample)
  if (samples.length > 200) samples.shift()
}
// Memory only. Never retain tokens, query text, document content or user IDs.
export const performanceDiagnostics = {
  samples: () => samples.map(sample => ({...sample})),
  clear: () => {samples.length = 0; pending.clear()},
}
if (typeof window !== 'undefined') Object.assign(window, {vacomPerformance: performanceDiagnostics})

export async function measureApi(path: string, init: RequestInit | undefined, operation: () => Promise<Response>) {
  const route = path.split('?')[0].replace(/\/[0-9]+(?=\/|$)/g, '/:code')
  // Measure JSON article lists/details/publication, not streaming files.
  if (!/^(auth\/me|(admin\/)?articles(?:\/\d+(?:\/publish)?)?)$/.test(path.split('?')[0])) return operation()
  const start = performance.now()
  try {
    const response = await operation()
    const server = response.headers.get('Server-Timing') ?? ''
    const duration = (name: string) => {
      const value = server.match(new RegExp('(?:^|,\\s*)' + name + ';dur=([0-9.]+)'))?.[1]
      return value === undefined ? undefined : Number(value)
    }
    // Observe completion without delaying consumption of the original response.
    void response.clone().arrayBuffer().then(() => record({kind: 'api', route, method: init?.method ?? 'GET', status: response.status,
      totalMs: performance.now() - start, transport: response.headers.get('X-Vacom-Transport')==='rpc'?'rpc':response.headers.get('X-Vacom-Transport')==='local'?'local':'edge', authMs: duration('auth'), rpcMs: duration('rpc'), edgeMs: duration('edge')})).catch(() => {})
    return response
  } catch (error) {
    record({kind: 'api', route, method: init?.method ?? 'GET', status: 0, totalMs: performance.now() - start})
    throw error
  }
}
export function beginUiTiming(name: string) {pending.set(name, performance.now())}
export function finishUiTiming(name: string) {
  const start = pending.get(name)
  if (start === undefined) return
  pending.delete(name)
  requestAnimationFrame(() => requestAnimationFrame(() => record({kind: 'ui', route: name, totalMs: performance.now() - start})))
}
export function cancelUiTiming(name: string) {pending.delete(name)}
