// The random battles of the module's live run (scripts/wasm-live.ts, #258): Gen 9 Random Battles,
// Random Doubles and Gen 8 Random Battles (#259) between teams of the pinned server's generator
// (live-random-teams.ts), with no Team Preview. The page's player reads them as any battle, so
// their scripts go through src/gen3/live-script.ts, fed at every request. What the run judges them
// by stands here, read from the simulator and apart from what the page does: the near party's slot
// is the member's row in the first request, the far one's the order in which the log showed the
// foes. A foe's Zoroark plays in the slot of the Pokémon it shows as, with its own HP, and that
// slot keeps its numbers until its own Pokémon comes in again. A foe on the bench is judged by what the log
// last showed of it (#261). Each run names the scenes it must hold, counted in the stream that the game gets.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { sideOf } from '../src/gen3/stream/format.ts'
import type { Instruction } from '../src/gen3/stream/instructions.ts'
import { speciesIn } from '../src/live/true-log.ts'
import { stepOf } from '../src/live/truth.ts'
import type { Side } from '../src/script/types.ts'
import { randomBattle, type RandomPair } from './live-random-teams.ts'
import { dynamaxScenes } from './wasm-live-dynamax-scenes.ts'
import type { Setup } from './wasm-live-battle.ts'
import { formedIn, formeScenes } from './wasm-live-formed.ts'
import { gigantamaxIn, type Member, type PartyNow } from './wasm-live-parties.ts'
import { shownIn } from './wasm-live-shown.ts'

const SINGLE = ['moves', 'switches', 'forced', 'bag'] as const
const DOUBLE = ['foeTarget', 'switchLeft', 'switchRight', 'forcedOne', 'back', 'bag'] as const
/** Each run of a random battle: a foe's first entry by MON, a Pokémon of the player's own that the
 * log shows late, a Tera, a faint, a withdrawal and the end. */
const EVERY = ['mon', 'lateMember', 'tera', 'faint', 'withdraw', 'end'] as const
/** The player's Zoroark: its disguise, the disguise's end by a hit, and its faint. */
const OWN_FOX = ['disguise', 'disguiseEnded', 'foxFaint', 'mon', 'end'] as const
/** The foe's Zoroark: its disguise ends, after which it stands in a slot of its own. */
const FOE_FOX = ['revealed', 'mon', 'faint', 'end'] as const

function setup(pair: RandomPair, scenes: readonly string[]): Setup {
  const { format, teams } = randomBattle(pair)
  return { format, teams, random: scenes }
}

const single = setup('plain', [...SINGLE, ...EVERY])
const double = setup('plainDouble', [...DOUBLE, ...EVERY])

/** The player's plain team against the team whose first Pokémon is a Zoroark. */
const foeFox = (): Setup => ({
  format: single.format ?? '',
  teams: { p1: randomBattle('plain').teams.p1, p2: randomBattle('ownZoroark').teams.p1 },
  random: [...SINGLE, ...FOE_FOX],
})

/** A run of Gen 8's Random Battle (#259): each side's Dynamax and the menus of its second and third
 * turn, the scenes of #258 but the Tera, which Gen 8 has not, and what the run's seed holds of its
 * own, since no seed of a search held every scene. */
const gen8 = (pair: RandomPair, own: readonly string[]): Setup =>
  setup(pair, [
    ...SINGLE,
    ...EVERY.filter((scene) => scene !== 'tera'),
    ...['dynamax', 'foeDynamax', 'secondTurn', 'thirdTurn'],
    ...own,
  ])

/** The player's plain team of Gen 8 holds a Gigantamax (Appletun) and a Chansey. */
const GEN8: readonly (readonly [string, Setup])[] = [
  ['random8-near', gen8('plain8', ['gigantamax', 'gmaxMove', 'endByTurn'])],
  ['random8-far', gen8('plain8', ['bigHp', 'endByFaint'])],
  ['random8-types', gen8('types8', ['endBySwitch'])],
  ['random8-fox', gen8('ownZoroark8', ['disguise', 'disguiseEnded', 'foxFaint', 'endByTurn'])],
]

