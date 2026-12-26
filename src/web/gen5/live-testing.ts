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
import { MENU_NUMBERS } from '../../gen5/menu.fixtures'
import { pkmFormat } from '../../gen5/pkm-members'
import { battleWords, memoryOf, SERVER_STEP } from './live-battle-testing'
import { type LiveDeps, livePlayer } from './live-player'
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
  }
  const end = (status: 'done' | 'failed' = 'done') => {
    report.status = status
    for (const listener of listeners) listener(report)
  }
  /** The run in hand reached its wait for the pick, and the hook says so. */
  const atPick = () => {
    report.status = 'running'
    report.step = plans.at(-1)?.steps.findIndex((s) => s.kind === 'until' && s.name === 'pick') ?? 0
    for (const listener of waiting) listener(report)
  }
  return { hook, plans, end, atPick }
}

/** The kinds and names of `plan`'s steps, such as `write hold`. */
export const planNames = (plan: RunPlan | undefined) =>
  plan?.steps.flatMap((step) => ('name' in step ? [`${step.kind} ${step.name}`] : [])) ?? []

/** The line above the game and the game's pause, as the page's deps. */
function pageLines() {
  let shown = ''
  let halted = 0
  return {
    above: (next: string) => {
      shown = next
    },
    halt: () => {
      halted += 1
    },
    /** The line above the game now. */
    line: () => shown,
    halts: () => halted,
  }
}

/** What a spec sets beside the numbers: the page's option for the disc, and the battle's teams and
 * format. */
interface PageOptions extends Partial<Pick<LiveDeps, 'disc' | 'words' | 'picksElsewhere'>> {
  readonly teams?: Readonly<Record<'p1' | 'p2', ReturnType<typeof setOf>[]>>
  readonly format?: string
}

/** A page with a fake hook and main RAM, and a battle of @pkmn/sim that feeds it p1's messages in
 * `room`. `chosen` holds each choice the page handed to `chose`; `more` sets the rest. */
export function livePage(
  numbers: Bw2Numbers,
  room: string,
  addresses: LiveAddresses,
  { disc = () => 'shown', words, picksElsewhere, teams = LIVE_TEAMS, format }: PageOptions = {},
) {
  const { adapters, adapter, actions } = addresses
  const { hook, plans, end, atPick } = fakeHook()
  const said: string[] = []
  const chosen: LiveChoice[] = []
  const listed: NotShownList[] = []
  const lines = pageLines()
  const ram = new Map<number, number>([[adapters, adapter], ...battleWords(numbers)])
  const live = livePlayer({
    hook,
    ...memoryOf(ram),
    say: (text) => {
      said.push(text)
    },
    buildFiles: () => Promise.resolve({ numbers, routine: ROUTINE }),
    chose: (choice) => {
      chosen.push(choice)
    },
    halt: lines.halt,
    above: lines.above,
    disc,
    ...(words && { words }),
    ...(picksElsewhere && { picksElsewhere }),
    notShown: (list) => void listed.push(list),
  })
  const game = new LiveGame(teams, format)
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
  const { line, halts } = lines
  const page = { live, plans, said, chosen, game, feed, end, atPick, answer, pick, turn, preview }
  return { ...page, ram, line, halts, listed }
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
