import type { PokemonSet } from '@pkmn/sim'
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import {
  answerAll,
  asksPlace,
  type PlacePick,
  placeReason,
  placesOf,
  gimmickTaken,
} from '../live/answer'
import { drawPick, placePicks, type Sample } from '../live/draw'
import { buildBattleScript } from '../script/build'
import { beginLive, type LiveStream, nextPart } from './live'
import { Gen9Game, setOf } from './live-sim-testing'
import { decodeStream } from './stream/decode'
import type { ChooseOperands } from './stream/choose'
import { speciesOf } from './tables/lookup'

type Seed = ConstructorParameters<typeof Gen9Game>[2]

/** Six of a side, with what a double's menus meet: aimed, spread and ally moves, pivots, a
 * revival, Ally Switch and Follow Me. */
const team = (names: readonly (readonly [string, readonly string[]])[]): PokemonSet[] =>
  names.map(([name, moves]) => ({ ...setOf(name, moves), teraType: 'Water' }))

const NEAR = team([
  ['Garchomp', ['Earthquake', 'Dragon Claw', 'Protect', 'Helping Hand']],
  ['Pawmot', ['Revival Blessing', 'Close Combat', 'Fake Out', 'Protect']],
  ['Cinderace', ['U-turn', 'Pyro Ball', 'Acupressure', 'Protect']],
  ['Rabsca', ['Ally Switch', 'Pollen Puff', 'Trick Room', 'Revival Blessing']],
  ['Dragapult', ['Dragon Darts', 'U-turn', 'Protect', 'Will-O-Wisp']],
  ['Amoonguss', ['Follow Me', 'Sludge Bomb', 'Pollen Puff', 'Spore']],
])
const FAR = team([
  ['Tyranitar', ['Rock Slide', 'Crunch', 'Protect', 'Low Kick']],
  ['Volcarona', ['Heat Wave', 'Bug Buzz', 'Tailwind', 'Protect']],
  ['Scizor', ['Bullet Punch', 'U-turn', 'Close Combat', 'Protect']],
  ['Gholdengo', ['Make It Rain', 'Shadow Ball', 'Protect', 'Thunderbolt']],
  ['Kingambit', ['Kowtow Cleave', 'Sucker Punch', 'Iron Head', 'Protect']],
  ['Iron Hands', ['Drain Punch', 'Fake Out', 'Wild Charge', 'Volt Switch']],
])

/** A seeded pick from a list (a linear congruential generator). */
function sampler(seed: number): Sample {
  let state = seed
  return <T>(list: readonly T[]): T => {
    state = (state * 48_271) % 2_147_483_647
    return list[state % list.length] as T
  }
}

const chooseAt = ({ whole }: LiveStream): ChooseOperands => {
  const last = whole.at(-1)
  if (last?.op !== 'choose') throw new Error('the part ends with no CHOOSE')
  return last
}

/** A pick for `place` that the request takes beside `picks`, with a Tera now and then. */
function pickFor(
  request: Protocol.Request,
  picks: readonly PlacePick[],
  sample: Sample,
): PlacePick {
  const place = picks.length
  const fits = (pick: PlacePick) => placeReason(request, [...picks, pick], place) === undefined
  const all = placePicks(request, place).filter((pick) => pick.kind !== 'pass' && fits(pick))
  const moves = all.filter(({ kind }) => kind === 'move')
  const pick = sample(moves.length > 0 && sample([0, 1, 2, 3]) > 0 ? moves : all)
  const tera: PlacePick = pick.kind === 'move' ? { ...pick, gimmick: 'terastallize' } : pick
  return sample([0, 1, 2]) === 0 && fits(tera) ? tera : pick
}

/** What a battle's menus held, for the spec to see that the battles met them. */
type Seen = Set<string>

function noteMenu(seen: Seen, choose: ChooseOperands) {
  seen.add(`${choose.menu} ${choose.position}`)
  if (choose.back) seen.add('back')
  if (choose.taken < 6) seen.add('taken')
}

const canTera = (request: Protocol.Request, place: number): boolean =>
  request.requestType === 'move' && request.active[place]?.canTerastallize !== undefined

/** The rows of CHOOSE's list against the request's: each shows the party slot of that member. */
function expectRows(stream: LiveStream, request: Protocol.Request, choose: ChooseOperands) {
  const near = stream.start.tables.parties.near
  const rows = request.side?.pokemon ?? []
  expect(choose.order.slice(0, rows.length).map((slot) => near[slot]?.species)).toEqual(
    rows.map(({ speciesForme }) => speciesOf(speciesForme).number),
  )
}

