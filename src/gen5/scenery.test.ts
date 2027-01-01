import { describe, expect, it } from 'vitest'

import { ADAPTER_LAYOUT } from './adapter.fixtures'
import { BACKGROUND_HOUR, backgroundValues } from './background'
import type { StructLayout } from './bw2-numbers'
import { ENTRY, ROUTINE } from './direct-entry.fixtures'
import { discWrites } from './disc'
import { STAGE } from './disc.fixtures'
import type { MacroStep } from './macro'
import { type MemoryWrite, wordWrites } from './ram-write'
import { SCENERY_LIMIT, type SceneryChange, scenerySteps } from './scenery'
import { SCENERY } from './scenery.fixtures'
import { SCENERY_CALLS, SCENERY_MEMBERS, SCENERY_STAGES, type SceneryMember } from './scenery-order'

// Every number here is invented (scenery.fixtures.ts, direct-entry.fixtures.ts).

const ADAPTER_AT = 0x02134008
const CLIENT_AT = 0x02138000
const BUILD = ROUTINE.scenery

/** The adapter with room of `size` bytes for a command's data. */
const adapterOf = (size: number): StructLayout => ({
  ...ADAPTER_LAYOUT,
  fields: { ...ADAPTER_LAYOUT.fields, 'sendCmd.data': { offset: 0x35, size } },
})

const numbersOf = (size = 0x321) => ({
  scenery: SCENERY,
  entry: ENTRY,
  stage: STAGE,
  adapter: adapterOf(size),
})

const CHANGE: SceneryChange = {
  adapter: ADAPTER_AT,
  client: CLIENT_AT,
  style: 'single',
  background: 'route_19_winter',
  disc: 'shown',
}

const stepsOf = (change: Partial<SceneryChange> = {}, numbers = numbersOf()) =>
  scenerySteps(numbers, BUILD, { ...CHANGE, ...change })

const writesOf = (steps: readonly MacroStep[]): readonly MemoryWrite[] => {
  const [first] = steps
  if (first?.kind !== 'write') throw new Error('the change starts with no write')
  return first.writes
}

const bytesOf = (writes: readonly MemoryWrite[], field: string) => {
  const write = writes.find((each) => each.field === field)
  if (write?.kind !== 'bytes') throw new Error(`no bytes for ${field}`)
  return write
}

/** The order block's words as the page writes them, by member. */
function orderOf(change: Partial<SceneryChange> = {}): (member: SceneryMember) => number {
  const { bytes } = bytesOf(writesOf(stepsOf(change)), 'scenery block')
  expect(bytes).toHaveLength(SCENERY_MEMBERS.length * 4)
  const view = new DataView(Uint8Array.from(bytes).buffer)
  return (member) => view.getUint32(SCENERY_MEMBERS.indexOf(member) * 4, true)
}

/** Main RAM as the writes of the change leave it, over `before`. */
function played(writes: readonly MemoryWrite[], before: Readonly<Record<number, number>>) {
  const words = new Map(Object.entries(before).map(([at, word]) => [Number(at), word]))
  const read = (address: number) => words.get(address) ?? 0
  for (const write of writes) {
    const got = wordWrites(write, read)
    if ('fault' in got) throw new Error(got.fault)
    for (const { address, value } of got.words) words.set(address, value)
  }
  return read
}

