// The hide of the near boxes' HP numbers (#137, way G of #119): the numbers are one sprite actor
// of the battle's gauge, `hpNumActor` of a near BtlvGaugeEntry, which the page finds from the
// effect work's root sBtlvEffect through BtlvEffect.gauge and BtlvGauge.entries. Once the gauges
// exist after the mark `battle-start` and before the near send-in, two bit writes put that actor
// into OBJ window mode, where it draws nothing: `objMode` set to GX_OAM_MODE_OBJWND, and the
// OBJMODE bit of its `overwrite`. The until before them waits for what ClActor_Reset always
// leaves, so a layout read wrong fails by name and writes nothing. A single has one near entry,
// at BTLV_MCSS_POS_SINGLE_PLAYER; a double has two, at the view positions BTLV_MCSS_POS_PLAYER_1
// and _2 that pokebw2's btlv_mcss.h names (#167). Pure: the numbers come in from
// build/gen5/bw2.json's `gauge`.
import { bitsWrite } from './bits-write.ts'
import type { GaugeConstant, GaugeNumbers } from './bw2-gauge-numbers.ts'
import type { FieldLayout } from './bw2-numbers.ts'
import type { MacroStep } from './macro.ts'
import type { RamCheck } from './ram-check.ts'
import type { MemoryWrite } from './ram-write.ts'
import { width } from './setup-chain.ts'

/** Frames the gauges may take after the mark battle-start. In #119's probe they stood 14 frames
 * after it, and the near box showed only many hundred frames later, so a fault stops the run
 * before a box shows numbers. */
export const GAUGES_LIMIT = 300

/** The input of an until step while it waits. */
type Mash = Extract<MacroStep, { kind: 'until' }>['mash']

/** The steps of the HP numbers and the log line that says what the box shows. */
export interface HpNumbersSteps {
  steps: MacroStep[]
  line: string
}

/** The line of a plan that leaves the numbers as the game draws them. */
export const SHOWN_LINE = 'HP numbers: shown'

const SINGLE_NEAR: GaugeConstant = 'BTLV_MCSS_POS_SINGLE_PLAYER'

/** A battle's style: one near box or two. */
type Style = 'single' | 'double'

/** A near box: the view position that indexes its gauge entry, and the suffix of its checks' and
 * writes' names. A single's names carry no suffix, as before #167. */
interface Near {
  position: GaugeConstant
  suffix: string
}

const NEARS: Record<Style, readonly Near[]> = {
  single: [{ position: SINGLE_NEAR, suffix: '' }],
  double: [
    { position: 'BTLV_MCSS_POS_PLAYER_1', suffix: '1' },
    { position: 'BTLV_MCSS_POS_PLAYER_2', suffix: '2' },
  ],
}

const HIDDEN_LINES: Record<Style, string> = {
  single: 'HP numbers: hidden in the near box',
  double: 'HP numbers: hidden in the near boxes',
}

function member(gauge: GaugeNumbers, struct: keyof GaugeNumbers['layouts'], name: string) {
  const field = gauge.layouts[struct].fields[name]
  if (field === undefined) throw new Error(`the gauge has no ${struct}.${name}`)
  return field
}

/** True when the view position `position` indexes one of BtlvGauge's entries. */
export function entryInside(layouts: GaugeNumbers['layouts'], position: number): boolean {
  const entries = layouts.BtlvGauge.fields.entries?.size ?? 0
  return position >= 0 && (position + 1) * layouts.BtlvGaugeEntry.size <= entries
}

/** True when a single's near position indexes one of BtlvGauge's entries. */
export const nearInside = (gauge: GaugeNumbers): boolean =>
  entryInside(gauge.layouts, gauge.constants[SINGLE_NEAR])

/** The hops from sBtlvEffect to the hpNumActor pointer of the entry at `position`. */
function toActor(gauge: GaugeNumbers, position: GaugeConstant): number[] {
  const at = gauge.constants[position]
  if (!entryInside(gauge.layouts, at)) throw new Error(`the gauge has no entry at ${position}`)
  const entries = member(gauge, 'BtlvGauge', 'entries').offset
  const near = at * gauge.layouts.BtlvGaugeEntry.size
  const slot = entries + near + member(gauge, 'BtlvGaugeEntry', 'hpNumActor').offset
  return [member(gauge, 'BtlvEffect', 'gauge').offset, slot]
}

/** The chain from sBtlvEffect to `fieldOffset` inside the hpNumActor at `position`. */
function gaugeChain(gauge: GaugeNumbers, position: GaugeConstant, fieldOffset: number) {
  return { address: gauge.effect.address, hops: [...toActor(gauge, position), fieldOffset] }
}

/** A one-bit field at the bit of `flag` inside `overwrite`'s bits. */
const flagBit = (overwrite: FieldLayout, flag: number): FieldLayout => ({
  offset: overwrite.offset,
  size: overwrite.size,
  ...(overwrite.bit === undefined ? {} : { bit: overwrite.bit + Math.log2(flag), bits: 1 }),
})

/** A check that the bit-field `at` behind `chain` holds `value`, read as its one byte. */
function bitsCheck(
  name: string,
  chain: { address: number; hops: readonly number[] },
  at: FieldLayout,
  value: number,
): RamCheck {
  const write = bitsWrite(name, chain, at, value)
  return {
    name,
    address: write.address,
    hops: write.hops,
    width: 1,
    mask: write.mask,
    oneOf: [write.value],
  }
}

