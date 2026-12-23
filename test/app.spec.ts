import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
const watch = (page: Page) => page.on('pageerror', (e) => errors.push(e.message))
test.beforeEach(async ({ page }) => {
  errors.length = 0
  watch(page)
  await page.setViewportSize({ width: 390, height: 844 })
})
test.afterEach(() => expect(errors).toEqual([]))

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true })
const tab = (page: Page, name: string) => page.locator('.mnav').getByRole('button', { name })
const panel = (page: Page, title: string) =>
  page.locator('.panel').filter({ has: page.getByRole('heading', { name: title }) })
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
async function store(page: Page, wishes: object[]) {
  await page.addInitScript((data) => {
    if (!localStorage.wishes) localStorage.wishes = data
  }, JSON.stringify(wishes))
}
const wish = (i: number, more: object = {}) => ({
  id: 'w' + i,
  name: 'Wish number ' + i,
  kind: ['Eat', 'Watch', 'Go', 'Buy'][i % 4],
  link: '',
  note: '',
  wants: [['kabir'], ['mira'], ['kabir', 'mira']][i % 3],
  added_at: new Date(Date.UTC(2026, 0, 1) + i * 36e5).toISOString(),
  plan_on: null,
  done_on: null,
  ...more,
})

test('from a wish to the town', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.sum')).toHaveText('3 things')
  await button(page, 'Me too: Paper Moon Ramen').click()
  await expect(page.locator('.sum')).toHaveText('4 things')
  await expect(panel(page, 'Top of the list')).toContainText('Paper Moon Ramen')

  await button(page, 'We did it: Paper Moon Ramen').click()
  await button(page, 'We did it').click()
  await expect(page.locator('.sum')).toHaveText('3 things')
  await expect(page.locator('.landing')).not.toHaveCount(0)
  await expect(page.locator('.tale')).toContainText(/We did it! Paper Moon Ramen|2 new places/)
  await expect(panel(page, '9 done together')).toContainText('Paper Moon Ramen')

  await tab(page, 'Town').click()
  // Aim at the building itself, not its lights, which reach past the walls.
  await page.waitForTimeout(1000)
  const box = (await page.locator('.plot .wall2').last().boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator('.tale')).toContainText('Paper Moon Ramen, ')

  await page.getByPlaceholder('Search places').fill('ramen')
  await expect(page.locator('.row')).toHaveCount(1)
  await page.locator('.row .open').click()
  await button(page, 'Not done yet').click()
  await expect(page.locator('.row')).toHaveCount(0)
  await tab(page, 'Wishes').click()
  await expect(panel(page, 'You both want')).toContainText('Paper Moon Ramen')
})

test('tonight picks only cafés and films, both first', async ({ page }) => {
  await page.goto('/')
  await button(page, 'What shall we do tonight?').click()
  const seen = []
  for (let i = 0; i < 5; i++) {
    seen.push(await page.locator('.pick strong').innerText())
    await button(page, 'Another one').click()
  }
  expect(seen.slice(0, 2).sort()).toEqual(['Mango Tree Café', 'The Long Way Home'])
  expect(seen[2]).toBe('Paper Moon Ramen')
  expect(seen.slice(3).sort()).toEqual(['Robots in the Rain', 'Rooftop pizza'])
  const chosen = await page.locator('.pick strong').innerText()
  await button(page, 'Let’s do this').click()
  await expect(page.locator('.kicker')).toHaveText('Tonight')
  await expect(page.locator('.sum')).toHaveText(chosen)
  await expect(page.locator('.tale')).toContainText(chosen + ' tonight!')
})

test('two windows, two people', async ({ page, context }) => {
  const mira = await context.newPage()
  watch(mira)
  await page.goto('/')
  await mira.goto('/')
  await button(mira, 'Who is using this').click()
  await button(mira, 'Switch to Mira').click()
  await expect(mira.getByRole('heading', { name: 'Kabir would like' })).toBeVisible()

  await page.getByLabel('What is it?').fill('Board game bar')
  await button(page, 'Save').click()
  await expect(button(mira, 'Me too: Board game bar')).toBeVisible()
  // Both change the list without a reload in between.
  await button(mira, 'Me too: Board game bar').click()
  await button(page, 'Me too: A reading lamp').click()
  await expect(page.locator('.sum')).toHaveText('5 things')
  await expect(mira.locator('.sum')).toHaveText('5 things')
  await expect(page.locator('.tale')).toContainText('Mira wants Board game bar too!')

  // Asking for the same thing is a "me too", not a second row.
  await page.getByLabel('What is it?').fill('  paper moon ramen ')
  await button(page, 'Save').click()
  await expect(page.getByRole('status')).toContainText('It’s gold!')
  await expect(page.locator('.sum')).toHaveText('6 things')
})

test('a link asks for a name and must be a web address', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('What is it?').fill('https://example.com/reel/abc')
  await button(page, 'Save').click()
  const sheet = page.getByRole('dialog', { name: 'Add a wish' })
  await expect(sheet.getByLabel('Link')).toHaveValue('https://example.com/reel/abc')
  await sheet.getByLabel('What is it?').fill('Tiny bakery')
  await sheet.getByLabel('Link').fill('javascript:alert(1)')
  await sheet.getByRole('button', { name: 'Save' }).click()
  await expect(sheet).toBeVisible()
  await sheet.getByLabel('Link').fill('https://example.com/reel/abc')
  await sheet.getByRole('button', { name: 'Save' }).click()
  await tab(page, 'Wishes').click()
  await page.getByRole('button', { name: /Tiny bakery Eat/ }).click()
  await expect(page.getByRole('link', { name: 'Open the link' })).toHaveAttribute(
    'href',
    'https://example.com/reel/abc',
  )
  page.once('dialog', (d) => d.accept())
  await button(page, 'Delete').click()
  await expect(page.getByText('Tiny bakery')).toHaveCount(0)
})

test('a long list still fits', async ({ page }) => {
  await store(page, [
    ...Array.from({ length: 60 }, (_, i) => wish(i)),
    ...Array.from({ length: 40 }, (_, i) =>
      wish(100 + i, {
        wants: ['kabir', 'mira'],
        done_on: '2026-03-' + String((i % 28) + 1).padStart(2, '0'),
      }),
    ),
    wish(200, {
      name: 'A very long name '.repeat(4) + 'thatneverseemstoendatall',
      wants: ['mira'],
    }),
  ])
  await page.goto('/')
  await expect(page.locator('.wish')).toHaveCount(9)
  await expect(page.locator('.wish .gold')).toHaveCount(9)
  expect(await sideways(page)).toBe(0)
  await tab(page, 'Wishes').click()
  await expect(page.locator('.row')).toHaveCount(61)
  expect(await sideways(page)).toBe(0)
  await page.getByPlaceholder('Search wishes').fill('number 59')
  await expect(page.locator('.row')).toHaveCount(1)
  await tab(page, 'Town').click()
  await expect(page.locator('.memory')).toHaveCount(24)
  expect(await sideways(page)).toBe(0)
})

test('an empty start', async ({ page }) => {
  await store(page, [])
  await page.goto('/')
  await expect(page.locator('.sum')).toHaveText('Nothing yet')
  await button(page, 'What shall we do tonight?').click()
  await expect(page.getByText('Nothing to pick from yet')).toBeVisible()
  await button(page, 'Close').click()
  await tab(page, 'Town').click()
  await expect(page.locator('.tale')).toContainText('Nothing built yet')
})

test('everything rests with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('.tale')).toContainText('We did it! Little Fern Café')
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  await expect(page.locator('.landing .build')).toBeVisible()
})
