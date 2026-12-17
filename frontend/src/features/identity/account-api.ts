import { apiRequest, writeWithCsrf, type ApiUser } from './auth-api'

const path = 'admin/users'

export type Account = ApiUser & {
  isActive: boolean
  temporaryPasswordExpiresAt: string | null
  lockoutUntil: string | null
  createdAt: string
  rowVersion: string
}

export type AccountState = '' | 'active' | 'disabled' | 'temporarily_locked'
export type AccountPage = { items: Account[]; page: number; pageSize: number; total: number }
type TemporaryPassword = { account: Account; temporaryPassword: string; expiresAt: string }

export class AccountRequestError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message)
  }
}

async function json<T>(response: Response): Promise<T> {
  if (response.ok) return response.json() as Promise<T>
  const problem = await response.json().catch(() => ({})) as { code?: string; title?: string }
  throw new AccountRequestError(response.status, problem.code ?? '', problem.title ?? 'Không thể kết nối API quản lý tài khoản.')
}

export async function listAccounts(query: string, state: AccountState, page: number, signal: AbortSignal) {
  const params = new URLSearchParams({ q: query, page: String(page) })
  if (state) params.set('state', state)
  return json<AccountPage>(await apiRequest(path + '?' + params, { signal }))
}

export async function createAccount(loginName: string, displayName: string, role: ApiUser['role']) {
  return json<TemporaryPassword>(await writeWithCsrf(path, 'POST', { loginName, displayName, role }))
}

export async function renameAccount(account: Account, displayName: string) {
  return json<Account>(await writeWithCsrf(path + '/' + account.id, 'PATCH', {
    displayName, rowVersion: account.rowVersion,
  }))
}

export async function setAccountEnabled(account: Account) {
  const action = account.isActive ? 'disable' : 'enable'
  return json<Account>(await writeWithCsrf(path + '/' + account.id + '/' + action, 'POST', {
    rowVersion: account.rowVersion,
  }))
}

export async function resetAccountPassword(account: Account) {
  return json<TemporaryPassword>(await writeWithCsrf(path + '/' + account.id + '/reset-password', 'POST', {
    rowVersion: account.rowVersion,
  }))
}
