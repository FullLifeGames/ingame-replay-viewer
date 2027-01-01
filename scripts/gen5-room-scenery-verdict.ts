// The verdicts of the run with the sceneries in Showdown's battle room (#273,
// gen5-room-scenery.ts). A moment is the battle as the game holds it, read from main RAM, beside the
// one Showdown's own page shows. A change of the scenery and the picture walk must leave both as they
// were, and at each menu the game must hold what Showdown does. Black 2 keeps no side conditions in
// live play, which prints their lines alone, so those come from Showdown's page. The looks are what
// the game's page showed while a walk ran: the tiles with a picture, the cover and the scenery.
// Pure.
import { toID } from '@pkmn/data'

type Side = 'near' | 'far'
const SIDES = ['near', 'far'] as const

export interface MonNow {
  readonly species: string
  /** As the game counts it: real for the player's own, in percent for the foe's. */
  readonly hp: number
  /** Showdown's ID of the status, '' for none; bad poison reads as poison. */
  readonly status: string
  /** The stages that are not 0, by Showdown's ID of the stat. */
  readonly stages: Readonly<Record<string, number>>
}

interface Held {
  readonly weather: string
  readonly near: readonly MonNow[]
  readonly far: readonly MonNow[]
}

/** The battle on Showdown's page. */
export interface ShowdownNow extends Held {
  readonly turn: number
  readonly weatherTurns: number
  /** The conditions of both sides, each with its side and its count. */
  readonly conditions: readonly string[]
}

/** The battle in the game, and by name the bytes that no change of the scenery may touch. */
export interface GameNow extends Held {
  readonly weatherTurns: number
  readonly bytes: Readonly<Record<string, string>>
}

export interface Moment {
  readonly game: GameNow
  readonly showdown: ShowdownNow
}

export interface Judged {
  readonly ok: boolean
  readonly saw: string
}

const judged = (faults: readonly string[], saw: string): Judged => ({
  ok: faults.length === 0,
  saw: faults.join('; ') || saw,
})

const stagesOf = ({ stages }: MonNow): string =>
  Object.entries(stages)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([stat, stage]) => `${stat} ${String(stage)}`)
    .join(', ') || 'no stage'

/** What differs between a Pokémon `was` and `is`, whose values `as` says where they come from. */
function monFaults(was: MonNow, is: MonNow, where: string): string[] {
  const parts = [
    ['HP', String(was.hp), String(is.hp)],
    ['status', was.status || 'none', is.status || 'none'],
    ['stages', stagesOf(was), stagesOf(is)],
  ] as const
  return parts.flatMap(([name, a, b]) =>
    a === b ? [] : [`${where} ${is.species}: ${name} ${a}, then ${b}`],
  )
}

/** What differs between the parties of `was` and `is`, each Pokémon found by its species. */
function partyFaults(was: Held, is: Held, where: string): string[] {
  return SIDES.flatMap((side: Side) => {
    const [before, after] = [was[side], is[side]]
    const gone = before
      .filter((mon) => !after.some(({ species }) => species === mon.species))
      .map(({ species }) => `${where} ${side} ${species} is missing`)
    const came = after.flatMap((mon) => {
      const old = before.find(({ species }) => species === mon.species)
      return old === undefined
        ? [`${where} ${side} ${mon.species} is new`]
        : monFaults(old, mon, `${where} ${side}`)
    })
    return [...gone, ...came]
  })
}

const told = (name: string, was: unknown, is: unknown): string[] =>
  String(was) === String(is) ? [] : [`${name} ${String(was)}, then ${String(is)}`]

/** What differs in the battle between two moments that only a change of the scenery lies between. */
export function battleFaults(before: Moment, after: Moment): string[] {
  const [was, is] = [before.game, after.game]
  const [page, now] = [before.showdown, after.showdown]
  const names = [...new Set([...Object.keys(was.bytes), ...Object.keys(is.bytes)])]
  return [
    ...partyFaults(was, is, 'the game:'),
    ...told('the game: weather', was.weather, is.weather),
    ...told('the game: weather turns', was.weatherTurns, is.weatherTurns),
    ...names
      .filter((name) => was.bytes[name] !== is.bytes[name])
      .map((name) => `the game: ${name} differs`),
    ...partyFaults(page, now, 'Showdown:'),
    ...told('Showdown: turn', page.turn, now.turn),
    ...told('Showdown: weather', page.weather, now.weather),
    ...told('Showdown: weather turns', page.weatherTurns, now.weatherTurns),
    ...told('Showdown: sides', page.conditions.join(', '), now.conditions.join(', ')),
  ]
}

