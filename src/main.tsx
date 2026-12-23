import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  Check,
  House,
  MapPin,
  Moon,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
} from 'lucide-react'
import {
  act,
  add,
  dateTitle,
  day,
  db,
  edit,
  isBoth,
  load,
  photo,
  practice,
  same,
  soon,
  type Draft,
  type Household,
  type Kind,
  type Member,
  type Wish,
} from './data'
import { similar } from './names'
import { shrink } from './photos'
import {
  Album,
  type Chosen,
  DidIt,
  doneDetail,
  Editor,
  Same,
  Sheet,
  Tonight,
  Trouble,
} from './forms'
import { canNotify, listening, signOut, start, startByDefault, stop } from './push'
import Scene, { Backdrop, Maker, Outro, plots, still, Tale } from './Scene'
import { KindIcon, Kinds, Name, Pair, Photo } from './shared'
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

const Logo = () => (
  <>
    <img src="/lantern.svg" alt="" />
    Lantern
  </>
)
const pages = ['Home', 'Wishes', 'Town'] as const
type Page = (typeof pages)[number]
const icons = [House, Sparkles, MapPin]
type Dialog =
  | { type: 'edit'; wish: Partial<Wish> }
  | { type: 'same'; draft: Draft; twin: Wish }
  | { type: 'did'; wish: Wish; date?: string }
  | { type: 'album'; wish: Wish }
  | { type: 'tonight' }
  | { type: 'people' }

/* How far a wish has come. Comparing it with what this person last saw gives the news. */
const stage = (w: Wish) => (w.done_on ? 'done' : isBoth(w) ? 'both' : 'one')
const stages = (wishes: Wish[]) => Object.fromEntries(wishes.map((w) => [w.id, stage(w)]))
const newest = (a: Wish, b: Wish) => b.added_at.localeCompare(a.added_at)
/* A day ahead, never one that has passed. */
const planned = (w: Wish) => (w.plan_on && w.plan_on >= day() ? w.plan_on : '')
const latest = (a: Wish, b: Wish) => b.done_on!.localeCompare(a.done_on!) || newest(a, b)
const waited = (w: Wish) => Math.floor((Date.now() - Date.parse(w.added_at)) / 864e5 / 30)
const things = (n: number) => `${n} ${n === 1 ? 'thing' : 'things'}`

