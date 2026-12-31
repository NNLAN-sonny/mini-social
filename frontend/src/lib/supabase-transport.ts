type Config = { url: string; key: string; dataTransport?: string; timeoutMs?: number }
type Token = { access_token: string; refresh_token: string; expires_in: number }
type Session = Token & { expiresAt: number }

// Only application RPC routes. Files and privileged Auth workflows always stay on Edge.
export function supportsDirectRpc(path: string, method: string) {
  if(path==='me/profile' && (method==='GET'||method==='PATCH'))return true
  if (method === 'GET' && /^articles\/[1-9][0-9]*\/questions$/.test(path)) return true
  if ((method === 'GET' || method === 'PUT') && /^admin\/articles\/[1-9][0-9]*\/questions$/.test(path)) return true
  if (method === 'GET' && /^questions(?:\/[1-9][0-9]*(?:\/articles)?)?$/.test(path)) return true
  if (method === 'POST' && path === 'questions') return true
  if (method === 'GET') return /^(auth\/me|articles(?:\/(?:by-code\/)?[1-9][0-9]*)?|search|catalog|article-types|admin\/articles(?:\/[1-9][0-9]*(?:\/revisions(?:\/[0-9a-f-]+)?)?)?|admin\/(?:catalog\/(?:products|modules|tags|article-types)|search-aliases)|admin\/users)$/.test(path)
  if (method === 'POST') return /^(auth\/logout|admin\/articles(?:\/[1-9][0-9]*\/(?:publish|archive|pin|unpin|draft\/(?:from-current|from-revision\/[0-9a-f-]+|convert)))?|admin\/(?:catalog\/(?:products|modules|tags|article-types)|search-aliases)|admin\/users\/[0-9a-f-]+\/(?:enable|disable))$/.test(path)
  if (method === 'PUT' || method === 'DELETE') return /^admin\/articles\/[1-9][0-9]*\/draft$/.test(path)
  if (method === 'PATCH') return /^admin\/(?:users\/[0-9a-f-]+|(?:catalog\/(?:products|modules|tags|article-types)|search-aliases)\/[A-Za-z0-9_-]+)$/.test(path)
  return false
}

function waitForSignal<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => {signal.removeEventListener('abort', abort);reject(signal.reason)}
    if (signal.aborted) abort()
    else signal.addEventListener('abort', abort, {once:true})
    operation.then(value => {signal.removeEventListener('abort', abort);resolve(value)}, error => {signal.removeEventListener('abort', abort);reject(error)})
  })
}

