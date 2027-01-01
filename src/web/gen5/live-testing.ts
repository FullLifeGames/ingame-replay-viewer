// Helpers for the specs of live play on the Gen 5 page: a fake hook and main RAM, and a battle of
// @pkmn/sim that feeds the page the first player's messages. The numbers come in from the spec,
// which keeps its invented numbers under the typed-literal check.
import { LIVE_TEAMS, LiveGame, type setOf } from '../../gen5/backend/live-testing'
import { REPLAY_NUMBERS } from '../../gen5/backend/replay.fixtures'
import { BATTLE } from '../../gen5/battle-mons.fixtures'
import type { Bw2Numbers, Bw2Symbol } from '../../gen5/bw2-numbers'
import { ENTRY, ROUTINE } from '../../gen5/direct-entry.fixtures'
import type { RunPlan, RunReport } from '../../gen5/hook'
import type { LiveChoice } from '../../live/choice'
import { SKIP } from '../../gen5/jump.fixtures'
import { MENU_NUMBERS } from '../../gen5/menu.fixtures'
import { pkmFormat } from '../../gen5/pkm-members'
import { battleWords, memoryOf, procActionAt, SERVER_STEP } from './live-battle-testing'
import { type LiveDeps, livePlayer } from './live-hook'
import { sceneryOption } from './scenery-option'
import type { NotShownList } from '../not-shown-parts'

const LAYOUTS = { ...ENTRY.layouts, ...pkmFormat(REPLAY_NUMBERS).pkm.layouts }
const PARTY = LAYOUTS.PokeParty
/** The fixtures' party with room for six Pokémon of the fixtures' layout. */
const pkms = PARTY?.fields.pkms && {
  ...PARTY.fields.pkms,
  size: 6 * (LAYOUTS.PartyPkm?.size ?? 0),
}

/** The fixtures' numbers for live play: the replay's and the menu's, the entry's with a party of
 * six, and the spec's own `symbols`. */
export function liveNumbers(symbols: Record<string, Bw2Symbol>): Bw2Numbers {
  return {
    ...REPLAY_NUMBERS,
    ...MENU_NUMBERS,
    battle: { ...BATTLE, ...REPLAY_NUMBERS.battle, ...MENU_NUMBERS.battle },
    serverCommands: { ...REPLAY_NUMBERS.serverCommands, ...MENU_NUMBERS.serverCommands },
    commandFormats: { ...REPLAY_NUMBERS.commandFormats, ...MENU_NUMBERS.commandFormats },
    entry: {
      ...ENTRY,
      layouts: {
        ...LAYOUTS,
        PokeParty: PARTY && { ...PARTY, fields: { ...PARTY.fields, pkms } },
      },
    },
    skip: SKIP,
    symbols: { ...symbols, BattleServer_ProcSelectAction: SERVER_STEP },
  } as unknown as Bw2Numbers
}

/** The spec's invented addresses: sAdapters, the player's adapter in it, the client's actions. */
export interface LiveAddresses {
  readonly adapters: number
  readonly adapter: number
  readonly actions: number
}

/** A hook that queues runs and ends them when the spec says. */
function fakeHook() {
  const plans: RunPlan[] = []
  const report: RunReport = { status: 'idle', frame: 0, step: 0, marks: [], watch: [], jumps: 0 }
  const listeners: ((report: RunReport) => void)[] = []
  const waiting: ((report: RunReport) => void)[] = []
  const marking: ((name: string) => void)[] = []
  const hook: LiveDeps['hook'] = {
    queueRun: (plan) => {
      plans.push(plan)
      report.status = 'queued'
    },
    runReport: () => report,
    onRunEnd: (listener) => {
      listeners.push(listener)
    },
    onUntil: (listener) => {
      waiting.push(listener)
    },
    onMark: (listener) => {
      marking.push(listener)
    },
  }
  const end = (status: 'done' | 'failed' = 'done') => {
    report.status = status
    for (const listener of listeners) listener(report)
  }
  /** The run in hand reached its wait `name`, and the hook says so. */
  const until = (name: string) => {
    report.status = 'running'
    report.step = plans.at(-1)?.steps.findIndex((s) => s.kind === 'until' && s.name === name) ?? 0
    for (const listener of waiting) listener(report)
  }
  const atPick = () => {
    until('pick')
  }
  /** The game ran `count` frames. */
  const frames = (count: number) => {
    report.frame += count
  }
  const reach = (name: string) => {
    for (const listener of marking) listener(name)
  }
  return { hook, plans, end, until, atPick, frames, reach }
}

