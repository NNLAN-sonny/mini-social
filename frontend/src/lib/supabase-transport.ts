type Config = { url: string; key: string }
type Token = { access_token: string; refresh_token: string; expires_in: number }
type Session = Token & { expiresAt: number }

// Native fetch only: no new dependency. Persist session in localStorage so reloads and reopened tabs stay signed in.
export function createSupabaseTransport(config: Config, request: typeof fetch = fetch) {
  const url = new URL(config.url)
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Supabase requires HTTPS')
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Invalid Supabase project URL')
  if (!config.key.startsWith('sb_publishable_')) throw new Error('Use a Supabase publishable key; secret/service-role keys are forbidden')
  const base = url.origin
  const storageKey = 'vacom.supabase.session.' + base
  let session: Session | undefined = loadStoredSession()
  let revision = 0
  let refreshing: Promise<void> | undefined
  const problem = (status: number, code: string) => Response.json({ status, code, title: code }, { status })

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
    if (/^([a-z]+:|\/)/i.test(path) || path.includes('..')) throw new Error('Invalid API path')
    const generation = revision
    const accessToken = await token()
    if (!accessToken || generation !== revision) return problem(401, 'session_invalid')
    const headers = new Headers(init?.headers)
    headers.set('apikey', config.key)
    headers.set('Authorization', 'Bearer ' + accessToken)
    return request(base + '/functions/v1/api/' + path, { ...init, headers, credentials: 'omit', cache: 'no-store' })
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
      const me = await api('auth/me')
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
