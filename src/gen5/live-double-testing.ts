// Helpers for the specs of live doubles in Black 2 (#199): drawn teams whose moves bring the scenes
// of a double, every answer a request takes, and the actions of the game's menu that lead to one.
import type { Protocol } from '@pkmn/protocol'
import { Dex } from '@pkmn/sim'
import type { PokemonSet, PRNG } from '@pkmn/sim'

import type { PlacePick } from '../live/answer.ts'
import { type DoublePick, drawPick } from '../live/draw.ts'
import { setOf } from './backend/live-testing.ts'
import type { BattleSetup } from './bw2-numbers.ts'
import { foreignMove, moveNum } from './live-round.ts'
import { positionOf } from './live-targets.ts'
import type { MenuPick } from './menu.ts'

const gen5 = Dex.forGen(5)
const SPECIES = gen5.species.all().filter(({ isNonstandard, nfe, forme, name }) => {
  return !isNonstandard && !nfe && forme === '' && name !== 'Zoroark' && name !== 'Ditto'
})

/** The moves and the items that bring a double's scenes: a faint of the user's own, a spread move,
 * a move at the ally, a recharge, a lock, and a send-in in the middle of a turn. */
const SCENE_MOVES = [
  ...['Memento', 'Explosion', 'Earthquake', 'Helping Hand', 'Acupressure', 'Hyper Beam'],
  ...['Outrage', 'U-turn', 'Volt Switch', 'Protect', 'Mean Look', 'Baton Pass'],
]
const ITEMS = ['', '', 'Eject Button', 'Red Card', 'Choice Scarf', 'Leftovers']

/** The top HP leaves fewer spreads to search at the battle's start (live-spread.ts). */
const EVS = { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }

/** Six different species, each with two attacks of its own and two moves of `SCENE_MOVES`. */
export function doublesTeam(prng: PRNG): PokemonSet[] {
  const drawn = new Set<(typeof SPECIES)[number]>()
  while (drawn.size < 6) drawn.add(prng.sample(SPECIES))
  return [...drawn].map(({ id, name, abilities }) => {
    const pool = [...gen5.species.getMovePool(id)].map((move) => gen5.moves.get(move))
    const hits = pool.filter(({ category, id: move }) => {
      return category !== 'Status' && !move.startsWith('hiddenpower')
    })
    prng.shuffle(hits)
    const scenes = [...SCENE_MOVES]
    prng.shuffle(scenes)
    const moves = new Set([...hits.slice(0, 2).map((move) => move.name), ...scenes])
    const rest = { ability: abilities[0], item: prng.sample(ITEMS), evs: EVS }
    return setOf(name, [...moves].slice(0, 4), rest)
  })
}

/** An answer of a double's `request`, drawn by `prng`. Throws on a request with none. */
export function drawnPick(request: Protocol.Request, prng: PRNG): DoublePick {
  const drawn = drawPick(request, (list) => prng.sample(list))
  if (drawn === undefined) throw new Error(`request ${String(request.rqid)} takes no answer`)
  return drawn
}

/** The ID of the move that the player presses in Black 2's menu for the move in `slot` of the
 * request: its own, or the Pokémon's first move for one it does not know. */
const pressed = (request: Protocol.MoveRequest, place: number, slot: number): string | undefined =>
  foreignMove(request, place)
    ? request.side.pokemon[place]?.moves[0]
    : request.active[place]?.moves[slot]?.id

/** The action Black 2's menu answers with for `pick` at the player's `place`. */
function gamePick(
  request: Protocol.Request,
  pick: PlacePick,
  place: number,
  setup: BattleSetup,
): MenuPick {
  if (pick.kind === 'switch') return { kind: 'switch', slot: pick.slot, place }
  if (pick.kind !== 'move' || request.requestType !== 'move') return { kind: 'none' }
  const id = pressed(request, place, pick.slot)
  const move = moveNum(id ?? '')
  if (move === undefined) throw new Error('a pick names no move of Gen 5')
  // The player aims a move that stands for another one too, as at the foe's first place.
  const target = pick.target ?? (foreignMove(request, place) ? 1 : undefined)
  return { kind: 'move', move, ...(target && { target: positionOf(setup, target) }) }
}

/** The answer of Black 2's menu that leads to `picks`: an action for each Pokémon in a turn, and one
 * for each Pokémon that comes in. */
export function gamePicks(
  request: Protocol.Request,
  picks: readonly PlacePick[],
  setup: BattleSetup,
): MenuPick[] {
  const all = picks.map((pick, place) => gamePick(request, pick, place, setup))
  return request.requestType === 'move' ? all : all.filter(({ kind }) => kind !== 'none')
}
