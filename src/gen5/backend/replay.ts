// A battle script as a Gen 5 replay (#106, #107): what the page and the run take into Black 2: its
// style, single or double (#167), its trainers, its parties, the blocks of server commands, and a
// fallback for each event that does not play yet, a name that a room of the game cuts short
// among them (#142).
// Pure: every number of the game comes in from build/gen5/bw2.json.
import { TRAINER_NAME_WORDS } from '../../script/details-team.ts'
import type { BattleScript } from '../../script/events.ts'
import type { DroppedLine, Side } from '../../script/types.ts'
import { exactSides } from '../../script/exact-hp.ts'
import { HP_SCALE } from '../../script/hp-scale.ts'
import { blockRoom } from '../adapter.ts'
import { backgroundOf, backgroundValues } from '../background.ts'
import type { BattleNumbers, Bw2Numbers, ServerCmdTable, TextBoxNumbers } from '../bw2-numbers.ts'
import type { ParkNames } from '../direct-park.ts'
import { pkmConstant } from '../pkm-cipher.ts'
import { pkmFormat } from '../pkm-members.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { trainerClassOf } from '../trainer-class.ts'
import { farAvatar } from './avatar.ts'
import { blocksOf } from './blocks.ts'
import { type Gen5Fallback, inLineOrder } from './fallbacks.ts'
import { fitName } from './font.ts'
import { withNamedAbilities } from './live-abilities.ts'
import { trainerOt, type WrittenSides, writtenMon } from './party-mon.ts'
import { writeScript } from './moves.ts'
import { nameFallbacks } from './name-cuts.ts'
import { realStart } from './real-hp.ts'
import { ruleFallbacks } from './rules.ts'
import { byParkSide, PARK_SIDES, type PartyStart } from './slots.ts'
import { leadAbilityFallbacks, partyTeams, type Teams } from './teams.ts'

/** The version of the replay's format; a reader refuses one it does not know. Version 2 brought
 * the blocks and the fallbacks of the events, version 3 the printed pages, version 4 the far
 * trainer's class, version 5 the background, version 6 its season and variant, version 7 the
 * battle's style, version 8 whether the near box shows its HP numbers. */
export const GEN5_REPLAY_VERSION = 8

/** The generations whose battles Black 2 plays (#139, D11), oldest first: the backend refuses a
 * battle of any other, and the Gen 5 page offers the test replays of these alone. */
export const PLAYED_GENS: readonly number[] = [1, 2, 3, 4, 5]

/** PLAYED_GENS as the refusals name them. */
export const PLAYED_GENS_TEXT = `Gen ${String(PLAYED_GENS[0])} to ${String(PLAYED_GENS.at(-1))}`

/** Throws by name on a battle of a generation outside PLAYED_GENS. */
function checkGen({ gen }: BattleScript) {
  if (PLAYED_GENS.includes(gen)) return
  throw new Error(`Black 2 plays ${PLAYED_GENS_TEXT} battles; this one is Gen ${String(gen)}`)
}

/** The server commands of one action, one residual line, one turn's check (turn-check.ts) or one
 * printed page, named `b1`, `b2`… in replay order, with the log lines they show. A printed page's
 * block sends the carrier alone, and `print` is the page, its lines joined by "\n" (#118). */
export interface Gen5Block {
  readonly name: string
  readonly lines: readonly number[]
  readonly commands: readonly ServerCommand[]
  readonly print?: string
}

export interface Gen5Replay {
  readonly version: number
  /** The pokebw2 commit whose numbers the replay holds. */
  readonly pin: string
  /** The battle's style, which the park writes (#167). */
  readonly style: 'single' | 'double'
  readonly trainers: ParkNames
  /** The far trainer's class by name, from its avatar (#143). */
  readonly opponentClass: string
  /** The background of BACKGROUNDS that the battle shows, by its kind of format and the replay's
   * ID (#144, #222). */
  readonly background: string
  /** Shown where the near side's HP are the Pokémon's real numbers (#177, #221). */
  readonly hpNumbers: 'shown' | 'hidden'
  /** Each side's Pokémon as written, in party order. */
  readonly parties: WrittenSides
  readonly blocks: readonly Gen5Block[]
  /** In line order. */
  readonly fallbacks: readonly Gen5Fallback[]
  readonly dropped: readonly DroppedLine[]
  /** The text box the page writes the printed pages through; only when a block prints (lane plan
   * D5). */
  readonly textBox?: TextBoxNumbers
}

/** The numbers a replay is built from. */
export type ReplayNumbers = Pick<
  Bw2Numbers,
  | 'pkm'
  | 'entry'
  | 'font'
  | 'pokebw2'
  | 'text'
  | 'flow'
  | 'effects'
  | 'adapter'
  | 'queueSize'
  | 'textBox'
  | 'forms'
  | 'growth'
> &
  ServerCmdTable & {
    readonly battle: Pick<BattleNumbers, 'single' | 'double' | 'posNone' | 'monIds' | 'constants'>
  }

/** The name of the player on `side`, fitted to the font, and the line of its first `player`
 * event. */
