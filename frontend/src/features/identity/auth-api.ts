export type ApiUser = {
  id: string
  loginName: string
  displayName: string
  role: 'Admin' | 'Viewer'
  mustChangePassword: boolean
}

const base = '/api/v1/'

export async function apiRequest(path: string, init?: RequestInit) {
  return fetch(base + path, { ...init, credentials: 'same-origin', cache: 'no-store' })
}

export async function currentUser(): Promise<ApiUser | null> {
  const response = await apiRequest('auth/me')
  if (response.status === 401) return null
  if (!response.ok) throw new Error('Session check failed')
  return response.json() as Promise<ApiUser>
}

export async function postAuth(path: 'login' | 'change-password' | 'logout', body?: object) {
  return writeWithCsrf('auth/' + path, 'POST', body)
}

export async function writeWithCsrf(path: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: object, extraHeaders?: HeadersInit) {
  const signal = AbortSignal.timeout(15000)
  const csrfResponse = await apiRequest('auth/csrf', { signal })
  if (!csrfResponse.ok) throw new Error('CSRF request failed')
  const csrf = await csrfResponse.json() as { headerName: string; token: string }
  const headers = new Headers(extraHeaders)
  headers.set(csrf.headerName, csrf.token)
  if (body) headers.set('Content-Type', 'application/json')
  return apiRequest(path, { method, headers, signal, body: body ? JSON.stringify(body) : undefined })
}
