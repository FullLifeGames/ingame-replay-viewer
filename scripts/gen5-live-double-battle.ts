// The simulated double of the live double run (#199): two teams of six in @pkmn/sim's Gen 5 custom
// double with Team Preview, the near player's acts by gen5-live-double-acts.ts and the far player's
// answers drawn by the seed. The dry mode plays the same battle without the emulator and names the
// scenes it held, so a spec checks the seed of the live run. Pure: no DOM; scripts/gen5-live.ts
// loads it through Vite's module runner.
import { PRNG } from '@pkmn/sim'

import { setOf } from '../src/gen5/backend/live-testing.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { menuOf } from '../src/gen5/live-round.ts'
import { drawPick } from '../src/live/draw.ts'
import {
  type DoubleAct,
  doubleActFor,
  DOUBLE_SCENES,
  type DoubleScene,
} from './gen5-live-double-acts.ts'
import { type DoubleGame, TOUCH_EVERY, targetKeys } from './gen5-live-double.ts'
import { RunBase, seedOf } from './gen5-live-run.ts'

export { type DoubleAct, DOUBLE_SCENES, type DoubleScene }

/** The room the live double run's battle plays in. */
export const LIVE_ROOM = 'battle-gen5doublescustomgame-1'

/** The seed of the live double run, which the dry mode's spec checks for every scene. */
export const DOUBLE_SEED = 40

/** The scenes the run must show, under the name the shared plays read. */
export const SCENES = DOUBLE_SCENES

const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const EVS = { ...NONE, hp: 252 }
const rest = (ability: string, level = 100) => ({ ability, item: 'Leftovers', evs: EVS, level })

/** The near team: four that faint with their own move, two of them at level 50, which the party
 * list prints, Golem with Ally Switch beside its Explosion, Zoroark in the fifth place and a
 * Blissey behind it: the game disguises Zoroark as the last able member, so with Blissey there it
 * shows Blissey, and the run counts the disguise by what the backend returns. The game has no say
 * on legality: the custom game takes any set. */
const NEAR = [
  setOf('Electrode', ['Explosion', 'Thunderbolt', 'Protect', 'Volt Switch'], rest('Static')),
  setOf('Golem', ['Explosion', 'Earthquake', 'Rock Slide', 'Ally Switch'], rest('Sturdy')),
  setOf('Weezing', ['Explosion', 'Sludge Bomb', 'Helping Hand', 'Protect'], rest('Levitate', 50)),
  setOf('Forretress', ['Explosion', 'Gyro Ball', 'Helping Hand', 'Protect'], rest('Sturdy', 50)),
  setOf('Zoroark', ['Night Daze', 'Flamethrower', 'Nasty Plot', 'Protect'], rest('Illusion')),
  setOf(
    'Blissey',
    ['Seismic Toss', 'Soft-Boiled', 'Protect', 'Helping Hand'],
    rest('Natural Cure'),
  ),
]

/** The far team: bulky members with spread moves and Protect, which a seeded draw plays, and a
 * Skarmory that Taunts. */
const FAR = [
  setOf('Snorlax', ['Body Slam', 'Earthquake', 'Protect', 'Rest'], rest('Thick Fat')),
  setOf('Tyranitar', ['Rock Slide', 'Crunch', 'Protect', 'Earthquake'], rest('Sand Stream')),
  setOf('Skarmory', ['Brave Bird', 'Roost', 'Protect', 'Taunt'], rest('Sturdy')),
  setOf('Ferrothorn', ['Gyro Ball', 'Leech Seed', 'Protect', 'Power Whip'], rest('Iron Barbs')),
  setOf(
    'Chansey',
    ['Seismic Toss', 'Soft-Boiled', 'Protect', 'Helping Hand'],
    rest('Natural Cure'),
  ),
  setOf('Gliscor', ['Earthquake', 'Roost', 'Protect', 'Toxic'], rest('Poison Heal')),
]

/** How often the far player draws again where the simulator refuses its answer. */
const TRIES = 30

export class DoubleRun extends RunBase<DoubleScene> {
  private readonly prng: PRNG
  private acted: number | undefined

  constructor(seed: number) {
    super(
      { teams: { p1: NEAR, p2: FAR }, format: 'gen5doublescustomgame', seed, lead: 'default' },
      LIVE_ROOM,
    )
    this.prng = new PRNG(seedOf(seed + 4))
  }

  /** The near player's next act, after the far player's picks; undefined at the end. */
  next(): DoubleAct | undefined {
    while (this.farChoose()) this.game.battle.sendUpdates()
    const request = this.request()
    const menu = request && menuOf(request)
    if (request === undefined || menu === undefined) return undefined
    if (request.rqid === this.acted) throw new Error(`request ${String(request.rqid)} got its act`)
    this.acted = request.rqid
    return doubleActFor(request, menu, { planned: this.scenes, turn: this.turn(), prng: this.prng })
  }

  /** Hands the near player's `choice` to the simulator; false when it refused. */
  send(choice: string): boolean {
    const taken = this.game.battle.choose('p1', choice)
    this.game.battle.sendUpdates()
    return taken
  }

