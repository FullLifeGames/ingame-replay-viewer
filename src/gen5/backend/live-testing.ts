// Helpers for the live specs of the Gen 5 backend (#177): a battle of @pkmn/sim, Showdown's
// simulator, inside the process, with Team Preview, up to the first request for a move. No server
// and no connection; the messages reach each player as Showdown's server sends them. A battle plays
// on by seeded picks among the answers the request allows.
import type { Protocol } from '@pkmn/protocol'
import { Battle, extractChannelMessages } from '@pkmn/sim'
import type { ID, PokemonSet, PRNG } from '@pkmn/sim'

import { answerTo, type PlayerPick } from '../../live/answer.ts'
import { NO_BATTLE, receive } from '../../live/battle.ts'
import type { LiveBattle } from '../../live/battle.ts'
import { buildBattleScript } from '../../script/build.ts'
import type { BattleScript } from '../../script/events.ts'
import type { HpFraction, Player, Side } from '../../script/types.ts'
import { buildLiveReplay, liveStart } from './live-replay.ts'
import type { ReplayNumbers } from './replay.ts'
import { clientOf, monIdOf } from './slots.ts'

/** Gen 5 with Team Preview and no clause, so that a spec picks any team. */
const FORMAT = 'gen5customgame'

const PLAYERS: readonly Player[] = ['p1', 'p2']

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

/** How a spec's battle starts: whose view, each player's lead by its place in the team, and the
 * format. */
interface Start {
  readonly near?: Player
  readonly leads?: Readonly<Record<Player, number>>
  readonly format?: string
}

/** A battle of @pkmn/sim with what each player's connection receives, kept after each message. */
export class LiveGame {
  readonly battle: Battle
  readonly live: Record<Player, LiveBattle> = { p1: NO_BATTLE, p2: NO_BATTLE }
  /** Each player's battle after each message, oldest first. */
  readonly seen: Record<Player, LiveBattle[]> = { p1: [], p2: [] }
  /** Each message as the player's connection received it, oldest first. */
  readonly messages: Record<Player, string[]> = { p1: [], p2: [] }
  private requests = 0

  constructor(
    teams: Readonly<Record<Player, PokemonSet[]>>,
    format: string = FORMAT,
    seed: `${number},${number},${number},${number}` = '1,2,3,4',
  ) {
    const send = (type: string, data: string | string[]) => {
      this.send(type, [data].flat().join('\n'))
    }
    this.battle = new Battle({ formatid: format as ID, seed, send })
    // The simulator writes into the sets it gets, so it gets copies.
    for (const player of PLAYERS)
      this.battle.setPlayer(player, { name: player, team: structuredClone(teams[player]) })
    this.battle.sendUpdates()
  }

  /** Hands `text` to `player`'s connection as one message. */
  receive(player: Player, text: string) {
    this.messages[player].push(text)
    this.live[player] = receive(this.live[player], text)
    this.seen[player].push(this.live[player])
  }

  /** Adds `player`'s own `|player|` line to its log once more, as the log the relay passes holds
   * it after the player joins the room again (#178, R40). `receive` keeps such a line out of the
   * log, so it goes in here directly. */
  echoPlayer(player: Player) {
    const { log } = this.live[player]
    const own = log.split('\n').find((line) => line.startsWith(`|player|${player}|`))
    if (own === undefined) throw new Error(`the log of ${player} names no player ${player}`)
    this.live[player] = { ...this.live[player], log: `${log}${own}\n` }
    this.seen[player].push(this.live[player])
  }

  /** Passes a message on as Showdown's server does, which numbers the requests. */
  private send(type: string, text: string) {
    if (type === 'update') {
      const messages = extractChannelMessages(text, [1, 2])
      this.receive('p1', messages[1].join('\n'))
      this.receive('p2', messages[2].join('\n'))
    }
    if (type === 'sideupdate') {
      const player = text.startsWith('p1') ? 'p1' : 'p2'
      const line = text
        .slice('p1\n'.length)
        .replace(/^(\|request\|\{.*)\}$/, (_, start: string) => {
          this.requests += 1
          return `${start},"rqid":${String(this.requests)}}`
        })
      this.receive(player, line)
    }
  }
}

