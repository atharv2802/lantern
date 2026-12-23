import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { Camera, X } from 'lucide-react'
import { dateTitle, day, isBoth, type Draft, type Kind, type Member, type Wish } from './data'
import { colorOf, Lamp } from './Scene'
import { Kinds, Name, Photo } from './shared'

/* What went wrong with the last change, shown inside the open sheet. */
export const Trouble = createContext('')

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
  submit: (form: FormData) => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const trouble = useContext(Trouble)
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
          submit(new FormData(ev.currentTarget))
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
        {trouble && <p role={trouble.endsWith('…') ? 'status' : 'alert'}>{trouble}</p>}
      </form>
    </dialog>
  )
}

/* A new photo, null to take the old one away, or nothing to change. */
export type Chosen = File | null | undefined
const chosen = (form: FormData): Chosen => {
  const file = form.get('photo')
  return file instanceof File && file.size ? file : form.get('drop') ? null : undefined
}
function PhotoField({ image }: { image?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState('')
  const [gone, setGone] = useState(false)
  const kept = image && !gone
  useEffect(() => () => URL.revokeObjectURL(preview), [preview])
  return (
    <div className="photoField">
      {preview ? (
        <img className="photo" src={preview} alt="The photo you chose" />
      ) : (
        kept && <Photo image={image} alt="The photo so far" />
      )}
      <label>
        <Camera />
        {preview || kept ? 'Change photo' : 'Add a photo'}
        <input
          ref={input}
          name="photo"
          type="file"
          accept="image/*"
          onChange={(ev) => {
            const file = ev.target.files?.[0]
            setPreview(file ? URL.createObjectURL(file) : '')
          }}
        />
      </label>
      {(preview || kept) && (
        <button
          type="button"
          className="quiet"
          onClick={() => {
            input.current!.value = ''
            setPreview('')
            setGone(true)
          }}
        >
          Remove photo
        </button>
      )}
      <input type="hidden" name="drop" value={image && gone ? 'yes' : ''} />
    </div>
  )
}

/* The photo of something they did, with its day and their line. */
export function Album({ wish, close, edit }: { wish: Wish; close: () => void; edit: () => void }) {
  return (
    <Sheet title={wish.name} detail={dateTitle(wish.done_on!)} close={close} submit={edit}>
      <Photo image={wish.photo} alt={wish.name}>
        <div className="photo" role="status">
          Fetching the photo…
        </div>
      </Photo>
      {wish.memory && <blockquote>“{wish.memory}”</blockquote>}
      <div className="actions">
        <button className="btn">Edit</button>
      </div>
    </Sheet>
  )
}

export function Editor({
  wish,
  me,
  other,
  close,
  save,
  change,
}: {
  wish: Partial<Wish>
  me: Member
  other: Member
  close: () => void
  save: (draft: Draft, day: string | null, memory: string | undefined, photo: Chosen) => void
  change: (action: 'undo' | 'pass' | 'delete', message: string) => void
}) {
  const saved = Boolean(wish.id)
  const wants = wish.wants ?? []
  const planned = wish.plan_on && wish.plan_on >= day() ? wish.plan_on : ''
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
        const draft = { name: text('name'), kind: text('kind') as Kind, note: text('note') }
        const memory = wish.done_on ? text('memory') : undefined
        save(draft, text('day') || null, memory, chosen(form))
      }}
    >
      <Name value={wish.name} focus={!saved} />
      <Kinds value={wish.kind} />
      {wish.done_on && (
        <>
          <label>
            When
            <input name="day" type="date" required max={day()} defaultValue={wish.done_on} />
          </label>
          <Memory value={wish.memory} />
          <PhotoField image={wish.photo} />
        </>
      )}
      {saved && !wish.done_on && (
        <label>
          Pick a day
          <input name="day" type="date" min={day()} max={day(730)} defaultValue={planned} />
        </label>
      )}
      <label>
        Notes
        <input
          name="note"
          maxLength={120}
          defaultValue={wish.note}
          placeholder="Where it is, or why you like it"
        />
      </label>
      <div className="actions">
        <button className="btn" type="submit">
          Save
        </button>
        {wish.done_on ? (
          <button
            type="button"
            className="quiet"
            onClick={() => change('undo', 'Back with the wishes')}
          >
            Not done yet
          </button>
        ) : (
          wants.length > 1 && (
            <button
              type="button"
              className="quiet"
              onClick={() => change('pass', `Now it is just ${other.name}’s`)}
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
              if (confirm(`Delete ${wish.name} for both of you?`)) change('delete', 'Deleted')
            }}
          >
            Delete
          </button>
        )}
      </div>
    </Sheet>
  )
}

const Memory = ({ value }: { value?: string }) => (
  <label>
    A line to remember
    <input
      name="memory"
      maxLength={100}
      defaultValue={value}
      placeholder="We got lost and found the best dosa"
    />
  </label>
)

/* Nearly the same name as something already there. Only the person knows. */
export function Same({
  draft,
  twin,
  close,
  yes,
  no,
}: {
  draft: Draft
  twin: Wish
  close: () => void
  yes: () => void
  no: () => void
}) {
  return (
    <Sheet
      title="Is it the same one?"
      detail={`“${twin.name}” is already on your list, under ${twin.kind}.`}
      close={close}
      submit={yes}
    >
      <div className="actions">
        <button className="btn">Yes, the same</button>
        <button type="button" className="quiet" onClick={no}>
          No, add “{draft.name.trim()}”
        </button>
      </div>
    </Sheet>
  )
}

export function DidIt({
  wish,
  date = day(),
  close,
  save,
}: {
  wish: Wish
  date?: string
  close: () => void
  save: (date: string, memory: string, photo: Chosen) => void
}) {
  return (
    <Sheet
      title={wish.name}
      detail="Its lantern comes down and joins your town."
      close={close}
      submit={(form) => save(String(form.get('day')), String(form.get('memory')), chosen(form))}
    >
      <label>
        When was it?
        <input name="day" type="date" required max={day()} defaultValue={date} />
      </label>
      <Memory />
      <PhotoField />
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
  members,
  me,
  other,
  close,
  choose,
  add,
}: {
  wishes: Wish[]
  members: Member[]
  me: Member
  other: Member
  close: () => void
  choose: (wish: Wish) => void
  add: () => void
}) {
  const [picks] = useState(() => {
    const free = shuffle(
      wishes.filter(
        (w) =>
          !w.done_on &&
          !(w.plan_on && w.plan_on >= day()) &&
          (w.kind === 'Eat' || w.kind === 'Watch'),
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
  return (
    <Sheet title="How about…" close={close} submit={() => choose(wish)}>
      <div className="pick" key={wish.id} aria-live="polite">
        <svg viewBox="-60 -62 120 116" aria-hidden>
          <Lamp color={colorOf(wish, members)} />
        </svg>
        <strong>{wish.name}</strong>
        <small>{[wish.kind, wish.note].filter(Boolean).join(' · ')}</small>
        <p>
          {isBoth(wish)
            ? 'You both want this one.'
            : wish.wants[0] === me.id
              ? `This one is yours. Will ${other.name} come along?`
              : `${other.name} wants this one. Are you in?`}
        </p>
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
  [w.kind, dateTitle(w.done_on!), w.memory || w.note].filter(Boolean).join(' · ')
