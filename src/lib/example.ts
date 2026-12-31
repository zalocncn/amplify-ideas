import type { Finished } from '../data/types'
import type { Art, Mark } from './art'
import { cutUp, l, s, shape, through, type Line } from './picture'

/** The example quilt: one picture laid out across nine squares, then cut up. */
const lines: Line[] = [
  // Hills, back to front.
  { c: 6, w: 40, at: through([0, 1330], [420, 1180], [900, 1290], [1500, 1120], [2100, 1260], [2600, 1130], [3000, 1240]) },
  { c: 5, w: 52, at: through([0, 1640], [500, 1500], [1050, 1590], [1650, 1470], [2250, 1600], [3000, 1450]) },
  // The kite string, from the hand by the house up to the first square.
  { c: 7, w: 9, at: through([1290, 1700], [1180, 1330], [1060, 1050], [870, 800], [640, 560]) },
  // Smoke from the chimney.
  { c: 11, w: 26, at: through([1720, 1330], [1790, 1190], [1720, 1060], [1810, 930], [1960, 860], [2090, 760]) },
  // The path from the door to the gate.
  { c: 7, w: 70, at: through([1500, 1900], [1480, 2060], [1620, 2230], [1540, 2440], [1300, 2620], [1180, 2820], [1150, 3000]) },
  // The washing line.
  { c: 9, w: 9, at: through([330, 1700], [700, 1790], [1080, 1740]) },
  { c: 9, w: 9, at: through([1880, 1740], [2200, 1800], [2560, 1700]) },
  // The sea at the right.
  { c: 1, w: 34, at: t => [2020 + t * 980, 2150 + Math.sin(t * 22) * 26] },
  { c: 1, w: 34, at: t => [1960 + t * 1040, 2270 + Math.sin(t * 22 + 1) * 28] },
  { c: 7, w: 20, at: t => [2060 + t * 940, 2390 + Math.sin(t * 24 + 2) * 24] },
]

const cloths: Art['cloth'][] = [
  { c: 1, p: 1 }, { c: 0, p: 5 }, { c: 4, p: 2 },
  { c: 2, p: 0 }, { c: 6, p: 3 }, { c: 3, p: 1 },
  { c: 8, p: 4 }, { c: 5, p: 0 }, { c: 0, p: 2 },
]

/** What each person added on their own square. */
const own: Mark[][] = [
  // A kite.
  [shape(3, 600, 180, 700, 290, 810, 400, 710, 480, 600, 580, 510, 480, 410, 400, 500, 300), l(2, 14, 600, 190, 600, 570), l(2, 14, 420, 400, 800, 400),
    ...s(0, 250, 700, 60, 1, 3), ...s(7, 260, 260, 90, 0, 7), ...s(7, 150, 420, 60, 15, 7)],
  // Night on one side of the sky: moon and stars.
  [...s(5, 330, 330, 170, 0, 2), ...s(1, 640, 200, 60, 1, 7), ...s(1, 820, 420, 44, 0, 7), ...s(1, 560, 560, 36, 2, 2), ...s(1, 150, 640, 40, 1, 7), ...s(1, 880, 130, 32, 0, 2)],
  // A sun that takes up the corner.
  [...s(4, 640, 380, 200, 0, 2), ...Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2
    return l(3, 26, Math.round(640 + Math.cos(a) * 255), Math.round(380 + Math.sin(a) * 255), Math.round(640 + Math.cos(a) * 335), Math.round(380 + Math.sin(a) * 335))
  })],
  // Washing on the line, with a cat under it.
  [shape(0, 420, 740, 420, 850, 420, 960, 560, 960, 700, 960, 700, 860, 700, 765, 560, 755), shape(4, 780, 770, 775, 850, 770, 940, 850, 945, 920, 940, 925, 850, 930, 768),
    ...s(3, 180, 330, 110, 1, 5), ...s(3, 270, 250, 90, 14, 5), l(10, 26, 210, 700, 215, 520, 220, 380)],
  // The house.
  [...s(6, 520, 560, 330, 0, 7), shape(9, 690, 300, 690, 390, 760, 440, 760, 300), l(9, 18, 285, 700, 300, 800, 260, 900), l(9, 18, 300, 800, 360, 890), l(9, 18, 250, 760, 300, 740, 330, 700), ...s(4, 288, 660, 44, 0, 10)],
  // Boats would not fit, so: flags.
  [...[120, 260, 400, 540].map((x, i) => shape([2, 7, 1, 7][i]!, x, 765 - i * 8, x + 45, 770 - i * 8, x + 90, 765 - i * 8, x + 68, 820 - i * 8, x + 45, 870 - i * 8, x + 22, 820 - i * 8)),
    ...s(7, 640, 250, 120, 0, 7), ...s(7, 420, 330, 70, 1, 7)],
  // A flower bed.
  [...[[200, 420, 4], [430, 300, 2], [660, 440, 3], [330, 620, 7], [570, 690, 4], [800, 640, 2]].flatMap(([x, y, c]) => [l(6, 20, x!, y!, x! + 10, y! + 160, x! - 6, 990), ...s(2, x!, y!, 95, 0, c!)])],
  // A dog waiting on the path.
  [shape(10, 560, 330, 700, 320, 800, 360, 820, 460, 800, 590, 760, 590, 750, 500, 640, 500, 630, 590, 580, 590, 570, 480, 540, 420), ...s(4, 545, 300, 85, 0, 10), shape(9, 470, 250, 500, 220, 530, 250, 520, 330, 490, 360, 470, 320), ...s(4, 548, 285, 12, 0, 9), l(10, 30, 810, 380, 870, 320, 890, 240),
    ...s(2, 820, 800, 70, 0, 4), ...s(2, 930, 700, 50, 1, 7)],
  // A whale, because why not.
  [shape(11, 180, 640, 300, 540, 480, 510, 660, 560, 760, 640, 860, 560, 940, 540, 900, 640, 940, 730, 830, 710, 720, 760, 520, 800, 320, 770, 210, 720), ...s(4, 330, 640, 18, 0, 9), l(7, 18, 430, 500, 430, 420, 370, 370), l(7, 18, 430, 420, 490, 365), ...s(0, 640, 880, 50, 0, 3)],
]

const MAKERS = ['Nora', 'Theo', 'Imani', 'Grandpa Lou', 'Priya', 'Sam', 'Aunt Bea', 'Mateo', 'Kit']

let made: Finished | undefined

export function exampleQuilt(): Finished {
  const arts = cutUp(lines, cloths, own)
  return made ??= {
    title: 'The house by the sea', recipient: 'June',
    message: 'For your last day before the move. Nine of us drew this and none of us saw it until now. Put it up somewhere with a view.',
    cols: 3, rows: 3,
    squares: MAKERS.map((maker, idx) => ({ idx, maker, art: arts[idx]! })),
  }
}
