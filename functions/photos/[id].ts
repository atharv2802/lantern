/* The door to the private photo bucket. Every call carries the person's own sign-in, and the
   database decides whether they belong to the household. */
interface Bucket {
  get(key: string): Promise<{ body: ReadableStream } | null>
  put(key: string, value: ArrayBuffer): Promise<unknown>
  delete(keys: string[]): Promise<void>
}
type Env = { PHOTOS: Bucket; SUPABASE_URL: string; SUPABASE_PUBLISHABLE_KEY: string }
type Call = { request: Request; env: Env; params: { id: string } }

const files = (image: string) => [`${image}.jpg`, `${image}-small.jpg`]
const isId = (id: string) => /^[0-9a-f-]{36}$/.test(id)
const reply = (status: number) => new Response(null, { status })

/* Asks the database as the person who is calling. Its refusal becomes ours. */
async function ask<T>({ request, env }: Call, name: string, args: object): Promise<T> {
  const answer = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      authorization: request.headers.get('authorization') ?? '',
      'content-type': 'application/json',
    },
    body: JSON.stringify(args),
  })
  if (!answer.ok) throw reply(answer.status)
  return answer.json()
}
async function jpeg(file: unknown, limit: number) {
  if (!(file instanceof Blob)) throw reply(400)
  if (file.size > limit) throw reply(413)
  const bytes = await file.arrayBuffer()
  if (new DataView(bytes).byteLength < 4 || new DataView(bytes).getUint32(0) >>> 8 !== 0xffd8ff)
    throw reply(415)
  return bytes
}

/* GET takes the name of a photo. PUT and DELETE take the wish it belongs to. */
async function answer(call: Call) {
  const { request, env, params } = call
  if (!isId(params.id)) return reply(404)
  if (!request.headers.get('authorization')) return reply(401)

  if (request.method === 'GET') {
    if (!(await ask<boolean>(call, 'lantern_has_photo', { image: params.id }))) return reply(404)
    const small = new URL(request.url).searchParams.has('small')
    const file = await env.PHOTOS.get(files(params.id)[small ? 1 : 0])
    if (!file) return reply(404)
    return new Response(file.body, {
      headers: {
        'content-type': 'image/jpeg',
        'x-content-type-options': 'nosniff',
        'cache-control': 'private, max-age=31536000, immutable', // a new photo gets a new name
      },
    })
  }

  let image = ''
  if (request.method === 'PUT') {
    await ask(call, 'lantern_has_photo', { image }) // members only, before reading anything
    if (Number(request.headers.get('content-length')) > 1.2e6) return reply(413)
    const form = await request.formData().catch(() => new FormData())
    const pictures = [await jpeg(form.get('large'), 1e6), await jpeg(form.get('small'), 1e5)]
    image = crypto.randomUUID()
    await Promise.all(files(image).map((key, i) => env.PHOTOS.put(key, pictures[i])))
  } else if (request.method !== 'DELETE') return reply(405)

  let before = ''
  try {
    before = await ask<string>(call, 'lantern_photo', { target: params.id, image })
  } catch (refusal) {
    if (image) await env.PHOTOS.delete(files(image))
    throw refusal
  }
  if (before) await env.PHOTOS.delete(files(before))
  return reply(204)
}

export const onRequest = (call: Call) =>
  answer(call).catch((e) => {
    if (e instanceof Response) return e
    console.error('Photo failed', e)
    return reply(503)
  })
