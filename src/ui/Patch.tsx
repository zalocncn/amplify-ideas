import { useId, type ReactNode, type SVGProps } from 'react'
import { CLOTHS, pathOf, type Art, type Cloth, type Mark } from '../lib/art'

const dark = new Set([0, 3, 5, 8, 9, 10])

function PatternShape({ p, ink }: { p: number; ink: string }): ReactNode {
  switch (p) {
    case 1: return <><circle cx="25" cy="25" r="9" fill={ink} /><circle cx="75" cy="75" r="9" fill={ink} /></>
    case 2: return <><rect x="0" width="22" height="100" fill={ink} /><rect x="50" width="6" height="100" fill={ink} /></>
    case 3: return <><rect width="50" height="100" fill={ink} /><rect width="100" height="50" fill={ink} /></>
    case 4: return <><path d="M50 78Q50 50 50 30M50 58Q34 56 30 42Q46 42 50 58M50 50Q66 48 70 34Q54 34 50 50" stroke={ink} strokeWidth="6" fill={ink} strokeLinecap="round" /><circle cx="50" cy="24" r="8" fill={ink} /></>
    case 5: return <path d="M38 50H62M50 38V62" stroke={ink} strokeWidth="7" strokeLinecap="round" />
    default: return null
  }
}

/** The cloth: a 1000 x 1000 square in its colour, with its print. */
export function ClothFill({ cloth }: { cloth: Cloth }) {
  const id = `cloth${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const ink = dark.has(cloth.c) ? 'rgba(255,255,255,0.2)' : 'rgba(27,35,80,0.12)'
  return (
    <>
      {cloth.p > 0 && <defs><pattern id={id} width="100" height="100" patternUnits="userSpaceOnUse"><PatternShape p={cloth.p} ink={ink} /></pattern></defs>}
      <rect width="1000" height="1000" fill={CLOTHS[cloth.c]!.hex} />
      {cloth.p > 0 && <rect width="1000" height="1000" fill={`url(#${id})`} />}
    </>
  )
}

export function Marks({ marks }: { marks: Mark[] }) {
  return marks.map((m, i) => {
    const colour = CLOTHS[m.c]!.hex
    return <path key={i} d={pathOf(m)} fill={m.f ? colour : 'none'} stroke={colour} strokeWidth={m.w} strokeLinecap="round" strokeLinejoin="round" />
  })
}

/** The line of hand stitching just inside a square. */
export const Stitches = () => (
  <rect x="26" y="26" width="948" height="948" fill="none" stroke="#fff" strokeOpacity="0.75" strokeWidth="6" strokeDasharray="26 20" strokeLinecap="round" />
)

export function Patch({ art, children, ...rest }: { art: Art; children?: ReactNode } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 1000 1000" {...rest}>
      <ClothFill cloth={art.cloth} />
      <Marks marks={art.marks} />
      <Stitches />
      {children}
    </svg>
  )
}

/** A finished square nobody may look at yet: four corners folded to the middle and buttoned. */
export function Folded(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 1000 1000" aria-hidden="true" {...props}>
      <rect width="1000" height="1000" fill="#25306b" />
      <path d="M0 0H1000L500 500Z" fill="#3d4b95" /><path d="M1000 0V1000L500 500Z" fill="#323f86" />
      <path d="M1000 1000H0L500 500Z" fill="#2b3676" /><path d="M0 1000V0L500 500Z" fill="#364389" />
      <path d="M40 40L960 960M960 40L40 960" stroke="#fff" strokeOpacity="0.4" strokeWidth="6" strokeDasharray="26 20" strokeLinecap="round" />
      <circle cx="500" cy="500" r="92" fill="#f5b52e" />
      <circle cx="500" cy="500" r="70" fill="none" stroke="#c98a10" strokeWidth="8" />
      {[[-24, -24], [24, -24], [-24, 24], [24, 24]].map(([x, y]) => <circle key={`${x}${y}`} cx={500 + x!} cy={500 + y!} r="11" fill="#7a5208" />)}
    </svg>
  )
}
