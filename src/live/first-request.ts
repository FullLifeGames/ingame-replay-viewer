// The battle as it stood at the player's first request for a move, from the battle of a later turn
// (#260). A Showdown tab that reloaded in the middle of a battle gets the whole log again and the
// request of now alone, and a game that starts there needs the first one: the party's order and its
// items, HP and moves at the start. The page may have kept that request
// (../web/live/first-kept.ts). Without it the log gives it back: the send-ins and swaps after turn 1
// undone from the last to the first (first-walk.ts), the items by the lines that touched them
// (first-items.ts, silent-items.ts), and the most HP by the first send-in. Where that is not sure it throws
// `FirstUnknownError`, and never guesses. What it cannot know: Hidden Power has no power.
// Game-neutral.
import { Dex, type GenerationNum } from '@pkmn/dex'
import { Protocol } from '@pkmn/protocol'

import type { Player } from '../script/types.ts'
import type { LiveBattle } from './battle.ts'
import { firstItems } from './first-items.ts'
import { noSilentItems } from './silent-items.ts'
import { FirstUnknownError } from './first-unknown.ts'
import { ownCopy, transformsOnly } from './own-copy.ts'
import { type Stood, TURN_ONE, type Walk, walkOf, whoAt } from './first-walk.ts'
import { lateTruth, mostOf, truthOf } from './truth.ts'

type RequestMon = Protocol.Request.Pokemon
type ActiveMoves = Protocol.Request.ActivePokemon['moves']

/** Whether the battle went on past its first request for a move. While that one is open, the
 * page can start from it. */
export function isLate({ log, request }: LiveBattle): boolean {
  if (!`\n${log}`.includes(`\n${TURN_ONE}\n`)) return false
  if (`\n${log}`.includes('\n|turn|2\n')) return true
  return request !== undefined && request.requestType !== 'move'
}

/** The log up to the first request for a move. */
export const headOf = (log: string): string => {
  const line = `${TURN_ONE}\n`
  return log.slice(0, log.indexOf(line) + line.length)
}

const genOf = (log: string): GenerationNum =>
  Number(/^\|gen\|(\d)/m.exec(log)?.[1] ?? 9) as GenerationNum

/** How many Pokémon a side has in place. */
const FRONTS: ReadonlyMap<string | undefined, number> = new Map([
  ['doubles', 2],
  ['triples', 3],
])
const frontsOf = (log: string): number => FRONTS.get(/^\|gametype\|(\w+)$/m.exec(log)?.[1]) ?? 1

/** The moves of a member in place as the first request lists them: whole PP, none disabled. */
function activeMoves({ moves, speciesForme }: RequestMon, dex: typeof Dex): ActiveMoves {
  const isGhost = dex.species.get(speciesForme).types.includes('Ghost')
  return moves.map((id) => {
    const found = dex.moves.get(id)
    const move = found.exists ? found : dex.moves.get(id.replace(/\d+$/, ''))
    const pp = move.noPPBoosts === true ? move.pp : (move.pp * 8) / 5
    const target = move.id === 'curse' && !isGhost ? 'self' : move.target
    return { name: move.name, id, pp, maxpp: pp, target, disabled: false }
  })
}

/** The lines after which a Pokémon has its own moves again. */
const LEAVES: ReadonlySet<string> = new Set(['switch', 'drag', 'faint'])

/** The species of each member that the lines of `stood` gave another forme for good, and of each
 * one that stands in another until it leaves. */
function formes(stood: readonly Stood[], player: Player) {
  const lasting = new Map<number, string>()
  const standing = new Map<number, string>()
  for (const line of stood) {
    const [, kind, ident, details = ''] = line.fields
    const who = whoAt(line, ident, player)
    if (who === undefined) continue
    if (kind === 'switch' || kind === 'drag') standing.delete(who)
    if (kind === '-formechange') standing.set(who, details)
    if (kind === 'detailschange') lasting.set(who, details)
  }
  return { lasting, standing }
}

/** Whether a line gives its Pokémon `mon` moves of another until it leaves, which leave its own
 * open: not so for a transform of one that holds Transform alone (own-copy.ts). */
const copiesIn = ([, kind, , what]: readonly string[], mon: RequestMon | undefined): boolean => {
  if (kind === '-transform') return !transformsOnly(mon?.speciesForme ?? '')
  return kind === '-start' && what === 'Mimic'
}

/** Throws where the request of now or the first one lists moves that a member copied: by Sketch for
 * good, by Mimic and Transform until it leaves. */
function noCopies({ head, after, stands }: Walk, player: Player, party: readonly RequestMon[]) {
  const copied = new Set<number>()
  const give = (who: number) => {
    throw new FirstUnknownError('copied', party[who]?.speciesForme ?? '')
  }
  const read = (line: Stood, isHead: boolean) => {
    const [, kind = '', ident, what] = line.fields
    const who = whoAt(line, ident, player)
    if (who === undefined) return
    if (LEAVES.has(kind)) copied.delete(who)
    if (kind === '-activate' && what === 'move: Sketch') give(who)
    if (!copiesIn(line.fields, party[who])) return
    if (isHead) give(who)
    copied.add(who)
  }
  for (const line of head) read(line, true)
  for (const line of after) read(line, false)
  for (const who of stands) if (who !== undefined && copied.has(who)) give(who)
}

