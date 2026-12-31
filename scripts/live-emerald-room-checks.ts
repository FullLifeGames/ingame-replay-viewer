// What the run with the real Emerald in Showdown's battle room judges (#248): its checks for the
// report (live-room-report.ts), each pick against the server's log, the lines of the frame, and the
// sound over a time of listening. Pure.
import { MIXER_RATE } from '../src/web/wasm/protocol.ts'
import { type Made, saidOf, type Shown, standing } from './live-room-log.ts'
import { RELOAD_CHECKS } from './live-room-reload.ts'

/** Each check by its name, with the sentence the report says. */
export const EMERALD_CHECKS = {
  menu: 'the game reaches its first menu in the frame, in the same tab, after one press',
  loads: 'the frame loads its page once per battle',
  move: 'a move by the keys stands in the server’s log as made',
  switch: 'a switch by the keys stands in the server’s log as made',
  showdown: 'a pick on Showdown’s own button stands, and no pick of the game goes out',
  away: '"Back to Showdown’s view" shows the scene',
  back: '"Back to Emerald" shows the game a turn further',
  words: 'no line of the frame names a tab or what a tab of our page has alone',
  sound: 'the game’s sound runs, is not silent, loses nothing and is written at 1x',
  secure: 'over https the frame is a secure context and has its sound',
  end: 'the game says the end',
  close: '"Close the game" closes it, and Showdown’s view stands as before',
  second:
    'a second battle starts at the press and reaches its first pick, with no question for the file',
  errors: 'neither window throws an error',
  requests: 'no request leaves the servers of the run',
  store: 'nothing stays in the script manager’s store',
  aimed: 'in a double, an aimed move by the keys hits the foe’s side',
  tera: 'in a double, Terastallization by the keys happens at the Pokémon that picked it',
  gimmick: 'a Mega Evolution, a Z-Move or a Dynamax by the keys stands in the server’s log',
  request: 'at each menu of a whole battle Showdown’s request holds the party of its first one',
  parties: 'at each menu of a whole battle the game holds both parties as Showdown does',
  turns: 'the game made a pick in every turn of a whole battle',
  picks: 'each pick of a whole battle stands in the server’s log as made',
  winner: 'the page and the game name the winner of the server’s log',
  ...RELOAD_CHECKS,
  reloadWords:
    'on the way the status line says that Emerald catches up, and the turn stands in the game’s place',
  reloadSilent: 'on the way the game writes no sound',
  reloadGame: 'a pick by the keys after the reload stands in the server’s log',
  pickedWay:
    'on the way the status line says that the pick made on Showdown before the reload stands',
  pickedMenu: 'at the turn’s menu the line says so and that a pick there replaces it',
  pickedPlayed: 'the turn plays the pick made on Showdown before the reload',
  larger:
    'at 1600 x 900 the picture stands at three of the screen’s pixels to each of the game’s, and ' +
    'each block of that many holds one colour on a screenshot',
  smaller: '"Smaller" brings today’s picture back, and "Larger" the larger one',
  heldKo: 'the game plays the knock-out and stands at it while Blue picks',
  heldWords: 'the bar says the wait once the game stands, and not while the move plays',
  heldNext: 'after Blue’s pick the next menu opens, the line is gone and both parties match',
  heldReload:
    'after a reload at such a wait the game comes to the same picture and line, while Blue still picks',
  heldReloadNext: 'after Blue’s pick the reloaded game opens the next menu with both parties',
} as const

export type EmeraldCheck = keyof typeof EMERALD_CHECKS

/** The checks that a double's run alone makes. */
const DOUBLE_CHECKS: ReadonlySet<EmeraldCheck> = new Set(['aimed', 'tera'])

/** The checks that a whole battle's run alone makes (#258). */
const WHOLE_ONLY: ReadonlySet<EmeraldCheck> = new Set([
  'request',
  'parties',
  'turns',
  'picks',
  'winner',
])

/** The checks of a whole battle's run. */
export const WHOLE_CHECKS: readonly EmeraldCheck[] = [
  'menu',
  'loads',
  'request',
  'parties',
  'turns',
  'picks',
  'winner',
  'words',
  'end',
  'close',
  'errors',
  'requests',
  'store',
]

