import { createSupabaseTransport } from '@/lib/supabase-transport'

export type ApiUser = {
  id: string
  loginName: string
  displayName: string
  role: 'Admin' | 'Viewer'
  mustChangePassword: boolean
}

const supabase = createSupabaseTransport({
  url: import.meta.env.VITE_SUPABASE_URL ?? '',
  key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '',
})

export async function apiRequest(path: string, init?: RequestInit) {
  return supabase.request(path, init)
}

export async function currentUser(): Promise<ApiUser | null> {
  const response = await apiRequest('auth/me')
  if (response.status === 401) return null
  if (!response.ok) throw new Error('Session check failed')
  return response.json() as Promise<ApiUser>
}

export async function postAuth(path: 'login' | 'change-password' | 'logout', body?: object) {
  return supabase.postAuth(path, body)
}

export async function writeWithCsrf(path: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: object, extraHeaders?: HeadersInit) {
  const signal = AbortSignal.timeout(15000)
  const headers = new Headers(extraHeaders)
  if (body) headers.set('Content-Type', 'application/json')
  return supabase.request(path, { method, headers, signal, body: body ? JSON.stringify(body) : undefined })
}