function Home({
  data: { members, wishes, ...data },
  refresh,
}: {
  data: Household
  refresh: () => Promise<Household>
}) {
  const me = members.find((m) => m.id === data.me)!
  const other = members.find((m) => m !== me)!
  const [page, setPage] = useState<Page>('Home')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [trouble, setTrouble] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<Kind | ''>('')
  const [picked, setPicked] = useState<Wish>()
  const [visible, setVisible] = useState(!document.hidden)
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark')

  useEffect(() => {
    const look = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])
  useEffect(startByDefault, [])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3000)
    return () => clearTimeout(timer)
  }, [notice])

  const open = wishes
    .filter((w) => !w.done_on)
    .sort((a, b) => (planned(a) || '9999').localeCompare(planned(b) || '9999') || newest(a, b))
  const done = wishes.filter((w) => w.done_on).sort(latest)
  const both = open.filter(isBoth)
  const mine = open.filter((w) => !isBoth(w) && w.wants[0] === me.id)
  const theirs = open.filter((w) => !isBoth(w) && w.wants[0] === other.id)
  const [first, second] = me === members[0] ? [mine, theirs] : [theirs, mine]
  const tonight = open.find((w) => w.plan_on === day())
  const next = open.find((w) => planned(w) > day())
  const nudge = open.find((w) => w.id === data.nudge)
  // Something to ask about: a payment, or a plan whose day has passed.
  const paid = open.find((w) => w.paid_on)
  const past = open.find((w) => w.plan_on && !planned(w))
  const asked = paid ?? past
  const asked_on = paid?.paid_on ?? past?.plan_on ?? ''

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
  const [told, setTold] = useState<{ landed: string[]; lines: string[] }>({ landed: [], lines: [] })
  useEffect(() => {
    if (page !== 'Home' || dialog || !visible || !news.length) return
    const timer = setTimeout(() => {
      const landed = news.filter((w) => w.done_on).sort(latest)
      const joined = news.find((w) => stage(w) === 'both' && seen[w.id] === 'one')
      const added = news.filter((w) => !seen[w.id] && stage(w) === 'one' && w.wants[0] === other.id)
      setTold({
        landed: landed.map((w) => w.id),
        lines: [
          landed.length > 1 && `${landed.length} new places in our town!`,
          landed.length === 1 && `We did it! ${landed[0].name}, ${dateTitle(landed[0].done_on!)}.`,
          joined && `${other.name} wants ${joined.name} too!`,
          added.length > 1 && `${other.name} hung up ${added.length} new lanterns.`,
          added.length === 1 && `${other.name} would like ${added[0].name}.`,
        ].filter((line) => line !== false && line !== undefined),
      })
      setSeen(stages(wishes))
    }, 900)
    return () => clearTimeout(timer)
  }, [wishes, page, dialog, visible, seen])

  function show(next: Dialog | null) {
    setTrouble('')
    setDialog(next)
  }
  const busy = useRef(false)
  /* Make a change, then read everything again. My own changes are not news to me, except a
     lantern coming down. */
  async function run(task: () => Promise<string | void>, id = '', message = '') {
    if (busy.current) return false
    busy.current = true
    try {
      const changed = (await task()) ?? id
      const next = await refresh()
      const own = next.wishes.filter((w) => w.id === changed && !w.done_on)
      setSeen((old) => ({ ...old, ...stages(own) }))
      setTold({ landed: [], lines: [] })
      show(null)
      setNotice(message)
      return true
    } catch (e) {
      if (dialog) setTrouble((e as Error).message)
      else setNotice((e as Error).message)
      return false
    } finally {
      busy.current = false
    }
  }
  function navigate(next: Page) {
    setTold({ landed: [], lines: [] })
    setPicked(undefined)
    setPage(next)
    scrollTo({ top: 0, behavior: 'instant' })
  }
  /* The same name joins the wish that is there. A name that is only close asks first. */
  async function create(draft: Draft, sure = false) {
    const twin = open.find((w) => same(w, draft))
    const near = !twin && !sure && open.find((w) => similar(w.name, draft.name))
    if (near) {
      show({ type: 'same', draft, twin: near })
      return true
    }
    return run(
      () => add(draft),
      '',
      !twin
        ? 'A new lantern is up'
        : twin.wants.includes(me.id)
          ? `${twin.name} is already on your list`
          : `${other.name} wanted it too. It’s gold!`,
    )
  }
  async function quickAdd(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const form = ev.currentTarget
    const values = new FormData(form)
    const draft = { name: String(values.get('name')), kind: values.get('kind') as Kind, note: '' }
    if (await create(draft)) form.reset()
  }
  const join = (w: Wish) =>
    run(
      () => act(w.id, 'want'),
      w.id,
      w.wants.includes(me.id) ? `${w.name} is already on your list` : `You both want ${w.name}`,
    )
  /* A photo that does not get through never stops the lantern from landing. */
  async function finish(w: Wish, date: string, memory: string, file: Chosen) {
    let lost = false
    const ready = await run(async () => {
      if (file) setTrouble('Sending the photo…')
      const pictures = file && (await shrink(file))
      await act(w.id, 'done', date, memory)
      if (pictures) await photo(w.id, pictures).catch(() => (lost = true))
    })
    if (!ready) return
    navigate('Home')
    if (lost) setNotice('Done, but the photo did not get through. Open it to try again.')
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
      if (picked)
        return [
          `${picked.name}, ${dateTitle(picked.done_on!)}.${picked.memory && ` “${picked.memory}”`}`,
        ]
      const older = town.length - plots(town).length
      return [
        done.length ? 'Tap a place to remember it.' : 'Nothing built yet. Shall we go somewhere?',
        ...(older && dark
          ? [`${older} older ${older === 1 ? 'one is a star' : 'ones are stars'} now.`]
          : []),
      ]
    }
    return [
      ...told.lines,
      ...(tonight ? [`${tonight.name} tonight!`] : []),
      ...(next ? [`${next.name} ${soon(next.plan_on!)}!`] : []),
      ...(nudge ? [`${nudge.name} has waited ${waited(nudge)} months. This weekend?`] : []),
      ...(both.length ? [`We both want ${both[0].name}.`] : []),
      ...(theirs.length
        ? [
            `${other.name} has ${theirs.length} dozing ${theirs.length === 1 ? 'lantern' : 'lanterns'}. Wake one?`,
          ]
        : []),
      ...(done.length ? [`${things(done.length)} done together so far.`] : []),
      ...(!open.length ? ['Hang up a lantern. What shall we do?'] : []),
      ...(open.length && !both.length && !theirs.length && !done.length
        ? [`${things(open.length)} on the list. A fine start!`]
        : []),
    ]
  }

  const row = (w: Wish) => (
    <div key={w.id} className="row">
      <button
        className="open"
        onClick={() => show({ type: w.done_on && w.photo ? 'album' : 'edit', wish: w })}
      >
        {w.done_on && w.photo ? (
          <Photo image={w.photo} small alt="">
            <KindIcon kind={w.kind} />
          </Photo>
        ) : (
          <KindIcon kind={w.kind} />
        )}
        <span className="label">
          <b>{w.name}</b>
          <small>
            {w.done_on
              ? doneDetail(w)
              : [
                  planned(w) && (planned(w) === day() ? 'Tonight' : dateTitle(planned(w))),
                  w.kind,
                  w.note,
                ]
                  .filter(Boolean)
                  .join(' · ')}
          </small>
        </span>
      </button>
      {!isBoth(w) && w.wants[0] === other.id ? (
        <button
          className={'me ' + other.color}
          aria-label={'Me too: ' + w.name}
          onClick={() => join(w)}
        >
          <Plus />
          Me too
        </button>
      ) : (
        <>
          <Pair of={members.filter((m) => w.wants.includes(m.id))} />
          {w.done_on ? (
            <button
              className="tick"
              title="Again!"
              aria-label={'Again: ' + w.name}
              onClick={() => create({ name: w.name, kind: w.kind, note: w.note }, true)}
            >
              <RotateCcw />
            </button>
          ) : (
            <button
              className="tick"
              title="We did it"
              aria-label={'We did it: ' + w.name}
              onClick={() => show({ type: 'did', wish: w })}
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
    [w.name, w.note, w.memory].join(' ').toLowerCase().includes(query.trim().toLowerCase())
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
  const nothing = (all: Wish[]) =>
    !all.some(matches) && (
      <p className="empty">
        {all.length ? 'Nothing here. Try another word or kind.' : 'Nothing here yet.'}
      </p>
    )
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
          <b className={'badge ' + other.color}>{theirs.length}</b>
        )}
      </button>
    )
  })

  return (
    <div className="world" data-page={page}>
      <Scene
        members={members}
        flying={wishes.filter((w) => !w.done_on || waiting.includes(w.id)).sort(newest)}
        done={town}
        landing={told.landed}
        pick={(w) => {
          setPicked(w)
          if (w.photo) show({ type: 'album', wish: w })
        }}
      />
      <Tale
        key={page + told.lines.join() + (picked?.id ?? '') + (tonight?.id ?? '')}
        lines={tales()}
        late={told.landed.length > 0}
      />
      <header className="head shell">
        <button className="word" onClick={() => navigate('Home')}>
          <Logo />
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
            onClick={() => show({ type: 'edit', wish: {} })}
          >
            <Plus />
          </button>
          <button aria-label="You and settings" onClick={() => show({ type: 'people' })}>
            <Pair of={members} />
          </button>
        </div>
      </header>
      <main ref={content} className="shell">
        {page === 'Home' ? (
          <>
            <section className="wallet">
              <p className="kicker">{tonight ? 'Tonight' : 'You both want'}</p>
              <h1 className={tonight || !both.length ? 'sum named' : 'sum'}>
                {tonight ? tonight.name : both.length ? things(both.length) : 'Nothing yet'}
              </h1>
              <div className="cta">
                {tonight ? (
                  <>
                    <button className="btn" onClick={() => show({ type: 'did', wish: tonight })}>
                      <Check />
                      We did it
                    </button>
                    <button className="link" onClick={() => show({ type: 'tonight' })}>
                      Something else
                    </button>
                  </>
                ) : (
                  <button className="btn" onClick={() => show({ type: 'tonight' })}>
                    <Sparkles />
                    What shall we do tonight?
                  </button>
                )}
              </div>
              {open.length > 0 && (
                <div className="split">
                  <div className="bar" aria-hidden>
                    {(
                      [
                        ['sprig', first],
                        ['gold', both],
                        ['luna', second],
                      ] as const
                    ).map(
                      ([color, items]) =>
                        items.length > 0 && (
                          <i key={color} className={color} style={{ flex: items.length }} />
                        ),
                    )}
                  </div>
                  <div className="who">
                    <span>
                      <b>{first.length}</b> only {members[0].name}
                    </span>
                    <span>
                      <b>{both.length}</b> both
                    </span>
                    <span>
                      <b>{second.length}</b> only {members[1].name}
                    </span>
                  </div>
                </div>
              )}
            </section>
            {asked && (
              <section
                className="panel asked"
                aria-label={paid ? 'A payment in Tandem' : 'A day you picked'}
              >
                <KindIcon kind={asked.kind} />
                <span className="label">
                  <b>
                    {asked.name}, {dateTitle(asked_on)}
                  </b>
                  <small>
                    {!paid
                      ? 'You picked this day. Did you do it?'
                      : `Tandem has a payment here. ${paid.kind === 'Buy' ? 'Is it the one you wanted?' : 'Were you both there?'}`}
                  </small>
                </span>
                <button
                  className="quiet"
                  onClick={() =>
                    run(
                      () => (paid ? act(asked.id, 'not_there', asked_on) : act(asked.id, 'unplan')),
                      asked.id,
                    )
                  }
                >
                  Not this time
                </button>
                <button
                  className="btn"
                  onClick={() => show({ type: 'did', wish: asked, date: asked_on })}
                >
                  <Check />
                  Yes, tick it off
                </button>
              </section>
            )}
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
                  <Name />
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
                <button className="btn" onClick={() => show({ type: 'edit', wish: {} })}>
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
                {nothing(open)}
              </>
            ) : (
              <>
                {group('Done together', done)}
                {nothing(done)}
              </>
            )}
          </>
        )}
        {practice && <footer>Demo · Made-up data, kept in this browser</footer>}
        <Maker />
      </main>
      <Outro />
      <nav className="mnav">{tabs}</nav>

      <Trouble value={trouble}>
        {dialog?.type === 'edit' && (
          <Editor
            wish={dialog.wish}
            me={me}
            other={other}
            close={() => show(null)}
            save={(draft, date, memory, file) => {
              const { id, plan_on, done_on } = dialog.wish
              const picks = date && !done_on && date !== plan_on
              const message = picks ? `${dateTitle(date)} it is!` : 'Saved'
              if (!id) return create(draft)
              run(
                async () => {
                  if (file) setTrouble('Sending the photo…')
                  const pictures = file && (await shrink(file))
                  await edit(id, draft, date, memory)
                  if (pictures !== undefined) await photo(id, pictures)
                },
                id,
                message,
              )
            }}
            change={(action, message) => {
              const id = dialog.wish.id!
              const drop = action === 'delete' && dialog.wish.photo
              run(
                async () => {
                  if (drop) await photo(id, null)
                  await act(id, action)
                },
                id,
                message,
              )
            }}
          />
        )}
        {dialog?.type === 'same' && (
          <Same
            draft={dialog.draft}
            twin={dialog.twin}
            close={() => show(null)}
            yes={() => join(dialog.twin)}
            no={() => create(dialog.draft, true)}
          />
        )}
        {dialog?.type === 'did' && (
          <DidIt
            wish={dialog.wish}
            date={dialog.date}
            close={() => show(null)}
            save={(date, memory, file) => finish(dialog.wish, date, memory, file)}
          />
        )}
        {dialog?.type === 'album' && (
          <Album
            wish={dialog.wish}
            close={() => show(null)}
            edit={() => show({ type: 'edit', wish: dialog.wish })}
          />
        )}
        {dialog?.type === 'tonight' && (
          <Tonight
            wishes={wishes}
            members={members}
            me={me}
            other={other}
            close={() => show(null)}
            choose={(w) =>
              run(
                async () => {
                  await act(w.id, 'plan')
                  if (tonight) await act(tonight.id, 'unplan')
                },
                w.id,
                `${w.name} it is!`,
              )
            }
            add={() => show({ type: 'edit', wish: {} })}
          />
        )}
      </Trouble>
      {dialog?.type === 'people' &&
        (practice ? (
          <Practice me={me} other={other} close={() => show(null)} />
        ) : (
          <You me={me} other={other} close={() => show(null)} />
        ))}
      {notice && (
        <div role="status" className="notice">
          <Check />
          {notice}
        </div>
      )}
    </div>
  )
}

