// A foe's forme that Team Preview hid (#251). The preview writes `Urshifu-*`, so the far table
// starts with the base species, while the game reads the species from that table each time a
// Pokémon comes in (Replay_PutMonOnField). So the part that brings the Pokémon in carries the
// species of the forme it shows, and the page writes it into the table before the game reads the
// part.
import { sideOf, type SpeciesFix } from './stream/format'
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
 * The far table the game holds from the next part on, with the species that part corrects: where
 * the translation of the log so far, `next`, names another species than the table `held` for a
 * slot. A Pokémon that the parts before, `whole`, showed stays as it is: the game holds it already,
 * and a species that changes later is a forme change or an Illusion, which instructions play.
 */
export function correctedFar(
  held: Party,
  next: Party,
  whole: readonly Instruction[],
): { far: Party; species: readonly SpeciesFix[] } {
  const shown = shownFar(whole)
  const species = held.flatMap((mon, slot) => {
    const found = next[slot]?.species
    if (mon === null || found === undefined || found === mon.species || shown.has(slot)) return []
    return [{ slot, species: found }]
  })
  const far = held.map((mon, slot) => {
    const fix = species.find((one) => one.slot === slot)
    return mon === null || fix === undefined ? mon : { ...mon, species: fix.species }
  })
  return { far, species }
}
