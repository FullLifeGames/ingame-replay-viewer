// Helpers for the specs of a live Gen 5 Random Battle (#269): a battle of @pkmn/sim in that format
// with teams put together after its sets and levels, and the player's view of it built message by
// message, as the page builds it.
import type { PokemonSet } from '@pkmn/sim'

import type { LiveBattle } from '../../live/battle.ts'
import { membersOf } from '../../live/truth.ts'
import { buildBattleScript } from '../../script/build.ts'
import type { FoeJoin } from '../foe-join.ts'
import { foeJoins, meetFoes, randomStart, wholeNear } from './live-random.ts'
import { buildLiveReplay, type LiveStart, newBlocks } from './live-replay.ts'
import { LiveGame, setOf } from './live-testing.ts'
import type { Gen5Block, Gen5Replay } from './replay.ts'
import { REPLAY_NUMBERS } from './replay.fixtures.ts'

const EVS = { hp: 85, atk: 85, def: 85, spa: 85, spd: 85, spe: 85 }

/** A set of the format: 85 EVs in each stat and a level of its own. */
const drawn = (species: string, level: number, moves: string[], rest: Partial<PokemonSet> = {}) =>
  setOf(species, moves, { level, evs: EVS, nature: 'Serious', item: 'Leftovers', ...rest })

/** The player's team, led by a Raikou with Roar. */
export const NEAR = [
  drawn('Raikou', 81, ['Roar', 'Thunderbolt', 'Rapid Spin', 'Rest'], { ability: 'Pressure' }),
  drawn('Nidoqueen', 85, ['Earth Power', 'Ice Beam', 'Fire Blast', 'Toxic Spikes'], {
    gender: 'F',
    ability: 'Sheer Force',
  }),
  drawn('Heatran', 79, ['Fire Blast', 'Earth Power', 'Stealth Rock', 'Roar'], {
    gender: 'M',
    ability: 'Flash Fire',
  }),
  drawn('Starmie', 80, ['Hydro Pump', 'Ice Beam', 'Recover'], { ability: 'Natural Cure' }),
  drawn('Gallade', 85, ['Close Combat', 'Leaf Blade', 'Night Slash'], {
    gender: 'M',
    ability: 'Justified',
  }),
  drawn('Snorlax', 82, ['Body Slam', 'Earthquake', 'Curse'], { gender: 'M', ability: 'Thick Fat' }),
]

/** The foe's Pokémon by species; a spec takes six of them in an order of its own. */
const FOES = {
  unfezant: drawn('Unfezant', 91, ['Roost', 'Return'], { gender: 'F', ability: 'Super Luck' }),
  pelipper: drawn('Pelipper', 72, ['Roost', 'Surf'], { gender: 'M', ability: 'Keen Eye' }),
  jellicent: drawn('Jellicent', 83, ['Recover', 'Scald'], { gender: 'F', ability: 'Water Absorb' }),
  rotom: drawn('Rotom-Wash', 82, ['Pain Split', 'Hydro Pump'], { ability: 'Levitate' }),
  ditto: drawn('Ditto', 88, ['Transform'], { ability: 'Imposter' }),
  golem: drawn('Golem', 86, ['Stealth Rock', 'Earthquake'], {
    gender: 'M',
    ability: 'Sturdy',
    shiny: true,
  }),
  zoroark: drawn('Zoroark', 80, ['Nasty Plot', 'Flamethrower'], {
    gender: 'M',
    ability: 'Illusion',
  }),
}

export type Foe = keyof typeof FOES
export type Seed = `${number},${number},${number},${number}`

/** The teams of a Random Battle of NEAR against `foes`, the first one leading. */
export const randomTeams = (foes: readonly Foe[]) => ({
  p1: NEAR,
  p2: foes.map((foe) => FOES[foe]),
})

/** A Random Battle of NEAR against `foes`. */
export const randomGame = (foes: readonly Foe[], seed: Seed = '1,2,3,4') =>
  new LiveGame(randomTeams(foes), 'gen5randombattle', seed)

/** One round by each player's choice, none where it has nothing to choose. */
export function choose(game: LiveGame, near: string | undefined, far: string | undefined): void {
  for (const [player, choice] of [['p1', near] as const, ['p2', far] as const]) {
    if (choice === undefined || game.battle.choose(player, choice)) continue
    throw new Error(`the simulator refuses ${player} the choice ${choice}`)
  }
  game.battle.sendUpdates()
}

/** The names of the foe's Pokémon in the order the log shows them. */
export function shownNames({ live }: LiveGame): string[] {
  const names = [...live.p1.log.matchAll(/^\|(?:switch|drag|replace)\|p2a: ([^|]+)\|/gm)]
  return [...new Set(names.map(([, name = '']) => name))]
}

/** The player's view of a Random Battle, as the page follows it: the start at the first request for
 * a move, the foes that joined since by build, and the blocks played, which no build may change. */
export class RandomView {
  start: LiveStart | undefined
  replay: Gen5Replay | undefined
  readonly joins: (readonly FoeJoin[])[] = []
  readonly blocks: Gen5Block[] = []
  private log = ''

  /** Builds after each message that `game` sent the player since the last call. */
  follow({ seen }: LiveGame): this {
    for (const live of seen.p1.splice(0)) this.build(live)
    return this
  }

  private build({ log, request }: LiveBattle): void {
    if (log === this.log) return
    const party = this.start ? this.start.members : membersOf(request?.side?.pokemon ?? [])
    const script = wholeNear(buildBattleScript(log, 'p1'), party)
    if (request?.requestType === 'move') {
      this.start ??= randomStart(script, request, REPLAY_NUMBERS, 'battle-gen5randombattle-1')
    }
    if (this.start === undefined) return
    this.log = log
    const { start, slots } = meetFoes(script, this.start, REPLAY_NUMBERS)
    this.start = start
    this.replay = buildLiveReplay(script, REPLAY_NUMBERS, start)
    this.joins.push(foeJoins(start, this.replay, slots))
    this.blocks.push(...newBlocks(this.blocks, this.replay.blocks))
  }

  /** The species in the foe's party, slot by slot. */
  far(): string[] {
    return (this.start?.teams.parties.far ?? []).map(({ species }) => species)
  }

  /** The species that joined, in order. */
  joined(): string[] {
    return this.joins.flat().map(({ species }) => species)
  }
}
