/* A made-up household, kept in this browser. Two windows share it, one for each person. */
export const kinds = ['Eat', 'Watch', 'Go', 'Buy'] as const
export type Kind = (typeof kinds)[number]
export interface Member {
  id: string
  name: string
}
export interface Wish {
  id: string
  name: string
  kind: Kind
  link: string
  note: string
  wants: string[] // who would like it
  added_at: string
  plan_on: string | null // the evening they picked it for
  done_on: string | null
}
export type Draft = Pick<Wish, 'name' | 'kind' | 'link' | 'note'>

export const members: Member[] = [
  { id: 'kabir', name: 'Kabir' },
  { id: 'mira', name: 'Mira' },
]
export const day = (offset = 0) => {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return date.toLocaleDateString('en-CA') // YYYY-MM-DD, in local time
}
export const dateTitle = (date: string) =>
  new Date(date + 'T00:00')
    .toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: date.startsWith(day().slice(0, 4)) ? undefined : 'numeric',
    })
    .replaceAll(' ', '\u00a0') // a date stays on one line
export const isBoth = (w: Wish) => w.wants.length === members.length

function sample(): Wish[] {
  const [k, m] = members.map((x) => x.id)
  const rows: [string, Kind, string, string[], number?][] = [
    ['Mango Tree Café', 'Eat', 'Hill Road', [k, m]],
    ['The Long Way Home', 'Watch', '2 h 4 min', [m, k]],
    ['Cabin weekend', 'Go', '2 nights', [k, m]],
    ['Paper Moon Ramen', 'Eat', 'Old Market', [m]],
    ['Night garden walk', 'Go', 'Lake side', [m]],
    ['A reading lamp', 'Buy', 'For the corner', [m]],
    ['Rooftop pizza', 'Eat', 'The one with the swing', [k]],
    ['Robots in the Rain', 'Watch', 'Animated, 95 min', [k]],
    ['Pottery class', 'Go', 'Sunday mornings', [k]],
    ['Little Fern Café', 'Eat', 'Window seat', [k, m], -4],
    ['Moonlit Harbour', 'Watch', '', [m, k], -10],
    ['Lighthouse drive', 'Go', '', [k, m], -23],
    ['Camping by the lake', 'Go', '', [k, m], -31],
    ['The blue armchair', 'Buy', '', [m, k], -52],
    ['Dosa on the corner', 'Eat', '', [k, m], -60],
    ['The Clockmaker', 'Watch', '', [m, k], -75],
    ['Sunrise trek', 'Go', '', [k, m], -96],
  ]
  return rows.map(([name, kind, note, wants, done], i) => ({
    id: 'sample-' + i,
    name,
    kind,
    note,
    wants,
    link: '',
    added_at: new Date(Date.now() - (i + 1) * 36e5 * 20).toISOString(),
    plan_on: null,
    done_on: done ? day(done) : null,
  }))
}

export function read(): Wish[] {
  if (!localStorage.wishes) localStorage.wishes = JSON.stringify(sample())
  return JSON.parse(localStorage.wishes)
}
/* Always starts from what is stored, so the other window's changes are never lost. */
export function write(change: (wishes: Wish[]) => Wish[]) {
  const next = change(read())
  localStorage.wishes = JSON.stringify(next)
  return next
}
export function reset() {
  for (const key of ['wishes', ...members.map((m) => 'seen:' + m.id)]) localStorage.removeItem(key)
}

export const patch = (id: string, change: Partial<Wish>) => (wishes: Wish[]) =>
  wishes.map((w) => (w.id === id ? { ...w, ...change } : w))
export const want = (id: string, me: string) => (wishes: Wish[]) =>
  wishes.map((w) => (w.id === id ? { ...w, wants: [...new Set([...w.wants, me])] } : w))
export const same = (a: Draft, b: Draft) =>
  a.kind === b.kind && a.name.trim().toLowerCase() === b.name.trim().toLowerCase()
/* Wishing for something already on the list is a "me too". */
export const add = (draft: Draft, me: string) => (wishes: Wish[]) => {
  const twin = wishes.find((w) => !w.done_on && same(w, draft))
  if (twin) return want(twin.id, me)(wishes)
  const wish: Wish = {
    ...draft,
    id: crypto.randomUUID(),
    wants: [me],
    added_at: new Date().toISOString(),
    plan_on: null,
    done_on: null,
  }
  return [wish, ...wishes]
}
export const plan = (id: string, me: string) => (wishes: Wish[]) =>
  want(id, me)(wishes).map((w) => ({ ...w, plan_on: w.id === id ? day() : null }))
