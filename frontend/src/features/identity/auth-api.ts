export type ApiUser = {
  id: string
  loginName: string
  displayName: string
  role: 'Admin' | 'Viewer'
  mustChangePassword: boolean
}

const base = '/api/v1/auth/'

async function request(path: string, init?: RequestInit) {
  return fetch(base + path, { ...init, credentials: 'same-origin', cache: 'no-store' })
}

export async function currentUser(): Promise<ApiUser | null> {
  const response = await request('me')
  if (response.status === 401) return null
  if (!response.ok) throw new Error('Session check failed')
  return response.json() as Promise<ApiUser>
}

export async function postAuth(path: 'login' | 'change-password' | 'logout', body?: object) {
  const csrfResponse = await request('csrf')
  if (!csrfResponse.ok) throw new Error('CSRF request failed')
  const csrf = await csrfResponse.json() as { headerName: string; token: string }
  const headers = new Headers({ [csrf.headerName]: csrf.token })
  if (body) headers.set('Content-Type', 'application/json')
  return request(path, { method: 'POST', headers, body: body ? JSON.stringify(body) : undefined })
}
