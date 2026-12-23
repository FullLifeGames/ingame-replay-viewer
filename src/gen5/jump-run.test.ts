import { describe, expect, it } from 'vitest'

import { ADAPTER_NUMBERS } from './adapter.fixtures.ts'
import { REPLAY_NUMBERS } from './backend/replay.fixtures.ts'
import { GEN5_REPLAY_VERSION, type Gen5Block, type Gen5Replay } from './backend/replay.ts'
import { BATTLE } from './battle-mons.fixtures.ts'
import type { FieldLayout } from './bw2-numbers.ts'
import { SKIP } from './jump.fixtures.ts'
import { jumpRun, jumpSteps, nearClient } from './jump-run.ts'
import { type MacroStep, macroPlayer } from './macro.ts'
import { MAIN_RAM_START } from './main-ram.ts'
import { type MemoryWrite, wordWrites } from './ram-write.ts'
import { answered, HP_BEFORE } from './replay-plan.ts'

// Invented addresses; the numbers of the skip and the adapter come from the fixtures.
const ADAPTER = MAIN_RAM_START + 0x1000
const CLIENT = MAIN_RAM_START + 0x4000
const EFFECT = MAIN_RAM_START + 0x9000
const HIDE = 7

const SETUP = {
  adapterNumbers: ADAPTER_NUMBERS,
  table: REPLAY_NUMBERS,
  adapter: ADAPTER,
  skip: SKIP,
  client: CLIENT,
  hideWindow: HIDE,
}

const block = (name: string): Gen5Block => ({
  name,
  lines: [],
  commands: [{ command: 'SC_HIDE_MSG_WINDOW', args: [HIDE] }],
})
const BLOCKS = ['b1', 'b2', 'b3'].map(block)
const REPLAY = { blocks: BLOCKS }

/** The offset of a fixture's member. */
function memberOf({ fields }: { fields: Record<string, FieldLayout> }, name: string): FieldLayout {
  const field = fields[name]
  if (field === undefined) throw new Error(`the fixture has no ${name}`)
  return field
}
const { BtlClient, BtlMainModule, BtlvEffect } = SKIP.layouts
const PROC = CLIENT + memberOf(BtlClient, 'mainProc').offset
const TARGET = CLIENT + memberOf(BtlClient, 'recPlayer.skipTarget').offset
const MUTE = EFFECT + memberOf(BtlvEffect, 'muteSE').offset
const BIT = 1 << (memberOf(BtlvEffect, 'muteSE').bit ?? 0)

const fieldsOf = (writes: readonly MemoryWrite[]) => writes.map(({ field }) => field)

/** Plays `steps` against a client that answers two frames after each write and mutes while it
 * skips; `proc` is its procedure at the start. Gives the marks, the writes and the words. */
function played(steps: readonly MacroStep[], proc = SKIP.procs.normal.call) {
  const words = new Map<number, number>([
    [PROC, proc],
    [SKIP.effect.address, EFFECT],
  ])
  const read32 = (address: number) => words.get(address) ?? 0
  const read = (address: number, width: 1 | 2 | 4) => {
    const word = read32(address - (address % 4)) >>> ((address % 4) * 8)
    return width === 4 ? word >>> 0 : word & (width === 2 ? 0xffff : 0xff)
  }
  const answer = answered(SETUP)
  const player = macroPlayer(steps)
  const marks: string[] = []
  const writes: { names: string[]; skips: boolean; target: number; muted: boolean }[] = []
  const set = (writing: readonly MemoryWrite[]) => {
    for (const write of writing) {
      const out = wordWrites(write, read32)
      if ('fault' in out) throw new Error(out.fault)
      for (const { address, value } of out.words) words.set(address, value)
    }
  }
  /** The client's answer: the block's command done, and the sounds muted while it skips. */
  const respond = () => {
    const at = answer.address - (answer.address % 4)
    const one = (answer.oneOf?.[0] ?? 0) << ((answer.address % 4) * 8)
    words.set(at, (read32(at) | one) >>> 0)
    if (read32(PROC) === SKIP.procs.skip.call) words.set(MUTE, (read32(MUTE) | BIT) >>> 0)
  }
  for (let frame = 0, due = -1; frame < 2000; frame += 1) {
    const input = player.next(read)
    marks.push(...input.marks)
    set(input.writes ?? [])
    if (input.writes) {
      due = frame + 2
      writes.push({
        names: fieldsOf(input.writes),
        skips: read32(PROC) === SKIP.procs.skip.call,
        target: read(TARGET, 2),
        muted: (read32(MUTE) & BIT) !== 0,
      })
    }
    if (frame === due) respond()
    if (input.done) return { marks, writes, failed: input.failed, words: read32 }
  }
  throw new Error('the steps never end')
}

const kept = (marks: readonly string[]) => marks.filter((mark) => !/-\d+$/.test(mark))

