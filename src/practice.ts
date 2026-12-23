import { day, same, type Api, type Kind, type Wish } from './data'

/* A made-up household, kept in this browser. Two windows share it, one for each person. */
const members = [
  { id: 'kabir', name: 'Kabir' },
  { id: 'mira', name: 'Mira' },
]
const me = () => members.find((m) => m.id === sessionStorage.me)?.id ?? members[0].id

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
    added_at: new Date(Date.now() - (i + 1) * 36e5 * 20).toISOString(),
    plan_on: null,
    done_on: done ? day(done) : null,
    paid_on: name === 'Rooftop pizza' ? day(-1) : null,
  }))
}
function read(): Wish[] {
  if (!localStorage.wishes) localStorage.wishes = JSON.stringify(sample())
  return JSON.parse(localStorage.wishes)
}
const write = (wishes: Wish[]) => void (localStorage.wishes = JSON.stringify(wishes))
const update = (id: string, change: (w: Wish) => Partial<Wish>) =>
  write(read().map((w) => (w.id === id ? { ...w, ...change(w) } : w)))
const tidy = (name: string) => name.trim().replace(/\s+/g, ' ')

export const api: Api = {
  load: async () => ({ me: me(), members, wishes: read() }),
  async add(draft) {
    const twin = read().find((w) => !w.done_on && same(w, draft))
    if (twin) {
      await api.act(twin.id, 'want')
      return twin.id
    }
    const id = crypto.randomUUID()
    const wish = { id, wants: [me()], added_at: new Date().toISOString() }
    const empty = { plan_on: null, done_on: null, paid_on: null }
    write([{ ...draft, name: tidy(draft.name), ...wish, ...empty }, ...read()])
    return id
  },
  async act(id, action, date) {
    const join = (w: Wish) => [...new Set([...w.wants, me()])]
    if (action === 'delete') write(read().filter((w) => w.id !== id))
    if (action === 'want') update(id, (w) => ({ wants: join(w) }))
    if (action === 'pass') update(id, (w) => ({ wants: w.wants.filter((m) => m !== me()) }))
    if (action === 'undo') update(id, () => ({ done_on: null }))
    if (action === 'not_there') update(id, () => ({ paid_on: null }))
    if (action === 'done')
      update(id, () => ({
        done_on: date,
        plan_on: null,
        paid_on: null,
        wants: members.map((m) => m.id),
      }))
    if (action === 'plan') {
      write(read().map((w) => ({ ...w, plan_on: null })))
      update(id, (w) => ({ plan_on: day(), wants: join(w) }))
    }
  },
  async edit(id, draft, date) {
    const twin = read().find((w) => w.id !== id && !w.done_on && same(w, draft))
    if (twin && !read().find((w) => w.id === id)?.done_on)
      throw Error('That name is already on your list.')
    update(id, (w) => ({
      ...draft,
      name: tidy(draft.name),
      done_on: w.done_on && (date ?? w.done_on),
    }))
  },
}
export function swap() {
  sessionStorage.me = members.find((m) => m.id !== me())!.id
}
export function reset() {
  for (const name of ['wishes', ...members.map((m) => 'seen:' + m.id)])
    localStorage.removeItem(name)
}
