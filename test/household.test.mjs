import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { keyOf, similar } from '../src/names.ts'

const [kabir, mira, stranger] = [1, 2, 3].map((n) => '00000000-0000-4000-8000-00000000000' + n)

/* Only the parts of Supabase and Tandem that Lantern leans on. */
async function household() {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create schema tandem;
    create table tandem.members(id uuid primary key, name text not null);
    create table tandem.entries(merchant text not null, kind text not null, paid_at timestamp(0) not null);
    create function tandem.member() returns uuid language plpgsql stable set search_path='' as $$
    begin
      if not exists(select 1 from tandem.members where id=auth.uid()) then
        raise exception 'Household membership required' using errcode='42501';
      end if;
      return auth.uid();
    end $$;
    insert into tandem.members values ('${kabir}','Kabir'),('${mira}','Mira');`)
  for (const file of (await readdir('supabase/migrations')).sort())
    await db.exec(await readFile('supabase/migrations/' + file, 'utf8'))
  const as = (user, sql, values = [], role = 'authenticated') =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [user])
      await tx.exec('set local role ' + role)
      return (await tx.query(`select ${sql} as result`, values)).rows[0].result
    })
  return {
    db,
    as,
    list: async (user = kabir) => (await as(user, 'public.lantern()')).wishes,
    add: (user, name, kind = 'Eat') => as(user, 'public.lantern_add($1,$2,$3)', [name, kind, '']),
    act: (user, id, action, day = null, words = null) =>
      as(user, 'public.lantern_act($1,$2,$3,$4)', [id, action, day, words]),
    edit: (user, id, name, kind = 'Eat', day = null, words = null) =>
      as(user, 'public.lantern_edit($1,$2,$3,$4,$5,$6)', [id, name, kind, '', day, words]),
    pay: (merchant, when = 'now()', kind = 'Expense') =>
      db.query(
        `insert into tandem.entries values($1,$2,(${when}) at time zone 'Asia/Kolkata' + interval '1 second')`,
        [merchant, kind],
      ),
    day: async (offset) =>
      (await db.query('select (lantern.today()+$1::int)::text as d', [offset])).rows[0].d,
    today: async () => (await db.query('select lantern.today()::text as d')).rows[0].d,
  }
}
const code = (expected) => (e) => e.code === expected

test('one wish, however the name is written', async () => {
  const { add, list } = await household()
  const id = await add(kabir, '  Mango   Tree Café ')
  for (const name of ['mango tree cafe', 'MANGO TREE CAFÉ', 'Mango-Tree Cafe!', 'mangotree cafe'])
    assert.equal(await add(mira, name), id)
  const [wish, ...rest] = await list()
  assert.deepEqual(rest, [])
  assert.equal(wish.name, 'Mango Tree Café')
  assert.deepEqual(wish.wants, [kabir, mira])
  // The same name can be a film and a café.
  assert.notEqual(await add(mira, 'Mango Tree Café', 'Watch'), id)
})

test('the app and the database agree on names', async () => {
  const { db } = await household()
  const names = [
    'Mango Tree Café',
    '  MANGO\t tree\u00a0cafe ',
    'Salt & Pepper',
    'salt and pepper',
    'Joe’s "Corner" (Old) [Town]',
    'Blade-Runner: 2049',
    'a/b\\c^d_e`f{g|h}i~j',
    'चाय की दुकान',
    'Crème brûlée – ½',
    'ﬁne ＷＩＤＥ',
    '!!!',
    '?',
    '寿司',
    '#1 Pizza + $5 @ 100% * <x> = y; z, “q” ‘r’ • · —',
  ]
  for (const name of names) {
    const { rows } = await db.query('select lantern.name_key($1) as key', [name])
    assert.equal(rows[0].key, keyOf(name), name)
  }
})

test('a close name is worth a question, a different one is not', () => {
  for (const [a, b] of [
    ['Mango Tree Cafe', 'Mango Tre Cafe'],
    ['The Clockmaker', 'clockmaker'],
    ['Paper Moon', 'Paper Moon Ramen'],
    ['Rooftop pizza', 'Roof top pizzas'],
  ])
    assert.ok(similar(a, b) && similar(b, a), a + ' / ' + b)
  for (const [a, b] of [
    ['Dune Part 1', 'Dune Part 2'],
    ['Lamp', 'Camp'],
    ['Night garden walk', 'Pottery class'],
    ['Goa', 'Goat farm'],
  ])
    assert.ok(!similar(a, b), a + ' / ' + b)
})

test('only names, never links or nothing', async () => {
  const { add, list } = await household()
  for (const name of ['https://example.com/reel', 'see HTTP://x.y', '   ', 'x'.repeat(81)])
    await assert.rejects(add(kabir, name), code('23514'))
  await assert.rejects(add(kabir, 'Tea', 'Sleep'), code('23514'))
  assert.deepEqual(await list(), [])
})