// Scene: the player is at the open move list and picks another scenery. The game goes on with the
// list where it stood, so the client gets back exactly what it held in the frame of the write.
describe('scenerySteps at an open menu', () => {
  const EFFECT_AT = 0x02260000
  const BEFORE = {
    [CLIENT_AT + 0xa8]: 0x021a2b3d,
    [CLIENT_AT + 0x9c]: 5,
    [CLIENT_AT + 0x60]: 0xaabb07cc,
    [SCENERY.effect.address]: EFFECT_AT,
    [EFFECT_AT + 0x38]: 899,
  }

  it('gives one write and one wait for the end of the change', () => {
    const steps = stepsOf()
    expect(steps.map(({ kind }) => kind)).toEqual(['write', 'until'])
    const block = bytesOf(writesOf(steps), 'scenery block')
    expect(steps[1]).toEqual({
      kind: 'until',
      name: 'scenery-done',
      checks: [
        { name: 'scenery stage', address: block.address, width: 4, oneOf: [SCENERY_STAGES.done] },
      ],
      holdFor: 1,
      limit: SCENERY_LIMIT,
    })
  })

  it('saves the three words of the client before it writes over them, the block before both', () => {
    expect(writesOf(stepsOf()).map(({ field }) => field)).toEqual([
      'scenery code',
      'scenery block',
      'saved cmdProc',
      'saved cmdSeq',
      'saved mainSeq',
      'idleEffectTimer',
      'client.cmdSeq',
      'client.cmdProc',
      'client.mainSeq',
    ])
  })

  it("leaves the client's words in the block, and the routine in the client", () => {
    const writes = writesOf(stepsOf())
    const read = played(writes, BEFORE)
    const code = bytesOf(writes, 'scenery code')
    const block = bytesOf(writes, 'scenery block')
    const saved = (member: SceneryMember) =>
      read(block.address + SCENERY_MEMBERS.indexOf(member) * 4)
    expect(saved('savedCmdProc')).toBe(0x021a2b3d)
    expect(saved('savedCmdSeq')).toBe(5)
    expect(saved('savedMainSeq')).toBe(0x07)
    expect(saved('stage')).toBe(SCENERY_STAGES.none)
    expect(read(CLIENT_AT + 0xa8)).toBe(code.address + BUILD.run + 1)
    expect(read(CLIENT_AT + 0x9c)).toBe(block.address)
    // The neighbours of the client's one byte stay as they were.
    expect(read(CLIENT_AT + 0x60)).toBe(0xaabb07cc)
  })

  // Scene: the client is idle, and its own step waits for a command. The write makes it run one.
  it("makes an idle client run the routine, and starts the camera's idle play anew", () => {
    const read = played(writesOf(stepsOf()), { ...BEFORE, [CLIENT_AT + 0x60]: 0xaabb02cc })
    expect(read(CLIENT_AT + 0x60)).toBe(0xaabb07cc)
    expect(read(EFFECT_AT + 0x38)).toBe(0)
  })
})

// Scene: no block of the battle writes into the adapter's buffer while a change runs, so the code,
// the order block and the room for the colours live at its end.
describe("scenerySteps in the adapter's buffer", () => {
  const COLORS = SCENERY.layouts.BtlvEffectLightColors.size

  it('puts the code, the block and the colours behind each other, up to the end', () => {
    const writes = writesOf(stepsOf())
    const code = bytesOf(writes, 'scenery code')
    const block = bytesOf(writes, 'scenery block')
    const colors = orderOf()('lightColors')
    const end = ADAPTER_AT + 0x35 + 0x321
    expect([code.address % 4, block.address % 4, colors % 4]).toEqual([0, 0, 0])
    expect(block.address).toBeGreaterThanOrEqual(code.address + code.bytes.length)
    expect(colors).toBe(block.address + block.bytes.length)
    expect(colors + COLORS).toBeLessThanOrEqual(end)
    expect(end - colors - COLORS).toBeLessThan(8)
    expect(code.bytes).toEqual(BUILD.bytes)
  })

  it('throws by name where the buffer is too small, and takes the smallest that holds them', () => {
    const words = SCENERY_MEMBERS.length * 4
    // The code with its padding, the block, the colours, and the bytes lost at an odd start and end
    const least = 0x30 + words + COLORS
    expect(() => stepsOf({}, numbersOf(least + 6))).not.toThrow()
    expect(() => stepsOf({}, numbersOf(least - 1))).toThrow(
      "the adapter's sendCmd.data has no room for the scenery's routine",
    )
  })

  it('refuses a build with another order block, and an adapter without the buffer', () => {
    const order = ['kite', ...BUILD.order.slice(1)]
    expect(() => scenerySteps(numbersOf(), { ...BUILD, order }, CHANGE)).toThrow(
      "the scenery's build has another order block than SCENERY_MEMBERS",
    )
    const bare = { ...numbersOf(), adapter: { ...ADAPTER_LAYOUT, fields: {} } }
    expect(() => stepsOf({}, bare)).toThrow('the adapter has no sendCmd.data')
  })
})

