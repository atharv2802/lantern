import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, Check, House, MapPin, Moon, Plus, Sparkles, Sun } from 'lucide-react'
import {
  add,
  dateTitle,
  day,
  isBoth,
  members,
  patch,
  plan,
  read,
  reset,
  same,
  want,
  write,
  type Draft,
  type Kind,
  type Member,
  type Wish,
} from './data'
import { DidIt, doneDetail, Editor, Sheet, Tonight } from './forms'
import Scene, { Backdrop, plots, still, Tale } from './Scene'
import { KindIcon, Kinds, Pair } from './shared'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/manrope'
import './style.css'

function applyTheme(dark: boolean) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document
    .querySelector('meta[name="theme-color"]')!
    .setAttribute('content', dark ? '#0a1030' : '#a9d9ea')
}
applyTheme(localStorage.theme !== 'light')

const pages = ['Home', 'Wishes', 'Town'] as const
type Page = (typeof pages)[number]
const icons = [House, Sparkles, MapPin]
type Dialog =
  | { type: 'edit'; wish: Partial<Wish> }
  | { type: 'did'; wish: Wish }
  | { type: 'tonight' }
  | { type: 'people' }

/* How far a wish has come. Comparing it with what this person last saw gives the news. */
const stage = (w: Wish) => (w.done_on ? 'done' : isBoth(w) ? 'both' : 'one')
const stages = (wishes: Wish[]) => Object.fromEntries(wishes.map((w) => [w.id, stage(w)]))
const newest = (a: Wish, b: Wish) => b.added_at.localeCompare(a.added_at)
const latest = (a: Wish, b: Wish) => b.done_on!.localeCompare(a.done_on!) || newest(a, b)
const things = (n: number) => `${n} ${n === 1 ? 'thing' : 'things'}`

