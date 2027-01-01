// What the run with the sceneries in Showdown's battle room reads (#273): the battle from the
// game's main RAM, with each battle Pokémon whole, and the battle on Showdown's page in Red's
// window. Red's own HP comes from the request, which holds the real numbers.
// gen5-room-scenery-verdict.ts compares them.
import type { Protocol } from '@pkmn/protocol'

import { GEN5_STAGE, GEN5_STATUS } from '../src/gen5/backend/effect-names.ts'
import { nameOfNumber } from '../src/gen5/backend/names.ts'
import { clientOf } from '../src/gen5/backend/slots.ts'
import { fieldOf, partyMons, waitingServer } from '../src/gen5/battle-mons.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { nearClientAt } from '../src/gen5/jump-run.ts'
import { MAIN_RAM_START } from '../src/gen5/main-ram.ts'
import type { ReadRam } from '../src/gen5/ram-check.ts'
import { DOUBLES_FORMAT } from '../src/web/practice/live-names.ts'
import { listedReader } from './gen5-bw2-source.ts'
import { structLayout } from './gen5-bw2-struct.ts'
import { ramOf } from './gen5-live-page.ts'
import type { OpenMenu } from './gen5-live-practice-steps.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import type { RoomBattle } from './gen5-room-battle.ts'
import {
  type GameNow,
  type Moment,
  type MonNow,
  type ShowdownNow,
  speciesKey,
} from './gen5-room-scenery-verdict.ts'
import { WEATHER_SOURCES, weatherNow, weatherPlaces } from './gen5-room-scenery-weather.ts'
import { sideOf } from './gen5-room-scenes.ts'
import { CLIENT_WORDS } from './gen5-scenery-plan.ts'
import { VIEW_SOURCES, viewReading } from './gen5-scenery-view.ts'
import { waitFor } from './live-room-game.ts'

/** The texts of `files` from the pinned checkout, by role. */
function textsOf<Role extends string>(files: Record<Role, string>): Record<Role, string> {
  const source = listedReader(GEN5_PATHS.pokebw2)
  const texts = Object.entries<string>(files).map(([role, path]) => [role, source(path)])
  return Object.fromEntries(texts) as Record<Role, string>
}

/** The places of a battle Pokémon and of the view, read once a run. */
function readPlaces() {
  const pokeparam = listedReader(GEN5_PATHS.pokebw2)('include/battle/btl_pokeparam.h')
  return {
    monSize: structLayout(pokeparam, 'BattleMon').size,
    weather: weatherPlaces(textsOf(WEATHER_SOURCES)),
    view: textsOf(VIEW_SOURCES),
  }
}
let places: ReturnType<typeof readPlaces> | undefined

/** The member of a battle Pokémon's stages that the constant `name` counts:
 * `BATTLEMON_SP_ATTACK_STAGE` is `spAttack`. */
const stageField = (name: string): string =>
  name
    .replace(/^BATTLEMON_|_STAGE$/g, '')
    .toLowerCase()
    .replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase())

/** A battle Pokémon at `address`: its status, and the stages that are not 0. */
function conditionOf({ battle }: Bw2Numbers, read: ReadRam, address: number) {
  const { constants, mon } = battle
  const first = fieldOf(mon, 'core.conditions', 'BattleMon').offset
  const { size } = fieldOf(mon, 'core.conditions.raw', 'BattleMon')
  const holds = (name: string) => read(address + first + (constants[name] ?? 0) * size, 4) !== 0
  const found = Object.entries(GEN5_STATUS).find(
    ([id, { condition }]) => id !== 'tox' && holds(condition),
  )
  const neutral = constants.BATTLEMON_STAT_STAGE_NEUTRAL ?? 0
  const all = Object.entries(GEN5_STAGE).map(([id, name]) => {
    const { offset } = fieldOf(mon, `statStages.${stageField(name)}`, 'BattleMon')
    return [id, read(address + offset, 1) - neutral] as const
  })
  return {
    status: found?.[0] ?? '',
    stages: Object.fromEntries(all.filter(([, stage]) => stage !== 0)),
  }
}

