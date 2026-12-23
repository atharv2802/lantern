import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { onRequest } from '../functions/photos/[id].ts'
import { household, kabir, mira, stranger } from './household.mjs'

const picture = (size = 2000, start = [0xff, 0xd8, 0xff, 0xe0]) => {
  const bytes = new Uint8Array(size)
  bytes.set(start)
  return new Blob([bytes])
}
const files = new Map()
let home, broken
const PHOTOS = {
  get: async (key) => (files.has(key) ? { body: new Blob([files.get(key)]).stream() } : null),
  put: async (key, value) => void files.set(key, value),
  delete: async (keys) => keys.forEach((key) => files.delete(key)),
}
const env = { PHOTOS, SUPABASE_URL: 'https://db.test', SUPABASE_PUBLISHABLE_KEY: 'key' }

/* The real rules in a throwaway database. The token is simply who is calling. */
globalThis.fetch = async (url, { headers, body }) => {
  const name = url.split('/').pop()
  if (broken === name) return new Response(null, { status: 500 })
  const args = JSON.parse(body)
  const slots = Object.keys(args).map((key, i) => `${key}=>$${i + 1}`)
  const user = headers.authorization.replace('Bearer ', '')
  try {
    const sql = `to_json(public.${name}(${slots}))`
    return Response.json(await home.as(user, sql, Object.values(args)))
  } catch (e) {
    return new Response(null, { status: e.code === '42501' ? 403 : 400 })
  }
}
const call = async (method, id, user, form, query = '') => {
  const body = form && Object.entries(form).reduce((f, [k, v]) => (f.set(k, v), f), new FormData())
  const headers = user ? { authorization: 'Bearer ' + user } : {}
  const request = new Request(`https://site.test/photos/${id}${query}`, { method, headers, body })
  return onRequest({ request, env, params: { id } })
}
const both = (size) => ({ large: picture(size), small: picture(300) })
const photo = async (id) => (await home.list()).find((w) => w.id === id).photo

let id
beforeEach(async () => {
  files.clear()
  broken = ''
  home = await household()
  id = await home.add(kabir, 'Tea house')
  await home.act(kabir, id, 'done', await home.today())
})

test('a photo is kept, seen by both, changed and removed', async () => {
  assert.equal((await call('PUT', id, kabir, both())).status, 204)
  const first = await photo(id)
  assert.deepEqual([...files.keys()].sort(), [`${first}-small.jpg`, `${first}.jpg`])
  const seen = await call('GET', first, mira)
  assert.equal(seen.headers.get('content-type'), 'image/jpeg')
  assert.match(seen.headers.get('cache-control'), /^private/)
  assert.equal((await seen.arrayBuffer()).byteLength, 2000)
  const small = await call('GET', first, mira, undefined, '?small')
  assert.equal((await small.arrayBuffer()).byteLength, 300)

  // The other person changes it, and the old files go.
  assert.equal((await call('PUT', id, mira, both(5000))).status, 204)
  const second = await photo(id)
  assert.notEqual(second, first)
  assert.deepEqual([...files.keys()].sort(), [`${second}-small.jpg`, `${second}.jpg`])
  assert.equal((await call('GET', first, kabir)).status, 404)

  // "Not done yet" keeps it.
  await home.act(kabir, id, 'undo')
  assert.equal(await photo(id), second)
  assert.equal((await call('DELETE', id, kabir)).status, 204)
  assert.equal(await photo(id), '')
  assert.equal(files.size, 0)
  assert.equal((await call('DELETE', id, kabir)).status, 204) // nothing left, nothing wrong
})

test('strangers and visitors get nothing and leave nothing', async () => {
  await call('PUT', id, kabir, both())
  const image = await photo(id)
  for (const [user, status] of [
    [stranger, 403],
    ['', 401],
  ]) {
    assert.equal((await call('GET', image, user)).status, status)
    assert.equal((await call('PUT', id, user, both())).status, status)
    assert.equal((await call('DELETE', id, user)).status, status)
  }
  assert.equal(await photo(id), image)
  assert.equal(files.size, 2)
})

test('only small real pictures, only for things that are done', async () => {
  const png = picture(500, [0x89, 0x50, 0x4e, 0x47])
  for (const [form, status] of [
    [{ large: png, small: picture(300) }, 415],
    [{ large: picture(), small: new Blob(['<svg onload=alert(1)>']) }, 415],
    [{ large: picture(), small: new Blob([]) }, 415],
    [{ large: picture() }, 400],
    [{ large: 'words', small: 'words' }, 400],
    [undefined, 400],
    [both(1_000_001), 413],
    [{ large: picture(), small: picture(100_001) }, 413],
  ])
    assert.equal((await call('PUT', id, kabir, form)).status, status)
  const open = await home.add(kabir, 'Not yet')
  assert.equal((await call('PUT', open, kabir, both())).status, 400)
  assert.equal((await call('PUT', crypto.randomUUID(), kabir, both())).status, 400)
  for (const bad of ['../secret', 'x', ''])
    assert.equal((await call('GET', bad, kabir)).status, 404)
  assert.equal((await call('POST', id, kabir, both())).status, 405)
  assert.equal(files.size, 0)
})

test('a failure leaves no loose files and keeps the old photo', async () => {
  await call('PUT', id, kabir, both())
  const image = await photo(id)
  broken = 'lantern_photo'
  assert.equal((await call('PUT', id, kabir, both())).status, 500)
  assert.equal(files.size, 2)
  broken = ''
  assert.equal(await photo(id), image)
  assert.equal((await call('GET', image, kabir)).status, 200)
})
