// What Team Preview hid of a foe's Pokémon: its forme (#251), since the preview writes `Urshifu-*`,
// and its shininess (#252). The far table starts with the base species and no shiny one, while the
// game reads both from that table each time a Pokémon comes in (Replay_PutMonOnField). So the part
// that brings the Pokémon in carries what it shows, and the page writes it into the table before the
// game reads the part.
import { type MonFix, sideOf } from './stream/format'
import type { Instruction, Party } from './stream/instructions'

/** The far slots whose Pokémon was on the field in `held`. */
const shownFar = (held: readonly Instruction[]): ReadonlySet<number> =>
  new Set(
    held.flatMap((instruction) => {
      const { op } = instruction
      if (op !== 'sendOut' && op !== 'switchIn' && op !== 'illusionOff') return []
      return sideOf(instruction.side) === 'far' ? [instruction.slot] : []
    }),
  )

/**
 * The far table the game holds from the next part on, with the fixes that part brings: where the
 * translation of the log so far, `next`, names another species or shininess than the table `held`
 * for a slot. A Pokémon that the parts before, `whole`, showed stays as it is: the game holds it
 * already, and a species that changes later is a forme change or an Illusion, which instructions
 * play.
 */
export function correctedFar(
  held: Party,
  next: Party,
  whole: readonly Instruction[],
): { far: Party; fixes: readonly MonFix[] } {
  const shown = shownFar(whole)
  const fixes = held.flatMap((mon, slot): MonFix[] => {
    const found = next[slot]
    if (mon === null || !found || shown.has(slot)) return []
    const { species, shiny } = found
    return species === mon.species && shiny === mon.shiny ? [] : [{ slot, species, shiny }]
  })
  const far = held.map((mon, at) => {
    const fix = fixes.find(({ slot }) => slot === at)
    return mon === null || !fix ? mon : { ...mon, species: fix.species, shiny: fix.shiny }
  })
  return { far, fixes }
}
