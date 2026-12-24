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

/** Chromium's words for a sound with no file behind it. */
const NO_SOUND = 'Failed to load because no supported source was found.'

/** A page error and the tab it came from, none when the browser names none. */
interface PageError<Tab> {
  readonly tab: Tab | undefined
  readonly showdown: boolean
  readonly message: string
}

/**
 * The errors that Showdown's client leaves for a sound it has no file for: its source at the pin
 * holds no `audio/` folder, and the client does not catch the failed play. Each sound that answered
 * 404 in a tab excuses one such error of that tab, in the Showdown tab alone.
 */
export class SilentSounds<Tab> {
  private readonly missing = new Map<Tab, number>()

  /** A 404 at `url`, asked for by `tab`. */
  answered404(tab: Tab, url: string): void {
    if (new URL(url).pathname.includes('/audio/')) this.missing.set(tab, this.left(tab) + 1)
  }

  /** Whether a 404 excuses the error; it is used up then. */
  excuses({ tab, showdown, message }: PageError<Tab>): boolean {
    if (tab === undefined || !showdown || message !== NO_SOUND || this.left(tab) === 0) return false
    this.missing.set(tab, this.left(tab) - 1)
    return true
  }

  private left(tab: Tab): number {
    return this.missing.get(tab) ?? 0
  }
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

/** What the battle may hold: a move, a Tera, a turn's switch, one after a faint or U-turn, the Bag
 * and a locked move that the page answers, and a pick that Showdown refuses. */
const SCENES = ['move', 'tera', 'switch', 'forced', 'bag', 'locked', 'refused'] as const
export type Scene = (typeof SCENES)[number]

/** The scenes the run saw with their counts, and by name the ones that did not come up. */
export function sceneLines(seen: ReadonlyMap<string, number>): string[] {
  const count = (scene: Scene) => seen.get(scene) ?? 0
  const came = SCENES.filter((scene) => count(scene) > 0)
  const missing = SCENES.filter((scene) => count(scene) === 0)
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