/** The player's Showdown tab reloads (#260): in `late` while the player's Zoroark stands in its
 * disguise, and in `late8` in the turns of a Dynamax of the player's. The stream of each holds the
 * catch-up alone of the turns before. */
const LATE: readonly (readonly [string, Setup])[] = [
  ['late', { ...setup('ownZoroark', [...SINGLE, ...OWN_FOX]), late: 5 }],
  ['late8', { ...setup('plain8', [...SINGLE, 'mon', 'dynamax', 'faint', 'end']), late: 5 }],
]

export const RANDOM_SETUPS: readonly (readonly [string, Setup])[] = [
  ['random-near', single],
  ['random-far', single],
  ['random-doubles-near', double],
  ['random-doubles-far', double],
  ['random-fox', setup('ownZoroark', [...SINGLE, ...OWN_FOX])],
  ['random-foe-fox', foeFox()],
  ['random-forme', setup('morpeko', [...SINGLE, ...EVERY, 'formeBack', 'formeFaint'])],
  ...GEN8,
  ...LATE,
]

const baseOf = (species: string): string => Dex.species.get(species).baseSpecies

/** The species of each foe the log showed, in the order it showed them first. */
export function arrivedIn(log: string): string[] {
  const shown = log.matchAll(/^\|(?:switch|drag|replace)\|p2[a-z]: [^|]*\|([^|,\n]*)/gm)
  return [...new Set([...shown].map(([, species = '']) => baseOf(species)))]
}

type Poses = readonly (string | undefined)[]

/** The species that each far place shows at the end of `log`, by the last send-in there, and for
 * each disguise that a `|replace|` line ended, in the log's order, the species it showed and its
 * own. */
export function farPlaces(log: string) {
  const shown: (string | undefined)[] = []
  const ended: (readonly [string, string])[] = []
  for (const line of log.split('\n')) {
    const [, kind, ident = '', details] = line.split('|')
    const step = stepOf(line, 'p2')
    if (step?.kind === 'swap') {
      ;[shown[step.place], shown[step.to]] = [shown[step.to], shown[step.place]]
    } else if (step?.kind === 'in') shown[step.place] = speciesIn(details)
    else if (kind === 'replace' && ident.startsWith('p2')) {
      const place = 'abc'.indexOf(ident.charAt(2))
      const [as, own] = [shown[place], speciesIn(details)]
      if (as !== undefined) ended.push([as, own])
      shown[place] = own
    }
  }
  return { shown, ended }
}

/** The parties of one random battle, without Team Preview. */
export class RandomJudge {
  /** The species of each near party slot: the rows of the first request. */
  readonly near: readonly string[]
  /** The foes whose slot holds what a disguise left there. */
  private readonly stale = new Set<string>()
  /** The ended disguises of the log that were noted. */
  private noted = 0

  constructor(first: Protocol.Request) {
    this.near = (first.side?.pokemon ?? []).map(({ speciesForme }) => speciesForme)
  }

  /** After each step of the simulator, or at each menu with the `log`: under a disguise the numbers
   * of Zoroark stand in another slot than its own, so both slots are off until their Pokémon is in
   * as itself. A fainted one that stays on the field has not come in again (#271). A disguise that
   * came and went between two menus shows in the log's `|replace|` line alone. */
  note(far: Protocol.Request | undefined, poses: Poses, log = ''): void {
    const members = far?.side?.pokemon ?? []
    const { ended } = farPlaces(log)
    for (const species of ended.slice(this.noted).flat()) this.stale.add(baseOf(species))
    this.noted = ended.length
    members.forEach(({ active, fainted, speciesForme }, place) => {
      if (active && !fainted && poses[place] === undefined) this.stale.delete(baseOf(speciesForme))
    })
    poses.forEach((shown, place) => {
      const real = members[place]?.speciesForme
      if (shown === undefined || real === undefined) return
      this.stale.add(baseOf(shown))
      this.stale.add(baseOf(real))
    })
  }

