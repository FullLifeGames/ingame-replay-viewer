// Stand-in requests for the specs of live play in Emerald (#192, D19): what Showdown's request to
// the near player holds at a cut of a test replay's log, made from the log alone. The replay's
// player 1 is the near side. A move request stands at each `|turn|`, a request for a switch where
// the next part starts with the near side's switch, and a wait otherwise. A member's moves are those
// the log shows it use up to the end of the next part, as Showdown's request names every move;
// Tera is offered on the turn the next part shows the active mon Terastallize.
import { Protocol } from '@pkmn/protocol'

import { followOrder } from '../live/party'
import type { BattleScript } from '../script/events'
import type { TeamMember } from '../script/types'

/** Every Pokémon has this many HP in the stand-in's request, so the real scale differs from the
 * log's 100. */
const STAND_IN_HP = 300

const toId = (name: string): string => name.toLowerCase().replaceAll(/[^a-z0-9]/g, '')

/** The moves the near mon `name` shows in `script`'s log, in the order they first show. */
function movesOf(log: string, name: string): string[] {
  const used = log
    .split('\n')
    .filter((line) => line.startsWith(`|move|p1a: ${name}|`))
    .map((line) => line.split('|')[3] ?? '')
  return [...new Set(used)].slice(0, 4)
}

const detailsOf = ({ species, level, gender, shiny }: TeamMember): string =>
  [species, level === 100 ? '' : `L${String(level)}`, gender ?? '', shiny ? 'shiny' : '']
    .filter((part) => part !== '')
    .join(', ')

function memberOf(log: string, member: TeamMember, active: boolean) {
  const moves = movesOf(log, member.name)
  return {
    ident: `p1: ${member.name}`,
    details: detailsOf(member),
    condition: `${String(STAND_IN_HP)}/${String(STAND_IN_HP)}`,
    active,
    stats: { atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
    moves: (moves.length === 0 ? ['Splash'] : moves).map(toId),
    baseAbility: 'noability',
    item: '',
    pokeball: 'pokeball',
  }
}

/** The type the near mon `name` Terastallizes into in the part `next`, if it does. */
function teraOf(next: string | undefined, name: string): string | undefined {
  const line = next?.split('\n').find((text) => text.startsWith(`|-terastallize|p1a: ${name}|`))
  return line?.split('|')[3]
}

/** The team indexes in the request's order: the lead first, then the team's order, with each
 * send-in swapped to the front as Showdown does. */
function orderOf(script: BattleScript): number[] {
  const leads = script.events.flatMap((event) =>
    event.kind === 'switchIn' && event.who.side === 'near' ? [event.who.index] : [],
  )
  const [lead = 0] = leads
  const rest = script.teams.near.map((_, index) => index).filter((index) => index !== lead)
  return followOrder([lead, ...rest], script.events, 'near')
}

/** The kind of request at the cut: `next` is the part after it, if any. */
function kindOf(log: string, next: string | undefined): 'move' | 'switch' | 'wait' {
  const lines = log.split('\n').filter((line) => line !== '' && line !== '|')
  if (lines.at(-1)?.startsWith('|turn|') === true) return 'move'
  const first = next?.split('\n').find((line) => /^\|(switch|move|cant|drag)\|p1a/.test(line))
  return first?.startsWith('|switch|p1a') === true ? 'switch' : 'wait'
}

/**
 * The request at the cut that ends `log`, as the battle script of the cut `script` knows its team.
 * `next` is the text of the part that follows, which shows what the near side does next.
 */
export function standInRequest(
  script: BattleScript,
  log: string,
  next: string | undefined,
): Protocol.Request {
  const kind = kindOf(log, next)
  if (kind === 'wait') return { requestType: 'wait', rqid: 1 } as unknown as Protocol.Request
  const order = orderOf(script)
  const seen = `${log}\n${next ?? ''}`
  const pokemon = order.map((index, row) => {
    const member = script.teams.near[index]
    if (member === undefined) throw new Error(`no near team member ${String(index)}`)
    return memberOf(seen, member, row === 0)
  })
  const side = { name: 'Near', id: 'p1', pokemon }
  const shown = (pokemon[0]?.moves ?? []).map((id) => ({
    move: id,
    id,
    pp: 16,
    maxpp: 16,
    target: 'normal',
  }))
  const active = script.teams.near[order[0] ?? 0]
  const tera = active === undefined ? undefined : teraOf(next, active.name)
  const body =
    kind === 'move'
      ? { active: [{ moves: shown, ...(tera === undefined ? {} : { canTerastallize: tera }) }] }
      : { forceSwitch: [true], noCancel: true }
  return Protocol.parseRequest(JSON.stringify({ ...body, side, rqid: 1 }) as Protocol.RequestJSON)
}