const POINTER = { width: 4, mainRamPointer: true } as const

/** The pointer checks of one near entry: its hpNumActor and the actor's unit in main RAM. */
function nearPointers(gauge: GaugeNumbers, { position, suffix }: Near): RamCheck[] {
  const { address } = gauge.effect
  const unit = gaugeChain(gauge, position, member(gauge, 'ClActor', 'unit').offset)
  return [
    { name: `near${suffix}.hpNumActor`, address, hops: toActor(gauge, position), ...POINTER },
    { name: `actor${suffix}.unit`, ...unit, ...POINTER },
  ]
}

/** The state checks of one near actor as ClActor_Reset leaves it: one animation step a frame,
 * its PRIORITY overwrite, and its OBJ mode normal. */
function nearStates(gauge: GaugeNumbers, { position, suffix }: Near): RamCheck[] {
  const actor = (name: string) => gaugeChain(gauge, position, member(gauge, 'ClActor', name).offset)
  const { constants } = gauge
  const speed = member(gauge, 'ClActor', 'autoAnimSpeed')
  const overwrite = member(gauge, 'ClActor', 'overwrite')
  const priority = flagBit(overwrite, constants.NNS_G2D_RND_OVERWRITE_PRIORITY)
  const named = `actor${suffix}`
  return [
    {
      name: `${named}.autoAnimSpeed`,
      ...actor('autoAnimSpeed'),
      width: width(speed, `${named}.autoAnimSpeed`),
      oneOf: [2 ** constants.FX32_SHIFT],
    },
    bitsCheck(`${named}.overwrite.priority`, actor('overwrite'), priority, 1),
    bitsCheck(
      `${named}.objMode`,
      actor('objMode'),
      member(gauge, 'ClActor', 'objMode'),
      constants.GX_OAM_MODE_NORMAL,
    ),
  ]
}

/** The checks of `until gauges`: the chain's pointers into main RAM, the gauges loaded, and each
 * near actor (one in a single, two in a double) as ClActor_Reset leaves it. */
export function gaugeChecks(gauge: GaugeNumbers, style: Style = 'single'): RamCheck[] {
  const { address } = gauge.effect
  const nears = NEARS[style]
  const toGauge = [member(gauge, 'BtlvEffect', 'gauge').offset]
  const loaded = member(gauge, 'BtlvGauge', 'loaded')
  return [
    { name: 'sBtlvEffect', address, ...POINTER },
    { name: 'effect.gauge', address, hops: toGauge, ...POINTER },
    ...nears.flatMap((near) => nearPointers(gauge, near)),
    bitsCheck('gauge.loaded', { address, hops: [...toGauge, loaded.offset] }, loaded, 1),
    ...nears.flatMap((near) => nearStates(gauge, near)),
  ]
}

/** The writes that hide the near numbers, two per near box: objMode to OBJ window, and its
 * overwrite flag. */
export function hideWrites(gauge: GaugeNumbers, style: Style = 'single'): MemoryWrite[] {
  const { constants } = gauge
  const mode = member(gauge, 'ClActor', 'objMode')
  const overwrite = member(gauge, 'ClActor', 'overwrite')
  const flag = flagBit(overwrite, constants.NNS_G2D_RND_OVERWRITE_OBJMODE)
  return NEARS[style].flatMap(({ position, suffix }) => [
    bitsWrite(
      `hpNumActor${suffix}.objMode`,
      gaugeChain(gauge, position, mode.offset),
      mode,
      constants.GX_OAM_MODE_OBJWND,
    ),
    bitsWrite(
      `hpNumActor${suffix}.overwrite`,
      gaugeChain(gauge, position, overwrite.offset),
      flag,
      1,
    ),
  ])
}

/** `until gauges` with `mash`, then `write hide-numbers`, over the near boxes of `style`. */
export function numbersSteps(gauge: GaugeNumbers, style: Style, mash: Mash): HpNumbersSteps {
  const writes = hideWrites(gauge, style)
  const until: MacroStep = {
    kind: 'until',
    name: 'gauges',
    checks: gaugeChecks(gauge, style),
    holdFor: 1,
    limit: GAUGES_LIMIT,
    ...(mash === undefined ? {} : { mash }),
  }
  const steps: MacroStep[] = [until, { kind: 'write', name: 'hide-numbers', writes }]
  return { steps, line: HIDDEN_LINES[style] }
}

/** `steps` with the steps of `hide` right after the mark battle-start, and the rest of what
 * `hide` gives. `hide` gets the mash of the until battle-start, so A keeps its beat through the
 * opening; the HP numbers' hide and the disc's (disc.ts) come in one. */
export function afterBattleStart<Hides extends { steps: MacroStep[] }>(
  steps: readonly MacroStep[],
  hide: (mash: Mash) => Hides,
): Hides {
  const at = steps.findIndex((step) => step.kind === 'mark' && step.name === 'battle-start')
  const start = steps[at - 1]
  if (at < 0 || start?.kind !== 'until' || start.name !== 'battle-start') {
    throw new Error('the plan has no mark battle-start after its until battle-start')
  }
  const hides = hide(start.mash)
  return { ...hides, steps: [...steps.slice(0, at + 1), ...hides.steps, ...steps.slice(at + 1)] }
}
