import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { deleteE2eTasks, openApp, setToday, TEST_PREFIX } from './helpers'

const BREAD = `${TEST_PREFIX} comprar pão`
const MEETING = `${TEST_PREFIX} reunião`

test.beforeEach(deleteE2eTasks)
test.afterEach(deleteE2eTasks)

async function createTask(page: Page, title: string) {
  await page.getByRole('button', { name: 'Nova tarefa' }).first().click()
  await page.getByRole('dialog').getByLabel('Nome').fill(title)
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: title })).toBeVisible()
}

const nextDay = (page: Page) => page.getByRole('link', { name: /^Próximo dia/ }).click()
const previousDay = (page: Page) => page.getByRole('link', { name: /^Dia anterior/ }).click()
const taskBox = (page: Page, title: string) => page.getByRole('checkbox', { name: title })

test('carry-over, conclusão, remarcação e exclusão com o relógio em 2030', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2030-03-10T12:00:00-03:00'))
  await openApp(page)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('10 de março')

  await createTask(page, BREAD)

  await setToday(page, '2030-03-11')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('11 de março')
  await expect(page.getByRole('button', { name: BREAD })).toBeVisible()
  await expect(page.getByText('de ontem')).toBeVisible()

  await taskBox(page, BREAD).check()
  await expect(taskBox(page, BREAD)).toBeChecked()
  await nextDay(page)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('12 de março')
  await expect(page.getByText(BREAD)).toHaveCount(0)
  await previousDay(page)
  await previousDay(page)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('10 de março')
  await expect(taskBox(page, BREAD)).not.toBeChecked()
  await nextDay(page)

  await createTask(page, MEETING)
  await page.getByRole('button', { name: MEETING }).click()
  await page.getByRole('dialog').getByLabel('Dia', { exact: true }).fill('2030-03-15')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Remarcada para')).toBeVisible()
  await expect(taskBox(page, MEETING)).toHaveCount(0)

  for (let step = 0; step < 4; step += 1) await nextDay(page)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('15 de março')
  await expect(taskBox(page, MEETING)).toBeVisible()

  await page.getByRole('button', { name: MEETING }).click()
  await page.getByRole('button', { name: 'Apagar', exact: true }).click()
  await expect(page.getByRole('alertdialog', { name: `Apagar “${MEETING}”?` })).toBeVisible()
  await page.getByRole('button', { name: 'Apagar tarefa' }).click()
  await expect(page.getByText(MEETING)).toHaveCount(0)

  for (let step = 0; step < 4; step += 1) await previousDay(page)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('11 de março')
  await expect(page.getByText(MEETING)).toHaveCount(0)
  await expect(page.getByText('Remarcada para')).toHaveCount(0)
})

async function swipeLeft(page: Page, title: string, distance: number) {
  const box = await page.getByRole('checkbox', { name: title }).locator('xpath=ancestor::li').boundingBox()
  if (!box) throw new Error('Linha da tarefa não encontrada')
  const y = box.y + box.height / 2
  const startX = box.x + box.width - 120
  await page.mouse.move(startX, y)
  await page.mouse.down()
  await page.mouse.move(startX - distance / 2, y, { steps: 4 })
  await page.mouse.move(startX - distance, y, { steps: 4 })
  await page.mouse.up()
}

test('arrastar a tarefa para a esquerda mostra o X e apaga', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2030-03-10T12:00:00-03:00'))
  await openApp(page)
  await createTask(page, BREAD)

  await swipeLeft(page, BREAD, 110)
  const remove = page.getByRole('button', { name: `Excluir ${BREAD}` })
  await expect(remove).toBeVisible()
  await expect(page.getByRole('button', { name: BREAD, exact: true })).toBeVisible()

  await swipeLeft(page, BREAD, 300)
  await expect(page.getByText(BREAD, { exact: true })).toHaveCount(0)
  await expect(page.getByText('Tarefa apagada')).toBeVisible()
  await page.getByRole('button', { name: /Desfazer/ }).click()
  await expect(page.getByRole('button', { name: BREAD, exact: true })).toBeVisible()

  await swipeLeft(page, BREAD, 300)
  await expect(page.getByText('Tarefa apagada')).toBeVisible()
  await expect(page.getByText('Tarefa apagada')).toBeHidden({ timeout: 9000 })
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('10 de março')
  await expect(page.getByText(BREAD, { exact: true })).toHaveCount(0)
})
