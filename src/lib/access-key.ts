const STORAGE_NAME = 'planner-access-key'
const MAX_KEY_LENGTH = 512
const VISIBLE_ASCII = /^[\x21-\x7E]+$/

export function normalizeKey(raw: string): string {
  return raw.replace(/\s/g, '')
}

export function isWellFormedKey(key: string): boolean {
  return key.length <= MAX_KEY_LENGTH && VISIBLE_ASCII.test(key)
}

export function getAccessKey(): string | null {
  try {
    const stored: unknown = window.localStorage.getItem(STORAGE_NAME)
    return typeof stored === 'string' && isWellFormedKey(stored) ? stored : null
  } catch {
    return null
  }
}

export function saveAccessKey(key: string) {
  window.localStorage.setItem(STORAGE_NAME, normalizeKey(key))
}

export function clearAccessKey() {
  try {
    window.localStorage.removeItem(STORAGE_NAME)
  } catch {
    return
  }
}
