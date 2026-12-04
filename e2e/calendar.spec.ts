import { expect, test } from '@playwright/test'
import { deleteE2eTasks, openApp, TEST_PREFIX } from './helpers'

const FIRST = `${TEST_PREFIX} consulta`
const SECOND = `${TEST_PREFIX} exame`
const DAY = '2030-03-13'

test.beforeEach(deleteE2eTasks)
test.afterEach(deleteE2eTasks)

async function createTimedTask(page: Parameters<typeof openApp>[0], title: string, slot = '10:00', startOverride?: string) {
  await page.getByRole('button', { name: `Nova tarefa, quarta, 13 de março, ${slot}` }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nome').fill(title)
  if (startOverride) await dialog.getByLabel('Começa às').fill(startOverride)
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: new RegExp(`${title}, quarta,`) })).toBeVisible()
}

test('grade semanal, simultaneidade e resumo mensal', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${DAY}T12:00:00-03:00`))
  await openApp(page, `/semana/${DAY}`)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('12 a 14 de março')

  await createTimedTask(page, FIRST)
  await createTimedTask(page, SECOND, '11:00', '10:00')

  const firstBlock = page.getByRole('button', { name: new RegExp(`${FIRST}, quarta,`) })
  const secondBlock = page.getByRole('button', { name: new RegExp(`${SECOND}, quarta,`) })
  const [firstBox, secondBox] = await Promise.all([firstBlock.boundingBox(), secondBlock.boundingBox()])
  expect(firstBox).not.toBeNull()
  expect(secondBox).not.toBeNull()
  const separateColumns = firstBox!.x + firstBox!.width <= secondBox!.x + 1 || secondBox!.x + secondBox!.width <= firstBox!.x + 1
  expect(separateColumns).toBe(true)
  expect(Math.abs(firstBox!.y - secondBox!.y)).toBeLessThanOrEqual(1)

  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('12 a 14 de março')
  await expect(page.getByRole('button', { name: new RegExp(`${FIRST}, quarta,`) })).toBeVisible()

  await page.getByRole('link', { name: 'Mês' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Março de 2030')
  const monthDay = page.getByRole('button', { name: /^13 de março, quarta, 2 tarefas/ })
  await expect(monthDay).toBeVisible()
  await page.screenshot({ path: 'test-results/calendario-mensal-app.png' })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/calendario-mensal-app-escuro.png' })
  await page.emulateMedia({ colorScheme: 'light' })

  await monthDay.click()
  const summary = page.getByRole('dialog', { name: 'Quarta, 13 de março' })
  await expect(summary.getByText(FIRST)).toBeVisible()
  await expect(summary.getByText(SECOND)).toBeVisible()
  await expect(summary.getByRole('checkbox')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/calendario-resumo-app.png' })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/calendario-resumo-app-escuro.png' })
  await page.emulateMedia({ colorScheme: 'light' })
  await summary.getByRole('link', { name: 'Abrir a nota do dia' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('13 de março')
  await expect(page.getByRole('button', { name: FIRST })).toBeVisible()
  await expect(page.getByRole('button', { name: SECOND })).toBeVisible()
})
