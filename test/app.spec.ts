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
  note: '',
  wants: [['kabir'], ['mira'], ['kabir', 'mira']][i % 3],
  added_at: new Date(Date.UTC(2026, 0, 1) + i * 36e5).toISOString(),
  plan_on: null,
  done_on: null,
  paid_on: null,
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
  await button(mira, 'You and settings').click()
  await button(mira, 'Switch to Mira').click()
  await expect(mira.getByRole('heading', { name: 'Kabir would like' })).toBeVisible()
  // The first visit's own news comes first.
  await expect(page.locator('.tale')).toContainText('We did it!')

  await page.getByLabel('What is it?').fill('Board game bar')
  await button(page, 'Save').click()
  await expect(button(mira, 'Me too: Board game bar')).toBeVisible()
  // Both change the list without a reload in between.
  await button(mira, 'Me too: Board game bar').click()
  await button(page, 'Me too: A reading lamp').click()
  await expect(page.locator('.sum')).toHaveText('5 things')
  await expect(mira.locator('.sum')).toHaveText('5 things')
  await expect(page.locator('.tale')).toContainText('Mira wants Board game bar too!')
})

test('news that arrives together is all told', async ({ page }) => {
  // The whale never stops bobbing, and a click waits for things to be still.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const tale = page.locator('.tale')
  await expect(tale).toContainText('We did it! Little Fern Café')
  // As if a "me too" and a finished wish both came while Kabir was away.
  await page.evaluate(() => {
    const seen = JSON.parse(localStorage['seen:kabir'])
    const away = { ...seen, 'sample-0': 'one', 'sample-3': undefined, 'sample-9': 'both' }
    localStorage['seen:kabir'] = JSON.stringify(away)
  })
  await page.reload()
  await expect(tale).toContainText('We did it! Little Fern Café')
  await tale.click()
  await expect(tale).toContainText('Mira wants Mango Tree Café too!')
  await tale.click()
  await expect(tale).toContainText('Mira would like Paper Moon Ramen.')
})

test('the same wish twice is one wish, however it is written', async ({ page }) => {
  await page.goto('/')
  const name = page.getByLabel('What is it?')
  await name.fill('  PAPER   moon-ramen ')
  await button(page, 'Save').click()
  await expect(page.getByRole('status')).toContainText('Mira wanted it too. It’s gold!')
  await expect(page.locator('.sum')).toHaveText('4 things')
  await expect(name).toHaveValue('')

  await name.fill('mango tree CAFE')
  await button(page, 'Save').click()
  await expect(page.getByRole('status')).toContainText('Mango Tree Café is already on your list')

  // A small slip in the spelling asks, and the answer decides.
  const sheet = page.getByRole('dialog', { name: 'Is it the same one?' })
  await name.fill('Mango Tre Cafe')
  await button(page, 'Save').click()
  await expect(sheet).toContainText('“Mango Tree Café” is already on your list, under Eat.')
  await button(page, 'Yes, the same').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.locator('.sum')).toHaveText('4 things')
  await name.fill('Rooftop pizzas')
  await button(page, 'Save').click()
  await button(page, 'No, add “Rooftop pizzas”').click()
  await tab(page, 'Wishes').click()
  await expect(page.locator('.row')).toHaveCount(10)

  // Renaming one wish to another's name is refused, and says why.
  await page.getByRole('button', { name: /^Rooftop pizzas/ }).click()
  const editor = page.getByRole('dialog', { name: 'Wish' })
  await editor.getByLabel('What is it?').fill('rooftop PIZZA')
  await editor.getByRole('button', { name: 'Save' }).click()
  await expect(editor.getByRole('alert')).toHaveText('That name is already on your list.')
})

test('a payment in Tandem asks once', async ({ page }) => {
  await page.goto('/')
  const asked = page.getByRole('region', { name: 'A payment in Tandem' })
  await expect(asked).toContainText('Rooftop pizza')
  await button(page, 'Not this time').click()
  await expect(asked).toHaveCount(0)
  await page.evaluate(() => localStorage.removeItem('wishes'))
  await page.reload()
  await button(page, 'Yes, tick it off').click()
  await expect(asked).toHaveCount(0)
  await expect(panel(page, '9 done together')).toContainText('Rooftop pizza')
})

test('the footnote is on every page', async ({ page }) => {
  await page.goto('/')
  for (const name of ['Home', 'Wishes', 'Town']) {
    await tab(page, name).click()
    await expect(page.getByRole('link', { name: /GitHub/ })).toBeVisible()
  }
})

test('only a name can be added, never a link', async ({ page }) => {
  await page.goto('/')
  const name = page.getByLabel('What is it?')
  await name.fill('https://example.com/reel/abc')
  await button(page, 'Save').click()
  expect(await name.evaluate((el: HTMLInputElement) => el.validity.patternMismatch)).toBe(true)
  await button(page, 'Add a wish').first().click()
  const sheet = page.getByRole('dialog', { name: 'Add a wish' })
  await expect(sheet.getByLabel('Link')).toHaveCount(0)
  await sheet.getByLabel('What is it?').fill('Tiny bakery')
  await sheet.getByRole('button', { name: 'Save' }).click()
  await tab(page, 'Wishes').click()
  await expect(page.locator('.row')).toHaveCount(10)
  await page.getByRole('button', { name: /^Tiny bakery/ }).click()
  page.once('dialog', (d) => d.accept())
  await button(page, 'Delete').click()
  await expect(page.locator('.row')).toHaveCount(9)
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
