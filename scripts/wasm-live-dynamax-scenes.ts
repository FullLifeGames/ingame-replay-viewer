// The scenes of a Dynamax in a module run of a Gen 8 Random Battle (#259), counted in the stream that
// the game gets: each side's Dynamax, the player's Gigantamax form, the menus of the Dynamax's second
// and third turn, its end by the turns, by a switch and by a faint, and a health box of four digits.
import { sideOf } from '../src/gen3/stream/format.ts'
import type { Instruction } from '../src/gen3/stream/instructions.ts'

/** The first number that fills the health box's four digits. */
const FOUR_DIGITS = 1000

const MENU_SCENES = ['secondTurn', 'thirdTurn'] as const

/** The player's side between two instructions. */
interface Walk {
  /** A FORM_CHANGE of the player's that draws nothing stands since the last empty text box. */
  formed: boolean
  /** The turns' menus of the running Dynamax, undefined outside one. */
  menus: number | undefined
}

type Of<Op> = Extract<Instruction, { op: Op }>

const isNear = ({ side }: { readonly side: Of<'dynamax'>['side'] }) => sideOf(side) === 'near'

/** How the Dynamax ended whose DYNAMAX_END stands before `rest`: the end of its turns has no pause,
 * and after the pause of the others comes the faint or the next Pokémon. */
function endOf(rest: readonly Instruction[]): string {
  const [next] = rest
  if (next?.op !== 'pause') return 'endByTurn'
  const after = rest.find((one) => (one.op === 'faint' || one.op === 'switchIn') && isNear(one))
  return after?.op === 'faint' ? 'endByFaint' : 'endBySwitch'
}

function started(walk: Walk, one: Of<'dynamax'>): string[] {
  if (!isNear(one)) return ['foeDynamax']
  walk.menus = 0
  return walk.formed ? ['dynamax', 'gigantamax'] : ['dynamax']
}

function asked(walk: Walk, { menu }: Of<'choose'>): string[] {
  if (walk.menus === undefined || menu !== 'turn') return []
  const scene = MENU_SCENES[walk.menus]
  walk.menus += 1
  return scene === undefined ? [] : [scene]
}

/** Follows the form that may come before a Dynamax: the empty text box ends it. */
function follow(one: Instruction, walk: Walk): void {
  if (one.op === 'flushTextBox') walk.formed = false
  if (one.op === 'formChange' && isNear(one) && one.look === 'none') walk.formed = true
}

/** The scenes of one instruction, by their names; `rest` are those behind it. */
function scenesOf(one: Instruction, rest: () => readonly Instruction[], walk: Walk): string[] {
  follow(one, walk)
  if (one.op === 'dynamax') return started(walk, one)
  if (one.op === 'choose') return asked(walk, one)
  if (one.op === 'maxHp') return isNear(one) && one.maxHp >= FOUR_DIGITS ? ['bigHp'] : []
  if (one.op !== 'dynamaxEnd' || !isNear(one)) return []
  walk.menus = undefined
  return [endOf(rest())]
}

/** The scenes of Dynamax in the stream's instructions, by their names. */
export function dynamaxScenes(instructions: readonly Instruction[]): Record<string, number> {
  const walk: Walk = { formed: false, menus: undefined }
  const counts: Record<string, number> = {}
  instructions.forEach((one, at) => {
    for (const scene of scenesOf(one, () => instructions.slice(at + 1), walk)) {
      counts[scene] = (counts[scene] ?? 0) + 1
    }
  })
  return counts
}
