import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { isBoth, type Kind, type Member, type Wish } from './data'
import './scene.css'

/* The whale carries the town. Each lantern is a wish, each building is something done. */
export const LAND = 1900 // a lantern's way down, matching .landing in scene.css
export const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

let seed = 11
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const px = (n: number) => n.toFixed(1) + 'px'

/* The line of the whale's back, to stand things on. */
const back = [
  [20, 400],
  [60, 340],
  [105, 312],
  [175, 297],
  [230, 292],
  [318, 291],
  [365, 293],
  [425, 297],
  [497, 307],
  [560, 322],
  [600, 328],
]
function ground(x: number) {
  const i = back.findIndex(([edge]) => edge >= x)
  const [[a, b], [c, d]] = [back[i - 1], back[i]]
  return b + ((d - b) * (x - a)) / (c - a)
}

const peaks = (() => {
  const waves = [
    [4, 62, 0.1],
    [7, 38, 0.4],
    [23, 10, 0],
    [61, 4, 0.3],
  ]
  let path = 'M0 300V150'
  for (let x = 0; x <= 1100; x += 10) {
    const y = waves.reduce((sum, [count, height, shift]) => {
      const turn = (count * x) / 1100 + shift
      return sum - height * (1 - Math.abs((turn - Math.floor(turn)) * 2 - 1))
    }, 150)
    path += `L${x} ${y.toFixed(1)}`
  }
  return path + 'V300Z'
})()
const puffs = (width: number, count: number) =>
  Array.from({ length: count }, (_, i) => {
    const x = ((i + 0.5 + random() * 0.5) * width) / count
    return { x, r: 56 + random() * 28 }
  })
const clouds = [
  { name: 'behind', width: 900, puffs: puffs(900, 11) },
  { name: 'front', width: 1100, puffs: puffs(1100, 13) },
]
const Puffs = ({ width, puffs }: (typeof clouds)[number]) => (
  <>
    {puffs.map(({ x, r }) =>
      [-width, 0, width].map((shift) => <circle key={x + shift} cx={x + shift} cy="90" r={r} />),
    )}
    <path d={`M0 66H${width}V400H0Z`} />
  </>
)
function Clouds(cloud: (typeof clouds)[number]) {
  const { name, width } = cloud
  return (
    <div className={'clouds ' + name} style={{ '--tile': width + 'px' } as CSSProperties}>
      <svg>
        <pattern id={name} width={width} height="400" patternUnits="userSpaceOnUse">
          <Puffs {...cloud} />
        </pattern>
        <rect width="100%" height="100%" fill={`url(#${name})`} />
      </svg>
    </div>
  )
}
/* The sky behind the words stays clear, so a star never reads as punctuation. */
const stars = Array.from({ length: 150 }, () => [
  random() * 100,
  random() ** 1.3 * 74,
  0.5 + random() ** 3 * 1.5,
]).filter(([x, y]) => !(y > 10 ? x > 3 && x < 41 : x > 36 && x < 64))
const memories = Array.from({ length: 24 }, () => [44 + random() * 54, 13 + random() * 38])

/* Shooting stars at night and paper planes by day. */
const Meteors = () => (
  <div className="meteors">
    {[0, 1, 2, 3, 4].map((i) => (
      <i key={i} />
    ))}
  </div>
)
const field = [0, 1].map(() =>
  Array.from(
    { length: 34 },
    () =>
      `radial-gradient(circle at ${(random() * 100).toFixed(1)}% ${(random() * 100).toFixed(1)}%, var(--spark) ${(0.5 + random()).toFixed(1)}px, transparent 2px)`,
  ).join(),
)
/* The air behind every page. */
export const Backdrop = () => (
  <div className="backdrop" aria-hidden>
    {field.map((background, i) => (
      <div key={i} className="field" style={{ background }} />
    ))}
    <Meteors />
    {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
      <i key={i} className="mote" />
    ))}
  </div>
)