/** What the game holds other than Showdown's page does. The game names a weather by the first word
 * of Showdown's ID (`rain`, `raindance`). */
export function showdownFaults({ game, showdown }: Moment): string[] {
  const same =
    game.weather === '' ? showdown.weather === '' : showdown.weather.startsWith(game.weather)
  return [
    ...partyFaults(showdown, game, 'Showdown, then the game:'),
    ...(same ? [] : told('weather: Showdown', showdown.weather, game.weather)),
  ]
}

const monLine = (mon: MonNow): string => {
  const marks = [mon.status, Object.keys(mon.stages).length > 0 ? stagesOf(mon) : '']
  return [mon.species, String(mon.hp), ...marks.filter(Boolean)].join(' ')
}

/** The moment in one line: what in it a change could have touched. */
export function momentLine({ game, showdown }: Moment): string {
  const marked = SIDES.flatMap((side) => {
    const [front, ...rest] = game[side]
    const hurt = rest.filter(({ hp, status }) => status !== '' || (side === 'far' && hp < 100))
    return front === undefined ? [] : [`${side} ${[front, ...hurt].map(monLine).join(', ')}`]
  })
  const weather = `${game.weather || 'no weather'} (${String(showdown.weatherTurns)} turns left)`
  const sides = showdown.conditions.join(', ') || 'no side condition'
  return `turn ${String(showdown.turn)}: ${[...marked, weather, sides].join('; ')}`
}

/** The page at one look while a walk ran. */
export interface Look {
  /** Milliseconds of the page's clock, and the game's frames. */
  readonly at: number
  readonly frames: number
  /** The tiles with a picture. */
  readonly tiles: number
  readonly cover: boolean
  /** Live play says that the walk's cover is up. */
  readonly walks: boolean
  readonly scenery: string
  readonly changing: boolean
  /** How often the page built the battle: once more at a message that moves it on. */
  readonly builds: number
  /** The player pressed the button at the panel's top: "Stop" while a walk runs. */
  readonly pressed?: boolean
}

const s = (ms: number) => `${(ms / 1000).toFixed(1)} s`

/** From the first look of the last walk to the first one after it. */
function walkOf(looks: readonly Look[]) {
  const from = looks.findIndex(({ walks }) => walks)
  const length = looks.slice(Math.max(from, 0)).findIndex(({ walks }) => !walks)
  return {
    start: looks[from],
    end: length < 0 ? undefined : looks[Math.max(from, 0) + length],
    inside: from < 0 ? [] : looks.slice(from, length < 0 ? undefined : from + length),
  }
}

/** The times of a walk: its whole length, and the longest time between two pictures. */
export function walkTimes(looks: readonly Look[]): string {
  const { start, end, inside } = walkOf(looks)
  if (start === undefined || end === undefined) return 'no whole walk was seen'
  const came = inside.filter((look, i) => i > 0 && look.tiles > (inside[i - 1]?.tiles ?? 0))
  const gaps = came.slice(1).map((look, i) => look.at - (came[i]?.at ?? look.at))
  const first = came[0] === undefined ? 'none' : s(came[0].at - start.at)
  const counts = `${String(came.length)} pictures`
  const frames = `${String(end.frames - start.frames)} frames`
  const longest = gaps.length === 0 ? '' : `, ${s(Math.max(...gaps))} at most between two`
  return `${counts} in ${s(end.at - start.at)} and ${frames}, the first after ${first}${longest}`
}

/** What a whole walk left: the pictures in the kept row, by place and by a hash of each, and the
 * places whose tile shows one. */
export interface Kept {
  readonly places: readonly string[]
  readonly row: readonly { readonly place: string; readonly hash: string }[]
  readonly tiles: readonly string[]
}

export function walkVerdict({ places, row, tiles }: Kept): Judged {
  const inRow = row.map(({ place }) => place)
  const [noRow, noTile] = [inRow, tiles].map((had) => places.filter((each) => !had.includes(each)))
  const alike = row.filter(({ hash }, i) => row.findIndex((each) => each.hash === hash) !== i)
  return judged(
    [
      ...(noRow ?? []).map((place) => `no row keeps the picture of ${place}`),
      ...(noTile ?? []).map((place) => `the tile of ${place} is empty`),
      ...alike.map(({ place }) => `${place} has the picture of another place`),
    ],
    `${String(row.length)} pictures kept, no two alike, each on its tile`,
  )
}