/** The checks that a run with a reload alone makes (#260). */
const RELOAD_ONLY: readonly EmeraldCheck[] = [
  ...(Object.keys(RELOAD_CHECKS) as (keyof typeof RELOAD_CHECKS)[]),
  'reloadWords',
  'reloadSilent',
  'reloadGame',
]

/** The checks of the larger frame, which the runs with a reload make at their first menu (#268). */
const LARGE_ONLY = ['larger', 'smaller'] as const

/** The checks of a run with a reload. */
export const RELOAD_RUN: readonly EmeraldCheck[] = [
  'menu',
  'loads',
  ...LARGE_ONLY,
  ...RELOAD_ONLY,
  'showdown',
  'away',
  'back',
  'words',
  'end',
  'close',
  'errors',
  'requests',
  'store',
]

/** The checks that a pick before the reload alone makes (#270). */
const PICKED_ONLY = ['pickedWay', 'pickedMenu', 'pickedPlayed'] as const

/** The checks of a run with a reload and a pick before it: the standing pick in place of the one
 * made on the way, and its line in place of the line of the catch-up. */
export const PICKED_RUN: readonly EmeraldCheck[] = [
  ...RELOAD_RUN.filter((name) => name !== 'reloadPick' && name !== 'reloadWords'),
  ...PICKED_ONLY,
]

/** The checks that the run at held knock-outs alone makes (#265). */
const HELD_ONLY = [
  'heldKo',
  'heldWords',
  'heldNext',
  'heldReload',
  'heldReloadNext',
] as const satisfies readonly EmeraldCheck[]

/** The checks of that run. */
export const HELD_RUN: readonly EmeraldCheck[] = [
  'menu',
  'loads',
  ...HELD_ONLY,
  'words',
  'end',
  'close',
  'errors',
  'requests',
  'store',
]

/** What a format's battle can show: Terastallization, and the gimmicks beside it (#252). */
export interface Offers {
  readonly tera: boolean
  readonly gimmicks: readonly string[]
}

/** The checks of a whole battle of a format with these gimmicks: Gen 8's must hold a Dynamax that
 * the game picked (#259). */
export const wholeChecks = (gimmicks: Offers['gimmicks']): readonly EmeraldCheck[] =>
  gimmicks.includes('max') ? [...WHOLE_CHECKS, 'gimmick'] : WHOLE_CHECKS

export function wantedChecks(
  https: boolean,
  doubles = false,
  { tera, gimmicks }: Offers = { tera: true, gimmicks: [] },
): EmeraldCheck[] {
  const unwanted: ReadonlySet<EmeraldCheck> = new Set([
    ...WHOLE_ONLY,
    ...RELOAD_ONLY,
    ...HELD_ONLY,
    ...PICKED_ONLY,
    ...LARGE_ONLY,
    ...(https ? [] : (['secure'] as const)),
    ...(doubles ? [] : DOUBLE_CHECKS),
    // A run's leads hold the Mega Stone or the Z-Crystal and take it first, so no Tera is planned.
    ...(tera && gimmicks.length === 0 ? [] : (['tera'] as const)),
    ...(gimmicks.length > 0 ? [] : (['gimmick'] as const)),
  ])
  return (Object.keys(EMERALD_CHECKS) as EmeraldCheck[]).filter((name) => !unwanted.has(name))
}

export interface PickVerdict {
  /** `unseen`: no line can show the pick, so the run picks again. */
  readonly verdict: 'found' | 'unseen' | 'fault'
  readonly saw: string
}

/** The pick `made` against what the server's log shows of it. */
export function pickVerdict(made: Made, shown: Shown | undefined): PickVerdict {
  const pick = saidOf(made)
  if (shown === undefined)
    return { verdict: 'fault', saw: `the server’s log lacks the pick ${pick}` }
  const how = standing(made, shown)
  if (how === 'as made') return { verdict: 'found', saw: pick }
  if (how === 'unseen') return { verdict: 'unseen', saw: `${pick}: ${saidOf(shown)}` }
  return {
    verdict: 'fault',
    saw: `the pick was ${pick}, the server’s log shows ${saidOf(shown)}`,
  }
}

