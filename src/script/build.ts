// The build loop: battle log in, battle script out (plan "No silent drops"). Every line becomes
// events or a dropped line; nothing is skipped.

import type { Battle, Pokemon } from '@pkmn/client'
import { toID } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { noRuleReason } from './census'
import { AlikeInTeam, newBattle, shownSpeciesOf } from './client'
import { sheetDetail } from './details'
import {
  dropReasonAfterClient,
  dropReasonBeforeClient,
  dropReasonOf,
  dropReasonOutsideProtocol,
} from './drops'
import { AlikeRefusal, GameTypeRefusal, ScriptError } from './errors'
import { HitFolder } from './hits'
import { readLines } from './lines'
import { genderOf, previewOf } from './preview'
import { bySide, placeOf, seenBy } from './refs'
import { isSheetLine, sheetOf } from './sheets'
import type { LogLine } from './lines'
import { eventsOf, ruleFor, unreadPart, unsupportedOf } from './rules/index'
import type { Before } from './rules/index'
import type { BattleScript, ScriptEvent } from './events'
import type { DroppedLine, DropReason, Player, Preview, Sheets, Side, TeamMember } from './types'

interface Build {
  readonly battle: Battle
  readonly events: ScriptEvent[]
  readonly dropped: DroppedLine[]
  readonly hits: HitFolder
  readonly players: Partial<Record<Side, string>>
  readonly wishers: Record<Side, (Pokemon | undefined)[]>
  mover?: Before['mover']
  started: boolean
  /** The line that names the game type doubles (#157). */
  doubles?: BattleScript['doubles']
  /** The teams as `|teampreview|` left them, for the page's list (#87). */
  preview?: Preview
  /** The open team sheets so far (#168). */
  sheets?: Sheets
}

function drop(build: Build, line: LogLine, reason: DropReason, detail?: string): void {
  const { index, text } = line
  build.dropped.push({ line: index, text, reason, ...(detail === undefined ? {} : { detail }) })
}

/** Notes a double, which each game backend plays or refuses, and refuses the larger game types. */
function readGameType(build: Build, line: LogLine): void {
  if (line.key !== '|gametype|') return
  const [, gameType] = line.args as Protocol.Args['|gametype|']
  if (gameType === 'doubles') build.doubles = { line: line.index }
  else if (gameType !== 'singles') throw new GameTypeRefusal(line.index, gameType)
}

function beforeOf({ battle, players, wishers, mover }: Build): Before {
  const active = bySide(battle, (side) => [...side.active])
  const boosts = bySide(battle, (side) => side.active.map((pokemon) => ({ ...pokemon?.boosts })))
  const { weather } = battle.field
  return { active, boosts, weather, players: { ...players }, wishers, mover }
}

type Move = Extract<ScriptEvent, { kind: 'move' }>

/** A Wish that fails (`[still]`) leaves the one before it to come true. */
function noteMove(build: Build, { user, move, still }: Move): void {
  const pokemon = bySide(build.battle, (side) => side.team)[user.side][user.index]
  build.mover = { side: user.side, move, pokemon }
  if (still || toID(move) !== 'wish') return
  build.wishers[user.side][placeOf(user)] = pokemon
}

/** Keeps what a later line's rule reads: the intro's names, and who moved and wished. */
function noteEvents(build: Build, events: readonly ScriptEvent[]): void {
  for (const event of events) {
    if (event.kind === 'player') build.players[event.side] = event.name
    if (event.kind === 'move') noteMove(build, event)
  }
}

function addToClient(battle: Battle, line: LogLine): void {
  try {
    battle.add(line.args, line.kwArgs)
  } catch (error) {
    if (error instanceof AlikeInTeam) throw new AlikeRefusal(line.index, { cause: error })
    throw new ScriptError(line.index, `the client cannot follow "${line.text}"`, { cause: error })
  }
}

/**
 * A line @pkmn/protocol does not know: an open team sheet keeps its sets and stays a dropped
 * line; one @pkmn/sets cannot unpack stays unsupported.
 */
function readOutsideProtocol(build: Build, line: LogLine): void {
  if (isSheetLine(line)) {
    const sheet = sheetOf(build.battle, line)
    if (sheet === undefined) {
      drop(build, line, 'unsupported', sheetDetail())
      return
    }
    build.sheets = { ...build.sheets, [sheet.side]: sheet.members }
  }
  drop(build, line, dropReasonOutsideProtocol(line))
}

function readLine(build: Build, line: LogLine): void {
  if (line.key === undefined) {
    readOutsideProtocol(build, line)
    return
  }
  readGameType(build, line)
  const unseen = dropReasonBeforeClient(build.battle, line)
  if (unseen === undefined) readKnownLine(build, line, line.key)
  else drop(build, line, unseen)
}

/** A line of a kind @pkmn/protocol knows: the client reads it, then a rule or a reason takes it. */
function readKnownLine(build: Build, line: LogLine, key: Protocol.ArgName): void {
  const before = beforeOf(build)
  addToClient(build.battle, line)
  if (key === '|teampreview|') build.preview = previewOf(build.battle)
  const reason =
    dropReasonOf(line, build.started) ?? dropReasonAfterClient(build.battle, before, line)
  build.started ||= key === '|start|'
  const rule = ruleFor(key)
  if (reason !== undefined || rule === undefined) {
    drop(build, line, reason ?? 'unsupported', reason ? undefined : noRuleReason(key))
    return
  }
  const unread = unreadPart(rule, line) ?? unsupportedOf(rule, line, build.battle, before)
  if (unread !== undefined) {
    drop(build, line, 'unsupported', unread)
    return
  }
  const events = eventsOf(rule, line, build.battle, before)
  noteEvents(build, events)
  build.events.push(...build.hits.pass(events))
}

/**
 * A team member with the species it first showed (`shownSpeciesOf`), which the game's party table
 * holds. The log's forme changes, also those for good, are events or dropped lines.
 */
function memberOf(pokemon: Pokemon): TeamMember {
  const { name, level, shiny } = pokemon
  return { species: shownSpeciesOf(pokemon), name, ...genderOf(pokemon), level, shiny }
}

/**
 * Turns a battle log into its battle script, with the player `near` on the near side. Throws a
 * ScriptError the script cannot follow.
 */
export function buildBattleScript(log: string, near: Player = 'p1'): BattleScript {
  const hits = new HitFolder()
  const build: Build = {
    battle: seenBy(newBattle(), near),
    events: [],
    dropped: [],
    hits,
    players: {},
    wishers: { near: [], far: [] },
    started: false,
  }
  for (const line of readLines(log)) {
    readLine(build, line)
  }
  const { battle, events, dropped, preview, sheets, doubles } = build
  events.push(...hits.flush())
  return {
    gen: battle.gen.num,
    format: battle.tier,
    ...(doubles === undefined ? {} : { doubles }),
    teams: bySide(battle, (side) => side.team.map(memberOf)),
    ...(preview === undefined ? {} : { preview }),
    ...(sheets === undefined ? {} : { sheets }),
    events,
    dropped,
  }
}
