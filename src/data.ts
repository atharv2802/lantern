import { createClient } from '@supabase/supabase-js'
import { keyOf } from './names'
import type { Pictures } from './photos'

export const showcase = import.meta.env.MODE === 'demo'
const url = showcase ? '' : import.meta.env.VITE_SUPABASE_URL
const key = showcase ? '' : import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const practice = showcase || (import.meta.env.DEV && !url && !key)
/* The two sibling apps. A demo opens their demos. */
const path = practice ? '/demo/' : '/'
export const siblings = [
  ['Tandem', 'https://tandem-31s.pages.dev' + path],
  ['Trellis', 'https://trellis-bcx.pages.dev' + path],
]
export const db = !practice && url && key ? createClient(url, key) : null

export const kinds = ['Eat', 'Watch', 'Go', 'Buy'] as const
export type Kind = (typeof kinds)[number]
export interface Member {
  id: string
  name: string
  color: 'sprig' | 'luna'
}
export interface Wish {
  id: string
  name: string
  kind: Kind
  note: string
  wants: string[] // who would like it
  added_at: string
  plan_on: string | null // the day they picked for it
  done_on: string | null
  memory: string // a line about it, once it is done
  photo: string // the name of its photo, if it has one
  paid_on: string | null // Tandem saw a payment at a place with this name
}
export type Draft = Pick<Wish, 'name' | 'kind' | 'note'>
export interface Household {
  me: string
  nudge: string | null // on the first weekend of a month, one they have long wanted
  members: Member[]
  wishes: Wish[]
}
export type Action = 'want' | 'pass' | 'plan' | 'unplan' | 'done' | 'undo' | 'not_there' | 'delete'
export interface Api {
  load(): Promise<Omit<Household, 'members'> & { members: { id: string; name: string }[] }>
  add(draft: Draft): Promise<string>
  act(id: string, action: Action, day?: string, memory?: string): Promise<void>
  /* The day is when they did it, or plan to. */
  edit(id: string, draft: Draft, day: string | null, memory?: string): Promise<void>
  /* Puts a photo on something they did, or takes it off. */
  photo(id: string, pictures: Pictures | null): Promise<void>
  /* An address the browser can show. */
  picture(image: string, small: boolean): Promise<string>
}

export async function rpc<T = void>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!db) throw Error('Connect Supabase to use Lantern.')
  const { data, error } = await db.rpc(name, args)
  if (!error) return data
  if (error.code === '23505') throw Error('That name is already on your list.')
  if (error.code === 'P0002') throw Error('This one has just changed. Close it and look again.')
  if (error.code === '42501') throw Error('This login does not belong to the household.')
  throw Error('That did not work. Check your connection and try again.')
}
/* Tell the other person's phones. The change itself is already safe, so a failure is quiet. */
const announce = () => void db?.functions.invoke('lantern-news').catch(() => {})
/* Photos are private, so every request shows who is asking. */
async function visit(path: string, method: string, body?: FormData) {
  const { data } = await db!.auth.getSession()
  const answer = await fetch('/photos/' + path, {
    method,
    body,
    headers: { authorization: 'Bearer ' + data.session?.access_token },
    signal: AbortSignal.timeout(60000),
  }).catch(() => null)
  if (!answer?.ok)
    throw Error('The photo did not get through. Check your connection and try again.')
  return answer.blob()
}
const live: Api = {
  load: () => rpc('lantern'),
  async add({ name, kind, note }) {
    const id = await rpc<string>('lantern_add', { title: name, sort: kind, detail: note })
    announce()
    return id
  },
  async act(id, action, day, memory) {
    await rpc('lantern_act', { target: id, action, day: day ?? null, words: memory ?? null })
    if (['want', 'plan', 'done'].includes(action)) announce()
  },
  async edit(id, { name, kind, note }, day, memory) {
    const words = memory ?? null
    await rpc('lantern_edit', { target: id, title: name, sort: kind, detail: note, day, words })
    announce()
  },
  async photo(id, pictures) {
    const form = new FormData()
    if (pictures) for (const [size, file] of Object.entries(pictures)) form.set(size, file)
    await visit(id, pictures ? 'PUT' : 'DELETE', pictures ? form : undefined)
  },
  picture: async (image, small) =>
    URL.createObjectURL(await visit(image + (small ? '?small' : ''), 'GET')),
}
// The made-up household uses this file too, so it can only load after it.
const api = practice ? import('./practice').then((m) => m.api) : live
export const add: Api['add'] = async (...args) => (await api).add(...args)
export const act: Api['act'] = async (...args) => (await api).act(...args)
export const edit: Api['edit'] = async (...args) => (await api).edit(...args)
export const photo: Api['photo'] = async (...args) => (await api).photo(...args)
/* Each photo is fetched once while the app is open. One that failed may be tried again. */
const shown = new Map<string, Promise<string>>()
export function picture(image: string, small = false) {
  const name = image + small
  if (!shown.has(name)) {
    const address = Promise.resolve(api).then((a) => a.picture(image, small))
    shown.set(name, address)
    address.catch(() => shown.delete(name))
  }
  return shown.get(name)!
}
export async function load(): Promise<Household> {
  const { members, ...rest } = await (await api).load()
  // In order of name, as in Tandem, so each person is the same character in both.
  return {
    ...rest,
    members: [...members]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((m, i) => ({ ...m, color: i ? 'luna' : 'sprig' })),
  }
}

/* Dates are days in India, as in the database. */
export const day = (offset = 0) =>
  new Date(Date.now() + offset * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
export const dateTitle = (date: string) =>
  new Date(date + 'T00:00')
    .toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: date.startsWith(day().slice(0, 4)) ? undefined : 'numeric',
    })
    .replaceAll(' ', '\u00a0') // a date stays on one line
export const soon = (date: string) => {
  const days = Math.round((Date.parse(date) - Date.parse(day())) / 864e5)
  return days ? (days === 1 ? 'tomorrow' : `in ${days} days`) : 'today'
}
export const isBoth = (w: Wish) => w.wants.length > 1

export const same = (a: Draft, b: Draft) => a.kind === b.kind && keyOf(a.name) === keyOf(b.name)