  party(side: Side, request: Protocol.Request | undefined, log: string, poses: Poses): PartyNow {
    const members: readonly Member[] = request?.side?.pokemon ?? []
    const onField = { ...gigantamaxIn(log, side), ...formedIn(log, side) }
    if (side === 'near') return { team: this.near, members, ...onField }
    const team = arrivedIn(log)
    const [filler = ''] = team
    // Under a disguise the slot of the Pokémon it shows as holds Zoroark's numbers. Zoroark's own
    // slot, where it has one, keeps those it left with.
    // The formats have the Illusion Level Mod, so a disguise carries the copied Pokémon's level (D6).
    const shown = members.map((member, place) => {
      const pose = poses[place]
      if (pose === undefined) return member
      const copied = members.find(({ speciesForme }) => baseOf(speciesForme) === baseOf(pose))
      return { ...member, speciesForme: pose, level: copied?.level ?? member.level }
    })
    const behind = members.flatMap((member, place) =>
      poses[place] === undefined ? [] : [{ ...member, active: false }],
    )
    const all = [...shown, ...behind]
    return { team, members: all, filler, stale: this.stale, shown: shownIn(log), ...onField }
  }
}

/** The near side's Pokémon on the field, and what its entries show so far. */
interface Walk {
  readonly field: Map<string, number>
  readonly came: Set<number>
  /** A DISGUISE stood right before this entry. */
  disguised: boolean
  fox: number | undefined
  menus: number
}

type Counts = Record<string, number>

const ENTRIES: ReadonlySet<string> = new Set(['sendOut', 'switchIn', 'illusionOff'])

/** Books an entry: who stands there, and a Pokémon of the player's that comes late. */
function enter(walk: Walk, counts: Counts, { side, slot }: { side: string; slot: number }): void {
  walk.field.set(side, slot)
  if (sideOf(side as Parameters<typeof sideOf>[0]) !== 'near') return
  if (walk.disguised) walk.fox = slot
  walk.disguised = false
  if (walk.menus > 0 && !walk.came.has(slot)) counts.lateMember = (counts.lateMember ?? 0) + 1
  walk.came.add(slot)
}

/** The instructions that are a scene by their own name. */
const NAMED: ReadonlySet<string> = new Set(['mon', 'tera', 'faint', 'withdraw', 'end', 'disguise'])

/** The scenes of one instruction, by their names. */
function scenesOf(instruction: Instruction, walk: Walk): string[] {
  const { op } = instruction
  if (op === 'illusionOff') {
    return [sideOf(instruction.side) === 'near' ? 'disguiseEnded' : 'revealed']
  }
  const named = NAMED.has(op) ? [op] : []
  if (op !== 'faint' || sideOf(instruction.side) !== 'near') return named
  return walk.field.get(instruction.side) === walk.fox ? [...named, 'foxFaint'] : named
}

/** The scenes of the stream's instructions, by their names. */
export function streamScenes(instructions: readonly Instruction[]): Counts {
  const walk: Walk = {
    field: new Map(),
    came: new Set(),
    disguised: false,
    fox: undefined,
    menus: 0,
  }
  const counts: Counts = formeScenes(instructions)
  for (const instruction of instructions) {
    for (const scene of scenesOf(instruction, walk)) counts[scene] = (counts[scene] ?? 0) + 1
    if (instruction.op === 'choose') walk.menus += 1
    if (instruction.op === 'disguise') walk.disguised = true
    if (ENTRIES.has(instruction.op)) {
      enter(walk, counts, instruction as Extract<Instruction, { op: 'sendOut' }>)
    }
  }
  return counts
}

/** The scenes the run must hold, each with its count: the near side's own and the stream's. */
export function scenesOfRun(
  wanted: readonly string[],
  near: Readonly<Counts>,
  instructions: readonly Instruction[],
): Counts {
  const all = { ...near, ...streamScenes(instructions), ...dynamaxScenes(instructions) }
  return Object.fromEntries(wanted.map((scene) => [scene, all[scene] ?? 0]))
}
