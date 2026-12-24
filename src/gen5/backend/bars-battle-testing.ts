// Battles of @pkmn/sim whose moves bar other moves (#226), followed as the Gen 5 page follows them:
// at each request for a move, what Black 2's menu bars by our commands alone (menu-testing.ts)
// stands beside what Showdown bars. The simulator's own record of a barred move tells the bars that
// its request hides, as Imprison's.
import type { Protocol } from '@pkmn/protocol'
import { PRNG } from '@pkmn/sim'
import type { Pokemon, PokemonSet } from '@pkmn/sim'

import { answerAll, placesOf } from '../../live/answer.ts'
import { drawPick, placePicks } from '../../live/draw.ts'
import { buildBattleScript } from '../../script/build.ts'
import { frontsOf, menuMoves } from '../live-moves.ts'
import { liveAnswer, moveNum, nearParty } from '../live-round.ts'
import type { MenuPick } from '../menu.ts'
import { LiveGame, setOf } from './live-testing.ts'
import { buildLiveReplay, type LiveStart, liveStart, newBlocks } from './live-replay.ts'
import { type Bar, MenuModel } from './menu-testing.ts'
import { gen5Move, nameOfNumber } from './names.ts'
import { withOwnMoves } from './own-moves.ts'
import type { Gen5Block, ReplayNumbers } from './replay.ts'
import { setupOf } from './slots.ts'

/** Whether the Pokémon used the move in `slot` itself since it came in; the writer leaves out
 * Mimic, which gives its slot away, and the move it took. */
const isOwnUsed = ({ id, used, virtual }: Pokemon['moveSlots'][number]): boolean =>
  used && virtual !== true && id !== 'mimic'

const ROOM = 'battle-gen5customgame-1'

type Seed = `${number},${number},${number},${number}`

/** The moves that bar, that change what a Pokémon knows or used last, or that end a bar. */
const POOL = [
  ...['Torment', 'Disable', 'Heal Block', 'Imprison', 'Imprison', 'Gravity', 'Encore', 'Taunt'],
  ...['Sleep Talk', 'Rest', 'Recover', 'Soft-Boiled', 'Fly', 'Bounce', 'Splash', 'Psychic'],
  ...['Psychic', 'Seismic Toss', 'Shadow Ball', 'U-turn', 'Baton Pass', 'Protect', 'Snatch'],
  ...['Metronome', 'Mimic', 'Thunder Wave', 'Whirlwind', 'Confuse Ray', 'Magic Coat'],
  'Ally Switch',
]

/** Bulky Pokémon, so that a battle lasts, with their ability. */
const NEAR = [
  ['Blissey', 'Natural Cure'],
  ['Snorlax', 'Thick Fat'],
  ['Clefable', 'Magic Guard'],
  ['Mew', 'Synchronize'],
  ['Ditto', 'Imposter'],
] as const
const FAR = [
  ['Jellicent', 'Cursed Body'],
  ['Slowbro', 'Own Tempo'],
  ['Umbreon', 'Synchronize'],
  ['Mew', 'Synchronize'],
  ['Espeon', 'Magic Bounce'],
] as const
const ITEMS = ['Leftovers', 'Leftovers', 'Mental Herb', '']
const EVS = { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }

/** A team of `species` in a drawn order with four drawn moves each; the third holds two moves, so
 * that a bar can leave it none. All know the moves `known`. */
function teamOf(
  species: readonly (readonly [string, string])[],
  prng: PRNG,
  known: readonly string[] = [],
): PokemonSet[] {
  const order = [...species]
  prng.shuffle(order)
  return order.map(([name, ability], at) => {
    const pool = [...POOL]
    prng.shuffle(pool)
    const drawn = [...new Set([...known, ...pool])].slice(0, at === 2 ? 2 : 4)
    const moves = name === 'Ditto' ? ['Transform'] : drawn
    return setOf(name, moves, { ability, item: prng.sample(ITEMS), evs: EVS })
  })
}

