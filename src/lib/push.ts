import { getAccessKey } from './access-key'
import { getSupabase } from './supabase'

export type PushState = {
  permission: NotificationPermission
  subscribed: boolean
  lastSentAt: string | null
  lastError: string | null
}

export type TestPushResult =
  | { ok: true; sent: number; failed: number }
  | { ok: false; reason: 'unauthorized' | 'offline' | 'error' }

type SubscriptionRow = { endpoint: string; last_sent_at: string | null; last_error: string | null }

const TEST_TIMEOUT_MS = 15000
const READY_TIMEOUT_MS = 10000

function currentPermission(): NotificationPermission {
  return typeof Notification === 'undefined' ? 'default' : Notification.permission
}

function hasServiceWorker(): boolean {
  return 'serviceWorker' in navigator
}

async function currentRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!hasServiceWorker()) return null
  try {
    return (await navigator.serviceWorker.getRegistration()) ?? null
  } catch {
    return null
  }
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await currentRegistration()
  if (!registration) return null
  try {
    return await registration.pushManager.getSubscription()
  } catch {
    return null
  }
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return bytes
}

function vapidPublicKey(): Uint8Array<ArrayBuffer> {
  const value: unknown = import.meta.env.VITE_VAPID_PUBLIC_KEY
  if (typeof value !== 'string' || value === '') throw new Error('Faltou VITE_VAPID_PUBLIC_KEY')
  return base64UrlToBytes(value)
}

type StoredRow = SubscriptionRow & { p256dh: string; auth: string }
type Ensured = { subscription: PushSubscription; isNew: boolean; replacedEndpoint: string | null }

async function loadRows(): Promise<StoredRow[]> {
  const { data, error } = await getSupabase()
    .from('push_subscriptions')
    .select('endpoint, p256dh, auth, last_sent_at, last_error')
  if (error) throw new Error(error.code)
  return data
}

function readKeys(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON()
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error('Assinatura incompleta')
  return { endpoint, p256dh: keys.p256dh, auth: keys.auth }
}

async function saveSubscription(subscription: PushSubscription) {
  const { error } = await getSupabase()
    .from('push_subscriptions')
    .upsert(readKeys(subscription), { onConflict: 'endpoint' })
  if (error) throw new Error(error.code)
}

async function dropRow(endpoint: string | null) {
  if (endpoint === null) return
  const { error } = await getSupabase().from('push_subscriptions').delete().eq('endpoint', endpoint)
  if (error) throw new Error(error.code)
}

function usesKey(subscription: PushSubscription, key: Uint8Array<ArrayBuffer>): boolean {
  const stored = subscription.options?.applicationServerKey
  if (!stored) return true
  const bytes = new Uint8Array(stored)
  return bytes.length === key.length && bytes.every((byte, index) => byte === key[index])
}

async function ensureSubscription(registration: ServiceWorkerRegistration): Promise<Ensured> {
  const key = vapidPublicKey()
  const existing = await registration.pushManager.getSubscription()
  if (existing && usesKey(existing, key)) return { subscription: existing, isNew: false, replacedEndpoint: null }
  if (existing) await existing.unsubscribe()
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  return { subscription, isNew: true, replacedEndpoint: existing?.endpoint ?? null }
}

async function storeSubscription({ subscription, replacedEndpoint }: Ensured) {
  await saveSubscription(subscription)
  if (replacedEndpoint !== subscription.endpoint) await dropRow(replacedEndpoint)
}

function readyRegistration(): Promise<ServiceWorkerRegistration> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Service worker não ficou pronto')), READY_TIMEOUT_MS)
  })
  return Promise.race([navigator.serviceWorker.ready, timeout]).finally(() => clearTimeout(timer))
}

async function subscribeAndSave() {
  await storeSubscription(await ensureSubscription(await readyRegistration()))
}

function isStored(rows: StoredRow[], subscription: PushSubscription): boolean {
  const { endpoint, p256dh, auth } = readKeys(subscription)
  return rows.some((row) => row.endpoint === endpoint && row.p256dh === p256dh && row.auth === auth)
}

async function runSync() {
  try {
    if (currentPermission() !== 'granted') return
    const registration = await currentRegistration()
    if (!registration) return
    const ensured = await ensureSubscription(registration)
    if (!ensured.isNew && isStored(await loadRows(), ensured.subscription)) return
    await storeSubscription(ensured)
  } catch {
    return
  }
}

let syncInFlight: Promise<void> | null = null

export function syncSubscription(): Promise<void> {
  syncInFlight ??= runSync().finally(() => {
    syncInFlight = null
  })
  return syncInFlight
}

function latest(rows: SubscriptionRow[]): string | null {
  const dates = rows.flatMap((row) => (row.last_sent_at === null ? [] : [row.last_sent_at]))
  return dates.reduce<string | null>((newest, date) => (newest === null || date > newest ? date : newest), null)
}

export async function getPushState(): Promise<PushState> {
  const subscription = await currentSubscription()
  const state: PushState = {
    permission: currentPermission(),
    subscribed: subscription !== null,
    lastSentAt: null,
    lastError: null,
  }
  try {
    const rows = await loadRows()
    state.lastSentAt = latest(rows)
    state.lastError = rows.find((row) => row.endpoint === subscription?.endpoint)?.last_error ?? null
  } catch {
    return state
  }
  return state
}

export async function enablePush(): Promise<PushState> {
  try {
    if (typeof Notification !== 'undefined' && hasServiceWorker()) {
      const permission = await Notification.requestPermission()
      if (permission === 'granted') await subscribeAndSave()
    }
  } catch {
    return getPushState()
  }
  return getPushState()
}

export type EnableRemindersResult = { ok: true } | { ok: false; reason: 'denied' | 'unsupported' | 'failed' }

export async function enableReminders(): Promise<EnableRemindersResult> {
  if (typeof Notification === 'undefined' || !hasServiceWorker()) return { ok: false, reason: 'unsupported' }
  if (Notification.permission === 'denied') return { ok: false, reason: 'denied' }
  try {
    if ((await Notification.requestPermission()) !== 'granted') return { ok: false, reason: 'denied' }
    await subscribeAndSave()
    return { ok: true }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function readCounts(body: unknown): { sent: number; failed: number } | null {
  if (typeof body !== 'object' || body === null) return null
  const sent: unknown = Reflect.get(body, 'sent')
  const failed: unknown = Reflect.get(body, 'failed')
  return isCount(sent) && isCount(failed) ? { sent, failed } : null
}

export async function sendTestPush(): Promise<TestPushResult> {
  const key = getAccessKey()
  const url: unknown = import.meta.env.VITE_SUPABASE_URL
  if (key === null) return { ok: false, reason: 'unauthorized' }
  if (typeof url !== 'string' || url === '') return { ok: false, reason: 'error' }
  let response: Response
  try {
    response = await fetch(`${url}/functions/v1/send-reminders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-planner-key': key },
      body: JSON.stringify({ test: true }),
      signal: AbortSignal.timeout(TEST_TIMEOUT_MS),
    })
  } catch (error) {
    const isTimeout = error instanceof DOMException && error.name === 'TimeoutError'
    return { ok: false, reason: isTimeout ? 'error' : 'offline' }
  }
  if (response.status === 401) return { ok: false, reason: 'unauthorized' }
  if (!response.ok) return { ok: false, reason: 'error' }
  const counts = readCounts(await response.json().catch(() => null))
  return counts ? { ok: true, ...counts } : { ok: false, reason: 'error' }
}