function trainerOf(script: BattleScript, side: Side, chars: string) {
  const player = script.events.find((event) => event.kind === 'player' && event.side === side)
  if (player?.kind !== 'player') throw new Error(`the log names no player on the ${side} side`)
  const { line } = player
  return { ...fitName(player.name, chars, { line, what: TRAINER_NAME_WORDS }), line }
}

/** Throws by name when a side's party holds more Pokémon than the game's PARTY_SIZE. */
function checkPartySize(parties: Record<Side, readonly unknown[]>, numbers: ReplayNumbers) {
  const size = pkmConstant(numbers.pkm, 'PARTY_SIZE')
  for (const side of ['near', 'far'] as const) {
    const held = parties[side].length
    if (held > size) {
      const party = `the ${side} side’s party holds ${String(held)} Pokémon`
      throw new Error(`${party}, more than the game’s PARTY_SIZE`)
    }
  }
}

/** The background that the replay of `id` plays on, by its kind of format (#222); throws by name
 * when the numbers lack it, so the build stops before the park would. */
function backgroundOfReplay(numbers: ReplayNumbers, script: BattleScript, id: string): string {
  const background = backgroundOf(script, id)
  backgroundValues(numbers.entry.backgrounds, background)
  return background
}

/** What a replay's body takes besides the script and the numbers: the battle's ID, which picks the
 * background among those of its kind of format, its parties with their fallbacks, the rows of the
 * leads' abilities in a replay and of the player's own Zoroark in a live battle (own-illusion.ts),
 * whether the near box shows its HP numbers, how the parties start, and, for a live battle, the
 * abilities its parties are written with, by mon ID: each pop-up then holds the ability its line of
 * the log names (#272, live-abilities.ts). A replay's parties start in `partyOrder`, at HP_SCALE
 * but on a side with real HP (real-hp.ts). */
interface ReplayParts {
  readonly id: string
  readonly teams: Teams
  readonly rows: readonly Gen5Fallback[]
  readonly hpNumbers: Gen5Replay['hpNumbers']
  readonly start?: PartyStart | undefined
  readonly held?: ReadonlyMap<number, number>
}

/** The Gen 5 replay of `script` with `parts`, a battle of a generation in PLAYED_GENS. Throws by
 * name on a party longer than the game's, on an event kind with no rule, on a command past a
 * block's room and on a background the numbers lack. */
export function replayOf(
  script: BattleScript,
  numbers: ReplayNumbers,
  { id, teams, rows, hpNumbers, start, held }: ReplayParts,
): Gen5Replay {
  const { chars } = numbers.font
  const room = blockRoom(numbers)
  const format = pkmFormat(numbers)
  checkPartySize(teams.parties, numbers)
  const names = { near: trainerOf(script, 'near', chars), far: trainerOf(script, 'far', chars) }
  const trainers: ParkNames = byParkSide((side) => names[side].text)
  const far = farAvatar(script, numbers.entry)
  const writes = writeScript(script, numbers, start)
  const written = (side: Side) => {
    const ot = trainerOt(trainers[PARK_SIDES[side]])
    return teams.parties[side].map((mon, salt) => {
      const hp = start?.maxHp?.[side][salt] ?? HP_SCALE
      return writtenMon(mon, { ot, salt, format, forms: numbers.forms, hp })
    })
  }
  const actions = held ? withNamedAbilities(writes.actions, script.events, held) : writes.actions
  const blocks = blocksOf(actions, { table: numbers, room })
  const prints = blocks.some((block) => block.print !== undefined)
  return {
    version: GEN5_REPLAY_VERSION,
    pin: numbers.pokebw2.commit,
    style: script.doubles === undefined ? 'single' : 'double',
    trainers,
    opponentClass: trainerClassOf(numbers.entry, far.avatar),
    background: backgroundOfReplay(numbers, script, id),
    hpNumbers,
    parties: byParkSide(written),
    blocks,
    fallbacks: inLineOrder([
      ...teams.fallbacks,
      ...rows,
      ...names.near.fallbacks,
      ...names.far.fallbacks,
      ...far.fallbacks,
      ...nameFallbacks({ trainers: names, ...teams }, numbers),
      ...ruleFallbacks(script.events, start?.illusions),
      ...writes.fallbacks,
    ]),
    dropped: script.dropped,
    ...(prints && { textBox: numbers.textBox }),
  }
}

/** The Gen 5 replay of the battle script of the replay `id`: its style, its trainers, the far
 * trainer's class, the background its kind of format and ID give, both parties, on real HP where
 * the log carries them (real-hp.ts), the blocks, and the fallbacks. Throws by name as `replayOf`
 * does, on a generation outside PLAYED_GENS and on a species, move, item or ability Gen 5 lacks. */
export function buildGen5Replay(
  script: BattleScript,
  numbers: ReplayNumbers,
  id: string,
): Gen5Replay {
  checkGen(script)
  const teams = partyTeams(script, numbers.font.chars)
  const rows = leadAbilityFallbacks(script, numbers.effects.memberInAbilities)
  const hpNumbers = exactSides(script).near ? 'shown' : 'hidden'
  return replayOf(script, numbers, { id, teams, rows, hpNumbers, start: realStart(script) })
}
