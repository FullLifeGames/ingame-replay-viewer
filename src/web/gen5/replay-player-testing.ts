// What the specs of the Gen 5 page's player share: the test replay on invented numbers, a hook
// that keeps the plans queued and lets a spec end the run in hand, and the page at its play.
import JSON_OF from '../../../test/fixtures/replays/gen5ou-2718717830.json'
import { REPLAY_NUMBERS } from '../../gen5/backend/replay.fixtures'
import type { Bw2Numbers } from '../../gen5/bw2-numbers'
import { ENTRY, ROUTINE } from '../../gen5/direct-entry.fixtures'
import { STAGE } from '../../gen5/disc.fixtures'
import type { RunPlan, RunReport } from '../../gen5/hook'
import { SKIP } from '../../gen5/jump.fixtures'
import { pkmFormat } from '../../gen5/pkm-members'
import { loadReplay } from './replay-load'
import { type PlayerDeps, replayPlayer } from './replay-player'

// Invented numbers: two symbols, two adapter commands, an adapter state, the adapter's address
// in sAdapters and the frame of the mark battle. None comes from the game.
const ADAPTERS = 0x0213a5c0
export const ADAPTER = 0x022f4100
const CLIENT = 0x02004000
export const BATTLE_FRAME = 4321
const FORMAT = pkmFormat(REPLAY_NUMBERS)
const LAYOUTS = { ...ENTRY.layouts, ...FORMAT.pkm.layouts }
/** The fixture's party with room for the test replay's six Pokémon of the format's size. */
const PARTY = LAYOUTS.PokeParty
const ROOM = 6 * (LAYOUTS.PartyPkm?.size ?? 0)
export const NUMBERS = {
  ...REPLAY_NUMBERS,
  entry: {
    ...ENTRY,
    layouts: {
      ...LAYOUTS,
      PokeParty: PARTY && {
        ...PARTY,
        fields: { ...PARTY.fields, pkms: { offset: 0x10, size: ROOM } },
      },
    },
  },
  symbols: {
    sAdapters: { name: 'sAdapters', kind: 'bss', address: ADAPTERS, module: 'ov1' },
    sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
  },
  adapterCommands: { BTL_ACMD_SELECT_ACTION: 0x2e, BTL_ACMD_SERVER_CMD: 0x31 },
  adapterStates: { BTL_ADAPTER_STATE_IDLE: 0x07 },
  stage: STAGE,
  skip: SKIP,
} as unknown as Bw2Numbers

export const ID = 'gen5ou-2718717830'
export const LABEL = 'Gen 5 OU: isolatedstar vs abc2158 (2718717830)'
export const LOADED = loadReplay(JSON_OF, NUMBERS)
export const BLOCKS = LOADED.replay.blocks.length
export const CHOICE = { id: ID, label: LABEL, load: () => Promise.resolve(JSON_OF) }
/** The same replay as a Gen 5 LC battle, whose ID then gives a film set: OU has none (#222). */
const FILM_JSON = { ...JSON_OF, log: JSON_OF.log.replace('[Gen 5] OU', '[Gen 5] LC') }
export const FILM_LOADED = loadReplay(FILM_JSON, NUMBERS)
export const FILM_CHOICE = { ...CHOICE, load: () => Promise.resolve(FILM_JSON) }
export const MARKS = [
  { name: 'takeover', frame: 120 },
  { name: 'battle', frame: BATTLE_FRAME },
].map((mark) => ({ ...mark, pageFrame: mark.frame, wallMs: 0, stateBytes: 0, values: '' }))

/** A cover that lies over the game at once and notes what it did. */
const fakeCover = (did: string[], words: string[]): PlayerDeps['cover'] => ({
  draw: (said) => {
    did.push('draw')
    words.push(said)
    return Promise.resolve()
  },
  blank: (said) => {
    did.push('blank')
    words.push(said)
  },
  lift: () => {
    did.push('lift')
  },
  started: () => undefined,
  resume: () => {
    did.push('resume')
  },
})

/** A hook that keeps the plans queued and lets a spec end the run in hand. */
export function setup(more: Partial<PlayerDeps> = {}) {
  const plans: RunPlan[] = []
  const said: string[] = []
  const report: RunReport = { status: 'idle', frame: 0, step: 0, marks: [], watch: [], jumps: 0 }
  const listeners: ((report: RunReport) => void)[] = []
  const markListeners: ((name: string) => void)[] = []
  const covered: string[] = []
  const coverWords: string[] = []
  const endLines: string[] = []
  const ticks: { tick?: () => void; stopped: boolean } = { stopped: false }
  const deps: PlayerDeps = {
    hook: {
      queueRun: (plan) => {
        plans.push(plan)
        report.status = 'queued'
      },
      runReport: () => report,
      onRunEnd: (listener) => {
        listeners.push(listener)
      },
      onMark: (listener) => {
        markListeners.push(listener)
      },
    },
    client: () => CLIENT,
    cover: fakeCover(covered, coverWords),
    ended: (line) => {
      endLines.push(line)
    },
    read32: (address) => (address === ADAPTERS ? ADAPTER : 0),
    say: (text) => {
      said.push(text)
    },
    buildFiles: () => Promise.resolve({ numbers: NUMBERS, routine: ROUTINE }),
    disc: () => 'shown',
    repeat: (tick) => {
      ticks.tick = tick
      return () => {
        ticks.stopped = true
      }
    },
    ...more,
  }
  const player = replayPlayer(deps)
  const end = (status: 'done' | 'failed', failed?: string) => {
    report.status = status
    if (failed !== undefined) report.failed = failed
    for (const listener of listeners) listener(report)
  }
  const reach = (name: string) => {
    for (const listener of markListeners) listener(name)
  }
  return { player, plans, said, report, end, ticks, reach, covered, coverWords, endLines }
}

/** The page after the entry ended at the action menu, with the play queued. */
export async function playing(search = '', more: Partial<PlayerDeps> = {}) {
  const page = setup(more)
  await page.player.start(CHOICE, search)
  page.report.marks.push(...MARKS)
  page.end('done')
  return page
}

export const stepOf = (plan: RunPlan | undefined, kind: string, name: string) =>
  plan?.steps.findIndex((step) => step.kind === kind && 'name' in step && step.name === name) ?? -1
