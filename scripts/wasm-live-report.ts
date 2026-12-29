// What a run of the module's live battle (scripts/wasm-live.ts, #194) says at its end, the scenes
// it must have held (#230), and the picture that must stay after the end (#271).
import type { Frame } from './rom-shot-probes.ts'
import { HELD_FRAMES } from './wasm-live-held.ts'
import type { LiveResult } from './wasm-live-run.ts'

/** The name of the frame that the run keeps long after the end. It stands here because Node loads
 * this module itself, and the run's module only through Vite's runner. */
export const LAST_FRAME = 'final'

/** The turn at which each scene came first, for a run that names them. */
const turnsOf = (when: NonNullable<LiveResult['when']>): string =>
  `each scene’s first turn: ${Object.entries(when)
    .map(([scene, turn]) => `${scene} ${String(turn)}`)
    .join(', ')}`

const missingIn = (scenes: LiveResult['scenes']): string[] =>
  Object.entries(scenes).flatMap(([scene, count]) => (count === 0 ? [scene] : []))

/** The checks at the menus that could not compare something, by what they left out. */
function leftOut({ faintedStatuses }: LiveResult['parties']): string {
  return (
    `NOT COMPARED: the status and maximum HP of ${String(faintedStatuses)} fainted Pokémon, ` +
    'the form of a foe that fainted after it Mega Evolved or burst, and the parties after the last menu, which has ' +
    'no request'
  )
}

/** What a random battle's check left out besides, where it did (#258). */
function alsoLeftOut({ stale = 0 }: LiveResult['parties']): string[] {
  if (stale === 0) return []
  return [
    `NOT COMPARED either: ${String(stale)} times the HP or status of a slot that holds a ` +
      'disguise’s numbers',
  ]
}

/** Each held moment with its turn (#265), and what the run compared there. */
function stoodAt(stood: NonNullable<LiveResult['stood']>): string[] {
  const moments = stood.map(({ moment, turn }) => `${moment} at turn ${String(turn)}`)
  return [
    `held moments: ${moments.join(', ') || 'none'}`,
    `at each, the game stood ${String(HELD_FRAMES)} frames with no op played, and its parties and ` +
      'positions equalled the battle’s before the other side picked',
  ]
}

/** What the run played, what it compared, and what it could not. */
export function report({ scenes, parties, ...result }: LiveResult): string[] {
  const { menus, turns, winner, outcome, finishedAt } = result
  const missing = missingIn(scenes)
  return [
    `${String(turns)} turns, ${String(menus)} menus, ${JSON.stringify(scenes)}`,
    ...(missing.length === 0 ? [] : [`NOT IN THIS BATTLE: ${missing.join(', ')}`]),
    ...(result.when === undefined ? [] : [turnsOf(result.when)]),
    ...(result.stood === undefined ? [] : stoodAt(result.stood)),
    `the parties equal Showdown’s requests at all ${String(parties.menus)} menus: ` +
      `${String(parties.compared)} Pokémon by species, HP, maximum HP and status`,
    `the ${String(parties.positions)} positions on the field equal the requests’ too`,
    'a foe on the bench is compared with what the log last showed of it, not with its request (#261)',
    leftOut(parties),
    ...alsoLeftOut(parties),
    `the game’s outcome is ${outcome}, the simulator’s winner ${winner}; END at frame ${String(finishedAt)}`,
  ]
}

/** Throws when the battle held one of the run's scenes not once: the run proves less then. */
export function checkScenes(name: string, scenes: LiveResult['scenes']): void {
  const missing = missingIn(scenes)
  if (missing.length > 0) throw new Error(`${name}: the battle held no ${missing.join(', ')}`)
}

/** Throws when the frame long after the end is of one colour, as after a fade to black: in live play
 * the winner's trainer stays in the picture (#271). */
export function checkLastFrame(name: string, frames: ReadonlyMap<string, Frame>): void {
  const last = frames.get(LAST_FRAME)?.rgb
  if (last === undefined) throw new Error(`${name}: the run kept no last frame`)
  if (last.every((value, at) => value === last[at % 3])) {
    throw new Error(`${name}: the last frame is of one colour`)
  }
}