  /** The far player's answer when its open request has none yet. */
  private farChoose(): boolean {
    const { request } = this.game.live.p2
    const side = this.game.battle.sides[1]
    if (request === undefined || menuOf(request) === undefined) return false
    if (side.isChoiceDone() || this.over()) return false
    for (let tries = 0; tries < TRIES; tries += 1) {
      const drawn = drawPick(request, (list) => this.prng.sample(list))
      if (drawn !== undefined && this.game.battle.choose('p2', drawn.choice)) return true
    }
    throw new Error(`the far player's request ${String(request.rqid)} took no answer`)
  }

  /** The scenes the whole log shows, which the plays cannot see one by one. */
  shown(): readonly DoubleScene[] {
    const logged = ['disguise', 'disguiseEnd', 'swap'] as const
    return logged.filter((scene) => this.scenes.has(scene))
  }

  /** The scenes the whole log shows: the winner, the swap, and the disguise and its end by what
   * the backend returns for the battle (`disguises`), as the game shows them. */
  endScenes(numbers: ReplayNumbers): void {
    if (this.asksBackend()) {
      const { shown, ended } = this.disguises(numbers)
      this.scenes.delete('disguise')
      this.scenes.delete('disguiseEnd')
      if (shown) this.scenes.add('disguise')
      if (ended) this.scenes.add('disguiseEnd')
    }
    const { log } = this.game.live.p1
    if (log.includes('\n|swap|')) this.scenes.add('swap')
    if (log.includes('\n|win|')) this.scenes.add('winner')
  }

  /** Whether the backend's answer on the disguise can have changed: the build costs a whole
   * script, so it waits until the near Zoroark has come in (before that nothing to count) and
   * stops once both scenes are counted. The battle's end asks it in any case. */
  private asksBackend(): boolean {
    if (this.over()) return true
    if (this.scenes.has('disguise') && this.scenes.has('disguiseEnd')) return false
    return this.game.battle.sides[0].pokemon.some(
      (mon) => mon.isStarted && mon.species.name === 'Zoroark',
    )
  }
}

/** What the dry mode met: the scenes, the turns, the log and how many acts it took. */
export interface DryDouble {
  /** The target plates (0 upper left, 1 upper right, 2 lower left, 3 lower right) that picks
   * pressed by keys and by taps, as the live run takes one menu in three by touch. */
  readonly plates: {
    readonly keys: readonly number[]
    readonly taps: readonly number[]
    /** The plates a key pick reached by walking from the first one, past HOME and A. */
    readonly walked: readonly number[]
  }
  readonly scenes: ReadonlySet<DoubleScene>
  readonly turns: number
  readonly log: string
  readonly acts: number
}

/** Adds the target plates that `game` presses to `into`. */
function addPlates({ places }: DoubleGame, into: Set<number>, walked?: Set<number>): void {
  for (const place of places) {
    if (place.kind !== 'move') continue
    into.add(place.plate)
    const path = targetKeys(place.plate, place.offered)
    if (path !== undefined && path.length > HOME_AND_A) walked?.add(place.plate)
  }
}

/** The keys of a target pick that press the first plate: HOME's four and A. */
const HOME_AND_A = 5

/** Acts after which a battle counts as stuck. */
const ACT_LIMIT = 200

/** The battle of `seed` played without the emulator: every act's answer goes to the simulator at
 * once, a close lets the Showdown tab choose. */
export function dryDouble(numbers: ReplayNumbers, seed: number): DryDouble {
  const run = new DoubleRun(seed)
  let acts = 0
  const plates = { keys: new Set<number>(), taps: new Set<number>(), walked: new Set<number>() }
  for (let act = run.next(); act !== undefined && acts < ACT_LIMIT; act = run.next()) {
    acts += 1
    if (act.kind === 'pick') {
      const touch = acts % TOUCH_EVERY === 0
      addPlates(
        act.option.game,
        touch ? plates.taps : plates.keys,
        touch ? undefined : plates.walked,
      )
    }
    run.send(act.option.choice)
    run.endScenes(numbers)
  }
  run.endScenes(numbers)
  const sorted = (set: Set<number>) => [...set].sort()
  return {
    plates: {
      keys: sorted(plates.keys),
      taps: sorted(plates.taps),
      walked: sorted(plates.walked),
    },
    scenes: run.scenes,
    turns: run.turn(),
    log: run.game.live.p1.log,
    acts,
  }
}

/** The first seed from `from` whose battle holds every scene within `turns` and walks to each
 * of the three lower and right target plates by keys. */
export function doubleSeed(
  numbers: ReplayNumbers,
  from: number,
  turns: number,
  tries = 300,
): number | undefined {
  for (let seed = from; seed < from + tries; seed += 1) {
    const run = dryDouble(numbers, seed)
    const every = DOUBLE_SCENES.every((scene) => run.scenes.has(scene))
    if (run.turns <= turns && every && run.plates.walked.length === 3) return seed
  }
  return undefined
}