function Critter({ kind, x, arms }: { kind: 'sprig' | 'luna'; x: number; arms: string }) {
  return (
    <g transform={`translate(${x} ${ground(x) + 3}) scale(1.2)`}>
      <g className={'critter ' + kind}>
        <path className="limb" d="M-9-13V-3h4M8-13V-3h4" />
        <g className="breath" transform="translate(0 -11)">
          {kind === 'sprig' ? (
            <g className="sway">
              <path className="stem" d="M0-53q-2-9 2-15" />
              <path className="leaf" d="M2-67c2-10 14-13 20-8-3 9-13 13-20 8Z" />
              <path className="leaf" d="M1-65c-4-9-14-10-19-5 4 8 13 10 19 5Z" />
            </g>
          ) : (
            <>
              <g className="sway">
                <path className="skin" d="M-1-48C-14-58-20-82-12-87S4-66 6-51Z" />
                <path className="skin" d="M4-50C0-64 2-88 11-89S17-66 13-49Z" />
                <path className="inner" d="M7-58C6-70 8-82 11-82S13-68 11-57Z" />
              </g>
              <circle className="belly" cx="-22" cy="-7" r="7" />
            </>
          )}
          <path
            className="skin"
            d="M0-56C17-56 23-38 23-20 23-4 14 2 0 2S-23-4-23-20C-23-38-17-56 0-56Z"
          />
          <ellipse className="belly" cx="5" cy="-12" rx="13" ry="11" />
          {kind === 'sprig' ? (
            <>
              <path className="scarf flutter" d="M-15-25q-12-1-19 6l5 1-2 6q9-2 18-8Z" />
              <path className="scarf" d="M-21-27q21 9 43 0l1 6q-22 9-45 0Z" />
            </>
          ) : (
            <path
              className="star"
              d="m2-54 2.4 4 4.7.8-3.4 3.3.8 4.7L2-43.400l-4.5 2.2.9-4.7-3.4-3.3 4.7-.8Z"
            />
          )}
          <g className="eyes">
            <ellipse cx="4" cy="-36" rx="3.2" ry="4.2" />
            <ellipse cx="15.5" cy="-36" rx="3.2" ry="4.2" />
            <g fill="#fff">
              <circle cx="5.2" cy="-37.6" r="1.2" />
              <circle cx="16.7" cy="-37.6" r="1.2" />
            </g>
          </g>
          <path className="smile" d="M7-31q3 3.500 6 0" />
          <circle className="cheek" cx="-1" cy="-30" r="3" />
          <circle className="cheek" cx="19.5" cy="-30" r="2.6" />
          <path className="limb" d={arms} />
        </g>
      </g>
    </g>
  )
}

type Color = 'gold' | 'sprig' | 'luna'
export const colorOf = (w: Wish, members: Member[]): Color =>
  isBoth(w) ? 'gold' : members.find((m) => m.id === w.wants[0])!.color

/* A lantern by night and a balloon by day. Gold is awake, the rest doze until a "me too". */
export function Lamp({ color }: { color: Color }) {
  const face =
    color === 'gold' ? (
      <g className="face">
        <path className="dots" d="M-5.500-3h.01M5.500-3h.01" />
        <path d="M-3.500 2q3.500 3.500 7 0" />
      </g>
    ) : (
      <path className="face" d="M-8-3q2.500 2.500 5 0M3-3q2.500 2.500 5 0M-1.500 3h3" />
    )
  return (
    <g className={'lamp ' + color}>
      <g className="nightly">
        <circle className="halo" r="46" fill={`url(#glow-${color})`} />
        <path className="body" d="M-17-15C-17-27 17-27 17-15L12 19H-12Z" />
        <path className="rib" d="M-7-23Q-9-4-5 19M7-23Q9-4 5 19" />
        <ellipse className="flame" cy="11" rx="8" ry="7" />
        <path className="rim" d="M-12 19H12v4H-12Z" />
        {face}
      </g>
      <g className="daily">
        <path
          className="body"
          d="M0-27C15-27 21-16 21-6 21 6 9 12 6 18H-6C-9 12-21 6-21-6-21-16-15-27 0-27Z"
        />
        <path className="rib" d="M0-27C-10-18-10 6-4 18M0-27C10-18 10 6 4 18" />
        <path className="cords" d="M-6 18-5 24M6 18 5 24" />
        <path className="basket" d="M-6 23H6L5 31H-5Z" />
        {face}
      </g>
    </g>
  )
}