test('from me too to the town and back', async () => {
  const { add, act, list, edit, today } = await household()
  const id = await add(kabir, 'Tea house')
  const other = await add(mira, 'Long film', 'Watch')
  await act(mira, id, 'want')
  await act(mira, id, 'want')
  assert.deepEqual((await list())[1].wants, [kabir, mira])
  await act(mira, id, 'pass')
  assert.deepEqual((await list())[1].wants, [kabir])
  await act(kabir, id, 'pass') // the last person cannot leave it with nobody
  assert.deepEqual((await list())[1].wants, [kabir])

  await act(kabir, id, 'plan')
  await act(kabir, other, 'plan') // dinner, then a film, and picking it is wanting it
  const planned = await list()
  assert.deepEqual(
    planned.map((w) => w.plan_on),
    [await today(), await today()],
  )
  assert.deepEqual(planned[0].wants, [mira, kabir])

  await assert.rejects(act(mira, id, 'delete'), code('P0002'))
  await assert.rejects(act(kabir, id, 'done', '2999-01-01'))
  await assert.rejects(act(kabir, id, 'done'))
  await act(kabir, id, 'done', await today())
  await assert.rejects(act(mira, id, 'want'), code('P0002'))
  assert.equal((await list()).find((w) => w.id === id).done_on, await today())
  await edit(mira, id, 'Tea  house', 'Eat', '2026-01-02')
  assert.equal((await list()).find((w) => w.id === id).done_on, '2026-01-02')

  // Been there, and want to go again. Then the old one cannot come back beside it.
  const again = await add(kabir, 'tea house')
  assert.notEqual(again, id)
  await assert.rejects(act(kabir, id, 'undo'), code('23505'))
  await assert.rejects(edit(mira, other, 'TEA HOUSE', 'Eat'), code('23505'))
  await act(kabir, again, 'delete')
  await act(kabir, id, 'undo')
  assert.equal((await list()).find((w) => w.id === id).done_on, null)
  await assert.rejects(act(kabir, again, 'want'), code('P0002'))
})

test('a payment in Tandem asks once', async () => {
  const { add, act, list, pay, today } = await household()
  await pay('Tea House', "now() - interval '3 days'") // before the wish
  const id = await add(kabir, 'Tea House')
  const short = await add(kabir, 'Goa', 'Go')
  await pay('GOA STORES')
  await pay('Tea House', 'now()', 'Refund')
  await pay('My Tea House')
  const paid = async (wish) => (await list()).find((w) => w.id === wish).paid_on
  assert.equal(await paid(id), null)
  await pay('TEA-HOUSE PVT LTD')
  assert.equal(await paid(id), await today())
  assert.equal(await paid(short), null)
  await act(mira, id, 'not_there', await today())
  assert.equal(await paid(id), null)
  await pay('Tea House', "now() + interval '1 day'")
  assert.notEqual(await paid(id), null)
  await act(mira, id, 'done', await today())
  assert.equal(await paid(id), null)
  assert.ok(!('asked_on' in (await list())[0]))
})

test('strangers and visitors see and change nothing', async () => {
  const { as, add, act, edit, db } = await household()
  const id = await add(kabir, 'Tea house')
  const phone = 'https://web.push.apple.com/x'
  for (const attempt of [
    () => as(stranger, 'public.lantern()'),
    () => add(stranger, 'Mine'),
    () => act(stranger, id, 'delete'),
    () => edit(stranger, id, 'Mine'),
    () => as(stranger, 'public.lantern_device($1,$2)', [phone, {}]),
    () => as('', 'public.lantern()', [], 'anon'),
    () => as('', 'public.lantern_add($1,$2,$3)', ['Mine', 'Eat', ''], 'anon'),
    () => as(kabir, 'public.lantern_news()'),
    () => as(kabir, 'public.lantern_drop_device($1)', [phone]),
    () => as(kabir, '(select count(*) from lantern.wishes)'),
    () => as(kabir, "lantern.name_key('x')"),
    () => as(kabir, 'lantern.morning()'),
  ])
    await assert.rejects(attempt, code('42501'))
  assert.equal((await db.query('select name from lantern.wishes')).rows[0].name, 'Tea house')
})

test('news goes once, to the other person’s phones', async () => {
  const { as, add, act } = await household()
  const news = () => as('', 'public.lantern_news()', [], 'service_role')
  const save = (user, address, keys = { auth: 'a', p256dh: 'b' }) =>
    as(user, 'public.lantern_device($1,$2)', [address, keys])
  await assert.rejects(save(mira, 'https://example.com/collect'), code('23514'))
  await save(kabir, 'https://web.push.apple.com/kabir')
  await save(mira, 'https://web.push.apple.com/mira')
  const id = await add(kabir, 'Tea house')
  await act(mira, id, 'want')
  const heard = (await news()).map((n) => [n.said, n.wish, n.device.endpoint.split('/').pop()])
  assert.deepEqual(heard.sort(), [
    ['Kabir would like', 'Tea house', 'mira'],
    ['Mira wants it too', 'Tea house', 'kabir'],
  ])
  assert.deepEqual(await news(), [])
  await save(mira, 'https://web.push.apple.com/mira', null)
  await act(kabir, id, 'plan')
  assert.deepEqual(await news(), [])
})