/** Every pick a player can make in a single: the four moves and the six party slots. */
const PICKS: readonly PlayerPick[] = [0, 1, 2, 3, 4, 5].flatMap((slot): PlayerPick[] =>
  slot < 4
    ? [
        { kind: 'move', slot },
        { kind: 'switch', slot },
      ]
    : [{ kind: 'switch', slot }],
)

/** Answers `player`'s open request with a pick of `prng`, most often a move. A choice the
 * simulator refuses, a switch of a Pokémon that is trapped, leaves a new request that says so. */
function decide(game: LiveGame, player: Player, prng: PRNG, tries = 3) {
  const { request } = game.live[player]
  if (request === undefined || request.requestType === 'wait' || tries === 0) return
  const choices = PICKS.flatMap((pick) => {
    const answer = answerTo(request, pick)
    return 'choice' in answer ? [answer.choice.split('|')[0] ?? ''] : []
  })
  const moves = choices.filter((choice) => choice.startsWith('move'))
  const pool = moves.length > 0 && prng.randomChance(4, 5) ? moves : choices
  if (pool.length === 0 || game.battle.choose(player, prng.sample(pool))) return
  decide(game, player, prng, tries - 1)
}

/** One round of a battle: each player's pick, then the server's messages. */
export function playRound(game: LiveGame, prng: PRNG) {
  for (const player of PLAYERS) decide(game, player, prng)
  game.battle.sendUpdates()
}

/** The battle of `teams` after Team Preview, as `near` sees it; each player leads with its first
 * member unless `leads` says otherwise. */
export function startedBattle(
  teams: Readonly<Record<Player, PokemonSet[]>>,
  { near = 'p1', leads = { p1: 1, p2: 1 }, format = FORMAT }: Start = {},
): StartedBattle & { readonly game: LiveGame } {
  const game = new LiveGame(teams, format)
  if (game.live[near].request?.requestType === 'team') {
    for (const player of PLAYERS) game.battle.choose(player, `team ${String(leads[player])}`)
    game.battle.sendUpdates()
  }
  const { live } = game
  const { request } = live[near]
  if (request?.requestType !== 'move') throw new Error('the battle asks for no move')
  return { live: live[near], request, script: buildBattleScript(live[near].log, near), game }
}

/** The first round of LIVE_TEAMS built live on `numbers`, as the first player sees it: its
 * Starmie takes the foe's Pursuit, and the foe's Tyranitar takes Hidden Power Fire. `drop` gives
 * the HP drop that the block of the first damage on `side` sends to its lead, and the drop the log
 * shows on `scale`. */
export function firstRound(numbers: ReplayNumbers) {
  const { game, script: first, request } = startedBattle(LIVE_TEAMS)
  const start = liveStart(first, request, numbers, 'battle-gen5customgame-1')
  game.battle.choose('p1', 'move 3')
  game.battle.choose('p2', 'move 1')
  game.battle.sendUpdates()
  const script = buildBattleScript(game.live.p1.log, 'p1')
  const replay = buildLiveReplay(script, numbers, start)
  const drop = (side: Side, scale: (hp: HpFraction) => number) => {
    const hit = script.events.find((event) => event.kind === 'damage' && event.who.side === side)
    if (hit?.kind !== 'damage') throw new Error(`no damage on the ${side} side`)
    const lead = monIdOf(numbers.battle.monIds, clientOf(numbers.battle.single, side), 0)
    const block = replay.blocks.find(({ lines }) => lines.includes(hit.line))
    const sent = block?.commands.find(
      ({ command, args }) => command === 'SC_OP_SUBTRACT_HP' && args[0] === lead,
    )
    const full = { hp: hit.hp.max, max: hit.hp.max }
    return { sent: sent?.args[1], due: scale(full) - scale(hit.hp) }
  }
  return { game, start, replay, drop }
}

const FULL = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }
const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }

