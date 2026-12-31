import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useDemo } from '@/mocks/demo'
import { currentUser, postAuth, type ApiUser } from './auth-api'
import { createSessionCheckGate } from './session-check'

const minute = 60_000
const tempLifetime = 24 * 60 * minute
const idleLifetime = 30 * minute
const sessionLifetime = 8 * 60 * minute
const limitWindow = 15 * minute

export type Viewer = {
  id: string
  name: string
  email: string
  temporaryUntil?: number
}
type Account = Viewer & { role: 'Admin' | 'Viewer'; verifier: string; generation: number }
type Attempt = { count: number; started: number; blockedUntil?: number }
type Session = { id: string; generation: number; absolute: number; idle: number }
type RemoteStatus = 'loading' | 'offline' | 'signed-out' | 'change-password' | 'ready'
type Identity = {
  mode: 'interface' | 'demo'
  remoteStatus: RemoteStatus
  remoteUser?: ApiUser & { name: string; email: string }
  remoteDeadline?: number
  remoteExpired: boolean
  accounts: Account[]
  attempts: Record<string, Attempt>
  session?: Session
  epoch: number
}

const seedAccounts: Account[] = [
  { id: 'admin-seed', role: 'Admin', name: 'Quản trị viên', email: 'admin@vacom.demo', verifier: '75f85acac70c79a9a19dd97b29511443d5f4788af7f549fd992691d0958dd753', generation: 1 },
  { id: 'viewer-seed', role: 'Viewer', name: 'Người xem', email: 'viewer@vacom.demo', verifier: 'c85118215622733e43edfdab75cacb2647bf3d13e98e8b664c53359b90a00f4c', generation: 1 },
]

export const useIdentity = create<Identity>()(persist((): Identity => ({
  accounts: seedAccounts, attempts: {}, epoch: 0,
  mode: useDemo.getState().viewMode, remoteStatus: 'loading', remoteExpired: false,
}), {
  name: 'vacom-demo-identity',
  // Chỉ dành cho bản mẫu. Tài khoản lưu mã kiểm tra, không có mật khẩu gốc.
  partialize: ({ accounts, session }) => ({ accounts, session }),
}))

