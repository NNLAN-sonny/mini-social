import { create } from 'zustand'
import { useDemo } from '@/mocks/demo'

const minute = 60_000
const tempLifetime = 24 * 60 * minute
const idleLifetime = 30 * minute
const sessionLifetime = 8 * 60 * minute
const limitWindow = 15 * minute

export type Viewer = {
  id: string
  name: string
  email: string
  locked: boolean
  temporaryUntil?: number
}
type Account = Viewer & { verifier: string; generation: number }
type Attempt = { count: number; started: number; blockedUntil?: number }
type Session = { id: string; generation: number; absolute: number; idle: number }
type Identity = {
  accounts: Account[]
  attempts: Record<string, Attempt>
  session?: Session
  returnTo: string
  epoch: number
}

export const useIdentity = create<Identity>(() => ({
  accounts: [], attempts: {}, returnTo: '/', epoch: 0,
}))

export function safeReturnTo(path: string | null | undefined) {
  if (!path || /[\\\u0000-\u001F\u007F]/.test(path) || !/^\/(?:search|incidents|articles\/\d+)?(?:\?[^#]*)?(?:#.*)?$/.test(path)) return '/'
  return path
}

export function authPath(path: '/login' | '/change-password', next: string, expired = false) {
  const query = new URLSearchParams({ next: safeReturnTo(next) })
  if (expired) query.set('expired', '1')
  return `${path}?${query}`
}

export function resetIdentity() {
  useIdentity.setState((state) => ({
    accounts: [], attempts: {}, session: undefined, returnTo: '/', epoch: state.epoch + 1,
  }))
}

const normalize = (email: string) => email.trim().toLowerCase()
const admin = () => useDemo.getState().role === 'Admin'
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
  if (!admin() || validateViewer(name, email)) return { status: 'unavailable' }
  const password = temporaryPassword()
  const id = crypto.randomUUID()
  const verifier = await verifyValue(id, password)
  const state = useIdentity.getState()
  if (!admin() || state.epoch !== epoch) return { status: 'unavailable' }
  if (state.accounts.some((item) => item.email === email)) return { status: 'duplicate' }
  useIdentity.setState({ accounts: [...state.accounts, {
    id, name: name.trim(), email, verifier, locked: false, generation: 1, temporaryUntil: Date.now() + tempLifetime,
  }] })
  return { status: 'ok', password, email }
}

export async function resetPassword(id: string): Promise<CredentialResult> {
  const initial = useIdentity.getState()
  const viewer = initial.accounts.find((item) => item.id === id)
  if (!admin() || !viewer) return { status: 'unavailable' }
  const password = temporaryPassword()
  const verifier = await verifyValue(id, password)
  const state = useIdentity.getState()
  if (!admin() || initial.epoch !== state.epoch || !state.accounts.includes(viewer)) return { status: 'unavailable' }
  const { [viewer.email]: ignored, ...attempts } = state.attempts
  useIdentity.setState({
    accounts: state.accounts.map((item) => item === viewer
      ? { ...item, verifier, temporaryUntil: Date.now() + tempLifetime, generation: item.generation + 1 } : item),
    attempts: ignored ? attempts : state.attempts,
  })
  return { status: 'ok', password, email: viewer.email }
}

export function renameViewer(id: string, name: string) {
  if (!admin() || !name.trim() || name.trim().length > 100) return
  useIdentity.setState((state) => ({ accounts: state.accounts.map((item) => item.id === id ? { ...item, name: name.trim() } : item) }))
}

export function setViewerLock(id: string, locked: boolean) {
  if (!admin()) return
  useIdentity.setState((state) => ({
    accounts: state.accounts.map((item) => item.id === id && item.locked !== locked
      ? { ...item, locked, generation: item.generation + 1 } : item),
  }))
}

export function sessionAccount(state: Identity) {
  const session = state.session
  if (!session || Math.min(session.absolute, session.idle) <= Date.now()) return
  return state.accounts.find((item) => item.id === session.id && !item.locked && item.generation === session.generation)
}

export function sessionStatus(state: Identity) {
  const account = sessionAccount(state)
  if (!account) return 'signed-out'
  if (account.temporaryUntil === undefined) return 'ready'
  return account.temporaryUntil > Date.now() ? 'change-password' : 'signed-out'
}

export function sessionDeadline(state: Identity) {
  const account = sessionAccount(state)
  return state.session && account
    ? Math.min(state.session.absolute, state.session.idle, account.temporaryUntil ?? Infinity)
    : undefined
}

export function touchSession(path: string) {
  const state = useIdentity.getState()
  if (!state.session || sessionStatus(state) !== 'ready') return
  useIdentity.setState({ session: { ...state.session, idle: Date.now() + idleLifetime }, returnTo: safeReturnTo(path) })
}

export function expireSession() {
  const { session } = useIdentity.getState()
  if (session) useIdentity.setState({ session: { ...session, idle: 0 } })
}

export function logout() {
  useIdentity.setState({ session: undefined, returnTo: '/' })
  useDemo.getState().setRole('Guest')
}

function newSession(account: Account): Session {
  const now = Date.now()
  return { id: account.id, generation: account.generation, absolute: now + sessionLifetime, idle: now + idleLifetime }
}

export async function loginViewer(address: string, password: string, next: string) {
  const email = normalize(address)
  const initial = useIdentity.getState()
  if ((initial.attempts[email]?.blockedUntil ?? 0) > Date.now()) return 'throttled'
  const account = initial.accounts.find((item) => item.email === email)
  const verifier = await verifyValue(account?.id ?? 'unknown', password)
  const state = useIdentity.getState()
  if (initial.epoch !== state.epoch || useDemo.getState().role === 'Admin') return 'invalid'
  const now = Date.now()
  const previous = state.attempts[email]
  if ((previous?.blockedUntil ?? 0) > now) return 'throttled'
  if (!account || !state.accounts.includes(account) || account.locked || account.verifier !== verifier || (account.temporaryUntil ?? Infinity) <= now) {
    const current = previous && now - previous.started < limitWindow ? previous : { count: 0, started: now }
    const count = current.count + 1
    useIdentity.setState({ attempts: { ...state.attempts, [email]: {
      count, started: current.started, blockedUntil: count >= 5 ? now + limitWindow : undefined,
    } } })
    return count >= 5 ? 'throttled' : 'invalid'
  }
  const { [email]: ignored, ...attempts } = state.attempts
  useIdentity.setState({ session: newSession(account), returnTo: safeReturnTo(next), attempts: ignored ? attempts : state.attempts })
  useDemo.getState().setRole('Account')
  return account.temporaryUntil ? 'change-password' : 'ready'
}

export async function changePassword(current: string, nextPassword: string) {
  const initial = useIdentity.getState()
  const account = sessionAccount(initial)
  if (!account || sessionStatus(initial) !== 'change-password' || nextPassword.length < 12 ||
    nextPassword.length > 128 || current === nextPassword) return false
  const [verifier, nextVerifier] = await Promise.all([verifyValue(account.id, current), verifyValue(account.id, nextPassword)])
  const state = useIdentity.getState()
  if (state.epoch !== initial.epoch || useDemo.getState().role !== 'Account' || sessionAccount(state) !== account ||
    sessionStatus(state) !== 'change-password' || verifier !== account.verifier) return false
  const updated = { ...account, verifier: nextVerifier, generation: account.generation + 1, temporaryUntil: undefined }
  useIdentity.setState({ accounts: state.accounts.map((item) => item === account ? updated : item), session: newSession(updated) })
  return true
}

export const demoPause = () => new Promise<void>((resolve) => window.setTimeout(resolve, 340))