/** A move on which the game's menu and Showdown part, or a pick that Showdown does not take. */
type Mismatch = string

/** The scene of a tally's bars that Imprison still bars a move after the first of its two users
 * left. */
export const ONE_OF_TWO_LEFT = 'Imprison after one of two users left'
/** The scene of a bar on the one move that a locked Pokémon can use, such as a Fly it charged. */
export const LOCKED = 'a bar on the move of a lock'

/** The scene of a menu that shows moves a Pokémon copied (#241). */
export const COPIED = 'moves copied by Transform, Imposter or Mimic'

/** The scene of a swap by Ally Switch, after which each place holds its ally's moves. */
export const SWAPPED = 'Ally Switch swapped two allies'
/** What the battles of a spec gave. */
export interface Tally {
  requests: number
  /** The bars that both sides hold, and how often each stood on a move at a request. */
  readonly bars: Map<string, number>
  /** How often the game picked Struggle by itself. */
  struggles: number
  readonly mismatches: Mismatch[]
}

export const emptyTally = (): Tally => ({
  requests: 0,
  bars: new Map(),
  struggles: 0,
  mismatches: [],
})

export interface BarBattle {
  readonly seed: number
  readonly doubles: boolean
  /** Every foe knows Imprison and U-turn, so that two of them seal together and one leaves. */
  readonly sealing?: boolean
  readonly zoroark?: boolean
}

/** The bars whose cause the client always holds; Imprison's stands where the log showed the
 * move. */
const KNOWN: ReadonlySet<string> = new Set<Bar>([
  'Encore',
  'Taunt',
  'Torment',
  'Disable',
  'Heal Block',
  'Gravity',
])

export class FollowedBars {
  private readonly game: LiveGame
  private readonly prng: PRNG
  private readonly name: string
  private readonly numbers: ReplayNumbers
  private readonly tally: Tally
  private readonly doubles: boolean
  private readonly preview: Protocol.Request | undefined
  private start: LiveStart | undefined
  private model: MenuModel | undefined
  private played: readonly Gen5Block[] = []
  private fed = 0
  private log = ''
  /** The foes that sealed beside another one. */
  private readonly paired = new Set<Pokemon>()

  constructor(battle: BarBattle, numbers: ReplayNumbers, tally: Tally) {
    const { seed, doubles, zoroark = false, sealing = false } = battle
    this.numbers = numbers
    this.tally = tally
    this.doubles = doubles
    this.name = `${doubles ? 'double' : 'single'} ${String(seed)}`
    this.prng = new PRNG(`${String(seed)},5,1,1` as Seed)
    const far = zoroark ? [...FAR.slice(0, 4), ['Zoroark', 'Illusion'] as const] : FAR
    const teams = {
      p1: teamOf(NEAR, this.prng),
      p2: teamOf(far, this.prng, sealing ? ['Imprison', 'U-turn'] : []),
    }
    const format = `gen5${doubles ? 'doubles' : ''}customgame`
    this.game = new LiveGame(teams, format, `${String(seed)},2,3,4` as Seed)
    this.preview = this.game.live.p1.request
    for (const player of ['p1', 'p2'] as const) this.game.battle.choose(player, 'default')
    this.game.battle.sendUpdates()
  }

  /** Builds the battle after each message that came since, whose first blocks must be the ones
   * played, and hands the new ones to the menu. */
  private feed(): void {
    const { seen } = this.game
    for (; this.fed < seen.p1.length; this.fed += 1) {
      const live = seen.p1[this.fed]
      if (live === undefined || live.log === this.log || !live.log.includes('|turn|1\n')) continue
      const script = buildBattleScript(live.log, 'p1')
      const request = this.game.live.p1.request
      if (this.start === undefined) {
        if (request?.requestType !== 'move') continue
        this.start = liveStart(script, withOwnMoves(request, this.preview), this.numbers, ROOM)
        this.model = new MenuModel(this.numbers, this.start)
      }
      this.log = live.log
      const { blocks } = buildLiveReplay(script, this.numbers, this.start)
      const added = newBlocks(this.played, blocks)
      this.model?.follow(added)
      const commands = added.flatMap((block) => block.commands)
      if (commands.some(({ command }) => command === 'SC_SWAP_POS')) this.count(SWAPPED)
      this.played = [...this.played, ...added]
    }
  }