/* In the demo, who you are belongs to this window, so two windows can be two people. */
function Practice({ me, other, close }: { me: Member; other: Member; close: () => void }) {
  async function change(what: 'swap' | 'reset') {
    const household = await import('./practice')
    household[what]()
    location.reload()
  }
  return (
    <Sheet
      title={`You are ${me.name}`}
      detail={`This is a made-up household. Be ${other.name} to see the other side, or open a second window and be both.`}
      close={close}
      submit={() => change('swap')}
    >
      <div className="actions">
        <button className="btn">Switch to {other.name}</button>
        <button
          type="button"
          className="danger"
          onClick={() => {
            if (confirm('Clear your changes and bring back the made-up list?')) change('reset')
          }}
        >
          Start again
        </button>
      </div>
    </Sheet>
  )
}

function You({ me, other, close }: { me: Member; other: Member; close: () => void }) {
  const [on, setOn] = useState<boolean>()
  const [trouble, setTrouble] = useState('')
  useEffect(() => {
    listening().then(setOn, () => setOn(false))
  }, [])
  async function attempt(task: () => Promise<void>) {
    setTrouble('')
    try {
      await task()
    } catch (e) {
      setTrouble((e as Error).message)
    }
  }
  async function toggle() {
    if (on) {
      await stop()
      localStorage.quiet = '1'
    } else {
      await start()
      localStorage.removeItem('quiet')
    }
    setOn(!on)
  }
  return (
    <Trouble value={trouble}>
      <Sheet
        title={`Hello, ${me.name}`}
        detail={
          canNotify
            ? `This device can tell you when ${other.name} adds, joins, picks or ticks off a wish.`
            : 'For notifications on an iPhone, open Lantern in Safari, tap Share, then Add to Home Screen.'
        }
        close={close}
        submit={() => attempt(toggle)}
      >
        <div className="actions">
          {canNotify && (
            <button className="btn" disabled={on === undefined}>
              {on ? 'Turn notifications off' : 'Turn notifications on'}
            </button>
          )}
          <button type="button" className="danger" onClick={() => attempt(signOut)}>
            Sign out
          </button>
        </div>
      </Sheet>
    </Trouble>
  )
}