// Scene: the game's skip runs from the first catch-up block's write to the handoff block's, which
// writes the normal procedure back in the same write as its command.
describe('jumpSteps', () => {
  const jump = { blocks: [block('j1'), block('j2')], from: 2 }

  it('switches the skip on with the first block and off with the handoff block', () => {
    const run = played(jumpSteps(REPLAY, jump, SETUP))
    expect(run.failed).toBeUndefined()
    expect(run.writes.map(({ skips }) => skips)).toEqual([true, true, false, false])
    const [first, second, handoff, own] = run.writes
    expect(first).toMatchObject({ target: 1, muted: false })
    expect(first?.names).toEqual(expect.arrayContaining(['skipTarget', 'mainProc (skip)']))
    expect(second?.names).not.toContain('mainProc (skip)')
    expect(handoff).toMatchObject({ target: 0, muted: false })
    expect(handoff?.names).toEqual(
      expect.arrayContaining(['skipTarget', 'mainProc (normal)', 'muteSE']),
    )
    expect(handoff?.names.length).toBeGreaterThan(3)
    expect(own?.names).not.toContain('mainProc (normal)')
    expect(run.words(PROC)).toBe(SKIP.procs.normal.call)
  })

  it("marks each block's answer, the turn's start, then the replay's end", () => {
    expect(kept(played(jumpSteps(REPLAY, jump, SETUP)).marks)).toEqual([
      'j1-answered',
      'j2-answered',
      'handoff-answered',
      'at-turn',
      'b3-answered',
      'end',
      'last-scene',
    ])
  })

  it('writes the handoff block alone past turn 1 when the catch-up is empty', () => {
    const run = played(jumpSteps(REPLAY, { blocks: [], from: 1 }, SETUP))
    expect(run.writes[0]?.names).not.toContain('mainProc (normal)')
    expect(run.writes[0]?.names).not.toContain('muteSE')
    expect(kept(run.marks).slice(0, 3)).toEqual(['handoff-answered', 'at-turn', 'b2-answered'])
  })

  it('has no handoff at turn 1: the replay starts at once', () => {
    const run = played(jumpSteps(REPLAY, { blocks: [], from: 0 }, SETUP))
    expect(kept(run.marks).slice(0, 2)).toEqual(['at-turn', 'b1-answered'])
  })

  it('fails by name and writes nothing on a client that does not run its normal procedure', () => {
    const run = played(jumpSteps(REPLAY, jump, SETUP), SKIP.procs.skip.call)
    expect(run.failed).toContain('"guard"')
    expect(run.failed).toContain('mainProc')
    expect(run.writes).toEqual([])
  })
})

describe('jumpRun', () => {
  const numbers = {
    ...REPLAY_NUMBERS,
    ...ADAPTER_NUMBERS,
    skip: SKIP,
    symbols: {
      sAdapters: { name: 'sAdapters', kind: 'bss', address: 0x0213a5c0, module: 'ov1' },
      sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
    },
    pokebw2: { commit: 'c0ffee' },
  } as unknown as Parameters<typeof jumpRun>[2]
  const replay = {
    version: GEN5_REPLAY_VERSION,
    pin: 'c0ffee',
    blocks: BLOCKS,
  } as unknown as Gen5Replay

  it('starts from the state kept at hp-before and jumps to the turn', () => {
    const { plan, jump } = jumpRun(replay, { turns: [1, 1, 1], turn: 1 }, numbers, {
      adapter: ADAPTER,
      client: CLIENT,
    })
    expect(jump.from).toBe(0)
    expect(plan).toMatchObject({ from: HP_BEFORE, startFrame: 0, stateMarks: [] })
    expect(plan.steps.filter((step) => step.kind === 'write').map((step) => step.name)).toEqual([
      'b1',
      'b2',
      'b3',
    ])
  })

  it('refuses a replay of another pin', () => {
    const other = { ...replay, pin: 'decaf' }
    expect(() =>
      jumpRun(other, { turns: [1], turn: 1 }, numbers, { adapter: ADAPTER, client: CLIENT }),
    ).toThrow('a replay built on pokebw2 decaf')
  })
})

// Scene: the near client is found from the server, whose main module lists the clients; the client
// must point back at that module.
describe('nearClient', () => {
  const SERVER = MAIN_RAM_START + 0x100
  const MODULE = MAIN_RAM_START + 0x200
  const numbers = { battle: BATTLE, skip: SKIP }
  const mainModuleAt = memberOf(BATTLE.server, 'mainModule').offset
  const id = BATTLE.single.clients.player
  const words = (back: number) =>
    new Map([
      [SERVER + mainModuleAt, MODULE],
      [MODULE + memberOf(BtlMainModule, 'clients').offset + 4 * id, CLIENT],
      [CLIENT + memberOf(BtlClient, 'mainModule').offset, back],
    ])
  const read = (map: Map<number, number>) => (address: number) => map.get(address) ?? 0

  it('reads the near client of the style', () => {
    expect(nearClient(numbers, 'single', SERVER, read(words(MODULE)))).toBe(CLIENT)
  })

  it('throws by name on a client that does not point back', () => {
    expect(() => nearClient(numbers, 'single', SERVER, read(words(MODULE + 4)))).toThrow(
      'the client does not point back to its main module',
    )
  })
})