export function safeReturnTo(path: string | null | undefined) {
  if (!path || /[\\\u0000-\u001F\u007F]/.test(path) || !/^\/(?:me|search|incidents|questions(?:\/(?:new|[1-9]\d*))?|admin(?:\/articles(?:\/new|\/\d+(?:\/history(?:\/\d+)?)?)?|\/(?:viewers|users|article-lab)|\/notices|\/catalog)?|articles\/\d+)?(?:\?[^#]*)?(?:#.*)?$/.test(path)) return '/'
  return path
}

export function authPath(path: '/login' | '/change-password', next: string, expired = false) {
  const query = new URLSearchParams({ next: safeReturnTo(next) })
  if (expired) query.set('expired', '1')
  return `${path}?${query}`
}

export function resetIdentity() {
  useIdentity.setState((state) => ({
    accounts: seedAccounts, attempts: {}, session: undefined, epoch: state.epoch + 1,
  }))
}

const normalize = (email: string) => email.trim().toLowerCase()
export const readyRole = (state: Identity) => sessionStatus(state) === 'ready' ? sessionAccount(state)?.role : undefined
export const isAdmin = () => readyRole(useIdentity.getState()) === 'Admin'
const temporaryPassword = () => `Vacom-${Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, '0')).join('')}`

async function verifyValue(accountId: string, password: string) {
  const buffer = new TextEncoder().encode(`${accountId}:${password}`)
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function validateViewer(name: string, email: string) {
  if (!name.trim() || name.trim().length > 100) return 'Nhập tên hiển thị từ 1 đến 100 ký tự.'
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Nhập email hợp lệ.'
  return ''
}

export type CredentialResult =
  | { status: 'ok'; password: string; email: string }
  | { status: 'duplicate' }
  | { status: 'unavailable' }

export async function createViewer(name: string, address: string): Promise<CredentialResult> {
  const email = normalize(address)
  const epoch = useIdentity.getState().epoch
  if (useIdentity.getState().mode !== 'demo' || !isAdmin() || validateViewer(name, email)) return { status: 'unavailable' }
  const password = temporaryPassword()
  const id = crypto.randomUUID()
  const verifier = await verifyValue(id, password)
  const state = useIdentity.getState()
  if (!isAdmin() || state.epoch !== epoch) return { status: 'unavailable' }
  if (state.accounts.some((item) => item.email === email)) return { status: 'duplicate' }
  useIdentity.setState({ accounts: [...state.accounts, {
    id, name: name.trim(), email, verifier, role: 'Viewer', generation: 1, temporaryUntil: Date.now() + tempLifetime,
  }] })
  return { status: 'ok', password, email }
}

export function renameViewer(id: string, name: string) {
  if (useIdentity.getState().mode !== 'demo' || !isAdmin() || !name.trim() || name.trim().length > 100) return
  useIdentity.setState((state) => ({ accounts: state.accounts.map((item) => item.id === id && item.role === 'Viewer' ? { ...item, name: name.trim() } : item) }))
}

export function sessionAccount(state: Identity) {
  return state.mode === 'interface' ? state.remoteUser : demoSessionAccount(state)
}

function demoSessionAccount(state: Identity) {
  const session = state.session
  if (!session || Math.min(session.absolute, session.idle) <= Date.now()) return
  return state.accounts.find((item) => item.id === session.id && item.generation === session.generation)
}

export function sessionStatus(state: Identity): RemoteStatus {
  if (state.mode === 'interface') return state.remoteStatus
  const account = demoSessionAccount(state)
  if (!account) return 'signed-out'
  if (account.temporaryUntil === undefined) return 'ready'
  return account.temporaryUntil > Date.now() ? 'change-password' : 'signed-out'
}

export function sessionDeadline(state: Identity) {
  if (state.mode === 'interface') return state.remoteDeadline
  const account = demoSessionAccount(state)
  return state.session && account
    ? Math.min(state.session.absolute, state.session.idle, account.temporaryUntil ?? Infinity)
    : undefined
}

export function touchSession() {
  const state = useIdentity.getState()
  if (state.mode === 'interface' || !state.session || sessionStatus(state) !== 'ready') return
  useIdentity.setState({ session: { ...state.session, idle: Date.now() + idleLifetime } })
}

export function expireSession() {
  if (useIdentity.getState().mode === 'interface') {
    setRemoteUser(null)
    return
  }
  const { session } = useIdentity.getState()
  if (session) useIdentity.setState({ session: { ...session, idle: 0 } })
}

let remoteRevision = 0
let remoteMutations = 0
const sessionChecks = createSessionCheckGate()

async function mutateRemote<T>(operation: () => Promise<T>) {
  remoteRevision++
  sessionChecks.invalidate()
  remoteMutations++
  try { return await operation() }
  finally { remoteMutations-- }
}

export function setIdentityMode(mode: Identity['mode']) {
  remoteRevision++
  sessionChecks.invalidate()
  useIdentity.setState({ mode, ...(mode === 'interface' ? { remoteStatus: 'loading' as const } : {}) })
}

function setRemoteUser(user: ApiUser | null) {
  remoteRevision++
  if (user) sessionChecks.verified()
  else sessionChecks.invalidate()
  useIdentity.setState((state) => ({
    remoteUser: user ? { ...user, name: user.displayName, email: user.loginName } : undefined,
    remoteStatus: user ? user.mustChangePassword ? 'change-password' : 'ready' : 'signed-out',
    remoteDeadline: user ? Date.now() + idleLifetime : undefined,
    remoteExpired: user ? false : state.remoteExpired || !!state.remoteUser,
    epoch: state.remoteUser?.id === user?.id ? state.epoch : state.epoch + 1,
  }))
}

// Explicit callers (401/retry) bypass freshness. URL/focus callers opt into TTL.
export function syncSession(showLoading = false, force = true): Promise<void> {
  if (remoteMutations > 0 || useIdentity.getState().mode !== 'interface') return Promise.resolve()
  return sessionChecks.run(force, async signal => {
    if (signal.aborted || remoteMutations > 0) return
    const revision = remoteRevision
    if (showLoading) useIdentity.setState({ remoteStatus: 'loading' })
    try {
      const user = await currentUser(signal)
      if (revision === remoteRevision && !signal.aborted) setRemoteUser(user)
    } catch {
      if (revision === remoteRevision && !signal.aborted) {
        // Keep the existing deadline and account-isolated cache during a transient outage.
        sessionChecks.invalidate()
        useIdentity.setState({ remoteStatus: 'offline' })
      }
    }
  })
}

export async function logout() {
  if (useIdentity.getState().mode === 'interface') return mutateRemote(async () => {
    const response = await postAuth('logout')
    if (!response.ok) throw new Error('Logout failed')
    setRemoteUser(null)
    useIdentity.setState({ remoteExpired: false })
  })
  useIdentity.setState((state) => ({ session: undefined, epoch: state.epoch + 1 }))
}

function newSession(account: Account): Session {
  const now = Date.now()
  return { id: account.id, generation: account.generation, absolute: now + sessionLifetime, idle: now + idleLifetime }
}

export async function login(address: string, password: string) {
  if (useIdentity.getState().mode === 'interface') return mutateRemote(async () => {
    const revision = remoteRevision
    const response = await postAuth('login', { loginName: address, password })
    if (response.status === 429) return 'throttled'
    if (response.status === 403) return 'profile-unavailable'
    if (response.status === 401) return 'invalid'
    if (!response.ok) {
      if(response.status>=500) {
        const problem=await response.json().catch(()=>({})) as {code?:string}
        return problem.code?.startsWith('application_')?'application-unavailable':'connection-unavailable'
      }
      throw new Error('Login failed')
    }
    const result = await response.json() as { user: ApiUser; mustChangePassword: boolean }
    if (revision !== remoteRevision) return 'invalid'
    setRemoteUser(result.user)
    return result.mustChangePassword ? 'change-password' : 'ready'
  })
  const email = normalize(address)
  const initial = useIdentity.getState()
  if ((initial.attempts[email]?.blockedUntil ?? 0) > Date.now()) return 'throttled'
  const account = initial.accounts.find((item) => item.email === email)
  const verifier = await verifyValue(account?.id ?? 'unknown', password)
  const state = useIdentity.getState()
  if (initial.epoch !== state.epoch || sessionStatus(state) !== 'signed-out') return 'invalid'
  const now = Date.now()
  const previous = state.attempts[email]
  if ((previous?.blockedUntil ?? 0) > now) return 'throttled'
  if (!account || !state.accounts.includes(account) || account.verifier !== verifier || (account.temporaryUntil ?? Infinity) <= now) {
    const current = previous && now - previous.started < limitWindow ? previous : { count: 0, started: now }
    const count = current.count + 1
    useIdentity.setState({ attempts: { ...state.attempts, [email]: {
      count, started: current.started, blockedUntil: count >= 5 ? now + limitWindow : undefined,
    } } })
    return count >= 5 ? 'throttled' : 'invalid'
  }
  const { [email]: ignored, ...attempts } = state.attempts
  useIdentity.setState({ session: newSession(account), attempts: ignored ? attempts : state.attempts })
  return account.temporaryUntil ? 'change-password' : 'ready'
}

export async function changePassword(current: string, nextPassword: string) {
  if (useIdentity.getState().mode === 'interface') return mutateRemote(async () => {
    const revision = remoteRevision
    const response = await postAuth('change-password', { currentPassword: current, newPassword: nextPassword })
    if (revision !== remoteRevision) return false
    if (response.status === 401) {
      setRemoteUser(null)
      return false
    }
    if (response.status === 422) return false
    if (!response.ok) throw new Error('Password change failed')
    const user = await response.json() as ApiUser
    if (revision !== remoteRevision) return false
    setRemoteUser(user)
    return true
  })
  const initial = useIdentity.getState()
  const account = demoSessionAccount(initial)
  if (!account || sessionStatus(initial) !== 'change-password' || nextPassword.length < 12 ||
    nextPassword.length > 128 || current === nextPassword) return false
  const [verifier, nextVerifier] = await Promise.all([verifyValue(account.id, current), verifyValue(account.id, nextPassword)])
  const state = useIdentity.getState()
  if (state.epoch !== initial.epoch || demoSessionAccount(state) !== account ||
    sessionStatus(state) !== 'change-password' || verifier !== account.verifier) return false
  const updated = { ...account, verifier: nextVerifier, generation: account.generation + 1, temporaryUntil: undefined }
  useIdentity.setState({ accounts: state.accounts.map((item) => item === account ? updated : item), session: newSession(updated) })
  return true
}

export const demoPause = () => new Promise<void>((resolve) => window.setTimeout(resolve, 340))

// Profile responses may only update the still-active account. Invalidate in-flight identity reads.
export function updateProfileName(id:string, displayName:string) {
  const current=useIdentity.getState()
  if(current.remoteStatus==='ready' && current.remoteUser?.id===id) setRemoteUser({...current.remoteUser,displayName})
}