/* Where nine lanterns fly: x, y, and the spot on the back each string is tied to. */
const slots = [
  [322, 74, 203], // Luna holds this one
  [462, 48, 402],
  [588, 88, 528],
  [392, 142, 346],
  [524, 158, 462],
  [664, 34, 540],
  [232, 42, 212],
  [700, 128, 548],
  [392, 20, 284],
]

/* What each kind of wish becomes: its width, then its drawing. */
const awnings = ['#ff9d5c', '#7cc4a0', '#e58fb0']
const seats = ['#d98bb4', '#7fa8dd', '#e6b25c']
function building(kind: Kind, look: number): [number, React.ReactNode] {
  if (kind === 'Eat')
    return [
      84,
      <>
        <circle className="warm" cy="-20" r="62" />
        <path className="wall2" d="M-33-52H33V4H-33Z" />
        <path className="lit" d="M-26-30H6V-8H-26ZM12-30H26V4H12Z" />
        <path className="pane" d="M-10-30v22" />
        <path fill={awnings[look % 3]} d="M-37-44H37L41-30H-41Z" />
        <path className="cream" d="M-26-44h11l-2 14h-13ZM-4-44H7L8-30H-5ZM18-44H29l4 14H20Z" />
        <circle className="cream" cy="-62" r="12" />
        <path className="cup" d="M-6-66H4v5q0 4-5 4t-5-4ZM4-64q5 0 0 5" />
      </>,
    ]
  if (kind === 'Watch')
    return [
      76,
      <>
        <path className="pole" d="M-31 6V-60M31 6V-60" />
        <path fill="#1e2b3a" d="M-36-66H36V-20H-36Z" />
        <path className="film" fill={look % 2 ? '#f2b5a0' : '#b9b3ea'} d="M-31-61H31V-25H-31Z" />
        <circle fill="#ffd98a" cx="12" cy="-49" r="6" />
        <path fill={look % 2 ? '#a0587a' : '#6f6bb0'} d="M-31-25V-36L-15-47-2-34 9-41 31-28V-25Z" />
      </>,
    ]
  if (kind === 'Go')
    return look % 2
      ? [
          34,
          <>
            <path className="beam" d="M0-86-170-128V-84Z" />
            <path className="tower" d="M-10-78H10L14 4H-14Z" />
            <path className="band" d="M-11.500-58h23l1.500 16h-26ZM-13-24h26l1.300 16h-28.600Z" />
            <path className="lit" d="M-8-94H8v16H-8Z" />
            <path className="roof" d="M-12-93 0-107 12-93Z" />
          </>,
        ]
      : [
          62,
          <>
            <path className="tent" d="M-29 7 0-39 29 7Z" />
            <path className="tentIn" d="M-11 7 0-24 11 7Z" />
          </>,
        ]
  return [
    44,
    <g style={{ '--seat': seats[look % 3] } as CSSProperties}>
      <path className="seatBack" d="M-14-24q0-7 7-7H7q7 0 7 7v14H-14Z" />
      <path className="seat" d="M-19-15q0-4 4-4t4 4v5H11v-5q0-4 4-4t4 4V0H-19Z" />
      <path className="pane" d="M-14 0v5M14 0v5" />
    </g>,
  ]
}
/* A steady number from an id, so a building always looks the same. */
const lookOf = (id: string) => [...id].reduce((sum, c) => sum + c.charCodeAt(0), 0)
const SIZE = 0.86

/* The newest stands beside the house. What no longer fits becomes a star. */
export function plots(done: Wish[]) {
  let edge = 268
  const placed = []
  for (const wish of done) {
    const [width, drawing] = building(wish.kind, lookOf(wish.id))
    if (edge + width * SIZE > 582) break
    const x = edge + (width * SIZE) / 2
    edge += width * SIZE + 3
    placed.push({ wish, x, y: ground(x) + 3, drawing })
  }
  return placed
}
const Tree = ({ x, size }: { x: number; size: number }) => (
  <path
    className="pine"
    transform={`translate(${x} ${ground(x) + 4}) scale(${size})`}
    d="M0-52 13-28H7L17-10H2V3H-2V-10H-17L-7-28H-13Z"
  />
)

