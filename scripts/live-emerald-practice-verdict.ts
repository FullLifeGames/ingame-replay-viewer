// The verdict of the run through the add-on (scripts/live-emerald-practice.ts, #194): the winner in
// three places that know nothing of each other (the log Showdown's client holds, the page's line and
// the module's own outcome), what asked for a host off the machine, and the scenes the battle held.
// Each fault names what differs.
import { SAID } from '../src/web/practice/live-said.ts'
import type { Outcome } from '../src/web/wasm/reads.ts'
import { unexpectedRefusals } from './live-refused.ts'

/** The end of the battle as each place holds it. */
export interface Winners {
  /** The lines of the battle's log in Showdown's client. */
  readonly log: readonly string[]
  /** The page's line for the Showdown tab. */
  readonly line: string
  readonly outcome: Outcome
}

interface Names {
  readonly near: string
  readonly far: string
}

type End = keyof Names | 'tie'

const ENDS = ['near', 'far', 'tie'] as const satisfies readonly End[]
const OUTCOME_OF = { near: 'nearWon', far: 'farWon', tie: 'tie' } as const satisfies Record<
  End,
  Outcome
>

const said = (end: End | undefined, names: Names): string => {
  if (end === undefined) return 'nobody'
  return end === 'tie' ? 'a tie' : names[end]
}

/** The end Showdown's log holds, or why it holds none. */
function logEnd(log: readonly string[], { near, far }: Names): End | { fault: string } {
  const winner = log.flatMap((line) => /^\|win\|(.*)$/.exec(line)?.[1] ?? []).at(-1)
  if (winner === near) return 'near'
  if (winner === far) return 'far'
  if (winner !== undefined) return { fault: `Showdown’s log names ${winner}, neither player` }
  return log.some((line) => /^\|tie(?:\||$)/.test(line))
    ? 'tie'
    : { fault: 'Showdown’s log names no winner' }
}

/** Each place that names another winner than Showdown's log. */
export function winnerFaults({ log, line, outcome }: Winners, names: Names): string[] {
  const truth = logEnd(log, names)
  if (typeof truth !== 'string') return [truth.fault]
  const lines: Record<End, string> = {
    near: SAID.won(names.near),
    far: SAID.won(names.far),
    tie: SAID.tie,
  }
  const places = {
    'the page': ENDS.find((end) => lines[end] === line),
    'the module': ENDS.find((end) => OUTCOME_OF[end] === outcome),
  }
  return Object.entries(places).flatMap(([place, end]) =>
    end === truth
      ? []
      : [`${place} names ${said(end, names)}, Showdown’s log ${said(truth, names)}`],
  )
}

/** The addresses of `seen` off `origins`, each once. A socket counts by its host. */
export function strayRequests(seen: Iterable<string>, origins: readonly string[]): string[] {
  const hosts = new Set(origins.map((origin) => new URL(origin).host))
  const isOurs = (url: string) =>
    url.startsWith('blob:') || url.startsWith('data:') || hosts.has(new URL(url).host)
  return [...new Set(seen)].filter((url) => !isOurs(url))
}

/** A Team Preview pick: the player makes it in the Showdown tab, so the page never holds it. */
const TEAM_PICK = '/choose team '
const CHOOSE = '/choose '

/**
 * Where the `/choose` commands the Showdown tab sent differ from the choices the page handed out,
 * in order, the pick made in the tab itself left out.
 */
export function pickFaults(sent: readonly string[], handed: readonly string[]): string[] {
  const got = sent.filter((text) => !text.startsWith(TEAM_PICK))
  const choices = got.map((text) => text.slice(CHOOSE.length))
  const at = Array.from({ length: Math.max(choices.length, handed.length) }, (_, place) => place)
  return at.flatMap((place) =>
    choices[place] === handed[place]
      ? []
      : [
          `pick ${String(place + 1)}: Showdown got ${choices[place] ?? 'none'}, ` +
            `the page handed out ${handed[place] ?? 'none'}`,
        ],
  )
}

/** What the run's browser and its Showdown server asked for, and each page's errors. */
export interface RunTraffic {
  /** Requests and sockets the tabs' guard ended (e2e/live-tabs.ts). */
  readonly aborted: readonly string[]
  /** Requests and sockets off the pages' origins, by the browser's own list. */
  readonly stray: readonly string[]
  /** The lines of the Showdown server's guard (scripts/live-guard.ts). */
  readonly refused: readonly string[]
  readonly pageErrors: readonly string[]
  /** The Emerald page's requests with a body, of another method or off its origin. */
  readonly page: readonly string[]
}

