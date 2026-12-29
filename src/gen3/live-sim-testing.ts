// A Gen 9 battle of @pkmn/sim with Team Preview, for the specs of live play in Emerald (#192): the
// player's connection as `LiveBattle`, its raw messages for a stand-in of the Showdown tab (#193),
// and a way to answer each request. No server, no connection.
import { Battle, extractChannelMessages } from '@pkmn/sim'
import type { ID, PokemonSet } from '@pkmn/sim'

import { NO_BATTLE, receive } from '../live/battle'
import type { LiveBattle } from '../live/battle'
import type { Player } from '../script/types'

/** A member without an item, the Pokémon's own first ability, and the moves given. */
export function setOf(name: string, moves: readonly string[], level = 100): PokemonSet {
  const stats = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
  const ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }
  const set = { name, species: name, ability: 'No Ability', moves: [...moves], item: '' }
  return { ...set, nature: 'Hardy', gender: '', evs: stats, ivs, level }
}

/** The seed of the simulator's rolls, as Showdown writes it. */
type Seed = `${number},${number},${number},${number}`

/** A battle of `format` with the connections of both players. The same teams, choices and `seed`
 * give the same battle, so no scene of a spec hangs on a roll. */
export class Gen9Game {
  readonly live: Record<Player, LiveBattle> = { p1: NO_BATTLE, p2: NO_BATTLE }
  /** Each message as the player's connection received it, oldest first. */
  readonly messages: Record<Player, string[]> = { p1: [], p2: [] }
  private readonly battle: Battle
  private requests = 0

  constructor(
    teams: Readonly<Record<Player, PokemonSet[]>>,
    format = 'gen9customgame',
    seed: Seed = '1,2,3,4',
  ) {
    const send = (type: string, data: string | string[]) => {
      this.send(type, [data].flat().join('\n'))
    }
    this.battle = new Battle({ formatid: format as ID, seed, send })
    // The simulator writes into the sets it gets, so it gets copies.
    this.battle.setPlayer('p1', { name: 'Alice', team: structuredClone(teams.p1) })
    this.battle.setPlayer('p2', { name: 'Bob', team: structuredClone(teams.p2) })
    this.battle.sendUpdates()
  }

  private receive(player: Player, text: string) {
    this.messages[player].push(text)
    this.live[player] = receive(this.live[player], text)
  }

  /** The line of a player's own, a request with the ID Showdown's server gives it. */
  private numbered(line: string): string {
    if (!line.startsWith('|request|{')) return line
    this.requests += 1
    return line.replace(/\}$/, `,"rqid":${String(this.requests)}}`)
  }

  private send(type: string, text: string) {
    if (type === 'update') {
      const messages = extractChannelMessages(text, [1, 2])
      this.receive('p1', messages[1].join('\n'))
      this.receive('p2', messages[2].join('\n'))
    }
    if (type === 'sideupdate') {
      const player = text.startsWith('p1') ? 'p1' : 'p2'
      this.receive(player, this.numbered(text.slice('p1\n'.length)))
    }
  }

  /** The player who won, `tie`, or undefined while the battle runs. */
  get winner(): Player | 'tie' | undefined {
    const { ended, winner, sides } = this.battle
    if (!ended) return undefined
    return (sides.find(({ name }) => name === winner)?.id as Player | undefined) ?? 'tie'
  }

  /** What each of `player`'s Pokémon has spent of its moves' PP, by the simulator. */
  spentBy(player: Player) {
    const side = this.battle.sides.find(({ id }) => id === player)
    return (side?.pokemon ?? []).map(({ name, baseMoveSlots }) => ({
      name,
      moves: baseMoveSlots.map(({ id, pp, maxpp }) => ({ id, spent: maxpp - pp })),
    }))
  }

  /** Whom each Pokémon in place on `player`'s side shows as by Illusion, the left one first. */
  posesOf(player: Player): (string | undefined)[] {
    const side = this.battle.sides.find(({ id }) => id === player)
    return (side?.active ?? []).map((mon) => mon.illusion?.name)
  }

  /** Whether the simulator waits for `player`'s choice. */
  waitsFor(player: Player): boolean {
    const side = this.battle.sides.find(({ id }) => id === player)
    const asked = this.live[player].request
    return asked !== undefined && asked.requestType !== 'wait' && side?.isChoiceDone() === false
  }

  /** Hands one player's choice to the simulator, and says whether it took it. A refusal reaches
   * the player as a message. The turn plays once both have chosen. */
  offer(player: Player, choice: string): boolean {
    const taken = this.battle.choose(player, choice)
    // The start of the battle, after Team Preview, is written but not sent by the choice itself.
    this.battle.sendUpdates()
    return taken
  }

  /** The choices for the open requests, which the simulator must take. A player whose request
   * is a wait chooses nothing: a choice sent anyway stays for the turn after. */
  choose(p1: string, p2?: string): void {
    for (const [player, choice] of [
      ['p1', p1],
      ['p2', p2],
    ] as const) {
      if (choice === undefined) continue
      if (!this.offer(player, choice)) {
        throw new Error(`${player}'s choice "${choice}" refused: ${this.live[player].error ?? ''}`)
      }
    }
  }
}
