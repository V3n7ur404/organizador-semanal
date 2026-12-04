import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getAccessKey, isWellFormedKey } from './access-key'
import type { Database } from './database.types'

const CHECK_TIMEOUT_MS = 6000

export type KeyCheck = 'valid' | 'invalid' | 'offline'

let clientCount = 0

function createClientFor(key: string): SupabaseClient<Database> {
  const url: unknown = import.meta.env.VITE_SUPABASE_URL
  const publishableKey: unknown = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (typeof url !== 'string' || url === '' || typeof publishableKey !== 'string' || publishableKey === '') {
    throw new Error('Supabase sem configuração: faltam VITE_SUPABASE_URL ou VITE_SUPABASE_PUBLISHABLE_KEY')
  }
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, storageKey: `planner-auth-${clientCount++}` },
    global: { headers: { 'x-planner-key': key } },
  })
}

let cached: { key: string; client: SupabaseClient<Database> } | null = null

export function getSupabase(): SupabaseClient<Database> {
  const key = getAccessKey()
  if (key === null) throw new Error('Sem chave de acesso guardada')
  if (cached?.key !== key) cached = { key, client: createClientFor(key) }
  return cached.client
}

async function askServer(key: string, signal: AbortSignal): Promise<KeyCheck> {
  try {
    const { data } = await createClientFor(key).rpc('check_key').abortSignal(signal)
    if (data === true) return 'valid'
    if (data === false) return 'invalid'
    return 'offline'
  } catch {
    return 'offline'
  }
}

export async function checkKey(key: string): Promise<KeyCheck> {
  if (!isWellFormedKey(key)) return 'invalid'
  if (!window.navigator.onLine) return 'offline'
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<KeyCheck>((resolve) => {
    timer = setTimeout(() => {
      controller.abort()
      resolve('offline')
    }, CHECK_TIMEOUT_MS)
  })
  try {
    return await Promise.race([askServer(key, controller.signal), timeout])
  } finally {
    clearTimeout(timer)
  }
}
