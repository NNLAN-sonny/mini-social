import { createSupabaseTransport } from '@/lib/supabase-transport'
import { measureApi } from '@/lib/performance'
import { abortable } from './session-check'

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
  dataTransport: import.meta.env.VITE_DATA_TRANSPORT ?? 'rpc',
})

export async function apiRequest(path: string, init?: RequestInit) {
  return measureApi(path, init, () => supabase.request(path, init))
}

export function currentUser(signal?: AbortSignal): Promise<ApiUser | null> {
  const boundedSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000)
  return abortable((async () => {
    const response = await apiRequest('auth/me', {signal: boundedSignal})
    if (response.status === 401) return null
    if (!response.ok) throw new Error('Session check failed')
    return response.json() as Promise<ApiUser>
  })(), boundedSignal)
}

export async function postAuth(path: 'login' | 'change-password' | 'logout', body?: object) {
  return supabase.postAuth(path, body)
}

export async function writeWithCsrf(path: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: object, extraHeaders?: HeadersInit) {
  const signal = AbortSignal.timeout(15000)
  const headers = new Headers(extraHeaders)
  if (body) headers.set('Content-Type', 'application/json')
  return apiRequest(path, { method, headers, signal, body: body ? JSON.stringify(body) : undefined })
}
