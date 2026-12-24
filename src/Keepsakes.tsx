import { useEffect, useRef, type CSSProperties } from 'react'
import { dateTitle, type Wish } from './data'
import { still } from './Scene'
import { KindIcon, Photo } from './shared'

const PACE = 16 // pixels a second
const REST = 4000 // how long it waits after a touch

/* Their photos, pegged to a string of lights. It drifts when they do not all fit, and rests
   while someone is looking. */
export default function Keepsakes({
  wishes,
  paused,
  open,
}: {
  wishes: Wish[]
  paused: boolean
  open: (w: Wish) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const quiet = useRef(0) // it may move again after this time
  const hold = () => (quiet.current = Infinity)
  const rest = () => (quiet.current = performance.now() + REST)

  useEffect(() => {
    if (paused || still()) return
    rest()
    const el = box.current!
    const line = el.firstElementChild as HTMLElement
    let [at, way, speed, angle, turn] = [el.scrollLeft, 1, 0, 0, 0]
    let [before, left] = [performance.now(), at]
    let frame = requestAnimationFrame(function move(now) {
      frame = requestAnimationFrame(move)
      const time = Math.min(0.03, Math.max(0.001, (now - before) / 1000))
      before = now
      const end = el.scrollWidth - el.clientWidth
      if (Math.abs(el.scrollLeft - at) > 2) {
        // Someone moved it.
        at = el.scrollLeft
        speed = 0
        if (quiet.current < Infinity) rest()
      }
      const going = now > quiet.current && end > 2 && !el.querySelector(':focus-visible')
      speed = going ? speed + (way * PACE - speed) * time * 2 : 0
      if (speed) {
        at = Math.min(end, Math.max(0, at + speed * time))
        if (way > 0 ? at >= end - 1 : at <= 0) {
          way = -way
          rest()
        }
        el.scrollLeft = at
        // Some browsers only scroll by whole pixels. This adds the rest.
        line.style.translate = `${el.scrollLeft - at}px`
      }
      // The prints swing behind the string's own movement.
      const pull = Math.max(-13, Math.min(13, (left - el.scrollLeft) / time / 90))
      left = el.scrollLeft
      turn += ((pull - angle) * 70 - turn * 5) * time
      angle += turn * time
      line.style.setProperty('--swing', angle.toFixed(2) + 'deg')
    })
    return () => cancelAnimationFrame(frame)
  }, [paused])

  return (
    <section
      ref={box}
      className="keepsakes"
      aria-label="Photos"
      onTouchStart={hold}
      onTouchEnd={rest}
      onTouchCancel={rest}
      onPointerEnter={(ev) => ev.pointerType === 'mouse' && hold()}
      onPointerLeave={(ev) => ev.pointerType === 'mouse' && rest()}
    >
      <ul>
        {wishes.map((w, i) => (
          <li key={w.photo} style={{ '--i': i % 7 } as CSSProperties}>
            <svg viewBox="0 0 160 40" aria-hidden>
              <path className="cord" d="M0 8C40 8 40 16 80 16S120 8 160 8" />
              {(['gold', 'sprig', 'luna'] as const).map((color, n) => (
                <g key={color} className="bulb" transform={`translate(${n * 53} ${n ? 13 : 8})`}>
                  <circle cy="9" r="19" fill={`url(#glow-${color})`} />
                  <path d="M-2 0h4v4h-4Z" />
                  <ellipse cy="9" rx="4" ry="5.5" className={color} />
                </g>
              ))}
            </svg>
            <button onClick={() => open(w)}>
              <span className="print">
                <Photo image={w.photo} small alt="">
                  <KindIcon kind={w.kind} />
                </Photo>
                <b>{w.name}</b>
                <small>{dateTitle(w.done_on!)}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