  private count(bar: string): void {
    this.tally.bars.set(bar, (this.tally.bars.get(bar) ?? 0) + 1)
  }

  private miss(place: number, move: number, what: string): void {
    const at = `${this.name}, turn ${String(this.game.battle.turn)}, place ${String(place)}`
    this.tally.mismatches.push(`${at}: ${nameOfNumber('move', move) ?? '?'} ${what}`)
  }

  /** Whether a foe that stands seals `move` by a move that it used itself since it came in. */
  private isSealedOpenly(move: number): boolean {
    return this.game.battle.sides[1].active.some((foe) => {
      const plain = foe.volatiles.imprison !== undefined && !foe.transformed && !foe.fainted
      return plain && foe.moveSlots.some((slot) => isOwnUsed(slot) && moveNum(slot.id) === move)
    })
  }

  /** Whether one foe alone seals now, after another one that sealed beside it left. */
  private oneOfTwoLeft(): boolean {
    const sealing = this.game.battle.sides[1].active.filter(
      (foe) => !foe.fainted && foe.volatiles.imprison !== undefined,
    )
    if (sealing.length > 1) for (const foe of sealing) this.paired.add(foe)
    for (const foe of this.paired) if (!sealing.includes(foe)) this.paired.delete(foe)
    return sealing.length === 1 && this.paired.size === 1
  }

  /** The bars on the moves of the Pokémon at `place`, the game's beside the simulator's. */
  private compare(place: number, pokemon: Pokemon, bars: Map<number, Bar | undefined>): void {
    for (const slot of pokemon.moveSlots) {
      const move = moveNum(slot.id) ?? NaN
      const bar = bars.get(move)
      if (bar !== undefined) {
        this.count(bar)
        if (!slot.disabled) this.miss(place, move, `barred by ${bar} alone`)
      } else if (bars.has(move) && this.isDue(slot, move)) {
        this.miss(place, move, `free, Showdown bars it (${slot.disabledSource ?? ''})`)
      }
    }
  }

  /** Whether the log tells of the bar that the simulator holds on `move`. */
  private isDue({ disabled, disabledSource = '' }: Pokemon['moveSlots'][number], move: number) {
    return KNOWN.has(disabledSource) || (Boolean(disabled) && this.isSealedOpenly(move))
  }

  /** The game's own Struggle at `place`, where every move there is barred or has no PP. */
  private struggles(pokemon: Pokemon, bars: Map<number, Bar | undefined>): boolean {
    if (pokemon.fainted) return false
    const pp = new Map(pokemon.moveSlots.map((slot) => [moveNum(slot.id), slot.pp]))
    return [...bars].every(([move, bar]) => bar !== undefined || pp.get(move) === 0)
  }

  /** The move that comes from the game's menu though the player wants another: its own Struggle, or
   * any free one where a bar stands on the move the Pokémon is locked into. */
  private unasked(
    pokemon: Pokemon,
    bars: Map<number, Bar | undefined>,
    shown: readonly { readonly id: string }[],
  ): number | undefined {
    const struggles = this.struggles(pokemon, bars)
    if (struggles) this.tally.struggles += 1
    const [only, another] = shown.map(({ id }) => moveNum(id) ?? NaN)
    const barred = only !== undefined && another === undefined && bars.get(only) !== undefined
    if (barred) this.count(LOCKED)
    if (struggles) return gen5Move('Struggle')
    if (!barred) return undefined
    return [...bars.keys()].find((move) => bars.get(move) === undefined)
  }