const speciesOf = (details: string): string => details.split(',', 1)[0] ?? ''

/** The details of each member at the first request. Throws on one whose stats in the request of now
 * are another forme's. */
function firstDetails(walk: Walk, player: Player, party: readonly RequestMon[], dex: typeof Dex) {
  const before = formes(walk.head, player).lasting
  const { lasting, standing } = formes(walk.after, player)
  const statsOf = (details: string) => {
    const { baseStats } = dex.species.get(speciesOf(details))
    return JSON.stringify({ ...baseStats, hp: 0 })
  }
  return party.map((mon, who) => {
    const first = before.get(who) ?? walk.entries.get(who)?.[3] ?? mon.details
    const now = standing.get(who) ?? lasting.get(who)
    if (now !== undefined && statsOf(now) !== statsOf(first)) {
      throw new FirstUnknownError('forme', speciesOf(first))
    }
    return first as Protocol.PokemonDetails
  })
}

/** The party of now as the first request listed it, in the order of now. */
function firstParty(walk: Walk, player: Player, party: readonly RequestMon[], dex: typeof Dex) {
  const touched = firstItems(walk, player, party)
  const items = party.map(({ item }, who) => touched.get(who) ?? item)
  noSilentItems({ walk, player, party, dex }, items)
  const details = firstDetails(walk, player, party, dex)
  return party.map((mon, who): RequestMon => {
    const most = Number(mostOf(walk.entries.get(who)?.[4]?.split(' ', 1)[0] ?? '') ?? mon.maxhp)
    const condition = `${String(most)}/${String(most)}` as Protocol.PokemonHPStatus
    const first = {
      ...mon,
      ...Protocol.parseDetails(mon.name, mon.ident, details[who]),
      ...Protocol.parseHealth(condition),
      condition,
      item: items[who] as RequestMon['item'],
      ...('terastallized' in mon && { terastallized: '' as RequestMon['terastallized'] }),
      ...('reviving' in mon && { reviving: false }),
      ...('commanding' in mon && { commanding: false }),
    }
    delete first.status
    delete first.fainted
    return first as RequestMon
  })
}

/** Throws where the log and the request of now do not lead from `first` to the send-ins of
 * `walk`. */
function checked(first: LiveBattle, now: LiveBattle, { order, sendIns }: Walk): LiveBattle {
  const truth = lateTruth(truthOf(first), now)
  const theirs = truth?.sendIns.map((who) => order[who])
  if (JSON.stringify(theirs) === JSON.stringify(sendIns)) return first
  const poser = truth?.members.find(({ poses }) => poses)
  if (poser !== undefined) throw new FirstUnknownError('disguise', poser.mon.speciesForme)
  throw new FirstUnknownError('party', 'the party')
}

/** The battle at its first request for a move, from `now` alone. */
function rebuilt(now: LiveBattle): LiveBattle {
  const { log, player, request } = now
  const side = request?.side
  if (player === undefined || side === undefined)
    throw new Error('the battle asks the player for nothing')
  const dex = Dex.forGen(genOf(log))
  const walk = walkOf(log, player, side.pokemon)
  noCopies(walk, player, side.pokemon)
  const own = side.pokemon.map((mon) => ownCopy(mon, log))
  const party = firstParty(walk, player, own, dex)
  const fronts = frontsOf(log)
  const pokemon = walk.order.flatMap((who, at) => {
    const mon = party[who]
    return mon === undefined ? [] : [{ ...mon, active: at < fronts }]
  })
  const active = pokemon.slice(0, fronts).map((mon) => ({ moves: activeMoves(mon, dex) }))
  const first = { requestType: 'move', active, side: { ...side, pokemon }, rqid: request?.rqid }
  return checked(
    { log: headOf(log), dropped: [], player, request: first as Protocol.MoveRequest },
    now,
    walk,
  )
}

/** Whether `kept` is a first request of the same team as `now`'s. */
function isTeamOf(kept: Protocol.Request | undefined, { request }: LiveBattle): boolean {
  const names = (side: Protocol.Request.SideInfo | undefined) =>
    side?.pokemon
      .map(({ ident }) => ident)
      .sort()
      .join('\n')
  return kept?.requestType === 'move' && names(kept.side) === names(request?.side)
}

/** The battle at its first request for a move, from the battle of a later turn: by the request that
 * the page `kept` of the same team, else rebuilt from the log. Throws `FirstUnknownError` where the
 * log does not say it for sure. */
export function firstBattle(now: LiveBattle, kept?: Protocol.Request): LiveBattle {
  if (!isTeamOf(kept, now)) return rebuilt(now)
  return { log: headOf(now.log), dropped: [], player: now.player, request: kept }
}