const none: never[] = []
export default function Scene({
  members = none,
  flying = none,
  done = none,
  landing = none,
  pick,
}: {
  members?: Member[]
  flying?: Wish[] // still a lantern
  done?: Wish[] // in the town, newest first
  landing?: string[] // coming down right now
  pick?: (wish: Wish) => void
}) {
  const island = useRef<SVGSVGElement>(null)
  // A lantern keeps its place in the sky for as long as it flies.
  const places = useRef(new Map<string, number>())
  const from = useRef(new Map<string, number>()) // where each landing one set off
  const shown = [...flying].sort((a, b) => Number(isBoth(b)) - Number(isBoth(a))).slice(0, 9)
  const before = places.current
  const after = new Map<string, number>()
  for (const { id } of shown) if (before.has(id)) after.set(id, before.get(id)!)
  for (const id of landing) if (before.has(id)) from.current.set(id, before.get(id)!)
  for (const { id } of shown) {
    if (after.has(id)) continue
    const taken = [...after.values()]
    const free = slots.findIndex((_, i) => !taken.includes(i))
    if (free >= 0) after.set(id, free)
  }
  places.current = after
  const town = plots(done)

  useLayoutEffect(() => {
    if (!landing.length || still()) return
    island.current!.querySelectorAll('.critter').forEach((el, i) =>
      el.animate([{}, { transform: 'translateY(-18px)', easing: 'ease-in' }, {}], {
        duration: 400,
        delay: LAND + i * 90,
        iterations: 2,
        easing: 'ease-out',
      }),
    )
  }, [landing])

  return (
    <div className="scene" aria-hidden>
      <div className="sky night" />
      <div className="sky day" />
      <svg className="stars">
        {stars.map(([x, y, r], i) => (
          <circle key={i} cx={x + '%'} cy={y + '%'} r={r} className={i % 7 ? '' : 'twinkle'} />
        ))}
        {done.slice(town.length, town.length + memories.length).map((w, i) => (
          <svg key={w.id} x={memories[i][0] + '%'} y={memories[i][1] + '%'} overflow="visible">
            <path className="memory" d="M0-8Q1-1 8 0 1 1 0 8-1 1-8 0-1-1 0-8Z" />
          </svg>
        ))}
      </svg>
      <Meteors />
      <div className="orbit">
        <svg className="moon" viewBox="-60 -60 120 120">
          <circle className="ring" r="58" />
          <path d="M8-29a30 30 0 1 0 21 38A25 25 0 0 1 8-29Z" />
        </svg>
        <svg className="sun" viewBox="-60 -60 120 120">
          <circle className="ring" r="58" />
          <circle r="25" />
        </svg>
      </div>
      <svg className="peaks">
        <pattern id="peaks" width="1100" height="300" patternUnits="userSpaceOnUse">
          <path d={peaks} />
        </pattern>
        <rect width="100%" height="100%" fill="url(#peaks)" />
      </svg>
      <svg className="giant" viewBox="0 0 300 150">
        <g className="snore">
          <path className="hill" d="M0 150C30 60 80 14 146 14s122 50 154 136V260H0Z" />
          <path className="pine" d="M118 18l9-26 9 25 8-34 11 34 8-22 8 26Z" />
          <path className="doze" d="M92 66q13 10 26 0M172 66q13 10 26 0M134 92q11 7 22 0" />
          <path className="nose" d="M138 64q-10 18 7 18t7-18" />
        </g>
      </svg>
      <Clouds {...clouds[0]} />
      <div className="lane">
        <div className="island">
          <svg ref={island} viewBox="0 0 760 540">
            <defs>
              {[
                ['gold', '#ffc65c'],
                ['sprig', '#8ee0b4'],
                ['luna', '#c8b4f7'],
              ].map(([name, color]) => (
                <radialGradient key={name} id={'glow-' + name}>
                  <stop stopColor={color} stopOpacity=".62" />
                  <stop offset=".45" stopColor={color} stopOpacity=".2" />
                  <stop offset="1" stopColor={color} stopOpacity="0" />
                </radialGradient>
              ))}
              <linearGradient id="ray">
                <stop stopColor="#ffe9a8" stopOpacity="0" />
                <stop offset="1" stopColor="#ffe9a8" />
              </linearGradient>
            </defs>
            <g className="float">
              {shown.map((w) => {
                const [x, y, tie] = slots[after.get(w.id)!]
                const foot = tie === 203 ? 240 : ground(tie) + 2
                return (
                  <g
                    key={w.id}
                    className="wish"
                    style={
                      {
                        transformOrigin: `${tie}px ${foot}px`,
                        '--wait': (after.get(w.id)! * -0.83).toFixed(2) + 's',
                      } as CSSProperties
                    }
                  >
                    <g className="rise">
                      <path
                        className="string"
                        d={`M${tie} ${foot}C${tie + (x - tie) * 0.15} ${foot - (foot - y) * 0.5} ${x} ${y + 80} ${x} ${y + 28}`}
                      />
                      <g transform={`translate(${x} ${y})`}>
                        <Lamp color={colorOf(w, members)} />
                      </g>
                    </g>
                  </g>
                )
              })}
              <Tree x={82} size={0.8} />
              <Tree x={274} size={0.95} />
              <Tree x={400} size={0.7} />
              <Tree x={486} size={0.8} />
              <path
                className="hide"
                d="M20 400C24 330 110 296 230 292C360 288 470 300 560 322C612 334 652 322 668 272C638 264 622 242 616 212C648 212 672 224 687 246C698 222 722 206 752 204C750 238 730 264 706 276C702 342 652 402 582 434C490 474 340 488 220 480C100 472 16 454 20 400Z"
              />
              <path
                className="under"
                d="M22 420C100 446 330 456 520 424C450 474 330 488 220 480C100 472 26 454 22 420Z"
              />
              <path
                className="groove"
                d="M70 446q50 14 120 17M120 466q46 8 96 8M250 466q50 0 96-8"
              />
              <path
                className="hide fin"
                d="M330 428C368 446 390 484 378 528C330 520 292 482 286 436Z"
              />
              <path className="groove" d="M72 382q13 12 27 0M24 421q22 9 40 1" />
              <circle className="cheek" cx="112" cy="398" r="9" />
              <path
                className="turf"
                d="M62 339C100 305 160 294 230 292C360 288 470 300 560 322C578 326 590 328 602 326Q596 341 580 338Q566 353 546 340Q524 352 504 335Q480 343 462 326Q436 336 414 320Q388 330 364 316Q334 328 308 314Q280 327 252 314Q222 328 194 318Q166 334 142 326Q118 344 98 337Q78 351 62 339Z"
              />
              <g transform={`translate(236 ${ground(236) + 3}) scale(${SIZE})`}>
                <path className="roof" d="M14-62h9v20h-9Z" />
                <path className="wall" d="M-27-38H27V4H-27Z" />
                <path className="roof" d="M-34-36 0-68 34-36Z" />
                <path className="lit" d="M-18-28h14v14h-14ZM6-26H19V4H6Z" />
                <path className="pane" d="M-11-28v14M-18-21h14" />
              </g>
              {/* Drawn oldest first, so a lighthouse shines behind the newer ones. */}
              {[...town].reverse().map(({ wish, x, y, drawing }) => {
                const slot = slots[from.current.get(wish.id) ?? -1] ?? [400, -80]
                const turn = landing.indexOf(wish.id)
                return (
                  <g
                    key={wish.id}
                    className={'plot' + (turn < 0 ? '' : ' landing')}
                    style={
                      {
                        transform: `translate(${px(x)}, ${px(y)})`,
                        '--dx': px(slot[0] - x),
                        '--dy': px(slot[1] - y),
                        '--late': Math.max(0, turn) * 0.3 + 's',
                      } as CSSProperties
                    }
                    onClick={() => pick?.(wish)}
                  >
                    <g className="build">
                      <g transform={`scale(${SIZE})`}>{drawing}</g>
                    </g>
                    {turn >= 0 && (
                      <Fragment>
                        <g className="falling">
                          <Lamp color="gold" />
                        </g>
                        <path
                          className="pop"
                          d="M-40-46l-10-6M-30-70l-7-9M0-84v-12M30-70l7-9M40-46l10-6"
                        />
                      </Fragment>
                    )}
                  </g>
                )
              })}
              <Critter kind="sprig" x={112} arms="M10-20Q22-16 30-24" />
              <Critter kind="luna" x={172} arms="M10-20Q20-26 25-40" />
            </g>
          </svg>
        </div>
      </div>
      <Clouds {...clouds[1]} />
      <div className="fade" />
    </div>
  )
}