/** Two teams of Gen 5 OU sets at level 100, of the moves the Gen 5 OU test replays play, with a
 * Hidden Power spread, a Substitute and weather. Their order is the players' team order. */
export const LIVE_TEAMS: Readonly<Record<Player, PokemonSet[]>> = {
  p1: [
    setOf('Starmie', ['Hydro Pump', 'Rapid Spin', 'Hidden Power Fire', 'Toxic'], {
      name: 'Star',
      item: 'Leftovers',
      ability: 'Natural Cure',
      nature: 'Timid',
      ivs: { ...FULL, atk: 30, spa: 30, spe: 30 },
      evs: { ...NONE, hp: 4, spa: 252, spe: 252 },
    }),
    setOf('Ferrothorn', ['Gyro Ball', 'Power Whip', 'Stealth Rock', 'Protect'], {
      item: 'Leftovers',
      ability: 'Iron Barbs',
      nature: 'Impish',
      evs: { ...NONE, hp: 252, def: 88, spd: 168 },
    }),
    setOf('Scizor', ['U-turn', 'Bullet Punch', 'Swords Dance', 'Superpower'], {
      item: 'Leftovers',
      ability: 'Technician',
      nature: 'Adamant',
      evs: { ...NONE, hp: 248, atk: 252, spd: 8 },
    }),
    setOf('Conkeldurr', ['Drain Punch', 'Mach Punch', 'Payback', 'Knock Off'], {
      item: 'Leftovers',
      ability: 'Guts',
      nature: 'Adamant',
      evs: { ...NONE, hp: 252, atk: 252, spd: 4 },
    }),
    setOf('Blissey', ['Toxic', 'Protect', 'Fire Blast', 'Will-O-Wisp'], {
      item: 'Leftovers',
      ability: 'Natural Cure',
      nature: 'Bold',
      evs: { ...NONE, hp: 4, def: 252, spd: 252 },
    }),
    setOf('Keldeo', ['Secret Sword', 'Hydro Pump', 'Substitute', 'Focus Blast'], {
      item: 'Leftovers',
      ability: 'Justified',
      nature: 'Timid',
      evs: { ...NONE, hp: 4, spa: 252, spe: 252 },
    }),
  ],
  p2: [
    setOf('Tyranitar', ['Pursuit', 'Stealth Rock', 'Earthquake', 'Fire Punch'], {
      item: 'Leftovers',
      ability: 'Sand Stream',
      nature: 'Calm',
      evs: { ...NONE, hp: 252, atk: 4, spd: 252 },
    }),
    setOf('Jirachi', ['Iron Head', 'U-turn', 'Fire Punch', 'Ice Punch'], {
      item: 'Leftovers',
      ability: 'Serene Grace',
      nature: 'Jolly',
      evs: { ...NONE, hp: 252, atk: 4, spe: 252 },
    }),
    setOf('Landorus-Therian', ['Earthquake', 'U-turn', 'Stealth Rock', 'Superpower'], {
      item: 'Leftovers',
      ability: 'Intimidate',
      nature: 'Impish',
      evs: { ...NONE, hp: 252, def: 216, spe: 40 },
    }),
    setOf('Breloom', ['Seed Bomb', 'Focus Punch', 'Substitute', 'Stun Spore'], {
      item: 'Leftovers',
      ability: 'Technician',
      nature: 'Adamant',
      evs: { ...NONE, hp: 4, atk: 252, spe: 252 },
    }),
    setOf('Terrakion', ['Close Combat', 'Iron Head', 'Swords Dance', 'Quick Attack'], {
      item: 'Leftovers',
      ability: 'Justified',
      nature: 'Jolly',
      evs: { ...NONE, hp: 4, atk: 252, spe: 252 },
    }),
    setOf('Volcarona', ['Quiver Dance', 'Fire Blast', 'Giga Drain', 'Bug Buzz'], {
      item: 'Leftovers',
      ability: 'Flame Body',
      nature: 'Timid',
      evs: { ...NONE, hp: 4, spa: 252, spe: 252 },
    }),
  ],
}
