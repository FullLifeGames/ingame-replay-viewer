// The simulated double of the live double run (#199): two teams of six in @pkmn/sim's Gen 5 custom
// double with Team Preview, the near player's acts by gen5-live-double-acts.ts and the far player's
// answers drawn by the seed. The dry mode plays the same battle without the emulator and names the
// scenes it held, so a spec checks the seed of the live run. Pure: no DOM; scripts/gen5-live.ts
// loads it through Vite's module runner.
import { PRNG } from '@pkmn/sim'

import { setOf } from '../src/gen5/backend/live-testing.ts'
import { menuOf } from '../src/gen5/live-round.ts'
import { drawPick } from '../src/live/draw.ts'
import {
  type DoubleAct,
  doubleActFor,
  DOUBLE_SCENES,
  type DoubleScene,
} from './gen5-live-double-acts.ts'
import { RunBase, seedOf } from './gen5-live-run.ts'

export { type DoubleAct, DOUBLE_SCENES, type DoubleScene }

/** The room the live double run's battle plays in. */
export const LIVE_ROOM = 'battle-gen5doublescustomgame-1'

/** The seed of the live double run, which the dry mode's spec checks for every scene. */
export const DOUBLE_SEED = 12

/** The scenes the run must show, under the name the shared plays read. */
export const SCENES = DOUBLE_SCENES

const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const EVS = { ...NONE, hp: 252 }
const rest = (ability: string) => ({ ability, item: 'Leftovers', evs: EVS })

/** The near team: four that faint with their own move, a Blissey, and Zoroark last, which comes in
 * as a disguise. The game has no say on legality: the custom game takes any set. */
const NEAR = [
  setOf('Electrode', ['Explosion', 'Thunderbolt', 'Protect', 'Volt Switch'], rest('Static')),
  setOf('Golem', ['Explosion', 'Earthquake', 'Rock Slide', 'Protect'], rest('Sturdy')),
  setOf('Weezing', ['Explosion', 'Sludge Bomb', 'Helping Hand', 'Protect'], rest('Levitate')),
  setOf('Forretress', ['Explosion', 'Gyro Ball', 'Helping Hand', 'Protect'], rest('Sturdy')),
  setOf(
    'Blissey',
    ['Seismic Toss', 'Soft-Boiled', 'Protect', 'Helping Hand'],
    rest('Natural Cure'),
  ),
  setOf('Zoroark', ['Night Daze', 'Flamethrower', 'Nasty Plot', 'Protect'], rest('Illusion')),
]

/** The far team: bulky members with spread moves and Protect, which a seeded draw plays. */
const FAR = [
  setOf('Snorlax', ['Body Slam', 'Earthquake', 'Protect', 'Rest'], rest('Thick Fat')),
  setOf('Tyranitar', ['Rock Slide', 'Crunch', 'Protect', 'Earthquake'], rest('Sand Stream')),
  setOf('Skarmory', ['Brave Bird', 'Roost', 'Protect', 'Spikes'], rest('Sturdy')),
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
    this.noteDisguise()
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
    return (['disguise', 'disguiseEnd'] as const).filter((scene) => this.scenes.has(scene))
  }

  /** The scenes the whole log shows: the end of the near Zoroark's disguise, which also gives the
   * disguise, and the winner. */
  endScenes(): void {
    const { log } = this.game.live.p1
    if (/\n\|-end\|p1[ab]: Zoroark\|Illusion/.test(log)) {
      this.scenes.add('disguise')
      this.scenes.add('disguiseEnd')
    }
    if (log.includes('\n|win|')) this.scenes.add('winner')
  }

  /** Notes a disguise of the near side as it stands in the simulator after a turn. */
  private noteDisguise(): void {
    const hidden = this.game.battle.sides[0].active.some((mon) => mon.illusion)
    if (hidden) this.scenes.add('disguise')
  }
}

/** What the dry mode met: the scenes, the turns, the log and how many acts it took. */
export interface DryDouble {
  readonly scenes: ReadonlySet<DoubleScene>
  readonly turns: number
  readonly log: string
  readonly acts: number
}

/** Acts after which a battle counts as stuck. */
const ACT_LIMIT = 200

/** The battle of `seed` played without the emulator: every act's answer goes to the simulator at
 * once, a close lets the Showdown tab choose. */
export function dryDouble(seed: number): DryDouble {
  const run = new DoubleRun(seed)
  let acts = 0
  for (let act = run.next(); act !== undefined && acts < ACT_LIMIT; act = run.next()) {
    acts += 1
    run.send(act.option.choice)
  }
  run.endScenes()
  return { scenes: run.scenes, turns: run.turn(), log: run.game.live.p1.log, acts }
}

/** The first seed from `from` whose battle holds every scene within `turns`. */
export function doubleSeed(from: number, turns: number, tries = 300): number | undefined {
  for (let seed = from; seed < from + tries; seed += 1) {
    const run = dryDouble(seed)
    if (run.turns <= turns && DOUBLE_SCENES.every((scene) => run.scenes.has(scene))) return seed
  }
  return undefined
}
