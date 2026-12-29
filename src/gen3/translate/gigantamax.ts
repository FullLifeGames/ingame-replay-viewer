// A Gigantamax's form (#259), in a replay and in live play. DYNAMAX loads the sprite of the species
// that the battler has, so a FORM_CHANGE that draws nothing gives it the Gigantamax form before the
// growth, and takes it back before DYNAMAX_END loads the sprite again. Where the game has no form of
// the species' name, the Pokémon keeps its picture and the form is listed.
import { Dex } from '@pkmn/dex'

import type { PlacedRef, PokemonRef } from '../../script/types'
import { mechanicGap } from '../fallbacks'
import { speciesOf } from '../tables/lookup'
import type { Context } from './context'

/** The game's number of the Gigantamax form of `species`, or of its base species. */
export function gigantamaxFormOf(species: string): number | undefined {
  const known = Dex.species.get(species)
  for (const name of [known.name, known.baseSpecies]) {
    const form = Dex.species.get(`${name}-Gmax`)
    if (!form.exists) continue
    const { number, fallback } = speciesOf(form.name)
    if (fallback === undefined) return number
  }
  return undefined
}

const keyOf = ({ side, index }: PokemonRef) => `${side} ${String(index)}`

function draw(who: PlacedRef, species: number, line: number, ctx: Context): void {
  const side = ctx.positionOf(who)
  ctx.emit(line, { op: 'formChange', side, species, look: 'none', lasting: false })
}

/** The move whose MOVE makes its user a copy of its target; Imposter plays it too. */
export const TRANSFORM = 'Transform'

const ownForm = (who: PokemonRef, ctx: Context) => speciesOf(ctx.revealed(who).species).number

/** A Gigantamax of `who` starts: its form, before the maximum and the growth. */
export function gigantamaxStart(who: PlacedRef, line: number, ctx: Context): void {
  const form = gigantamaxFormOf(ctx.revealed(who).species)
  if (form === undefined) {
    ctx.note(line, mechanicGap('Gigantamax', 'start'))
    return
  }
  ctx.gigantamaxed.add(keyOf(who))
  draw(who, form, line, ctx)
}

/** A Dynamax of `who` ends: back to its own form, where it had taken the other. */
export function gigantamaxEnd(who: PlacedRef, line: number, ctx: Context): void {
  if (ctx.gigantamaxed.delete(keyOf(who))) draw(who, ownForm(who, ctx), line, ctx)
}

/** A MOVE to write: its move, whom it is at and its log line. */
interface Copy {
  readonly move: string
  readonly who: PlacedRef
  readonly line: number
}

/**
 * What `play` writes for the MOVE of `move` at `who`. The MOVE of Transform reads its target's party
 * species, which is the Gigantamax form while the target is one, so `who` has its own species for
 * that long (#259, #271).
 */
export function asItsOwn({ move, who, line }: Copy, ctx: Context, play: () => void): void {
  const form =
    move === TRANSFORM && ctx.gigantamaxed.has(keyOf(who))
      ? gigantamaxFormOf(ctx.revealed(who).species)
      : undefined
  if (form !== undefined) draw(who, ownForm(who, ctx), line, ctx)
  play()
  if (form !== undefined) draw(who, form, line, ctx)
}
