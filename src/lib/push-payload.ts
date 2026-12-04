export type PushPayload = { title: string; body: string; url: string; tag?: string }

const DEFAULT_TITLE = 'Organizador Semanal'
const DEFAULT_URL = '/'
const ORIGEM_FALSA = 'https://origem.invalida'

export const DEFAULT_PUSH_PAYLOAD: PushPayload = {
  title: DEFAULT_TITLE,
  body: '',
  url: DEFAULT_URL,
}

function toRecord(data: unknown): Record<string, unknown> | null {
  if (typeof data === 'string') {
    try {
      return toRecord(JSON.parse(data))
    } catch {
      return null
    }
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null
  return Object.fromEntries(Object.entries(data))
}

export function toSafePath(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_URL
  if (!/^\/(?![/\\])/.test(value)) return DEFAULT_URL
  if (/[\u0000-\u001f\u007f]/.test(value)) return DEFAULT_URL
  try {
    return new URL(value, ORIGEM_FALSA).origin === ORIGEM_FALSA ? value : DEFAULT_URL
  } catch {
    return DEFAULT_URL
  }
}

const NOTIFICATION_ICON = '/icons/icon-192.png'

export function buildNotification(text: string | undefined): {
  title: string
  options: { body: string; tag?: string; icon: string; data: string }
} {
  const { title, body, url, tag } = parsePushPayload(text)
  return { title, options: { body, tag, icon: NOTIFICATION_ICON, data: url } }
}

export function parsePushPayload(data: unknown): PushPayload {
  const record = toRecord(data)
  if (!record) return { ...DEFAULT_PUSH_PAYLOAD }
  const { title, body, tag } = record
  const payload: PushPayload = {
    title: typeof title === 'string' && title.trim() ? title : DEFAULT_TITLE,
    body: typeof body === 'string' ? body : '',
    url: toSafePath(record.url),
  }
  if (typeof tag === 'string' && tag) payload.tag = tag
  return payload
}
