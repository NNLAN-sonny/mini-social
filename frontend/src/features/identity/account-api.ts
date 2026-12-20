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
  const code = problem.code ?? problem.title ?? ''
  const messages: Record<string,string> = {
    auth_account_update_failed: 'Chưa thể cập nhật tài khoản. Kiểm tra email, trạng thái tài khoản và thử lại.',
    email_already_exists: 'Email này đã có tài khoản. Kiểm tra danh sách hoặc dùng email khác.',
    account_exists: 'Email này đã có tài khoản. Kiểm tra danh sách hoặc dùng email khác.',
    concurrency_conflict: 'Tài khoản đã thay đổi. Hãy tải lại danh sách trước khi tiếp tục.',
  }
  const title = problem.title
  const message = messages[code] ?? (title && !/^[a-z][a-z0-9_]*$/.test(title) ? title : 'Chưa thể xử lý tài khoản. Kiểm tra thông tin và thử lại.')
  throw new AccountRequestError(response.status, code, message)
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
