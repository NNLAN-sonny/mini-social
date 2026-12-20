type Config = { url: string; key: string; serviceKey?: string }
type Rpc = (method: string, path: string, body?: unknown) => Promise<Response>

// Credentials remain server-side; the public gateway verifies both Auth and application access first.
export async function authAction(config: Config, request: typeof fetch, rpc: Rpc, authorization: string,
  actorId: string, method: string, path: string, input: unknown): Promise<Response | undefined> {
  const create = method === 'POST' && path === 'admin/users'
  const reset = method === 'POST' && /^admin\/users\/[0-9a-f-]+\/reset-password$/.test(path)
  const change = method === 'POST' && path === 'auth/change-password'
  if (!create && !reset && !change) return undefined
  const problem = (status: number, code: string) => Response.json({ status, code, title: code }, { status })
  if (!config.serviceKey) return problem(503, 'auth_admin_not_configured')
  const body = input as Record<string, unknown>
  const base = config.url.replace(/\/$/, '')
  const privileged = async (endpoint: string, data: unknown, verb = 'POST') => request(base + endpoint, {
    method: verb, headers: { apikey: config.serviceKey!, Authorization: 'Bearer ' + config.serviceKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(data), signal: AbortSignal.timeout(15000),
  })
  const commit = (action: string, data: unknown) => privileged('/rest/v1/rpc/mini_social_auth_commit', { p_actor: actorId, p_action: action, p_body: data })
  const who = await rpc('GET', 'auth/me')
  if (!who.ok) return who
  const user = await who.json() as { role: string; loginName: string; mustChangePassword?: boolean }
  if (change) {
    if (typeof body.currentPassword !== 'string' || typeof body.newPassword !== 'string' || body.newPassword.length < 12 || body.newPassword.length > 128 || body.currentPassword === body.newPassword) return problem(422, 'invalid_password')
    const verify = await request(base + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: config.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.loginName, password: body.currentPassword }), signal: AbortSignal.timeout(15000),
    })
    if (!verify.ok) return problem(verify.status === 429 ? 429 : 401, 'current_password_invalid')
    const check = await verify.json() as { user: { id: string }; access_token: string }
    // Revoke the temporary verification session even when update fails.
    await request(base + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: config.key, Authorization: 'Bearer ' + check.access_token }, signal: AbortSignal.timeout(15000) })
    if (check.user.id !== actorId) return problem(401, 'session_invalid')
    const changed = await request(base + '/auth/v1/user', { method: 'PUT', headers: { apikey: config.key, Authorization: authorization, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: body.newPassword }), signal: AbortSignal.timeout(15000) })
    if (!changed.ok) return problem(422, 'password_update_failed')
    const saved = await commit('password-changed', {})
    if (!saved.ok) return problem(503, 'password_changed_profile_sync_failed')
    // Caller signs in again to obtain a fresh application session after security-version rotation.
    return Response.json({ user: await saved.json(), relogin: true })
  }
  if (user.role !== 'Admin') return problem(403, 'access_denied')
  if (user.mustChangePassword) return problem(403, 'password_change_required')
  if (create && (typeof body.loginName !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.loginName.trim()) || body.loginName.trim().length > 254 || typeof body.displayName !== 'string' || body.displayName.trim().length < 1 || body.displayName.trim().length > 100 || !['Admin', 'Viewer'].includes(String(body.role)))) return problem(422, 'invalid_account')
  let authId: string
  let resetAccount: { temporaryPasswordExpiresAt: string } | undefined
  if (reset) {
    const checked = await rpc('POST', path.replace(/reset-password$/, 'reset-password-check'), body)
    if (!checked.ok) return checked
    authId = (await checked.json() as { authId: string }).authId
    // Revoke application sessions before changing the Auth credential. If Auth is unavailable,
    // the account stays restricted until an explicit reset retry, rather than retaining old access.
    const prepared = await commit('reset', { id: path.split('/')[2], rowVersion: body.rowVersion })
    if (!prepared.ok) return problem(409, 'account_reset_conflict')
    resetAccount = await prepared.json() as { temporaryPasswordExpiresAt: string }
  } else authId = ''
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  const temporaryPassword = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('') + 'aA1!'
  const response = await privileged('/auth/v1/admin/users' + (reset ? '/' + authId : ''), reset
    ? { password: temporaryPassword } : { email: String(body.loginName).trim(), password: temporaryPassword, email_confirm: true }, reset ? 'PUT' : 'POST')
  if (!response.ok) return problem(response.status === 422 ? 409 : 503, 'auth_account_update_failed')
  const updated = await response.json() as { id: string }
  authId = updated.id
  const saved = resetAccount ? Response.json(resetAccount) : await commit('create', { ...body, authId })
  if (!saved.ok) {
    // New Auth users must not be left orphaned after a failed profile transaction.
    if (create) await privileged('/auth/v1/admin/users/' + authId, undefined, 'DELETE')
    return problem(503, reset ? 'password_reset_profile_sync_failed' : 'account_profile_sync_failed')
  }
  const account = await saved.json() as { temporaryPasswordExpiresAt: string }
  return Response.json({ account, temporaryPassword, expiresAt: account.temporaryPasswordExpiresAt }, { status: create ? 201 : 200 })
}