/** Each way the run's traffic fails it, by name. */
export function runFaults({ aborted, stray, refused, pageErrors, page }: RunTraffic): string[] {
  const lists = {
    'the tabs asked for': aborted,
    'a request left the pages’ origins:': stray,
    'the Showdown server asked for': unexpectedRefusals(refused),
    'a page error:': pageErrors,
    'the Emerald page:': page,
  }
  return Object.entries(lists).flatMap(([what, each]) => each.map((one) => `${what} ${one}`))
}

/** The gimmicks beside Tera that a run picks in the game (#252), each with its line of the log and
 * its name. */
const GIMMICK_LINES = {
  mega: { line: /^\|-mega\|p1/, said: 'a Mega Evolution' },
  zmove: { line: /^\|-zpower\|p1/, said: 'a Z-Move' },
  max: { line: /^\|-start\|p1[a-c]: [^|]*\|Dynamax(?:\||$)/, said: 'a Dynamax' },
} as const
export type PickedGimmick = keyof typeof GIMMICK_LINES

export const isPicked = (gimmick: string | undefined): gimmick is PickedGimmick =>
  gimmick !== undefined && Object.hasOwn(GIMMICK_LINES, gimmick)

/** Whether the battle's log shows the gimmick on the player's side. */
export const gimmickShown = (gimmick: PickedGimmick, log: readonly string[]): boolean =>
  log.some((line) => GIMMICK_LINES[gimmick].line.test(line))

/** A run of a format with gimmicks must pick one in the game, and the log must show each. */
export function gimmickFaults(
  wanted: readonly PickedGimmick[],
  seen: ReadonlyMap<string, number>,
  log: readonly string[],
): string[] {
  const picked = wanted.filter((gimmick) => (seen.get(gimmick) ?? 0) > 0)
  if (wanted.length > 0 && picked.length === 0) {
    const names = wanted.map((gimmick) => GIMMICK_LINES[gimmick].said).join(' or ')
    return [`the run picked no gimmick in the game, not ${names}`]
  }
  return picked.flatMap((gimmick) =>
    gimmickShown(gimmick, log)
      ? []
      : [`the game picked ${GIMMICK_LINES[gimmick].said}, and the battle’s log lacks it`],
  )
}

/** What the battle may hold: a move, a Tera, a turn's switch, one after a faint or U-turn, the Bag
 * and a locked move that the page answers, and a pick that Showdown refuses. */
const SCENES = ['move', 'tera', 'switch', 'forced', 'bag', 'locked', 'refused'] as const
/** A double's own: B back to the first Pokémon, and two forced switches at once (#251). */
const DOUBLE_SCENES = ['back', 'forced two'] as const
export type Scene = (typeof SCENES)[number] | (typeof DOUBLE_SCENES)[number] | PickedGimmick

/** The scenes the run saw with their counts, and by name the ones that did not come up. */
export function sceneLines(
  seen: ReadonlyMap<string, number>,
  doubles = false,
  gimmicks: readonly PickedGimmick[] = [],
): string[] {
  const count = (scene: Scene) => seen.get(scene) ?? 0
  const played: readonly Scene[] = doubles ? [...SCENES, ...DOUBLE_SCENES] : SCENES
  const all: readonly Scene[] = [...played, ...gimmicks]
  const came = all.filter((scene) => count(scene) > 0)
  const missing = all.filter((scene) => count(scene) === 0)
  return [
    `scenes: ${came.map((scene) => `${scene} ${String(count(scene))}`).join(', ')}`,
    ...(missing.length === 0 ? [] : [`NOT IN THIS BATTLE: ${missing.join(', ')}`]),
  ]
}

/** The run's last line: a short run (`--turns`) that found no fault compared no winner, so it
 * does not say "passed". */
export function verdictLine(
  faults: readonly string[],
  turns: number | undefined,
  took: string,
): string {
  if (faults.length > 0) return `FAILED in ${took} min`
  if (turns !== undefined) {
    return `short run ended after ${String(turns)} turns; no winner compared, in ${took} min`
  }
  return `passed in ${took} min`
}
