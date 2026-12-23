import { describe, expect, it } from 'vitest'

import { writtenMon } from './backend/party-mon.ts'
import { GEN5_REPLAY_VERSION, type Gen5Replay } from './backend/replay.ts'
import { REPLAY_NUMBERS } from './backend/replay.fixtures.ts'
import { battleRefs } from './battle-check.ts'
import type { Bw2Numbers } from './bw2-numbers.ts'
import { ENTRY, ROUTINE } from './direct-entry.fixtures.ts'
import { DRAWN_LINE, stageChecks } from './disc.ts'
import { STAGE } from './disc.fixtures.ts'
import { GAUGE } from './hp-numbers.fixtures.ts'
import { SHOWN_LINE } from './hp-numbers.ts'
import { type MacroStep, macroPlayer } from './macro.ts'
import { pkmFormat } from './pkm-members.ts'
import { BLOCK_LIMIT, HP_BEFORE, replayEntry, replayPlan } from './replay-plan.ts'
import {
  againRun,
  entryRun,
  MOMENT_GAP,
  momentStart,
  playerAdapter,
  playRun,
} from './replay-run.ts'
import { FALLBACK_CLASS } from './trainer-class.ts'

// Invented numbers: two symbols, two adapter commands, an adapter state, the adapter's address
// in sAdapters and the frame of the mark battle. None comes from the game.
const ADAPTERS = 0x0213a5c0
const ADAPTER = 0x022f4100
const BATTLE_FRAME = 4321
const FORMAT = pkmFormat(REPLAY_NUMBERS)
const NUMBERS = {
  ...REPLAY_NUMBERS,
  // The entry's party layouts taken from the format's fixture, which the sealed Pokémon fit.
  entry: { ...ENTRY, layouts: { ...ENTRY.layouts, ...FORMAT.pkm.layouts } },
  symbols: {
    sAdapters: { name: 'sAdapters', kind: 'bss', address: ADAPTERS, module: 'ov1' },
    sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
  },
  adapterCommands: { BTL_ACMD_SELECT_ACTION: 0x2e, BTL_ACMD_SERVER_CMD: 0x31 },
  adapterStates: { BTL_ADAPTER_STATE_IDLE: 0x07 },
  stage: STAGE,
} as unknown as Bw2Numbers

const mon = (species: string, ability: string) =>
  writtenMon(
    {
      species,
      name: species,
      nicknamed: false,
      level: 50,
      gender: 'M',
      shiny: false,
      nature: 'Hardy',
      ability,
      moves: ['Tackle'],
    },
    { ot: { name: 'Ann', id: 0, gender: 0 }, salt: 0, format: FORMAT, forms: REPLAY_NUMBERS.forms },
  )

const REPLAY: Gen5Replay = {
  version: GEN5_REPLAY_VERSION,
  pin: NUMBERS.pokebw2.commit,
  style: 'single',
  trainers: { player: 'Alice', opponent: 'Bob' },
  opponentClass: FALLBACK_CLASS,
  background: 'castelia_city',
  hpNumbers: 'hidden',
  parties: { player: [mon('Oshawott', 'Torrent')], opponent: [mon('Oshawott', 'Torrent')] },
  blocks: [
    { name: 'b1', lines: [9], commands: [{ command: 'SC_UPDATE_HP_GAUGE', args: [1] }] },
    { name: 'b2', lines: [12, 13], commands: [{ command: 'SC_MOVE_MSG', args: [2, 89] }] },
  ],
  fallbacks: [],
  dropped: [],
}

/** A main RAM that holds the adapter's address in sAdapters and nothing else. */
const read32 = (address: number) => (address === ADAPTERS ? ADAPTER : 0)

const MARKS = [
  { name: 'takeover', frame: 120 },
  { name: 'battle', frame: BATTLE_FRAME - 50 },
  { name: 'battle-start', frame: BATTLE_FRAME - 10 },
  { name: 'battle', frame: BATTLE_FRAME },
]