// Native fetch only: no new dependency. Persist session in localStorage so reloads and reopened tabs stay signed in.
export function createSupabaseTransport(config: Config, request: typeof fetch = fetch) {
  const url = new URL(config.url)
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Supabase requires HTTPS')
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Invalid Supabase project URL')
  if (!config.key.startsWith('sb_publishable_')) throw new Error('Use a Supabase publishable key; secret/service-role keys are forbidden')
  const base = url.origin
  const transport = config.dataTransport ?? 'edge'
  if (!['edge','rpc-read','rpc'].includes(transport)) throw new Error('Invalid data transport')
  const timeoutMs = config.timeoutMs ?? 15_000
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('Invalid request timeout')
  const storageKey = 'vacom.supabase.session.' + base
  let session: Session | undefined = loadStoredSession()
  let revision = 0
  let refreshing: Promise<void> | undefined
  const problem = (status: number, code: string) => Response.json({ status, code, title: code }, { status, headers:{'X-Vacom-Transport':'local'} })

  function loadStoredSession(): Session | undefined {
    try {
      const storage = typeof window !== 'undefined' ? window.localStorage : undefined
      const raw = storage?.getItem(storageKey)
      if (!raw) return undefined
      const parsed = JSON.parse(raw) as Partial<Session>
      if (
        typeof parsed.access_token === 'string' &&
        typeof parsed.refresh_token === 'string' &&
        typeof parsed.expires_in === 'number' &&
        Number.isFinite(parsed.expiresAt)
      ) {
        return parsed as Session
      }
    } catch {
      // Ignore storage access or JSON parse errors
    }
    return undefined
  }

  function setSession(next?: Session) {
    session = next
    try {
      const storage = typeof window !== 'undefined' ? window.localStorage : undefined
      if (!storage) return
      if (next) storage.setItem(storageKey, JSON.stringify(next))
      else storage.removeItem(storageKey)
    } catch {
      // Ignore storage quota or privacy mode errors
    }
  }

  async function auth(path: string, body?: object, token?: string) {
    const headers = new Headers({ apikey: config.key })
    if (body) headers.set('Content-Type', 'application/json')
    if (token) headers.set('Authorization', 'Bearer ' + token)
    return request(base + '/auth/v1/' + path, {
      method: 'POST', headers, body: body ? JSON.stringify(body) : undefined,
      credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000),
    })
  }
  function readSession(value: Token): Session {
    if (!value.access_token || !value.refresh_token || !Number.isFinite(value.expires_in) || value.expires_in <= 0) throw new Error('Invalid Auth response')
    return { ...value, expiresAt: Date.now() + value.expires_in * 1000 }
  }
  async function token() {
    if (!session) return undefined
    if (session.expiresAt - Date.now() > 30000) return session.access_token
    if (!refreshing) {
      const current = session
      const generation = revision
      refreshing = (async () => {
        const response = await auth('token?grant_type=refresh_token', { refresh_token: current.refresh_token })
        if (generation !== revision) return
        if (!response.ok) {
          if (response.status === 400 || response.status === 401 || response.status === 403) { setSession(undefined); revision++; return }
          throw new Error('Session refresh failed')
        }
        const value = readSession(await response.json())
        if (generation === revision) setSession(value)
      })().finally(() => { refreshing = undefined })
    }
    await refreshing
    return session?.access_token
  }

  async function api(path: string, init?: RequestInit) {
    if (/^([a-z]+:|\/)/i.test(path) || path.includes('..') || path.includes('#')) throw new Error('Invalid API path')
    const method = (init?.method ?? 'GET').toUpperCase()
    const route = path.split('?')[0]
    const direct = transport !== 'edge' && (transport === 'rpc' || method === 'GET') && supportsDirectRpc(route, method)
    const signal = init?.signal ? (direct ? AbortSignal.any([init.signal, AbortSignal.timeout(timeoutMs)]) : init.signal) : AbortSignal.timeout(timeoutMs)
    signal.throwIfAborted()
    const generation = revision
    const accessToken = await waitForSignal(token(), signal)
    signal.throwIfAborted()
    if (!accessToken || generation !== revision) return problem(401, 'session_invalid')
    const headers = new Headers(init?.headers)
    headers.set('apikey', config.key)
    headers.set('Authorization', 'Bearer ' + accessToken)
    if (!direct) return request(base + '/functions/v1/api/' + path, { ...init, headers, signal, credentials: 'omit', cache: 'no-store' })
    const query: Record<string, string> = Object.create(null)
    for (const [key, value] of new URL(path, base + '/').searchParams) {
      if (key in query) return problem(422, 'duplicate_filter')
      query[key] = value
    }
    let body: unknown = null
    if (init?.body != null) {
      if (typeof init.body !== 'string' || (headers.has('Content-Type') && !headers.get('Content-Type')!.startsWith('application/json'))) return problem(415, 'unsupported_media_type')
      try { body = JSON.parse(init.body) } catch { return problem(400, 'invalid_json') }
      if (!body || Array.isArray(body) || typeof body !== 'object') return problem(400, 'invalid_json')
    }
    headers.set('Content-Type', 'application/json')
    const response = await request(base + '/rest/v1/rpc/mini_social_api', {
      method: 'POST', headers, credentials: 'omit', cache: 'no-store', signal,
      body: JSON.stringify({p_method: method, p_path: route, p_query: query, p_body: body, p_key: headers.get('Idempotency-Key')}),
    })
    return waitForSignal(normalizeRpcResponse(response), signal)
  }

  async function normalizeRpcResponse(response: Response): Promise<Response> {
    const metadata = new Headers({'Cache-Control':'private, no-store','X-Vacom-Transport':'rpc'})
    const retryAfter = response.headers.get('Retry-After')
    if (retryAfter) metadata.set('Retry-After', retryAfter)
    const failure = (status: number, code: string) => Response.json({status,code,title:code},{status,headers:metadata})
    let value: unknown
    try {value = await response.json()} catch {
      if (response.status===401) return failure(401,'session_invalid')
      if (response.status===403) return failure(403,'access_denied')
      if (response.status===429) return failure(429,'rate_limited')
      return failure(503,'invalid_upstream_response')
    }
    if (!response.ok) {
      const error = value as {code?:string;message?:string} | null
      const statuses: Record<string,number> = {PT400:400,PT401:401,PT403:403,PT404:404,PT405:405,PT409:409,PT410:410,PT422:422,PT429:429,PT501:501}
      const status = statuses[error?.code ?? '']
      if (status) return failure(status, typeof error?.message==='string' && /^[a-z][a-z0-9_]{0,99}$/.test(error.message) ? error.message : 'request_failed')
      if (response.status===401) return failure(401,'session_invalid')
      if (response.status===403) return failure(403,'access_denied')
      if (response.status===429) return failure(429,'rate_limited')
      return failure(503,'database_unavailable')
    }
    const result = value as {status?:number;body?:unknown} | null
    if (!result || ![200,201,204,400,401,403,404,405,409,410,422,429,501].includes(result.status ?? 0) || !Object.hasOwn(result,'body')) return failure(503,'invalid_upstream_response')
    return result.status===204 ? new Response(null,{status:204,headers:metadata}) : Response.json(result.body,{status:result.status,headers:metadata})
  }

  async function login(body: object) {
    const input = body as { loginName?: string; password?: string }
    const generation = ++revision
    setSession(undefined)
    const response = await auth('token?grant_type=password', { email: input.loginName?.trim(), password: input.password }).catch(() => undefined)
    if (!response) return problem(503, 'auth_connection_failed')
    if (!response.ok) return problem(response.status === 429 ? 429 : response.status >= 500 ? 503 : 401, 'login_failed')
    const value = readSession(await response.json())
    if (generation !== revision) return problem(401, 'session_invalid')
    setSession(value)
    try {
      const me = await api('auth/me', {signal: AbortSignal.timeout(10_000)})
      if (generation !== revision) return problem(401, 'session_invalid')
      if (!me.ok) {
        setSession(undefined)
        await auth('logout?scope=local', undefined, value.access_token).catch(() => undefined)
        return problem(me.status >= 500 ? 503 : 403, me.status >= 500 ? 'application_service_unavailable' : 'application_session_failed')
      }
      const user = await me.json() as { mustChangePassword: boolean }
      return Response.json({ user, mustChangePassword: user.mustChangePassword })
    } catch {
      if (generation === revision) setSession(undefined)
      await auth('logout?scope=local', undefined, value.access_token).catch(() => undefined)
      return problem(503, 'application_connection_failed')
    }
  }

  async function logout() {
    if (!session) return new Response(null, { status: 204 })
    const generation = revision
    const accessToken = await token()
    if (generation !== revision) return problem(401, 'session_invalid')
    const response = await api('auth/logout', { method: 'POST' })
    if (!response.ok && response.status !== 401) return response
    // Revoke the application session first; retrying Auth sign-out cannot restore it.
    if (accessToken) await auth('logout?scope=local', undefined, accessToken).catch(() => undefined)
    if (generation === revision) { setSession(undefined); revision++ }
    return new Response(null, { status: 204 })
  }

  async function changePassword(body: object) {
    const current = await api('auth/me')
    if (!current.ok) return current
    const user = await current.json() as { loginName: string }
    const changed = await api('auth/change-password', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    if (!changed.ok) return changed
    setSession(undefined)
    const signedIn = await login({ loginName: user.loginName, password: (body as { newPassword?: string }).newPassword })
    if (!signedIn.ok) return signedIn
    return Response.json((await signedIn.json() as { user: unknown }).user)
  }

  return {
    request: api,
    postAuth(path: 'login' | 'logout' | 'change-password', body?: object) {
      if (path === 'login') return login(body ?? {})
      if (path === 'logout') return logout()
      // Code cũ: return Promise.resolve(problem(501, 'password_change_migration_pending'))
      return changePassword(body ?? {})
    },
  }
}