/* The clouds at the foot of every page. */
export const Outro = () => (
  <svg className="outro" aria-hidden>
    <pattern id="outro" width="900" height="400" patternUnits="userSpaceOnUse">
      <Puffs {...clouds[0]} />
    </pattern>
    <rect width="100%" height="400" fill="url(#outro)" />
  </svg>
)

/* The maker, an owl still at work on a stump above the clouds. */
export function Maker() {
  return (
    <a
      className="maker"
      href="https://github.com/atharv2802/lantern"
      target="_blank"
      rel="noreferrer"
    >
      <svg viewBox="0 0 126 118" aria-hidden>
        <g className="peek">
          <path className="wing" d="M35 58Q20 80 33 100L44 90Z" />
          <path className="wing wave" d="M85 58Q100 80 87 100L76 90Z" />
          <path className="owl" d="M40 48 28 25 54 32ZM80 48 92 25 66 32Z" />
          <path className="owl" d="M31 100C27 58 38 26 60 26S93 58 89 100Z" />
          <path
            className="plume"
            d="M42 48a14 14 0 0 1 18-8 14 14 0 0 1 18 8c4 12-6 20-18 28-12-8-22-16-18-28Z"
          />
          <g className="look">
            <circle cx="48" cy="47" r="5" />
            <circle cx="72" cy="47" r="5" />
          </g>
          <path className="shine" d="M50 45h.01M74 45h.01" />
          <path
            className="glasses"
            d="M37 47a11 11 0 1 0 22 0 11 11 0 1 0-22 0M61 47a11 11 0 1 0 22 0 11 11 0 1 0-22 0M59 46h2"
          />
          <path className="beak" d="M55.500 56h9L60 65Z" />
          <path className="cap" d="M43 18v11q17 7 34 0V18Z" />
          <path className="board" d="M60 5 93 17 60 28 27 17Z" />
          <path className="tassel" d="M60 16 87 20v13" />
          <circle className="beak" cx="87" cy="35" r="3" />
        </g>
        <path className="stump" d="M20 100h80l5 18H15Z" />
        <path className="rings" d="M20 100h80M38 106v7M64 107v6M86 106v8" />
        <path className="lid" d="M36 70h48a4 4 0 0 1 4 4v24H32V74a4 4 0 0 1 4-4Z" />
        <path className="base" d="M26 97h68v4H26Z" />
        <path
          className="sprout"
          d="M60 91v-8M60 84c-1-6-6-7-10-6 1 5 5 7 10 6ZM60 82c1-6 6-8 11-6-1 5-6 8-11 6Z"
        />
      </svg>
      <span>
        <b>Developed by Atharv</b>
        <small>
          <svg viewBox="0 0 16 16" aria-hidden>
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
          </svg>
          More on GitHub
        </small>
      </span>
    </a>
  )
}

/* What the pair have to say. Each tap brings the next line and a hop. */
export function Tale({ lines, late }: { lines: string[]; late?: boolean }) {
  const [index, setIndex] = useState(0)
  function next() {
    setIndex(index + 1)
    if (!still())
      document
        .querySelectorAll('.scene .critter')
        .forEach((el, i) =>
          el.animate(
            [
              { transform: 'none' },
              { transform: 'translateY(-14px) rotate(-5deg)', easing: 'ease-in' },
              { transform: 'none' },
            ],
            { duration: 420, delay: i * 90, easing: 'ease-out' },
          ),
        )
  }
  return (
    <div className="lane perch">
      <div className="island">
        <button
          className={'tale' + (late && !index ? ' late' : '')}
          onClick={next}
          title="Hear more"
        >
          <span key={index}>{lines[index % lines.length]}</span>
        </button>
      </div>
    </div>
  )
}