/** The frame marks one `until` step gives while its checks never hold, to its limit. */
function frameMarks(step: MacroStep): string[] {
  const player = macroPlayer([step])
  const marks: string[] = []
  for (let frame = 0; frame < 4000; frame += 1) {
    const input = player.next(() => 0)
    marks.push(...input.marks)
    if (input.done) break
  }
  return marks
}

const untilOf = (steps: readonly MacroStep[], name: string) => {
  const step = steps.find((each) => each.kind === 'until' && each.name === name)
  if (step === undefined) throw new Error(`no until step ${name}`)
  return step
}

// Scene: the page starts the same direct entry as the run script, so a run on the page and a run
// of scripts/gen5-replay.ts reach the battle by the same steps.
describe('entryRun', () => {
  it("plays replayEntry's steps from boot with the battle's checks and watches", () => {
    const refs = battleRefs(NUMBERS)
    const entry = replayEntry(REPLAY, {
      entry: NUMBERS.entry,
      routine: ROUTINE,
      format: FORMAT,
      checks: refs.checks,
      pin: NUMBERS.pokebw2.commit,
      gauge: GAUGE,
    })
    const { plan, notes, hpNumbers } = entryRun(REPLAY, NUMBERS, ROUTINE)
    expect(plan).toEqual({
      steps: entry.steps,
      startFrame: 0,
      watch: [...entry.watch, ...refs.watch],
      stateMarks: [],
      keepMarks: ['park'],
    })
    expect(notes).toEqual(entry.notes)
    expect(hpNumbers).toBe(entry.hpNumbers)
  })
})

// Scene: the replay says what its near box shows (#221): the numbers where the near player's HP
// are real, as in live play (#177), else none.
describe('entryRun and the HP numbers', () => {
  const run = (replay: Gen5Replay) => {
    const { plan, hpNumbers } = entryRun(replay, NUMBERS, ROUTINE)
    const names = plan.steps.map((step) => ('name' in step ? step.name : step.kind))
    const hides = names.filter((name) => name === 'gauges' || name === 'hide-numbers')
    return { hpNumbers, hides }
  }

  it.each(['single', 'double'] as const)('shows them in a %s that says shown', (style) => {
    expect(run({ ...REPLAY, style, hpNumbers: 'shown' })).toEqual({
      hpNumbers: SHOWN_LINE,
      hides: [],
    })
  })

  it.each(['single', 'double'] as const)('hides them in a %s that says hidden', (style) => {
    const { hpNumbers, hides } = run({ ...REPLAY, style, hpNumbers: 'hidden' })
    expect(hpNumbers).not.toBe(SHOWN_LINE)
    expect(hides).toEqual(['gauges', 'hide-numbers'])
  })
})

// Scene: the option hides the pale disc in a film set from the next start (#182, J3 a); off, the
// entry draws it as the game does.
describe('entryRun with the disc', () => {
  it('hides the disc in a film set when asked and says so in its line', () => {
    const film = { ...REPLAY, background: 'studio_11_1' }
    const drawn = entryRun(film, NUMBERS, ROUTINE)
    const hidden = entryRun(film, NUMBERS, ROUTINE, { disc: 'hidden' })
    expect(drawn.disc).toBe(DRAWN_LINE)
    expect(hidden.disc).toBe('disc: hidden in a film set')
    expect(untilOf(hidden.plan.steps, 'stage')).toMatchObject({ checks: stageChecks(STAGE) })
    expect(hidden.plan.steps).toHaveLength(drawn.plan.steps.length + 2)
    expect(hidden.hpNumbers).toBe(drawn.hpNumbers)
    expect(entryRun(film, NUMBERS, ROUTINE, { disc: 'shown' }).plan).toEqual(drawn.plan)
  })
})

// Scene: the player's adapter is the word in sAdapters once the battle stands at the menu.
describe('playerAdapter', () => {
  it('reads the word at sAdapters', () => {
    expect(playerAdapter(NUMBERS, read32)).toBe(ADAPTER)
  })

  it('throws by name when bw2.json names no sAdapters', () => {
    const none = { ...NUMBERS, symbols: {} }
    expect(() => playerAdapter(none, read32)).toThrow('bw2.json names no sAdapters')
  })
})

