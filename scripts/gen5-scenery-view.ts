// What a picture's pose takes away from the battle's view and must give back (#273), for the run of
// scripts/gen5-scenery-pose.ts: the camera's position and target, the planes of the upper screen and
// the count of the Pokémon's sprites. The places the routine writes come from bw2.json; those that
// only this check reads come from the pinned checkout by name.
import type { SceneryNumbers } from '../src/gen5/bw2-scenery-numbers.ts'
import type { ReadRam } from '../src/gen5/ram-check.ts'
import { parseSymbols, pickSymbols } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { ENTRY_SOURCES } from './gen5-bw2-entry.ts'
import { GAUGE_SOURCES } from './gen5-bw2-gauge.ts'
import { checkedLayout, memberLayout } from './gen5-bw2-struct.ts'

/** The files of the check, by role. */
export const VIEW_SOURCES = {
  cameraC: 'src/battle/graphic/btlv_camera.c',
  planesC: 'src/gfl/gx_layers.c',
  fxH: GAUGE_SOURCES.fxH,
  arm9Symbols: ENTRY_SOURCES.arm9Symbols,
}

/** The texts of VIEW_SOURCES by role. */
export type ViewInput = Record<keyof typeof VIEW_SOURCES, string>

/** Main RAM of one moment: a value, and bytes in hex. */
interface ViewRam {
  read: ReadRam
  hex: (address: number, size: number) => string
}

const PLANES = 'sEnabledPlanes'

/** Where the game keeps the planes of the upper screen that it shows. */
function planesAt({ planesC, arm9Symbols }: ViewInput): { address: number; size: number } {
  const body = new RegExp(`\\bstruct \\{([^{}]*)\\} ${PLANES};`).exec(planesC)?.[1]
  if (body === undefined) throw bw2Error(`no struct ${PLANES} in the source`)
  const main = memberLayout(planesC, body).fields.main
  if (main === undefined) throw bw2Error(`${PLANES} lacks main`)
  const symbol = pickSymbols(parseSymbols(arm9Symbols, 'arm9'), [PLANES])[PLANES]
  if (symbol === undefined) throw bw2Error(`no symbol ${PLANES}`)
  return { address: symbol.address + main.offset, size: main.size }
}

/** The view's words by name, in hex. */
export function viewReading(
  { effect, layouts }: SceneryNumbers,
  input: ViewInput,
  { read, hex }: ViewRam,
): Record<string, string> {
  const offset = (struct: keyof SceneryNumbers['layouts'], member: string) => {
    const field = layouts[struct].fields[member]
    if (field === undefined) throw bw2Error(`the scenery has no ${struct}.${member}`)
    return field.offset
  }
  const work = read(effect.address, 4)
  const mcss = read(work + offset('BtlvEffect', 'mcss'), 4)
  const sprites = read(mcss + offset('BtlvMcss', 'mcssSys'), 4)
  const camera = read(work + offset('BtlvEffect', 'camera'), 4)
  const source = `${input.fxH}\n${input.cameraC}`
  const cameraWords = ['pos', 'target'].map((member) => {
    const { fields } = checkedLayout(source, 'BtlvCamera', [member], member)
    const { offset: at, size } = fields[member] ?? { offset: 0, size: 0 }
    return [`camera ${member}`, hex(camera + at, size)] as const
  })
  const planes = planesAt(input)
  return {
    ...Object.fromEntries(cameraWords),
    planes: hex(planes.address, planes.size),
    sprites: hex(sprites + offset('MCSSSystem', 'count'), 4),
  }
}
