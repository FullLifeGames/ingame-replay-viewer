// A whole double of @pkmn/sim, Showdown's simulator, followed as the Gen 5 page follows it (#199),
// for the specs: the player picks in Black 2's menus, each choice passes the relay's own check and
// the simulator, and the page's party is compared with the simulator's after each update.
import type { Protocol } from '@pkmn/protocol'
import { PRNG } from '@pkmn/sim'
import type { Pokemon, PokemonSet } from '@pkmn/sim'

import { LiveGame } from '../../gen5/backend/live-testing'
import type { ReplayNumbers } from '../../gen5/backend/replay'
import { drawnPick, gamePicks } from '../../gen5/live-double-testing'
import { forcedPlaces, foreignMove, liveAnswer, moveNum } from '../../gen5/live-round'
import { nameOfNumber } from '../../gen5/backend/names'
import { commandFor, NO_RELAY, RELAY_VERSION } from '../../live/relay'
import type { Player } from '../../script/types'
import { FollowedMenu, simulated } from './live-copies-testing'
import { LiveFollow } from './live-follow'

const ROOM = 'battle-gen5doublescustomgame-1'
const FORMAT = 'gen5doublescustomgame'
/** How often a foe draws again where the simulator refuses its choice. */
const TRIES = 30

/** The scenes of a double that a request and its answer show. */
function requestScenes(request: Protocol.Request, choice: string): string[] {
  const forced = forcedPlaces(request)
  const party = request.side?.pokemon ?? []
  const bench = party.filter(({ active, fainted }) => !active && !fainted)
  const places = request.requestType === 'move' ? [...request.active.entries()] : []
  const foreign = places.map(([at]) => request.requestType === 'move' && foreignMove(request, at))
  const seen: [string, boolean][] = [
    ['two faints', forced.length === 2 && bench.length > 1],
    ['one reserve for two places', forced.length === 2 && bench.length === 1],
    ['mid turn', forced.some((place) => party[place]?.fainted === false)],
    ['a target on the own side', /move \d -/.test(choice)],
    ['a fainted one beside', places.some(([place]) => party[place]?.fainted === true)],
    ['a move the Pokémon does not know', foreign.includes(true)],
    ['locked', places.some(([at, active]) => active?.moves.length === 1 && !foreign[at])],
    ['trapped', places.some(([, active]) => active?.trapped === true)],
    ['two switches', /switch \d, switch \d/.test(choice) && places.length > 0],
  ]
  return seen.flatMap(([scene, is]) => (is ? [scene] : []))
}

/** The scenes of a double that its log shows, each by a mark in a line. */
const LOG_SCENES: readonly (readonly [string, RegExp])[] = [
  ['spread move', /\|\[spread\]/],
  ['Eject Button', /Eject Button/],
  ['Red Card', /Red Card/],
  ['U-turn', /\|(?:U-turn|Volt Switch)\|/],
  ['disguise', /\|-end\|[^|]*\|Illusion/],
  ['Ally Switch', /\|swap\|/],
]

/** Both teams of a battle, drawn by its seed, and whose view the page has. */
export interface FollowedTeams {
  readonly near: Player
  readonly teams: (prng: PRNG) => { near: PokemonSet[]; far: PokemonSet[] }
}

export class FollowedDouble {
  readonly game: LiveGame
  readonly follow = new LiveFollow()
  readonly scenes = new Set<string>()
  private readonly menu: FollowedMenu
  private readonly near: Player
  private readonly prng: PRNG
  private readonly party: readonly Pokemon[]
  private readonly numbers: ReplayNumbers
  private fed = 0
  private press = 0

  constructor(n: number, { near, teams }: FollowedTeams, numbers: ReplayNumbers) {
    this.numbers = numbers
    this.menu = new FollowedMenu(this.follow, numbers)
    this.near = near
    this.prng = new PRNG(`${String(n)},1,1,1` as `${number},1,1,1`)
    const drawn = teams(this.prng)
    const sides = near === 'p1' ? [drawn.near, drawn.far] : [drawn.far, drawn.near]
    const [p1 = [], p2 = []] = sides
    this.game = new LiveGame({ p1, p2 }, FORMAT, `${String(n)},2,3,4` as `${number},2,3,4`)
    for (const player of ['p1', 'p2'] as const) this.game.battle.choose(player, 'default')
    this.game.battle.sendUpdates()
    this.party = this.pokemon()
  }

  /** The player's party in the simulator, in its order now. */
  private pokemon(): Pokemon[] {
    return [...this.game.battle.sides[this.near === 'p1' ? 0 : 1].pokemon]
  }