// Scene: the page's play starts at the run script's frame, MOMENT_GAP after the entry's last mark
// battle, so the marks of both runs compare frame by frame.
describe('playRun', () => {
  it("starts MOMENT_GAP after the last mark battle with replayPlan's steps at the adapter", () => {
    const run = playRun(REPLAY, NUMBERS, { adapter: ADAPTER, marks: MARKS })
    const steps = replayPlan(REPLAY, {
      adapterNumbers: NUMBERS,
      table: NUMBERS,
      adapter: ADAPTER,
      pin: NUMBERS.pokebw2.commit,
      markEvery: BLOCK_LIMIT,
    })
    expect(run).toEqual({
      steps,
      startFrame: 0,
      startAt: BATTLE_FRAME + MOMENT_GAP,
      watch: battleRefs(NUMBERS).watch,
      stateMarks: [],
      keepMarks: [HP_BEFORE],
    })
    expect(momentStart(MARKS)).toBe(BATTLE_FRAME + MOMENT_GAP)
  })

  it('throws by name when the entry ended with no mark battle', () => {
    const marks = MARKS.filter((mark) => mark.name !== 'battle')
    expect(() => playRun(REPLAY, NUMBERS, { adapter: ADAPTER, marks })).toThrow(
      'the entry ended with no mark battle',
    )
  })

  it('plays the opening alone, with no gap after the menu, when a turn is asked for', () => {
    const run = playRun(REPLAY, NUMBERS, { adapter: ADAPTER, marks: MARKS, turn: 3 })
    expect(run.startAt).toBeUndefined()
    expect(run.keepMarks).toEqual([HP_BEFORE])
    expect(run.steps.map((step) => ('name' in step ? step.name : step.kind))).toEqual([
      'wait',
      'hold',
      'answer-menu',
      HP_BEFORE,
    ])
  })

  it('plays at once from the menu, with no gap, when asked for now', () => {
    const run = playRun(REPLAY, NUMBERS, { adapter: ADAPTER, marks: MARKS, now: true })
    const plain = playRun(REPLAY, NUMBERS, { adapter: ADAPTER, marks: MARKS })
    expect(run.startAt).toBeUndefined()
    expect(run.steps).toEqual([{ kind: 'wait', frames: 30 }, ...plain.steps])
    expect(run.keepMarks).toEqual([HP_BEFORE])
  })

  it('keeps its state under the side it is given', () => {
    const start = { adapter: ADAPTER, marks: MARKS, side: 'p2' } as const
    expect(playRun(REPLAY, NUMBERS, start).keepAs).toBe('p2')
    expect(playRun(REPLAY, NUMBERS, { ...start, turn: 3 }).keepAs).toBe('p2')
  })

  it('marks only the first frame of a waiting block unless asked for more', () => {
    const run = playRun(REPLAY, NUMBERS, { adapter: ADAPTER, marks: MARKS })
    expect(frameMarks(untilOf(run.steps, 'b1'))).toEqual(['b1-001'])
  })

  it('marks a frame every `every` frames while a block waits when asked', () => {
    const run = playRun(REPLAY, NUMBERS, { adapter: ADAPTER, marks: MARKS, every: 1000 })
    expect(frameMarks(untilOf(run.steps, 'b2'))).toEqual(['b2-001', 'b2-002', 'b2-003'])
  })
})

// Scene: turn 0 plays the opening again (#223): the entry's steps after the park, from the state
// kept there.
describe('againRun', () => {
  it("plays the entry's steps after the park from the state kept there", () => {
    const entry = entryRun(REPLAY, NUMBERS, ROUTINE).plan
    const again = againRun(entry)
    const park = entry.steps.findIndex((step) => step.kind === 'mark' && step.name === 'park')
    expect(park).toBeGreaterThan(0)
    expect(again).toEqual({ ...entry, steps: entry.steps.slice(park + 1), from: 'park' })
  })
})
