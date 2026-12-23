import { useEffect, useState, type ReactNode } from 'react'
import { Clapperboard, Coffee, ShoppingBag, Tent } from 'lucide-react'
import { kinds, picture, type Kind, type Member } from './data'

const looks: Record<Kind, [typeof Coffee, string, string]> = {
  Eat: [Coffee, '#fff0de', '#a45d22'],
  Watch: [Clapperboard, '#ece4ff', '#6b479c'],
  Go: [Tent, '#dcf2e6', '#12644b'],
  Buy: [ShoppingBag, '#e1ebff', '#3467af'],
}
export function KindIcon({ kind }: { kind: Kind }) {
  const [Icon, background, color] = looks[kind]
  return (
    <span aria-hidden className="logo" style={{ background, color }}>
      <Icon />
    </span>
  )
}

/* The children stand in until the photo is here. */
export function Photo({
  image,
  small,
  alt,
  children,
}: {
  image: string
  small?: boolean
  alt: string
  children?: ReactNode
}) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let wanted = true
    setSrc('')
    setFailed(false)
    picture(image, small).then(
      (address) => wanted && setSrc(address),
      () => wanted && setFailed(true),
    )
    return () => {
      wanted = false
    }
  }, [image, small])
  if (failed && !small)
    return (
      <div className="photo" role="alert">
        The photo did not load. Close this and try again.
      </div>
    )
  return src ? <img className={small ? 'logo' : 'photo'} src={src} alt={alt} /> : children
}

const Avatar = ({ member: { name, color } }: { member: Member }) => (
  <span title={name} aria-label={name} className={'av ' + color}>
    <svg viewBox="0 0 30 18" aria-hidden>
      <path
        d={
          color === 'luna'
            ? 'M7 20C1 12 0 1 5 0s7 9 8 18ZM17 18C17 8 20-1 25 0s4 12-2 20Z'
            : 'M14 20q-1-5 0-9C7 12 3 8 2 3c7-1 11 1 13 6C17 2 22 0 29 1c-1 7-6 11-13 10q-1 5 0 9Z'
        }
      />
    </svg>
    {name[0].toUpperCase()}
  </span>
)
export const Pair = ({ of }: { of: Member[] }) => (
  <span className="duo">
    {of.map((m) => (
      <Avatar key={m.id} member={m} />
    ))}
  </span>
)

/* Eat, Watch, Go or Buy, as real radio buttons. */
export function Kinds({
  value,
  all,
  change,
}: {
  value?: Kind | ''
  all?: boolean
  change?: (kind: Kind | '') => void
}) {
  return (
    <div className="seg" role="radiogroup" aria-label="Kind">
      {[...(all ? ['' as const] : []), ...kinds].map((k) => (
        <label key={k}>
          <input
            type="radio"
            name="kind"
            value={k}
            defaultChecked={k === (value ?? 'Eat')}
            onChange={() => change?.(k)}
          />
          <span>{k || 'All'}</span>
        </label>
      ))}
    </div>
  )
}

/* What to call it. A link does not say what the place is, so only a name will do. */
export const Name = ({ value, focus }: { value?: string; focus?: boolean }) => (
  <label>
    What is it?
    <input
      name="name"
      required
      pattern="(?!.*[Hh][Tt][Tt][Pp][Ss]?:\/\/).*\S.*"
      title="Paste the name, not a link"
      maxLength={80}
      autoComplete="off"
      autoCapitalize="words"
      defaultValue={value}
      placeholder="Paste or type its name"
      autoFocus={focus}
    />
  </label>
)
