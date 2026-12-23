import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ExternalLink, X } from 'lucide-react'
import {
  dateTitle,
  day,
  isBoth,
  members,
  type Draft,
  type Kind,
  type Member,
  type Wish,
} from './data'
import { Kinds } from './shared'
import { Lamp } from './Scene'

export function Sheet({
  title,
  detail,
  close,
  submit,
  children,
}: {
  title: string
  detail?: string
  close: () => void
  submit?: (form: FormData) => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={close}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) close()
      }}
    >
      <form
        onSubmit={(ev: FormEvent<HTMLFormElement>) => {
          ev.preventDefault()
          submit?.(new FormData(ev.currentTarget))
        }}
      >
        <div className="sectionHead">
          <h2>{title}</h2>
          <button type="button" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {detail && <p>{detail}</p>}
        {children}
      </form>
    </dialog>
  )
}

export function Editor({
  wish,
  me,
  close,
  save,
  change,
  remove,
}: {
  wish: Partial<Wish>
  me: Member
  close: () => void
  save: (draft: Draft, done_on: string | null) => void
  change: (patch: Partial<Wish>, message: string) => void
  remove: () => void
}) {
  const saved = Boolean(wish.id)
  const wants = wish.wants ?? []
  const other = members.find((m) => m !== me)!
  return (
    <Sheet
      title={wish.done_on ? 'Done together' : saved ? 'Wish' : 'Add a wish'}
      detail={
        !saved
          ? `${other.name} will see it and can say “me too”.`
          : wish.done_on
            ? undefined
            : wants.length > 1
              ? 'You both want this.'
              : `${wants[0] === me.id ? 'You want' : other.name + ' wants'} this.`
      }
      close={close}
      submit={(form) => {
        const text = (name: string) => String(form.get(name) ?? '').trim()
        save(
          {
            name: text('name'),
            kind: text('kind') as Kind,
            link: text('link'),
            note: text('note'),
          },
          text('done_on') || null,
        )
      }}
    >
      <label>
        What is it?
        <input
          name="name"
          required
          pattern=".*\S.*"
          title="Give it a name"
          maxLength={80}
          defaultValue={wish.name}
          placeholder="A café, a film, a trip, a lamp"
          autoFocus={!saved}
        />
      </label>
      <Kinds value={wish.kind} />
      {wish.done_on && (
        <label>
          When
          <input name="done_on" type="date" required max={day()} defaultValue={wish.done_on} />
        </label>
      )}
      <label>
        Link
        <input
          name="link"
          type="url"
          pattern="https?://.+"
          title="A link starts with https://"
          maxLength={500}
          defaultValue={wish.link}
          placeholder="Optional"
        />
      </label>
      <label>
        Notes
        <input
          name="note"
          maxLength={120}
          defaultValue={wish.note}
          placeholder="Where it is, or why you like it"
        />
      </label>
      {wish.link && (
        <a className="link" href={wish.link} target="_blank" rel="noreferrer">
          <ExternalLink />
          Open the link
        </a>
      )}
      <div className="actions">
        <button className="btn" type="submit">
          Save
        </button>
        {wish.done_on ? (
          <button
            type="button"
            className="quiet"
            onClick={() => change({ done_on: null }, 'Back with the wishes')}
          >
            Not done yet
          </button>
        ) : (
          wants.length > 1 && (
            <button
              type="button"
              className="quiet"
              onClick={() =>
                change(
                  { wants: wants.filter((id) => id !== me.id) },
                  `Now it is just ${other.name}’s`,
                )
              }
            >
              Not for me now
            </button>
          )
        )}
        {(wish.done_on || (wants.length === 1 && wants[0] === me.id)) && (
          <button
            type="button"
            className="danger"
            onClick={() => {
              if (confirm(`Delete ${wish.name} for both of you?`)) remove()
            }}
          >
            Delete
          </button>
        )}
      </div>
    </Sheet>
  )
}

export function DidIt({
  wish,
  close,
  save,
}: {
  wish: Wish
  close: () => void
  save: (date: string) => void
}) {
  return (
    <Sheet
      title={wish.name}
      detail="Its lantern comes down and joins your town."
      close={close}
      submit={(form) => save(String(form.get('done_on')))}
    >
      <label>
        When was it?
        <input name="done_on" type="date" required max={day()} defaultValue={day()} />
      </label>
      <div className="actions">
        <button className="btn" type="submit">
          We did it
        </button>
      </div>
    </Sheet>
  )
}

const shuffle = <T,>(items: T[]) =>
  items
    .map((item) => [Math.random(), item] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, item]) => item)

/* One café or film for this evening: what both want first, then the other person's wishes. */
export function Tonight({
  wishes,
  me,
  close,
  choose,
  add,
}: {
  wishes: Wish[]
  me: Member
  close: () => void
  choose: (wish: Wish) => void
  add: () => void
}) {
  const other = members.find((m) => m !== me)!
  const [picks] = useState(() => {
    const free = shuffle(
      wishes.filter(
        (w) => !w.done_on && w.plan_on !== day() && (w.kind === 'Eat' || w.kind === 'Watch'),
      ),
    )
    const rank = (w: Wish) => (isBoth(w) ? 0 : w.wants[0] === other.id ? 1 : 2)
    return free.sort((a, b) => rank(a) - rank(b))
  })
  const [index, setIndex] = useState(0)
  if (!picks.length)
    return (
      <Sheet title="Tonight" close={close} submit={add}>
        <p>Nothing to pick from yet. Add a café or a film, and ask again.</p>
        <div className="actions">
          <button className="btn">Add a wish</button>
        </div>
      </Sheet>
    )
  const wish = picks[index % picks.length]
  const both = isBoth(wish)
  return (
    <Sheet title="How about…" close={close} submit={() => choose(wish)}>
      <div className="pick" key={wish.id} aria-live="polite">
        <svg viewBox="-60 -62 120 116" aria-hidden>
          <Lamp color={both ? 'gold' : wish.wants[0] === members[0].id ? 'sprig' : 'luna'} />
        </svg>
        <strong>{wish.name}</strong>
        <small>{[wish.kind, wish.note].filter(Boolean).join(' · ')}</small>
        <p>
          {both
            ? 'You both want this one.'
            : wish.wants[0] === me.id
              ? `This one is yours. Will ${other.name} come along?`
              : `${other.name} wants this one. Are you in?`}
        </p>
        {wish.link && (
          <a className="link" href={wish.link} target="_blank" rel="noreferrer">
            <ExternalLink />
            Open the link
          </a>
        )}
      </div>
      <div className="actions">
        <button className="btn">Let’s do this</button>
        {picks.length > 1 && (
          <button type="button" className="quiet" onClick={() => setIndex(index + 1)}>
            Another one
          </button>
        )}
      </div>
    </Sheet>
  )
}

export const doneDetail = (w: Wish) =>
  [w.kind, dateTitle(w.done_on!), w.note].filter(Boolean).join(' · ')