  /** Hands the page the messages that came since, one at a time. */
  private feed() {
    const messages = this.game.messages[this.near]
    for (; this.fed < messages.length; this.fed += 1) {
      this.follow.receive(ROOM, messages[this.fed] ?? '')
      this.follow.follow(this.numbers)
    }
  }

  /** Throws unless the page's party holds the simulator's order. */
  private check() {
    const order = this.pokemon().map((pokemon) => this.party.indexOf(pokemon))
    const { slots } = this.follow.near()
    if (order.join() === slots.join()) return
    throw new Error(`the simulator's party stands ${order.join()}, the page's ${slots.join()}`)
  }

  /** Throws unless Black 2's menu shows the moves that the simulator holds for each Pokémon in
   * place, and their PP where the request lists them. */
  private checkMenu(request: Protocol.Request) {
    if (request.requestType !== 'move') return
    const model = this.menu.open()
    request.active.forEach((shown, place) => {
      if (shown === null || request.side.pokemon[place]?.fainted) return
      const hasPp = shown.moves.some((move) => 'maxpp' in move)
      const said = (moves: ReturnType<typeof simulated>) =>
        moves
          .map(
            ({ move, pp }) =>
              `${nameOfNumber('move', move) ?? '?'}${hasPp ? ` ${String(pp)}` : ''}`,
          )
          .join(', ')
      const [game, showdown] = [model.menuAt(place), simulated(this.game, this.near, place)].map(
        said,
      )
      if (game !== showdown) {
        throw new Error(
          `Black 2's menu shows ${String(game)}; the simulator holds ${String(showdown)}`,
        )
      }
      if (this.menu.copies.length > 0) this.scenes.add('copied moves')
      this.checkLock(shown.moves, model.barsAt(place))
    })
  }

  /** Throws where Black 2's menu bars a move by the Choice lock that the request offers. */
  private checkLock(
    listed: readonly { id: string; disabled?: string | boolean }[],
    bars: ReadonlyMap<number, string | undefined>,
  ) {
    for (const { id, disabled } of listed) {
      if (bars.get(moveNum(id) ?? NaN) !== 'Choice') continue
      if (!disabled) throw new Error(`the lock bars ${id}, which Showdown offers`)
      this.scenes.add('choice lock')
    }
  }

  /** The player's choice, from the game's menu through the relay to the simulator. */
  private pick(request: Protocol.Request) {
    const { picks, choice } = drawnPick(request, this.prng)
    const side = this.follow.side(this.numbers)
    const answer = liveAnswer(request, gamePicks(request, picks, side.setup), side)
    const given = 'choice' in answer ? answer.choice : answer.reason
    const asked = `${choice}|${String(request.rqid)}`
    this.press += 1
    const open = { room: ROOM, mine: true, requestId: request.rqid, press: this.press - 1 }
    const value = { version: RELAY_VERSION, room: ROOM, press: this.press, choice: given }
    const { command, sent } = commandFor({ ...NO_RELAY, ...open }, value)
    if (command?.text !== `/choose ${asked}`) {
      throw new Error(`${asked} came out as ${given}, ${sent.refused ?? 'sent'} by the relay`)
    }
    for (const scene of requestScenes(request, choice)) this.scenes.add(scene)
    return choice
  }

  private playNear(): void {
    const { request } = this.game.live[this.near]
    if (request === undefined || request.requestType === 'wait') return
    this.checkMenu(request)
    if (this.game.battle.choose(this.near, this.pick(request))) return
    // A Pokémon that only may be trapped: the new request says that it is.
    const { error } = this.game.live[this.near]
    if (error?.startsWith('[Unavailable choice]') !== true) {
      throw new Error(`the simulator refuses the player's choice: ${String(error)}`)
    }
    this.scenes.add('refused as trapped')
    this.feed()
    this.playNear()
  }

  private playFar(player: Player): void {
    for (let tries = 0; tries < TRIES; tries += 1) {
      const { request } = this.game.live[player]
      if (request === undefined || request.requestType === 'wait') return
      if (this.game.battle.choose(player, drawnPick(request, this.prng).choice)) return
    }
    throw new Error("the simulator takes none of the foe's choices")
  }

  /** Plays the battle to its end and throws by name where the page and the simulator part. */
  play(): this {
    this.feed()
    while (!this.game.battle.ended) {
      this.check()
      this.playNear()
      this.playFar(this.near === 'p1' ? 'p2' : 'p1')
      this.game.battle.sendUpdates()
      this.feed()
    }
    this.check()
    for (const [scene, mark] of LOG_SCENES) {
      if (mark.test(this.game.live[this.near].log)) this.scenes.add(scene)
    }
    return this
  }
}