/** A tab of the browser, or what our page has in a tab of its own alone. */
const TAB_WORDS = /\btabs?\b|Join my battle|Reload the page|link below/i

export const tabLines = (lines: Iterable<string>): string[] =>
  [...lines].filter((line) => TAB_WORDS.test(line))

/** The sound's part of the run's status (`hookStatus`, src/web/wasm/run.ts). */
export interface SoundStatus {
  readonly written: number
  readonly read: number
  readonly overruns: number
  readonly skipped: number
  readonly underruns: number
  readonly rms: number
  readonly rate?: number | undefined
  readonly state?: string | undefined
  readonly silence?: { readonly reason: string } | undefined
}

/** One look at a running game. */
export interface SoundSample {
  readonly ms: number
  readonly frame: number
  readonly audio: SoundStatus
}

/** A time of listening: the counts between its first look and its last, the loudest RMS, and the
 * state at the end. */
export interface Figures extends Omit<SoundStatus, 'silence'> {
  readonly seconds: number
  readonly fps: number
  /** The samples written a second, in the mixer's own, left and right counted. */
  readonly writtenRate: number
  readonly silence: string | undefined
}

export function figuresOf(samples: readonly SoundSample[]): Figures {
  const [first, last] = [samples[0], samples.at(-1)]
  if (first === undefined || last === undefined || last.ms <= first.ms)
    throw new Error('a time of listening takes two looks')
  const seconds = (last.ms - first.ms) / 1000
  // The counters of the ring are words of 32 bits.
  const between = (of: (one: SoundStatus) => number) => (of(last.audio) - of(first.audio)) >>> 0
  const written = between((one) => one.written)
  const { rate, state, silence } = last.audio
  return {
    seconds,
    fps: (last.frame - first.frame) / seconds,
    written,
    read: between((one) => one.read),
    underruns: between((one) => one.underruns),
    skipped: between((one) => one.skipped),
    overruns: between((one) => one.overruns),
    writtenRate: written / seconds / (2 * MIXER_RATE),
    rms: Math.max(...samples.map(({ audio }) => audio.rms)),
    rate,
    state,
    silence: silence?.reason,
  }
}

export function figureLine(way: string, figures: Figures): string {
  const { seconds, fps, written, writtenRate, read, underruns, skipped, overruns, rms } = figures
  return (
    `${way}: ${fps.toFixed(1)} frames a second over ${seconds.toFixed(0)} s; ` +
    `written ${String(written)} (${writtenRate.toFixed(3)} of the mixer’s rate), ` +
    `read ${String(read)}, dry spells ${String(underruns)}, skipped ${String(skipped)}, ` +
    `overruns ${String(overruns)}, RMS ${rms.toFixed(4)}, ` +
    `${String(figures.rate ?? 'no')} Hz, ${figures.state ?? 'no audio context'}`
  )
}

/** How far the written rate may lie from 1x: the band of the module's browser runs. */
const RATE = { low: 0.95, high: 1.05 }
/** The faults of the sound, or why this machine cannot judge it: a browser without a sound output
 * keeps its audio context suspended, after a click too. */
export function soundVerdict(figures: Figures): { faults: string[] } | { open: string } {
  const { silence, state, rms, overruns, writtenRate } = figures
  if (silence !== undefined) return { open: `the run has no sound: ${silence}` }
  if (state !== 'running') {
    return {
      open: `the audio context is ${state ?? 'missing'}, so this machine gave the browser no sound output`,
    }
  }
  const faults: string[] = []
  if (rms === 0) faults.push('the samples are silent')
  if (overruns > 0) faults.push(`the ring overran ${String(overruns)} samples`)
  if (writtenRate < RATE.low || writtenRate > RATE.high) {
    faults.push(`the game wrote its sound at ${writtenRate.toFixed(3)} of the mixer’s rate`)
  }
  return { faults }
}