/** The kinds and names of `plan`'s steps, such as `write hold`. */
export const planNames = (plan: RunPlan | undefined) =>
  plan?.steps.flatMap((step) => ('name' in step ? [`${step.kind} ${step.name}`] : [])) ?? []

/** What the page shows and does as its deps, and what of it a spec reads: the lines said, the line
 * above the game, the lists, the pauses, and the cover's words with a `lift` for each time it goes. */
function pageLines() {
  let shown = ''
  let halted = 0
  const said: string[] = []
  const listed: NotShownList[] = []
  const covered: string[] = []
  const deps = {
    say: (text: string) => void said.push(text),
    above: (next: string) => {
      shown = next
    },
    halt: () => {
      halted += 1
    },
    notShown: (list: NotShownList) => void listed.push(list),
    picture: () => Promise.reject(new Error('the spec has no picture')),
    cover: {
      draw: (over: string) => Promise.resolve(void covered.push(over)),
      blank: (over: string) => void covered.push(over),
      lift: () => void covered.push('lift'),
    },
  }
  return { deps, said, listed, covered, line: () => shown, halts: () => halted }
}

/** A browser's storage over a map, for an option of the page's. */
export function memoryStore() {
  const items = new Map<string, string>()
  return () => ({
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  })
}

/** What a spec sets beside the numbers: the page's option for the disc, and the battle's teams,
 * format and seed. */
interface PageOptions extends Partial<
  Pick<
    LiveDeps,
    | 'disc'
    | 'words'
    | 'picksElsewhere'
    | 'kept'
    | 'asksFile'
    | 'scenery'
    | 'cover'
    | 'picture'
    | 'shelf'
    | 'above'
  >
> {
  readonly teams?: Readonly<Record<'p1' | 'p2', ReturnType<typeof setOf>[]>>
  readonly format?: string
  readonly seed?: ConstructorParameters<typeof LiveGame>[2]
}

/** A page with a fake hook and main RAM, and a battle of @pkmn/sim that feeds it p1's messages in
 * `room`. `chosen` holds each choice the page handed to `chose`; `more` sets the rest. */
export function livePage(
  numbers: Bw2Numbers,
  room: string,
  addresses: LiveAddresses,
  { disc = () => 'shown', kept, teams = LIVE_TEAMS, format, seed, ...own }: PageOptions = {},
) {
  const scenery = sceneryOption(memoryStore())
  const { adapters, adapter, actions } = addresses
  const { hook, plans, end, until, atPick, frames, reach } = fakeHook()
  const chosen: LiveChoice[] = []
  const { deps, ...lines } = pageLines()
  const ram = new Map<number, number>([
    [adapters, adapter],
    [procActionAt(numbers), actions],
    ...battleWords(numbers),
  ])
  const live = livePlayer({
    hook,
    ...memoryOf(ram),
    ...deps,
    buildFiles: () => Promise.resolve({ numbers, routine: ROUTINE }),
    chose: (choice) => {
      chosen.push(choice)
    },
    disc,
    scenery,
    ...own,
    kept,
  })
  const game = new LiveGame(teams, format, seed)
  let fed = 0
  const feed = () => {
    for (const text of game.messages.p1.slice(fed)) live.receive(room, text)
    fed = game.messages.p1.length
  }
  /** The client answered with the action words `words` from the actions' address on. */
  const answer = (...words: number[]) => {
    ram.set(adapter + 0x0c, 8 * words.length)
    ram.set(adapter + 0x10, actions)
    for (const [at, word] of words.entries()) ram.set(actions + 8 * at + 4, word)
  }
  /** The client answered with `words`, and the run in hand ended. */
  const pick = (...words: number[]) => {
    answer(...words)
    end()
  }
  const turn = (p1: string, p2 = 'move 1') => {
    game.battle.choose('p1', p1)
    game.battle.choose('p2', p2)
    game.battle.sendUpdates()
    feed()
  }
  const preview = () => {
    for (const player of ['p1', 'p2'] as const) game.battle.choose(player, 'team 1')
    game.battle.sendUpdates()
    feed()
  }
  const page = { live, plans, chosen, game, feed, end, atPick, answer, pick, turn, preview }
  return { ...page, ...lines, ram, reach, until, frames }
}

/** A page during the entry: the build files loaded, the dump picked and the battle ready. */
export async function enteringPage(
  numbers: Bw2Numbers,
  room: string,
  addresses: LiveAddresses,
  more: PageOptions = {},
) {
  const page = livePage(numbers, room, addresses, more)
  if (!(await page.live.load())) throw new Error('the build files did not load')
  page.feed()
  page.preview()
  let started = 0
  page.live.picked(() => {
    started += 1
  })
  return { ...page, started: () => started }
}
