// Helpers for the live specs of the Gen 5 backend (#177): a battle of @pkmn/sim, Showdown's
// simulator, inside the process, with Team Preview, up to the first request for a move. No server
// and no connection; the messages reach each player as Showdown's server sends them.
import type { Protocol } from '@pkmn/protocol'
import { Battle, extractChannelMessages } from '@pkmn/sim'
import type { ID, PokemonSet } from '@pkmn/sim'

import { NO_BATTLE, receive } from '../../live/battle.ts'
import type { LiveBattle } from '../../live/battle.ts'
import { buildBattleScript } from '../../script/build.ts'
import type { BattleScript } from '../../script/events.ts'
import type { Player } from '../../script/types.ts'

/** Gen 5 with Team Preview and no clause, so that a spec picks any team. */
const FORMAT = 'gen5customgame'

/** A battle as the near player sees it once the first request for a move is open. */
export interface StartedBattle {
  readonly live: LiveBattle
  readonly request: Protocol.MoveRequest
  readonly script: BattleScript
}

/** A level 100 set with no item, full IVs and no EVs unless `rest` says otherwise. */
export function setOf(species: string, moves: readonly string[], rest: Partial<PokemonSet> = {}) {
  const none = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
  const ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }
  const set = { name: species, species, ability: '', item: '', nature: 'Hardy', gender: '' }
  return { ...set, moves: [...moves], evs: none, ivs, level: 100, ...rest }
}

/** How a spec's battle starts: whose view, and each player's lead by its place in the team. */
interface Start {
  readonly near?: Player
  readonly leads?: Readonly<Record<Player, number>>
}

/** The battle of `teams` after Team Preview, as `near` sees it; each player leads with its first
 * member unless `leads` says otherwise. */
export function startedBattle(
  teams: Readonly<Record<Player, PokemonSet[]>>,
  { near = 'p1', leads = { p1: 1, p2: 1 } }: Start = {},
): StartedBattle {
  let live = NO_BATTLE
  let rqid = 0
  const send = (type: string, data: string | string[]) => {
    const text = [data].flat().join('\n')
    if (type === 'update') {
      const channel = near === 'p1' ? 1 : 2
      live = receive(live, extractChannelMessages(text, [channel])[channel].join('\n'))
    }
    if (type === 'sideupdate' && text.startsWith(near)) {
      const line = text
        .slice(`${near}\n`.length)
        .replace(/^(\|request\|\{.*)\}$/, (_, start: string) => {
          rqid += 1
          return `${start},"rqid":${String(rqid)}}`
        })
      live = receive(live, line)
    }
  }
  const battle = new Battle({ formatid: FORMAT as ID, seed: '1,2,3,4', send })
  for (const player of ['p1', 'p2'] as const)
    battle.setPlayer(player, { name: player, team: teams[player] })
  battle.sendUpdates()
  battle.choose('p1', `team ${String(leads.p1)}`)
  battle.choose('p2', `team ${String(leads.p2)}`)
  battle.sendUpdates()
  const { request } = live
  if (request?.requestType !== 'move') throw new Error('the battle asks for no move')
  return { live, request, script: buildBattleScript(live.log, near) }
}
