import { createHandler } from './core.ts'

const url = Deno.env.get('SUPABASE_URL')
const key = Deno.env.get('APP_PUBLISHABLE_KEY')
const origins = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map(value => value.trim()).filter(Boolean)
if (!url || !key || !origins.length) throw new Error('Configure SUPABASE_URL, APP_PUBLISHABLE_KEY and ALLOWED_ORIGINS')

Deno.serve(createHandler({ url, key, origins, serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), fileValidationMode: Deno.env.get('FILE_VALIDATION_MODE') ?? 'demo' }))
