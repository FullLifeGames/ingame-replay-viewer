// Helpers for the specs of live play on the Gen 5 page: a fake hook and main RAM, and a battle of
// @pkmn/sim that feeds the page the first player's messages. The numbers come in from the spec,
// which keeps its invented numbers under the typed-literal check.
import { LIVE_TEAMS, LiveGame } from '../../gen5/backend/live-testing'
import type { Bw2Numbers } from '../../gen5/bw2-numbers'
import { ROUTINE } from '../../gen5/direct-entry.fixtures'
import type { LiveChoice, RunPlan, RunReport } from '../../gen5/hook'
import { type LiveDeps, livePlayer } from './live-player'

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
  const hook: LiveDeps['hook'] = {
    queueRun: (plan) => {
      plans.push(plan)
      report.status = 'queued'
    },
    runReport: () => report,
    onRunEnd: (listener) => {
      listeners.push(listener)
    },
  }
  const end = (status: 'done' | 'failed' = 'done') => {
    report.status = status
    for (const listener of listeners) listener(report)
  }
  /** The run in hand reached its wait for the pick. */
  const atPick = () => {
    report.status = 'running'
    report.step = plans.at(-1)?.steps.findIndex((s) => s.kind === 'until' && s.name === 'pick') ?? 0
  }
  return { hook, plans, end, atPick }
}

/** A page with a fake hook and main RAM, and a battle of @pkmn/sim that feeds it p1's messages in
 * `room`. `chosen` holds each choice the page handed to `chose`. */
export function livePage(numbers: Bw2Numbers, room: string, addresses: LiveAddresses) {
  const { adapters, adapter, actions } = addresses
  const { hook, plans, end, atPick } = fakeHook()
  const said: string[] = []
  const chosen: LiveChoice[] = []
  const ram = new Map<number, number>([[adapters, adapter]])
  const live = livePlayer({
    hook,
    read: (address) => ram.get(address) ?? 0,
    say: (text) => {
      said.push(text)
    },
    buildFiles: () => Promise.resolve({ numbers, routine: ROUTINE }),
    chose: (choice) => {
      chosen.push(choice)
    },
  })
  const game = new LiveGame(LIVE_TEAMS)
  let fed = 0
  const feed = () => {
    for (const text of game.messages.p1.slice(fed)) live.receive(room, text)
    fed = game.messages.p1.length
  }
  /** The client answered with the action word `word` at the actions' address. */
  const answer = (word: number) => {
    ram.set(adapter + 0x0c, 8)
    ram.set(adapter + 0x10, actions)
    ram.set(actions + 4, word)
  }
  /** The client answered with `word`, and the run in hand ended. */
  const pick = (word: number) => {
    answer(word)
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
  return { live, plans, said, chosen, game, feed, end, atPick, answer, pick, turn, preview, ram }
}