describe("scenerySteps' order block", () => {
  it('names the places of the client and of the effect work', () => {
    const word = orderOf()
    expect(word('cmdProcAt')).toBe(CLIENT_AT + 0xa8)
    expect(word('mainSeqAt')).toBe(CLIENT_AT + 0x61)
    expect(word('effectAt')).toBe(SCENERY.effect.address)
    const places = ['stageOffset', 'fieldOffset', 'heapIdOffset'] as const
    expect(places.map(word)).toEqual([0x70, 0x14, 0x42])
    expect([word('stageModelOffset'), word('fieldModelOffset')]).toEqual([0x10, 0x20])
  })

  it("hands over every function's call address and the table's archive and row", () => {
    const word = orderOf()
    for (const [member, name] of Object.entries(SCENERY_CALLS)) {
      expect(word(member as SceneryMember), member).toBe(SCENERY.functions[name]?.call)
    }
    expect([word('fadeTarget'), word('heapTail'), word('archive')]).toEqual([9, 0x2000, 33])
    expect([word('vanishStage'), word('vanishField')]).toEqual([12, 15])
    const row = ['rowSize', 'lightOffset', 'seasonalOffset', 'fieldIdsOffset', 'stageIdsOffset']
    expect((row as SceneryMember[]).map(word)).toEqual([0x1a, 11, 25, 12, 1])
  })

  // Scene: a film set's row and terrain lie past the ends of the table's lists, and the routine
  // reads them there as the game does, so the record goes through as it is.
  it("carries the background's record unchanged, a film set's as well", () => {
    for (const background of ['route_19_winter', 'studio_11_1', 'tournament_final']) {
      const word = orderOf({ background })
      const values = backgroundValues(ENTRY.backgrounds, background)
      expect({
        bgType: word('bgType'),
        terrain: word('terrain'),
        season: word('season'),
        zoneId: word('zoneId'),
        alternateFieldVariant: word('alternateFieldVariant') === 1,
      }).toEqual(values)
      expect(word('hour')).toBe(BACKGROUND_HOUR)
    }
    expect(() => stepsOf({ background: 'kite_hill' })).toThrow('no background kite_hill')
  })

  // Scene: Undella Bay's light is on, and the next scenery is an arena without one. The order
  // carries both lights, since the routine learns from the row which one it takes.
  it('carries the default light whole and the direction of a lit row', () => {
    const word = orderOf()
    expect(word('defaultLightXY')).toBe(0x0034ffee)
    expect(word('defaultLightZColor')).toBe(0x0789ffaa)
    expect(word('litLightXY')).toBe(0xffbd0021)
    expect(word('litLightZ')).toBe(0x00000065)
  })

  // Scene: a double's grounds are larger, and the game sizes them by the battle's style.
  it("carries the double's style in a double", () => {
    expect(orderOf()('battleStyle')).toBe(ENTRY.constants.BTL_STYLE_SINGLE)
    expect(orderOf({ style: 'double' })('battleStyle')).toBe(ENTRY.constants.BTL_STYLE_DOUBLE)
  })
})

// Scene: the player hides the pale disc of the film sets and changes to one in a battle. The new
// ground has its own scale again, so the hide runs once the change is through.
describe('scenerySteps with the disc hidden', () => {
  const kinds = (change: Partial<SceneryChange>) =>
    stepsOf({ disc: 'hidden', ...change }).map(({ kind }) => kind)

  it("adds the disc's writes in a single's film set, after the change", () => {
    const steps = stepsOf({ disc: 'hidden', background: 'studio_11_1' })
    expect(steps.map((step) => ('name' in step ? step.name : step.kind))).toEqual([
      'scenery',
      'scenery-done',
      'stage',
      'hide-disc',
    ])
    expect(steps.at(-1)).toMatchObject({ kind: 'write', writes: discWrites(STAGE) })
  })

  it('adds none elsewhere: outside the film sets, in a double, or with the disc shown', () => {
    expect(kinds({})).toEqual(['write', 'until'])
    expect(kinds({ background: 'studio_11_1', style: 'double' })).toEqual(['write', 'until'])
    expect(kinds({ background: 'studio_11_1', disc: 'shown' })).toEqual(['write', 'until'])
  })
})
