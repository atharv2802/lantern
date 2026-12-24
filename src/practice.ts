import { day, same, type Api, type Kind, type Wish } from './data'
import armchair from './samples/armchair.svg'
import cake from './samples/cake.svg'
import dosa from './samples/dosa.svg'
import harbour from './samples/harbour.svg'
import lake from './samples/lake.svg'
import lighthouse from './samples/lighthouse.svg'
import trek from './samples/trek.svg'

/* A made-up household, kept in this browser. Two windows share it, one for each person. */
const members = [
  { id: 'kabir', name: 'Kabir' },
  { id: 'mira', name: 'Mira' },
]
const me = () => members.find((m) => m.id === sessionStorage.me)?.id ?? members[0].id

const samples: Record<string, string> = {
  'Little Fern Café': cake,
  'Moonlit Harbour': harbour,
  'Lighthouse drive': lighthouse,
  'Camping by the lake': lake,
  'The blue armchair': armchair,
  'Dosa on the corner': dosa,
  'Sunrise trek': trek,
}

function sample(): Wish[] {
  const [k, m] = members.map((x) => x.id)
  const rows: [string, Kind, string, string[], number?, string?][] = [
    ['Mango Tree Café', 'Eat', 'Hill Road', [k, m]],
    ['The Long Way Home', 'Watch', '2 h 4 min', [m, k]],
    ['Cabin weekend', 'Go', '2 nights', [k, m]],
    ['Paper Moon Ramen', 'Eat', 'Old Market', [m]],
    ['Night garden walk', 'Go', 'Lake side', [m]],
    ['A reading lamp', 'Buy', 'For the corner', [m]],
    ['Rooftop pizza', 'Eat', 'The one with the swing', [k]],
    ['Robots in the Rain', 'Watch', 'Animated, 95 min', [k]],
    ['Pottery class', 'Go', 'Sunday mornings', [k]],
    ['Little Fern Café', 'Eat', 'Window seat', [k, m], -4, 'Two slices of cake. No regrets.'],
    ['Moonlit Harbour', 'Watch', '', [m, k], -10],
    ['Lighthouse drive', 'Go', '', [k, m], -23, 'We got lost and found the best dosa'],
    ['Camping by the lake', 'Go', '', [k, m], -31],
    ['The blue armchair', 'Buy', '', [m, k], -52],
    ['Dosa on the corner', 'Eat', '', [k, m], -60],
    ['The Clockmaker', 'Watch', '', [m, k], -75],
    ['Sunrise trek', 'Go', '', [k, m], -96],
  ]
  return rows.map(([name, kind, note, wants, done, memory = ''], i) => ({
    id: 'sample-' + i,
    name,
    kind,
    note,
    wants,
    // The first café has waited for two months.
    added_at: new Date(Date.now() - (i ? i + 1 : 80) * 36e5 * 20).toISOString(),
    plan_on: name === 'Cabin weekend' ? day(5) : null,
    done_on: done ? day(done) : null,
    memory,
    photo: name in samples ? name : '',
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
  load: async () => {
    const wishes = read()
    // Here every day is the first weekend of the month.
    const old = new Date(Date.now() - 60 * 864e5).toISOString()
    const waits = (w: Wish) => !w.done_on && !w.plan_on && w.wants.length > 1 && w.added_at < old
    return { me: me(), members, wishes, nudge: wishes.find(waits)?.id ?? null }
  },
  async add(draft) {
    const twin = read().find((w) => !w.done_on && same(w, draft))
    if (twin) {
      await api.act(twin.id, 'want')
      return twin.id
    }
    const id = crypto.randomUUID()
    const wish = { id, wants: [me()], added_at: new Date().toISOString() }
    const empty = { plan_on: null, done_on: null, memory: '', photo: '', paid_on: null }
    write([{ ...draft, name: tidy(draft.name), ...wish, ...empty }, ...read()])
    return id
  },
  async act(id, action, date, memory = '') {
    const join = (w: Wish) => [...new Set([...w.wants, me()])]
    if (action === 'delete') write(read().filter((w) => w.id !== id))
    if (action === 'want') update(id, (w) => ({ wants: join(w) }))
    if (action === 'pass') update(id, (w) => ({ wants: w.wants.filter((m) => m !== me()) }))
    if (action === 'undo') update(id, () => ({ done_on: null }))
    if (action === 'not_there') update(id, () => ({ paid_on: null }))
    if (action === 'done')
      update(id, () => ({
        done_on: date,
        memory: memory.trim(),
        plan_on: null,
        paid_on: null,
        wants: members.map((m) => m.id),
      }))
    if (action === 'plan') update(id, (w) => ({ plan_on: date ?? day(), wants: join(w) }))
    if (action === 'unplan') update(id, () => ({ plan_on: null }))
  },
  async edit(id, draft, date, memory) {
    const twin = read().find((w) => w.id !== id && !w.done_on && same(w, draft))
    if (twin && !read().find((w) => w.id === id)?.done_on)
      throw Error('That name is already on your list.')
    update(id, (w) => ({
      ...draft,
      name: tidy(draft.name),
      memory: memory?.trim() ?? w.memory,
      done_on: w.done_on && (date ?? w.done_on),
    }))
    const { done_on, plan_on } = read().find((w) => w.id === id)!
    if (!done_on && date) await api.act(id, 'plan', date)
    else if (plan_on && plan_on >= day()) await api.act(id, 'unplan')
  },
  async photo(id, pictures) {
    const image = pictures ? crypto.randomUUID() : ''
    const before = read().find((w) => w.id === id)?.photo
    if (pictures)
      try {
        localStorage['photo:' + image] = await text(pictures.large)
      } catch {
        throw Error('This demo has no room for more photos.')
      }
    update(id, () => ({ photo: image }))
    localStorage.removeItem('photo:' + before)
  },
  picture: async (image) => samples[image] ?? localStorage['photo:' + image],
}
const text = (file: Blob) =>
  new Promise<string>((done) => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result as string)
    reader.readAsDataURL(file)
  })
export function swap() {
  sessionStorage.me = members.find((m) => m.id !== me())!.id
}
export function reset() {
  for (const name of Object.keys(localStorage))
    if (/^(wishes$|seen:|photo:)/.test(name)) localStorage.removeItem(name)
}