function Login() {
  const [message, setMessage] = useState('')
  async function login(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const form = new FormData(ev.currentTarget)
    setMessage('Signing in…')
    const { error } = await db!.auth.signInWithPassword({
      email: String(form.get('email')).trim(),
      password: String(form.get('password')),
    })
    if (error) setMessage(error.message)
  }
  return (
    <form className="panel" onSubmit={login}>
      <h1 className="word">
        <Logo />
      </h1>
      <p>Use the same email and password as Tandem.</p>
      <label>
        Email
        <input type="email" name="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input type="password" name="password" autoComplete="current-password" required />
      </label>
      <button className="btn">
        Sign in
        <ArrowRight />
      </button>
      {message && <small role="alert">{message}</small>}
    </form>
  )
}

function App() {
  const [session, setSession] = useState(practice ? 'practice' : '')
  const [data, setData] = useState<Household>()
  const [trouble, setTrouble] = useState('')
  const revision = useRef(0)
  /* An older answer never replaces a newer one. */
  async function refresh() {
    const turn = ++revision.current
    const next = await load()
    if (turn === revision.current) {
      setData(next)
      setTrouble('')
    }
    return next
  }
  function look() {
    if (!document.hidden) refresh().catch((e) => setTrouble(e.message))
  }
  useEffect(() => {
    const listener = db?.auth.onAuthStateChange((_, s) => setSession(s?.user.id ?? ''))
    return () => listener?.data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    setData(undefined)
    setTrouble('')
    if (!session) return
    look()
    const timer = setInterval(look, 20000)
    addEventListener('focus', look)
    addEventListener('storage', look)
    // Coming back to the Home Screen app does not always count as focus.
    document.addEventListener('visibilitychange', look)
    return () => {
      revision.current++
      clearInterval(timer)
      removeEventListener('focus', look)
      removeEventListener('storage', look)
      document.removeEventListener('visibilitychange', look)
    }
  }, [session])

  // Someone already looking at their list keeps it while the connection is away.
  if (session && data) return <Home key={data.me} data={data} refresh={refresh} />
  return (
    <div className="world" data-page="Login">
      <Scene />
      <main className="shell login">
        {!session ? (
          <Login />
        ) : (
          <div className="panel">
            <h1 className="word">
              <Logo />
            </h1>
            <p role={trouble ? 'alert' : 'status'}>{trouble || 'Lighting the lanterns…'}</p>
            {trouble && (
              <div className="actions">
                <button className="btn" onClick={look}>
                  Try again
                </button>
                <button className="danger" onClick={() => db?.auth.signOut({ scope: 'local' })}>
                  Sign out
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <>
    <Backdrop />
    <App />
  </>,
)
