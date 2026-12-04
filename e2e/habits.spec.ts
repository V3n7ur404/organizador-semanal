import { expect, test } from '@playwright/test'
import { deleteE2eHabits, openApp, setToday, TEST_PREFIX } from './helpers'

const HABIT = `${TEST_PREFIX} água`
const TODAY = '2030-03-10'

test.beforeEach(deleteE2eHabits)
test.afterEach(deleteE2eHabits)

test('criar hábito, bloquear dias anteriores e sincronizar marcações na nota', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00-03:00`))
  await openApp(page, '/habitos')
  await expect(page.getByRole('heading', { level: 1, name: 'Hábitos' })).toBeVisible()

  await page.getByRole('button', { name: 'Novo hábito' }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo hábito' })
  await dialog.getByLabel('Nome').fill(HABIT)
  await dialog.getByRole('button', { name: 'Salvar hábito' }).click()
  await expect(dialog).toHaveCount(0)

  const firstDay = page.getByRole('button', { name: `${HABIT}, 10 de março` })
  for (let day = 1; day <= 9; day += 1) {
    await expect(page.getByRole('button', { name: `${HABIT}, ${day} de março` })).toBeDisabled()
  }
  await firstDay.click()
  await expect(firstDay).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('1 de 1 dias marcados')).toBeVisible()
  await expect(page.getByText('1 dia', { exact: true }).first()).toBeVisible()

  await setToday(page, '2030-03-11')
  await page.getByRole('link', { name: 'Hoje' }).click()
  const stripDay = page.getByRole('button', { name: `${HABIT}, 11 de março` })
  await stripDay.click()
  await expect(stripDay).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: 'Hábitos' }).click()
  await expect(page.getByRole('button', { name: `${HABIT}, 11 de março` })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('2 dias', { exact: true }).first()).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: `${HABIT}, 9 de março` })).toBeDisabled()
  await expect(page.getByRole('button', { name: `${HABIT}, 11 de março` })).toHaveAttribute('aria-pressed', 'true')
})