/** Pictures that may still come once the walk was told to end: the one of the place in hand. */
const LATE = 1

/** What is wrong with the scenery at the look `gone`, from which the cover is away. */
function overFault(gone: Look | undefined, stands: string): string | undefined {
  if (gone === undefined) return 'the cover did not go'
  if (gone.scenery === stands && !gone.changing) return undefined
  return `the cover went over ${gone.scenery}${gone.changing ? ' on its way' : ''}, not ${stands}`
}

/** How a walk of `looks` ended: after the pictures at the word to end, with the scenery `stands` back
 * before the cover went. `from` is the look at the word to end. */
function endFaults(looks: readonly Look[], from: Look, stands: string) {
  const after = looks.slice(looks.indexOf(from))
  const last = after.find(({ walks }) => !walks)
  const gone = after.find(({ walks, cover }) => !walks && !cover)
  const more = (last ?? after.at(-1) ?? from).tiles - from.tiles
  const late = more > LATE ? [`the walk took ${String(more)} pictures more`] : []
  const ended = last === undefined ? 'the walk did not end' : overFault(gone, stands)
  return { faults: [...late, ...(ended === undefined ? [] : [ended])], last, gone }
}

/** A walk that a message of Showdown's ended: no further place, the scenery `stands` back, and the
 * time from the message to the turn. */
export function cutVerdict(looks: readonly Look[], stands: string): Judged {
  const { start, inside } = walkOf(looks)
  const message = inside.find(({ builds }) => start !== undefined && builds > start.builds)
  if (message === undefined) return judged(['no message came while the walk ran'], '')
  const { faults, last, gone } = endFaults(looks, message, stands)
  const since = (look: Look | undefined) =>
    look === undefined
      ? 'never'
      : `${s(look.at - message.at)} and ${String(look.frames - message.frames)} frames`
  return judged(
    faults,
    `at picture ${String(message.tiles)}: the turn began ${since(last)} after the message, the cover was gone after ${since(gone)}`,
  )
}

/** A walk that "Stop" ended. */
export function stopVerdict(looks: readonly Look[], stands: string): Judged {
  const press = walkOf(looks).inside.find(({ pressed }) => pressed === true)
  if (press === undefined) return judged(['no press came while the walk ran'], '')
  const { faults, last } = endFaults(looks, press, stands)
  return judged(
    faults,
    `pressed at picture ${String(press.tiles)}: ${String(last?.tiles ?? 0)} stay, and ${stands} is back`,
  )
}

/** Whether the scenery `wanted` stands with the battle as it was before the change. */
export function changeVerdict(
  [before, after]: readonly [Moment, Moment],
  stood: string,
  wanted: string,
): Judged {
  const faults = [
    ...(stood === wanted ? [] : [`the game shows ${stood || 'no scenery'}, not ${wanted}`]),
    ...battleFaults(before, after),
  ]
  return judged(faults, `${wanted}; as before: ${momentLine(after)}`)
}

/** The game after a walk: its speed cap is back, and it sounds. Without a sound device (`heard`
 * undefined) the sound alone stays open. */
export function liftVerdict(capped: boolean, heard: { ok: boolean; line: string } | undefined) {
  const saw = `the cap is ${capped ? 'on' : 'off'}; ${heard?.line ?? 'no sound device'}`
  return { ok: capped && (heard?.ok ?? ('open' as const)), saw }
}

/** The places without a picture after a walk whose page stood in the background for a while, where
 * `timers` of its timers were held back. Under the walk's cover a healthy page asks for no animation
 * frame, but each picture waits for the core by timers, so a stand without one held nothing. */
export function backgroundVerdict(
  places: readonly string[],
  tiles: readonly string[],
  timers: number,
): Judged {
  if (timers === 0) return judged(['nothing of the page was held back: it set no timer'], '')
  const empty = places.filter((place) => !tiles.includes(place))
  const without = `places without a picture: ${empty.join(', ') || 'none'}`
  const saw = `${String(timers)} of the page’s timers held back; ${without}`
  return { ok: empty.length <= 1, saw }
}

/** A species' name as both sides of a comparison write it. */
export const speciesKey = (name: string): string => toID(name)