test('a day ahead, told to the other and remembered in the morning', async () => {
  const { as, db, add, act, edit, list, day, today } = await household()
  const news = async () => {
    const all = await as('', 'public.lantern_news()', [], 'service_role')
    return all.map((n) => `${n.device.endpoint.split('/').pop()}: ${n.said}, ${n.wish}`).sort()
  }
  for (const [user, name] of [
    [kabir, 'kabir'],
    [mira, 'mira'],
  ])
    await as(user, 'public.lantern_device($1,$2)', ['https://web.push.apple.com/' + name, {}])
  const id = await add(kabir, 'Cabin', 'Go')
  await news()
  const plan = async () => (await list()).find((w) => w.id === id).plan_on

  await edit(mira, id, 'Cabin', 'Go', await day(3))
  assert.equal(await plan(), await day(3))
  assert.deepEqual((await list())[0].wants, [kabir, mira]) // planning it is wanting it
  assert.match((await news()).join(), /^kabir: Mira picked \w{3} \d{1,2} \w{3}, Cabin$/)
  await edit(mira, id, 'Cabin', 'Go', await day(3)) // the same day again is not news
  assert.deepEqual(await news(), [])
  await assert.rejects(edit(mira, id, 'Cabin', 'Go', await day(-1)))
  await assert.rejects(act(mira, id, 'plan', await day(800)))

  await db.query('select lantern.morning()')
  assert.deepEqual(await news(), [])
  await db.query('select lantern.morning($1)', [await day(3)])
  assert.deepEqual(await news(), [
    'kabir: Today is the day, Cabin',
    'mira: Today is the day, Cabin',
  ])

  await edit(kabir, id, 'Cabin', 'Go')
  assert.equal(await plan(), null)
  // A plan that has passed stays, to be asked about, until someone answers.
  await db.query('update lantern.wishes set plan_on=lantern.today()-1')
  await edit(kabir, id, 'Cabin by the lake', 'Go')
  assert.equal(await plan(), await day(-1))
  await act(kabir, id, 'unplan')
  assert.equal(await plan(), null)
  await act(kabir, id, 'done', await today())
  await assert.rejects(act(kabir, id, 'plan', await day(1)), code('P0002'))
})

test('a line to remember', async () => {
  const { add, act, edit, list, today } = await household()
  const id = await add(kabir, 'Tea house')
  await act(kabir, id, 'done', await today(), '  We got lost first ')
  assert.equal((await list())[0].memory, 'We got lost first')
  await edit(mira, id, 'Tea house', 'Eat', null, 'We got lost, twice')
  await edit(mira, id, 'Tea house') // an app that does not know about the line keeps it
  assert.equal((await list())[0].memory, 'We got lost, twice')
  await assert.rejects(edit(mira, id, 'Tea house', 'Eat', null, 'x'.repeat(101)), code('23514'))
  // Again! The old one stays, with its line.
  await add(mira, 'Tea house')
  assert.deepEqual(
    (await list()).map((w) => [w.memory, w.done_on !== null]),
    [
      ['', false],
      ['We got lost, twice', true],
    ],
  )
})

test('one old idea on the first weekend of a month', async () => {
  const { db, add, act } = await household()
  const nudge = async (date) =>
    (
      await db.query(
        'select (select name from lantern.wishes where id=lantern.nudge($1::date)) as name',
        [date],
      )
    ).rows[0].name
  assert.equal(await nudge('2027-03-05'), null)
  for (const name of ['Old and gold', 'Older and gold', 'Only mine', 'New'])
    await act(name === 'Only mine' ? kabir : mira, await add(kabir, name), 'want')
  await db.query("update lantern.wishes set added_at='2026-06-01'")
  await db.query("update lantern.wishes set added_at='2026-05-01' where name='Older and gold'")
  await db.query("update lantern.wishes set added_at='2027-02-20' where name='New'")
  for (const day of ['04', '08', '12', '13'])
    assert.equal(await nudge('2027-03-' + day), null, 'March ' + day)
  // Friday to Sunday, and another one the next month.
  for (const day of ['05', '06', '07']) assert.equal(await nudge('2027-03-' + day), 'Old and gold')
  assert.equal(await nudge('2027-04-02'), 'Older and gold')
  // Phones hear about it once, on the Friday.
  for (const day of ['04', '05', '06', '07', '12'])
    await db.query('select lantern.morning($1)', ['2027-03-' + day])
  const { rows } = await db.query('select actor,said,wish from lantern.news where actor is null')
  assert.deepEqual(rows, [{ actor: null, said: 'This weekend?', wish: 'Old and gold' }])
  // Not when there is already a plan for it.
  await db.query("update lantern.wishes set plan_on='2027-03-20' where name='Old and gold'")
  assert.equal(await nudge('2027-03-05'), 'Older and gold')
})
