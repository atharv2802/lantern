import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import { generateRequestDetails } from 'npm:web-push@4.0.0'

const site = 'https://lantern-9tn.pages.dev'
const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!).default,
  { auth: { persistSession: false } },
)
type News = { said: string; wish: string; device: { endpoint: string } }

/* The app calls this after a change. It takes nothing from the caller: what to say, and to
   whom, comes from the database, and each piece of news is handed out once. */
Deno.serve(async (request) => {
  const headers = {
    'Access-Control-Allow-Origin': site,
    'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
  }
  const reply = (status: number) => Response.json({ status }, { status, headers })
  if (request.method === 'OPTIONS') return new Response(null, { headers })
  if (request.method !== 'POST') return reply(405)
  const jwt = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
  if (!jwt || !(await db.auth.getUser(jwt)).data.user) return reply(401)

  const { data, error } = await db.rpc('lantern_news')
  if (error) {
    console.error('News unavailable', error.message)
    return reply(503)
  }
  const vapidDetails = { subject: site, ...JSON.parse(Deno.env.get('LANTERN_PUSH_KEYS')!) }
  await Promise.allSettled(
    (data as News[]).map(async ({ said, wish, device }) => {
      const { endpoint, headers, body } = generateRequestDetails(
        device,
        JSON.stringify({ title: said, body: wish }),
        { vapidDetails, TTL: 86400 },
      )
      const { status } = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        headers,
        body,
        signal: AbortSignal.timeout(5000),
      })
      // This phone removed Lantern or turned notifications off.
      if (status === 404 || status === 410)
        await db.rpc('lantern_drop_device', { address: endpoint })
      else if (status >= 300) console.error('Notification refused', status)
    }),
  )
  return reply(200)
})