function App({ me, swap }: { me: Member; swap: () => void }) {
  const other = members.find((m) => m !== me)!
  const [wishes, setWishes] = useState(read)
  const [page, setPage] = useState<Page>('Home')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<Kind | ''>('')
  const [picked, setPicked] = useState<Wish>()
  const [visible, setVisible] = useState(!document.hidden)
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark')

  useEffect(() => {
    const refresh = () => {
      setVisible(!document.hidden)
      setWishes(read())
    }
    addEventListener('storage', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      removeEventListener('storage', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3000)
    return () => clearTimeout(timer)
  }, [notice])

  const open = wishes.filter((w) => !w.done_on).sort(newest)
  const done = wishes.filter((w) => w.done_on).sort(latest)
  const both = open.filter(isBoth)
  const mine = open.filter((w) => !isBoth(w) && w.wants[0] === me.id)
  const theirs = open.filter((w) => !isBoth(w) && w.wants[0] === other.id)
  const tonight = open.find((w) => w.plan_on === day())

  // The first visit keeps the newest one back, so that there is a lantern to see land.
  const [seen, setSeen] = useState<Record<string, string>>(() => {
    const saved = localStorage.getItem('seen:' + me.id)
    return saved
      ? JSON.parse(saved)
      : { ...stages(wishes), ...(done[0] && { [done[0].id]: 'both' }) }
  })
  useEffect(() => {
    localStorage.setItem('seen:' + me.id, JSON.stringify(seen))
  }, [seen])
  const news = wishes.filter((w) => seen[w.id] !== stage(w))
  const waiting = news.filter((w) => w.done_on).map((w) => w.id)
  const [told, setTold] = useState<{ landed: string[]; line: string }>({ landed: [], line: '' })
  useEffect(() => {
    if (page !== 'Home' || dialog || !visible || !news.length) return
    const timer = setTimeout(() => {
      const landed = news.filter((w) => w.done_on).sort(latest)
      const joined = news.find((w) => stage(w) === 'both' && seen[w.id] === 'one')
      const added = news.filter((w) => !seen[w.id] && stage(w) === 'one' && w.wants[0] === other.id)
      setTold({
        landed: landed.map((w) => w.id),
        line: landed.length
          ? landed.length > 1
            ? `${landed.length} new places in our town!`
            : `We did it! ${landed[0].name}, ${dateTitle(landed[0].done_on!)}.`
          : joined
            ? `${other.name} wants ${joined.name} too!`
            : added.length > 1
              ? `${other.name} hung up ${added.length} new lanterns.`
              : added.length
                ? `${other.name} would like ${added[0].name}.`
                : '',
      })
      setSeen(stages(wishes))
    }, 900)
    return () => clearTimeout(timer)
  }, [wishes, page, dialog, visible, seen])

  /* My own changes are not news to me, except a lantern coming down. */
  function act(change: (wishes: Wish[]) => Wish[], message = '') {
    const next = write(change)
    const old = stages(wishes)
    const own = next.filter((w) => !w.done_on && old[w.id] !== stage(w))
    setSeen({ ...seen, ...stages(own) })
    setWishes(next)
    setTold({ landed: [], line: '' })
    setDialog(null)
    setNotice(message)
  }
  function navigate(next: Page) {
    setTold({ landed: [], line: '' })
    setPicked(undefined)
    setPage(next)
    scrollTo({ top: 0, behavior: 'instant' })
  }
  function create(draft: Draft) {
    const twin = open.find((w) => same(w, draft))
    act(
      add(draft, me.id),
      !twin
        ? 'A new lantern is up'
        : twin.wants.includes(me.id)
          ? 'That one is already on your list'
          : `${other.name} wanted it too. It’s gold!`,
    )
  }
  function quickAdd(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const form = new FormData(ev.currentTarget)
    const text = String(form.get('text'))
    const link = text.match(/https?:\/\/\S+/i)?.[0] ?? ''
    const draft = {
      name: text.replace(link, '').trim(),
      kind: form.get('kind') as Kind,
      link,
      note: '',
    }
    ev.currentTarget.reset()
    // A link alone does not say what the place is called.
    if (draft.name && draft.name.length <= 80) create(draft)
    else setDialog({ type: 'edit', wish: draft })
  }
  function finish(wish: Wish, date: string) {
    navigate('Home')
    act(patch(wish.id, { done_on: date, plan_on: null, wants: members.map((m) => m.id) }))
  }
  function toggleTheme() {
    applyTheme(!dark)
    localStorage.theme = dark ? 'light' : 'dark'
    setDark(!dark)
  }

  const content = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (still()) return
    const reveal = content.current!.animate(
      [
        { opacity: 0.45, transform: 'translateY(12px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' },
    )
    return () => reveal.cancel()
  }, [page])

  const town = done.filter((w) => !waiting.includes(w.id))
  /* What the pair say on each page, drawn from the real list. */
  function tales(): string[] {
    if (page === 'Wishes')
      return [
        open.length
          ? `${open.length} ${open.length === 1 ? 'lantern' : 'lanterns'} up, ${both.length} gold.`
          : 'A dark sky. Hang up the first lantern!',
        ...(open.length > 9 ? ['Only nine fit in the sky. The rest are in the list.'] : []),
      ]
    if (page === 'Town') {
      if (picked) return [`${picked.name}, ${dateTitle(picked.done_on!)}.`]
      const older = town.length - plots(town).length
      return [
        done.length ? 'Tap a place to remember it.' : 'Nothing built yet. Shall we go somewhere?',
        ...(older && dark
          ? [`${older} older ${older === 1 ? 'one is a star' : 'ones are stars'} now.`]
          : []),
      ]
    }
    return [
      ...(told.line ? [told.line] : []),
      ...(tonight ? [`${tonight.name} tonight!`] : []),
      ...(both.length ? [`We both want ${both[0].name}.`] : []),
      ...(theirs.length
        ? [
            `${other.name} has ${theirs.length} dozing ${theirs.length === 1 ? 'lantern' : 'lanterns'}. Wake one?`,
          ]
        : []),
      ...(done.length ? [`${things(done.length)} done together so far.`] : []),
      ...(!open.length ? ['Hang up a lantern. What shall we do?'] : []),
    ]
  }

  const meToo = (w: Wish) => (
    <button
      className={'me ' + (me === members[0] ? 'luna' : 'sprig')}
      aria-label={'Me too: ' + w.name}
      onClick={() => act(want(w.id, me.id), `You both want ${w.name}`)}
    >
      <Plus />
      Me too
    </button>
  )
  const row = (w: Wish) => (
    <div key={w.id} className="row">
      <button className="open" onClick={() => setDialog({ type: 'edit', wish: w })}>
        <KindIcon kind={w.kind} />
        <span className="label">
          <b>{w.name}</b>
          <small>
            {w.done_on
              ? doneDetail(w)
              : [w.plan_on === day() && 'Tonight', w.kind, w.note].filter(Boolean).join(' · ')}
          </small>
        </span>
      </button>
      {!isBoth(w) && w.wants[0] === other.id ? (
        meToo(w)
      ) : (
        <>
          <Pair of={members.filter((m) => w.wants.includes(m.id))} />
          {!w.done_on && (
            <button
              className="tick"
              title="We did it"
              aria-label={'We did it: ' + w.name}
              onClick={() => setDialog({ type: 'did', wish: w })}
            >
              <Check />
            </button>
          )}
        </>
      )}
    </div>
  )
  const matches = (w: Wish) =>
    (!kind || w.kind === kind) &&
    [w.name, w.note].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  const tools = (label: string) => (
    <div className="tools">
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(ev) => setQuery(ev.target.value)}
      />
      <Kinds key={page} all value={kind} change={setKind} />
    </div>
  )
  const group = (title: string, items: Wish[]) => {
    const rows = items.filter(matches)
    return (
      rows.length > 0 && (
        <section className="panel full">
          <div className="sectionHead">
            <h2>{title}</h2>
            <small>{rows.length}</small>
          </div>
          {rows.map(row)}
        </section>
      )
    )
  }
  const nothing = <p className="empty">Nothing here. Try another word or kind.</p>
  const tabs = pages.map((name, i) => {
    const Icon = icons[i]
    return (
      <button
        key={name}
        className={page === name ? 'on' : ''}
        aria-current={page === name ? 'page' : undefined}
        onClick={() => navigate(name)}
      >
        <Icon />
        {name}
        {name === 'Wishes' && theirs.length > 0 && (
          <b className={'badge ' + (me === members[0] ? 'luna' : 'sprig')}>{theirs.length}</b>
        )}
      </button>
    )
  })

  return (
    <div className="world" data-page={page}>
      <Scene
        flying={wishes.filter((w) => !w.done_on || waiting.includes(w.id)).sort(newest)}
        done={town}
        landing={told.landed}
        pick={setPicked}
      />
      <Tale
        key={page + told.line + (picked?.id ?? '') + (tonight?.id ?? '')}
        lines={tales()}
        late={told.landed.length > 0}
      />
      <header className="head shell">
        <button className="word" onClick={() => navigate('Home')}>
          <img src="/lantern.svg" alt="" />
          Lantern
        </button>
        <nav className="nav">{tabs}</nav>
        <div className="right">
          <button
            className="theme"
            aria-label={dark ? 'Use light theme' : 'Use dark theme'}
            onClick={toggleTheme}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            className="plus"
            aria-label="Add a wish"
            onClick={() => setDialog({ type: 'edit', wish: {} })}
          >
            <Plus />
          </button>
          <button aria-label="Who is using this" onClick={() => setDialog({ type: 'people' })}>
            <Pair />
          </button>
        </div>
      </header>
      <main ref={content} className="shell">
        {page === 'Home' ? (
          <>
            <section className="wallet">
              <p className="kicker">{tonight ? 'Tonight' : 'You both want'}</p>
              <h1 className={tonight ? 'sum named' : 'sum'}>
                {tonight ? tonight.name : both.length ? things(both.length) : 'Nothing yet'}
              </h1>
              <div className="cta">
                {tonight ? (
                  <>
                    <button
                      className="btn"
                      onClick={() => setDialog({ type: 'did', wish: tonight })}
                    >
                      <Check />
                      We did it
                    </button>
                    <button className="link" onClick={() => setDialog({ type: 'tonight' })}>
                      Something else
                    </button>
                  </>
                ) : (
                  <button className="btn" onClick={() => setDialog({ type: 'tonight' })}>
                    <Sparkles />
                    What shall we do tonight?
                  </button>
                )}
              </div>
              {open.length > 0 && (
                <div className="split">
                  <div className="bar" aria-hidden>
                    {[
                      ['sprig', me === members[0] ? mine : theirs] as const,
                      ['gold', both] as const,
                      ['luna', me === members[0] ? theirs : mine] as const,
                    ].map(
                      ([color, items]) =>
                        items.length > 0 && (
                          <i key={color} className={color} style={{ flex: items.length }} />
                        ),
                    )}
                  </div>
                  <div className="who">
                    <span>
                      <b>{(me === members[0] ? mine : theirs).length}</b> only {members[0].name}
                    </span>
                    <span>
                      <b>{both.length}</b> both
                    </span>
                    <span>
                      <b>{(me === members[0] ? theirs : mine).length}</b> only {members[1].name}
                    </span>
                  </div>
                </div>
              )}
            </section>
            <div className="grid">
              <section className="panel">
                <div className="sectionHead">
                  <h2>Top of the list</h2>
                  <button className="link" onClick={() => navigate('Wishes')}>
                    All {open.length} {open.length === 1 ? 'wish' : 'wishes'}
                    <ArrowRight />
                  </button>
                </div>
                {both.slice(0, 4).map(row)}
                {!both.length && (
                  <p className="empty">Say “me too” to something, and it lands here.</p>
                )}
              </section>
              <section className="panel">
                <div className="sectionHead">
                  <h2>{other.name} would like</h2>
                  <Pair of={[other]} />
                </div>
                {theirs.slice(0, 4).map(row)}
                {!theirs.length && <p className="empty">Nothing waiting for you.</p>}
              </section>
            </div>
            <div className="grid">
              <section className="panel">
                <h2>Add a wish</h2>
                <form className="quick" onSubmit={quickAdd}>
                  <label>
                    What is it?
                    <input
                      name="text"
                      required
                      pattern=".*\S.*"
                      title="Give it a name"
                      maxLength={600}
                      autoComplete="off"
                      placeholder="Paste a link or type a name"
                    />
                  </label>
                  <div>
                    <Kinds />
                    <button className="btn">Save</button>
                  </div>
                </form>
              </section>
              <section className="panel">
                <div className="sectionHead">
                  <h2>{done.length ? `${done.length} done together` : 'Done together'}</h2>
                  <button className="link" onClick={() => navigate('Town')}>
                    See the town
                    <ArrowRight />
                  </button>
                </div>
                {done.slice(0, 2).map(row)}
                {!done.length && <p className="empty">Your first building goes here.</p>}
              </section>
            </div>
          </>
        ) : (
          <>
            <div className="title">
              <h1>{page}</h1>
              {page === 'Wishes' && (
                <button className="btn" onClick={() => setDialog({ type: 'edit', wish: {} })}>
                  <Plus />
                  Add a wish
                </button>
              )}
            </div>
            {tools(page === 'Wishes' ? 'Search wishes' : 'Search places')}
            {page === 'Wishes' ? (
              <>
                {group('You both want', both)}
                {group(`${other.name} would like`, theirs)}
                {group('Only you, so far', mine)}
                {!open.some(matches) && nothing}
              </>
            ) : (
              group('Done together', done) || nothing
            )}
          </>
        )}
        <footer>Practice version · Made-up data, kept in this browser</footer>
      </main>
      <nav className="mnav">{tabs}</nav>

      {dialog?.type === 'edit' && (
        <Editor
          wish={dialog.wish}
          me={me}
          close={() => setDialog(null)}
          save={(draft, done_on) => {
            const id = dialog.wish.id
            if (id) act(patch(id, { ...draft, ...(done_on && { done_on }) }), 'Saved')
            else create(draft)
          }}
          change={(change, message) => act(patch(dialog.wish.id!, change), message)}
          remove={() => act((all) => all.filter((w) => w.id !== dialog.wish.id), 'Deleted')}
        />
      )}
      {dialog?.type === 'did' && (
        <DidIt
          wish={dialog.wish}
          close={() => setDialog(null)}
          save={(date) => finish(dialog.wish, date)}
        />
      )}
      {dialog?.type === 'tonight' && (
        <Tonight
          wishes={wishes}
          me={me}
          close={() => setDialog(null)}
          choose={(w) => act(plan(w.id, me.id), `${w.name} it is!`)}
          add={() => setDialog({ type: 'edit', wish: {} })}
        />
      )}
      {dialog?.type === 'people' && (
        <Sheet
          title={`You are ${me.name}`}
          detail={`This is a practice household. Be ${other.name} to see the other side, or open a second window and be both.`}
          close={() => setDialog(null)}
          submit={swap}
        >
          <div className="actions">
            <button className="btn">Switch to {other.name}</button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                if (!confirm('Clear your changes and bring back the made-up list?')) return
                reset()
                location.reload()
              }}
            >
              Start again
            </button>
          </div>
        </Sheet>
      )}
      {notice && (
        <div role="status" className="notice">
          <Check />
          {notice}
        </div>
      )}
    </div>
  )
}

/* Who you are belongs to this window, so two windows can be two people. */
function Household() {
  const [me, setMe] = useState(members.find((m) => m.id === sessionStorage.me) ?? members[0])
  function swap() {
    const next = members.find((m) => m !== me)!
    sessionStorage.me = next.id
    setMe(next)
  }
  return <App key={me.id} me={me} swap={swap} />
}

createRoot(document.getElementById('root')!).render(
  <>
    <Backdrop />
    <Household />
  </>,
)
