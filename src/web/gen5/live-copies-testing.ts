// A single or a double of @pkmn/sim followed as the Gen 5 page follows it, with Black 2's menu
// beside it (#241): the menu holds what the page's blocks, its PP commands and its writes of copied
// moves give it (menu-testing.ts). For the specs of the moves in the menu.
import type { PokemonSet } from '@pkmn/sim'

import type { MenuMove } from '../../gen5/backend/menu-slots-testing'
import { type Bar, MenuModel } from '../../gen5/backend/menu-testing'
import { LiveGame } from '../../gen5/backend/live-testing'
import { gen5Move } from '../../gen5/backend/names'
import type { ReplayNumbers } from '../../gen5/backend/replay'
import { type CopiedMoves, menuMoves } from '../../gen5/live-moves'
import { liveAnswer, moveNum } from '../../gen5/live-round'
import type { ServerCommand } from '../../gen5/server-cmd'
import type { Player } from '../../script/types'
import { LiveFollow } from './live-follow'

type Teams = Readonly<Record<'p1' | 'p2', PokemonSet[]>>

/** Black 2's menu for the player's Pokémon, held by the blocks a page takes and by what it writes
 * before a turn's menu. */
export class FollowedMenu {
  /** The copies of the last menu. */
  copies: readonly CopiedMoves[] = []
  /** How many commands set PP before the last menu. */
  commands = 0
  /** The commands for the Choice lock before the last menu. */
  locks: readonly ServerCommand[] = []
  private model: MenuModel | undefined
  private readonly follow: LiveFollow
  private readonly numbers: ReplayNumbers

  constructor(follow: LiveFollow, numbers: ReplayNumbers) {
    this.follow = follow
    this.numbers = numbers
  }

  /** Plays the new blocks, then what the page does before a menu for the open request. */
  open(): MenuModel {
    const { start } = this.follow
    if (start === undefined) throw new Error('the battle has no start yet')
    const places = this.follow.style() === 'double' ? 2 : 1
    this.model ??= new MenuModel(this.numbers, start, places)
    this.model.follow(this.follow.take())
    this.locks = this.follow.lockCommands(this.numbers, this.follow.battle.request)
    this.model.follow([{ commands: this.locks }])
    const { pp, copies } = menuMoves(this.follow.battle.request, this.follow.fronts(this.numbers))
    this.model.follow([{ commands: pp.flat() }])
    this.model.write(copies)
    this.copies = copies
    this.commands = pp.length
    return this.model
  }
}

/** The moves of the player's Pokémon at `place` in the simulator, as the menu must show them. */
export const simulated = (game: LiveGame, near: Player, place: number): MenuMove[] =>
  (game.battle.sides[near === 'p1' ? 0 : 1].active[place]?.moveSlots ?? []).map(
    ({ id, pp, maxpp }) => ({
      move: moveNum(id) ?? NaN,
      pp,
      maxPp: maxpp,
    }),
  )

/** A battle from Team Preview on, with the player's menu at each request. */
export class CopyBattle {
  readonly game: LiveGame
  readonly follow = new LiveFollow()
  readonly menu: FollowedMenu
  private readonly numbers: ReplayNumbers
  private readonly room: string
  private fed = 0
  /** Whether the page joined after Team Preview, whose request it never got. */
  private readonly late: boolean

  constructor(
    teams: Teams,
    numbers: ReplayNumbers,
    { format = 'gen5customgame', late = false } = {},
  ) {
    this.numbers = numbers
    this.late = late
    this.room = `battle-${format}-1`
    this.game = new LiveGame(teams, format)
    this.menu = new FollowedMenu(this.follow, numbers)
    this.turn('default', 'default')
  }

  /** Both sides choose, where they are asked, and the page hears the player's messages. */
  turn(near: string, far = 'move 1'): this {
    const { battle, messages } = this.game
    if (!battle.choose('p1', near)) throw new Error(`the simulator refuses ${near}`)
    if (!battle.sides[1].isChoiceDone()) battle.choose('p2', far)
    return this.hear(messages)
  }

  /** Both sides take the simulator's own choice, and the page hears it. */
  auto(): this {
    const { battle, messages } = this.game
    for (const side of battle.sides) if (!side.isChoiceDone()) side.autoChoose()
    if (battle.allChoicesDone()) battle.commitChoices()
    return this.hear(messages)
  }

  private hear(messages: LiveGame['messages']): this {
    this.game.battle.sendUpdates()
    const heard = messages.p1.slice(this.fed)
    for (const text of heard.filter((one) => !this.late || !one.includes('"teamPreview"'))) {
      this.follow.receive(this.room, text)
      this.follow.follow(this.numbers)
    }
    this.fed = messages.p1.length
    return this
  }

  /** The moves the menu shows at `place` now. */
  shown(place = 0): MenuMove[] {
    return this.menu.open().menuAt(place)
  }

  /** The moves that the simulator holds at `place`. */
  held(place = 0): MenuMove[] {
    return simulated(this.game, 'p1', place)
  }

  /** What the menu bars `move` by, and what the page sends for a pick of it at the first place.
   * Throws where the menu does not show the move. */
  pick(move: string): { bar: Bar | undefined; choice: string } {
    const bars = this.menu.open().barsAt(0)
    if (!bars.has(gen5Move(move))) throw new Error(`the menu shows no ${move}`)
    const bar = bars.get(gen5Move(move))
    const { request } = this.follow.battle
    if (request === undefined) throw new Error('the player has no open request')
    const picks = [{ kind: 'move', move: gen5Move(move) }] as const
    const answer = liveAnswer(request, picks, this.follow.side(this.numbers))
    return { bar, choice: 'choice' in answer ? (answer.choice.split('|')[0] ?? '') : answer.reason }
  }
}