/** The battle that the game holds now. */
async function gameNow({ game, run }: RoomBattle): Promise<GameNow> {
  const { numbers } = run
  places ??= readPlaces()
  const { monSize, weather, view } = places
  const { ram, read } = await ramOf(game)
  const hex = (address: number, size: number) => {
    const from = address - MAIN_RAM_START
    return Buffer.from(ram.subarray(from, from + size)).toString('hex')
  }
  const style = run.options.format === DOUBLES_FORMAT ? 'double' : 'single'
  const server = waitingServer(ram, numbers)
  const client = nearClientAt(ram, numbers, style)
  const bytes: Record<string, string> = {}
  const party = (side: 'near' | 'far') =>
    partyMons(read, server, numbers.battle, clientOf(numbers.battle[style], side)).map(
      (mon, at): MonNow => {
        const name = nameOfNumber('species', mon.species) ?? String(mon.species)
        bytes[`${side} Pokémon ${String(at + 1)}, ${name}`] = hex(mon.address, monSize)
        const condition = conditionOf(numbers, read, mon.address)
        return { species: speciesKey(name), hp: mon.hp, ...condition }
      },
    )
  const parties = { near: party('near'), far: party('far') }
  const { fields } = numbers.scenery.layouts.BtlClient
  for (const word of CLIENT_WORDS) {
    const field = fields[word]
    if (field) bytes[`the client's ${word}`] = hex(client + field.offset, field.size)
  }
  // The idle camera moves by itself at a menu, so the camera's place says nothing here.
  const { planes, sprites } = viewReading(numbers.scenery, view, { read, hex })
  Object.assign(bytes, { 'the shown planes': planes, 'the count of sprites': sprites })
  return {
    ...parties,
    ...weatherNow(weather, numbers.battle.constants, client, read),
    bytes,
  }
}

interface PageMon {
  readonly speciesForme: string
  readonly hp: number
  readonly maxhp: number
  readonly status: string
  readonly boosts: Readonly<Record<string, number>>
}
interface PageSide {
  readonly pokemon: readonly PageMon[]
  readonly active: readonly (PageMon | null)[]
  readonly sideConditions: Readonly<Record<string, readonly unknown[]>>
}
interface PageBattle {
  readonly turn: number
  readonly weather: string
  readonly weatherTimeLeft: number
  readonly atQueueEnd: boolean
  readonly p1: PageSide
  readonly p2: PageSide
}
interface PageRooms {
  readonly rooms: Readonly<Record<string, { readonly battle?: PageBattle } | undefined>>
}

/** Runs in Showdown's page: the battle in the room once the client has played all it has. */
function battleIn(room: string) {
  const { app, PS } = globalThis as unknown as { app?: PageRooms; PS?: PageRooms }
  const battle = (app ?? PS)?.rooms[room]?.battle
  if (battle?.atQueueEnd !== true) return undefined
  const side = ({ pokemon, active, sideConditions }: PageSide) => ({
    mons: pokemon.map((mon) => ({
      species: mon.speciesForme,
      // In percent: the page counts a Pokémon that has not come in of 1000.
      hp: Math.ceil((100 * mon.hp) / mon.maxhp),
      status: mon.status,
      boosts: active.includes(mon) ? { ...mon.boosts } : {},
    })),
    conditions: Object.entries(sideConditions).map(
      ([id, [, count]]) => `${id} ${typeof count === 'number' ? String(count) : '1'}`,
    ),
  })
  const { turn, weather, weatherTimeLeft, p1, p2 } = battle
  return { turn, weather, weatherTurns: weatherTimeLeft, p1: side(p1), p2: side(p2) }
}

const PAGE_MS = 60_000

/** The real HP of a request's Pokémon (`301/344 brn`, `0 fnt`). */
const realHp = ({ condition }: Protocol.Request.Pokemon): number =>
  Number(/^\d+/.exec(condition)?.[0] ?? 0)

/** The battle on Showdown's page at the menu `open`. */
async function showdownNow({ run, room }: RoomBattle, open: OpenMenu): Promise<ShowdownNow> {
  const page = await waitFor(
    'the battle on Showdown’s page',
    () => run.red.evaluate(battleIn, room),
    PAGE_MS,
  )
  const own = sideOf(open)
  const sides = own === 'p1' ? { near: page.p1, far: page.p2 } : { near: page.p2, far: page.p1 }
  const nonZero = (boosts: Readonly<Record<string, number>>) =>
    Object.fromEntries(Object.entries(boosts).filter(([, stage]) => stage !== 0))
  const mons = (side: 'near' | 'far') =>
    sides[side].mons.map(({ species, hp, status, boosts }): MonNow => {
      const shown = { status: status === 'tox' ? 'psn' : status, stages: nonZero(boosts) }
      return { species: speciesKey(species), hp, ...shown }
    })
  const requested = open.request.side?.pokemon ?? []
  const near = mons('near').map((mon) => {
    const real = requested.find((each) => speciesKey(each.speciesForme) === mon.species)
    return real === undefined ? mon : { ...mon, hp: realHp(real) }
  })
  const conditions = (['near', 'far'] as const).flatMap((side) =>
    sides[side].conditions.map((each) => `${side} ${each}`),
  )
  const { turn, weather, weatherTurns } = page
  return { turn, weather, weatherTurns, conditions, near, far: mons('far') }
}

/** The battle now, in the game and on Showdown's page, at the menu `open`. */
export async function momentAt(battle: RoomBattle, open: OpenMenu): Promise<Moment> {
  return { game: await gameNow(battle), showdown: await showdownNow(battle, open) }
}
