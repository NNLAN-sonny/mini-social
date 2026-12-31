import { authAction } from './auth-actions.ts'
import { fileAction } from './files.ts'

type Environment = { url: string; key: string; origins: string[]; serviceKey?: string; fileValidationMode?: string }
type Dependencies = { fetch?: typeof fetch }

export function createHandler(env: Environment, dependencies: Dependencies = {}) {
  const request = dependencies.fetch ?? fetch
  const base = env.url.replace(/\/$/, '')
  return async (req: Request): Promise<Response> => {
    const started = performance.now()
    const timings: Record<string, number> = {}
    const timedRequest = async (name: string, url: string, init: RequestInit) => {
      const start = performance.now()
      try {
        const response = await request(url, init)
        const bytes = await response.arrayBuffer()
        return new Response(response.status === 204 ? null : bytes, {status: response.status, headers: response.headers})
      } finally { timings[name] = (timings[name] ?? 0) + performance.now() - start }
    }
    const handle = async (): Promise<Response> => {
    const origin = req.headers.get('origin')
    const headers = new Headers({ 'Cache-Control': 'private, no-store', Vary: 'Origin' })
    if (origin && !env.origins.includes(origin)) return new Response(null, { status: 403, headers })
    if (origin) headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Headers', 'authorization, apikey, content-type, idempotency-key')
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
    headers.set('Access-Control-Expose-Headers', 'Content-Disposition, Retry-After, Server-Timing')
    const json = (body: unknown, status = 200) => {
      const h = new Headers(headers)
      h.set('Content-Type', 'application/json; charset=utf-8')
      return new Response(JSON.stringify(body), { status, headers: h })
    }
    const problem = (status: number, code: string) => json({ status, code, title: code }, status)
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return problem(405, 'method_not_allowed')
    const authorization = req.headers.get('authorization')
    if (!authorization?.startsWith('Bearer ') || authorization.length > 16384) return problem(401, 'session_invalid')
    const url = new URL(req.url)
    // Hosted routing may strip /functions/v1 before invoking the function.
    const marker = ['/functions/v1/api/', '/api/'].find(prefix => url.pathname.startsWith(prefix))
    if (!marker) return problem(404, 'not_found')
    const path = url.pathname.slice(marker.length)
    if (!path || path.includes('..') || path.includes('%')) return problem(404, 'not_found')
    if (/^questions\/uploads(?:\/|$)/.test(path) || /^files\//.test(path) || /^admin\/articles\/[1-9][0-9]*\/attachments(?:\/|$)/.test(path)) {
      try {
        const response = await fileAction(req, path, env, request)
        const merged = new Headers(response.headers)
        headers.forEach((value, key) => merged.set(key, value))
        return new Response(response.body, { status: response.status, headers: merged })
      } catch { return problem(503, 'storage_unavailable') }
    }
    let body: unknown = null
    if (req.method !== 'GET') {
      // This gateway handles JSON only. Files need a separate bounded streaming route.
      if (req.headers.get('content-type') && !req.headers.get('content-type')!.startsWith('application/json')) return problem(415, 'unsupported_media_type')
      const reader = req.body?.getReader()
      const chunks: Uint8Array[] = []
      let size = 0
      if (reader) {
        while (true) {
          const part = await reader.read()
          if (part.done) break
          size += part.value.byteLength
          if (size > 1_048_576) { await reader.cancel(); return problem(413, 'body_too_large') }
          chunks.push(part.value)
        }
      }
      if (size) {
        const bytes = new Uint8Array(size)
        let offset = 0
        for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
        try { body = JSON.parse(new TextDecoder().decode(bytes)) }
        catch { return problem(400, 'invalid_json') }
        if (!body || Array.isArray(body) || typeof body !== 'object') return problem(400, 'invalid_json')
      }
    }
    try {
      // Do not trust claims decoded by the browser or the platform check alone.
      const auth = await timedRequest('auth', base + '/auth/v1/user', {
        headers: { apikey: env.key, Authorization: authorization }, signal: AbortSignal.timeout(15000),
      })
      if (auth.status === 401 || auth.status === 403) return problem(401, 'session_invalid')
      if (!auth.ok) return problem(503, 'auth_unavailable')
      if (path === 'auth/change-password' || path === 'admin/users' && req.method === 'POST' || /\/reset-password$/.test(path)) {
        const identity = await auth.json() as { id: string }
        const rpc = async (method: string, route: string, value?: unknown) => {
          const raw = await timedRequest('rpc', base + '/rest/v1/rpc/mini_social_api', {
            method: 'POST', headers: { apikey: env.key, Authorization: authorization, 'Content-Type': 'application/json' },
            body: JSON.stringify({ p_method: method, p_path: route, p_query: {}, p_body: value ?? null }), signal: AbortSignal.timeout(15000),
          })
          if (!raw.ok) {
            const error = await raw.json().catch(() => ({})) as { code?: string; message?: string }
            const status = ({ PT401: 401, PT403: 403, PT404: 404, PT405: 405, PT409: 409, PT422: 422 } as Record<string, number>)[error.code ?? ''] ?? 503
            return Response.json({ status, code: status === 503 ? 'database_unavailable' : error.message }, { status })
          }
          const result = await raw.json() as { status: number; body: unknown }
          return Response.json(result.body, { status: result.status })
        }
        const action = await authAction(env, request, rpc, authorization, identity.id, req.method, path, body)
        if (action) return json(await action.json(), action.status)
      }
      const query: Record<string, string> = Object.create(null)
      for (const [key, value] of url.searchParams) {
        if (key in query) return problem(422, 'duplicate_filter')
        query[key] = value
      }
      const response = await timedRequest('rpc', base + '/rest/v1/rpc/mini_social_api', {
        method: 'POST',
        headers: { apikey: env.key, Authorization: authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_method: req.method, p_path: path, p_query: query, p_body: body, p_key: req.headers.get('idempotency-key') }),
        signal: AbortSignal.timeout(15000),
      })
      if (!response.ok) {
        const error = await response.json().catch(() => ({})) as { code?: string; message?: string }
        const statuses: Record<string, number> = { PT401: 401, PT403: 403, PT404: 404, PT405: 405, PT409: 409, PT422: 422, PT429: 429, PT501: 501 }
        const status = error.code ? statuses[error.code] : undefined
        return problem(status ?? 503, status ? error.message ?? 'request_failed' : 'database_unavailable')
      }
      const result = await response.json() as { status: number; body: unknown }
      if (![200, 201, 204, 400, 401, 403, 404, 409, 410, 422, 429, 501].includes(result.status)) return problem(503, 'invalid_upstream_response')
      return result.status === 204 ? new Response(null, { status: 204, headers }) : json(result.body, result.status)
    } catch {
      // Never return upstream errors, query values, tokens, or schema names.
      return problem(503, 'service_unavailable')
    }
    }
    const response = await handle()
    timings.edge = performance.now() - started
    const measuredHeaders = new Headers(response.headers)
    measuredHeaders.set('Server-Timing', Object.entries(timings).map(([name, duration]) => `${name};dur=${duration.toFixed(1)}`).join(', '))
    return new Response(response.body, {status: response.status, headers: measuredHeaders})
  }
}