  /** The picks the game's menu gives for a drawn answer, Struggle by itself among them. */
  private answer(request: Protocol.MoveRequest, picks: readonly MenuPick[]): string {
    if (this.start === undefined) throw new Error('the battle has no start')
    const script = buildBattleScript(this.game.live.p1.log, 'p1')
    const { species: held, lockBars } = nearParty(script, this.start)
    const setup = setupOf(this.numbers.battle, this.doubles)
    const answer = liveAnswer(request, picks, { held, lockBars, setup })
    if ('choice' in answer) return answer.choice.split('|')[0] ?? ''
    throw new Error(`${this.name}: no answer, ${answer.reason}`)
  }

  /** The menu as the page opens it for `request`, with the moves it writes. */
  private menuFor(request: Protocol.MoveRequest): MenuModel {
    const { model, start } = this
    if (model === undefined || start === undefined) throw new Error('no menu yet')
    const { slots } = nearParty(buildBattleScript(this.game.live.p1.log, 'p1'), start)
    const fronts = frontsOf(this.numbers.battle, start, slots, this.doubles)
    const { pp, copies } = menuMoves(request, fronts)
    model.follow([{ commands: pp.flat() }])
    model.write(copies)
    if (copies.length > 0) this.count(COPIED)
    return model
  }

  /** Compares both menus at a request, and sends the game's Struggle where it picks it. */
  private check(request: Protocol.MoveRequest): boolean {
    this.tally.requests += 1
    const actives = this.game.battle.sides[0].active
    const model = this.menuFor(request)
    const left = this.oneOfTwoLeft()
    const forced = actives.map((pokemon, place): MenuPick | undefined => {
      if (pokemon.fainted) return { kind: 'none' }
      const bars = model.barsAt(place)
      this.compare(place, pokemon, bars)
      if (left && [...bars.values()].includes('Imprison')) this.count(ONE_OF_TWO_LEFT)
      const move = this.unasked(pokemon, bars, request.active[place]?.moves ?? [])
      return move === undefined ? undefined : { kind: 'move', move, target: place }
    })
    const picks = forced.filter((pick) => pick !== undefined)
    if (picks.length < actives.length || picks.every(({ kind }) => kind === 'none')) return false
    const choice = this.answer(request, picks)
    if (this.game.battle.choose('p1', choice)) return true
    throw new Error(`${this.name}: Showdown refuses the game's pick as ${choice}`)
  }

  /** A drawn choice of `request`, a single's or a double's. */
  private drawn(request: Protocol.Request): string {
    if (placesOf(request) > 1) {
      return drawPick(request, (list) => this.prng.sample(list))?.choice ?? 'default'
    }
    const answers = placePicks(request, 0).flatMap((pick) => {
      const answer = answerAll(request, [pick])
      return 'choice' in answer ? [answer.choice.split('|')[0] ?? ''] : []
    })
    const moves = answers.filter((one) => one.startsWith('move'))
    const pool = moves.length > 0 && this.prng.randomChance(5, 6) ? moves : answers
    return pool.length === 0 ? 'default' : this.prng.sample(pool)
  }

  /** A drawn choice for `player`; one that Showdown refuses, by a bar its request hid, is drawn
   * again. */
  private choose(player: 'p1' | 'p2'): void {
    for (let tries = 0; tries < 30; tries += 1) {
      const { request } = this.game.live[player]
      if (request === undefined || request.requestType === 'wait') return
      if (this.game.battle.choose(player, this.drawn(request))) return
    }
    this.game.battle.choose(player, 'default')
  }

  /** Plays the battle for `turns` turns at the most. */
  play(turns: number): void {
    this.feed()
    while (!this.game.battle.ended && this.game.battle.turn <= turns) {
      const { request } = this.game.live.p1
      const struggled = request?.requestType === 'move' && this.check(request)
      if (!struggled) this.choose('p1')
      this.choose('p2')
      this.game.battle.sendUpdates()
      this.feed()
    }
  }
}
