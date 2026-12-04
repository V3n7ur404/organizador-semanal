import type { Page } from '@playwright/test'

export const TEST_PREFIX = 'e2e:'
const ACCESS_KEY_STORAGE = 'planner-access-key'

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Falta ${name}. Rode por scripts/e2e.sh, que passa o .env.local ao contêiner.`)
  return value
}

export async function openApp(page: Page, path = '/') {
  const key = requireEnv('PLANNER_KEY_TEST')
  await page.addInitScript(
    ([name, value]) => {
      localStorage.setItem(name, value)
    },
    [ACCESS_KEY_STORAGE, key] as const,
  )
  await page.goto(path)
}

export async function setToday(page: Page, isoDate: string) {
  await page.clock.setFixedTime(new Date(`${isoDate}T12:00:00-03:00`))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
}

export async function deleteE2eTasks() {
  const url = requireEnv('VITE_SUPABASE_URL')
  const response = await fetch(`${url}/rest/v1/tasks?title=like.${encodeURIComponent(`${TEST_PREFIX}*`)}`, {
    method: 'DELETE',
    headers: { apikey: requireEnv('VITE_SUPABASE_PUBLISHABLE_KEY'), 'x-planner-key': requireEnv('PLANNER_KEY_TEST') },
  })
  if (!response.ok) throw new Error(`Não apagou as tarefas de teste: ${response.status}`)
}

export async function deleteE2eHabits() {
  const url = requireEnv('VITE_SUPABASE_URL')
  const response = await fetch(`${url}/rest/v1/habits?name=like.${encodeURIComponent(`${TEST_PREFIX}*`)}`, {
    method: 'DELETE',
    headers: { apikey: requireEnv('VITE_SUPABASE_PUBLISHABLE_KEY'), 'x-planner-key': requireEnv('PLANNER_KEY_TEST') },
  })
  if (!response.ok) throw new Error(`Não apagou os hábitos de teste: ${response.status}`)
}