/** The part's CHOOSE against the request, for the place that `picks` leads to. */
function checkMenu(
  stream: LiveStream,
  request: Protocol.Request,
  picks: readonly PlacePick[],
  seen: Seen,
) {
  const choose = chooseAt(stream)
  const place = picks.length
  expect(choose.position).toBe(place === 0 ? 'near' : 'nearRight')
  expectRows(stream, request, choose)
  noteMenu(seen, choose)
  if (gimmickTaken(picks, place, 'terastallize') && canTera(request, place)) {
    expect(choose.gimmick).toBe('none')
    seen.add('tera taken')
  }
}

/** One request's menus, place by place, and the choice for both. */
function round(
  held: LiveStream | undefined,
  game: Gen9Game,
  sample: Sample,
  seen: Seen,
): { stream: LiveStream; choice: string } {
  const request = game.live.p1.request as Protocol.Request
  const script = buildBattleScript(game.live.p1.log, 'p1')
  let stream = held
  const picks: PlacePick[] = []
  for (let place = 0; place < placesOf(request); place += 1) {
    if (!asksPlace(request, place)) {
      picks.push({ kind: 'pass' })
      continue
    }
    stream =
      stream === undefined
        ? beginLive(script, request as Protocol.MoveRequest).stream
        : nextPart(stream, script, request, { picks })?.stream
    if (stream === undefined) throw new Error(`no menu for place ${String(place)}`)
    checkMenu(stream, request, picks, seen)
    picks.push(pickFor(request, picks, sample))
  }
  const answer = answerAll(request, picks)
  if ('reason' in answer || stream === undefined) throw new Error(JSON.stringify(answer))
  return { stream, choice: answer.choice.split('|')[0] ?? '' }
}

/** Sends the near side's choice, if it has one, and the far side's when it is asked. */
function send(game: Gen9Game, near: string | undefined, sample: Sample) {
  const far = game.waitsFor('p2')
    ? drawPick(game.live.p2.request as Protocol.Request, sample)?.choice
    : undefined
  if (near !== undefined) game.choose(near, far)
  else if (far !== undefined) expect(game.offer('p2', far)).toBe(true)
}

/** The part for the whole log ends the stream. */
function expectEnd(stream: LiveStream | undefined, log: string) {
  if (stream === undefined) throw new Error('the battle opened no menu')
  const ended = nextPart(stream, buildBattleScript(log, 'p1'), undefined)
  const bytes = ended?.stream.bytes ?? new Uint8Array()
  expect(decodeStream(bytes).instructions.at(-1)?.op).toBe('end')
}

/** The battle played to its end, the near side by the game's menus. The stream stops by name
 * where the log changes what the game played (`nextPart`). */
function play(format: string, preview: string, seed: number, seen: Seen): string {
  const rolls = `${String(seed)},2,3,4` as Seed
  const game = new Gen9Game({ p1: NEAR, p2: FAR }, format, rolls)
  game.choose(preview, preview)
  const sample = sampler(seed)
  let stream: LiveStream | undefined
  for (let step = 0; step < 200 && game.winner === undefined; step += 1) {
    const near = game.waitsFor('p1') ? round(stream, game, sample, seen) : undefined
    stream = near?.stream ?? stream
    send(game, near?.choice, sample)
  }
  expect(game.winner).toBeDefined()
  expectEnd(stream, game.live.p1.log)
  return game.live.p1.log
}

// Scene: two teams of six meet in Doubles OU, and in VGC with four of six, where the near side
// leaves its first two Pokémon out. Each near place picks in the game's menu at random, by a seed.
describe('whole doubles through the live stream (#251)', () => {
  const seen: Seen = new Set()

  it.each([1, 2, 3])('plays a Doubles OU battle to its end, seed %d', (seed) => {
    play('gen9doublesou', 'team 123456', seed, seen)
  })

  it.each([4, 5])('plays a VGC battle with four of six, seed %d', (seed) => {
    play('gen9vgc2025regi', 'team 3456', seed, seen)
  })

  it('plays a VGC battle with both teams’ sheets open', () => {
    const log = play('gen9vgc2025regi@@@Force Open Team Sheets', 'team 6543', 6, seen)
    expect(log).toContain('|showteam|p2|')
  })

  it('met the menus of both places, both forced lists, a revival, a taken slot and the way back', () => {
    const menus = ['turn near', 'turn nearRight', 'switch near', 'switch nearRight']
    for (const met of [...menus, 'revive nearRight', 'taken', 'back', 'tera taken']) {
      expect(seen).toContain(met)
    }
  })
})
