// The hide of the pale disc in Pokéstar Studios' film sets (#182): the disc is the ground that the
// battle view's stage draws under each Pokémon, here the gym's floor, which the film set's
// backdrop leaves bright. The page reaches each ground's scale from the effect work's root
// sBtlvEffect through BtlvEffect.stage and BtlvStage.srt, and once the stage exists after the mark
// `battle-start`, one write per ground sets its scale to zero, so it draws nothing. Nothing writes
// `srt` after BtlvStage_Create, so the hide lasts the battle; a move that hides and shows the stage
// writes only its `hidden` bits. The until before the writes waits for the scale BtlvStage_Create
// gives a single's grounds, so a layout read wrong fails by name and writes nothing. A double's
// grounds are larger and keep their disc, and so does every background outside the film sets.
// Pure: the numbers come in from build/gen5/bw2.json's `stage`.
import { isFilmSet } from './background.ts'
import type { FieldLayout } from './bw2-numbers.ts'
import type { StageNumbers } from './bw2-stage-numbers.ts'
import type { MacroStep } from './macro.ts'
import type { RamCheck } from './ram-check.ts'
import type { MemoryWrite } from './ram-write.ts'
import { width } from './setup-chain.ts'

/** Frames the stage may take after the step before it. BtlvEffect_Init makes the stage before the
 * gauges, which stood 14 frames after the mark battle-start in #119's probe. */
export const STAGE_LIMIT = 300

/** The grounds BtlvStage_Draw draws: the player's in front and the opponent's behind. */
const GROUNDS = 2

const AXES = ['x', 'y', 'z'] as const

/** The input of an until step while it waits. */
type Mash = Extract<MacroStep, { kind: 'until' }>['mash']

/** The steps of the disc and the log line that says what the film set shows. */
export interface DiscSteps {
  steps: MacroStep[]
  line: string
}

/** The line of a plan that leaves the disc as the game draws it. */
export const DRAWN_LINE = 'disc: as the game draws it'
const HIDDEN_LINE = 'disc: hidden in a film set'

function member(stage: StageNumbers, struct: keyof StageNumbers['layouts'], name: string) {
  const field: FieldLayout | undefined = stage.layouts[struct].fields[name]
  if (field === undefined) throw new Error(`the stage has no ${struct}.${name}`)
  return field
}

/** The chain from sBtlvEffect to `name` of SRTMatrix inside ground `ground`'s srt. */
function groundChain(stage: StageNumbers, ground: number, name: string) {
  const srt = member(stage, 'BtlvStage', 'srt').offset + ground * stage.layouts.SRTMatrix.size
  const hops = [
    member(stage, 'BtlvEffect', 'stage').offset,
    srt + member(stage, 'SRTMatrix', name).offset,
  ]
  return { address: stage.effect.address, hops }
}

const grounds = Array.from({ length: GROUNDS }, (_, ground) => ground)

/** The checks of `until stage`: the chain's pointers into main RAM, and each scale word of both
 * grounds at FX32_ONE, as BtlvStage_Create leaves a single's. */
export function stageChecks(stage: StageNumbers): RamCheck[] {
  const { address } = stage.effect
  const pointer = { width: 4, mainRamPointer: true } as const
  const scales = grounds.flatMap((ground) =>
    AXES.map((axis): RamCheck => {
      const name = `ground${String(ground)}.scale.${axis}`
      const field = member(stage, 'SRTMatrix', `scale.${axis}`)
      const chain = groundChain(stage, ground, `scale.${axis}`)
      return { name, ...chain, width: width(field, name), oneOf: [stage.constants.FX32_ONE] }
    }),
  )
  return [
    { name: 'sBtlvEffect', address, ...pointer },
    {
      name: 'effect.stage',
      address,
      hops: [member(stage, 'BtlvEffect', 'stage').offset],
      ...pointer,
    },
    ...scales,
  ]
}

/** One write per ground: its scale, all three words, to zero. */
export function discWrites(stage: StageNumbers): MemoryWrite[] {
  const { size } = member(stage, 'SRTMatrix', 'scale')
  return grounds.map((ground) => ({
    kind: 'bytes',
    field: `ground${String(ground)}.scale`,
    ...groundChain(stage, ground, 'scale'),
    bytes: Array.from({ length: size }, () => 0),
  }))
}

/** For a film set in a single: `until stage` with `mash`, then `write hide-disc`. Any other
 * background and a double get no step. */
export function discSteps(
  stage: StageNumbers,
  sides: { background: string; style: 'single' | 'double' },
  mash: Mash,
): DiscSteps {
  if (sides.style === 'double' || !isFilmSet(sides.background)) {
    return { steps: [], line: DRAWN_LINE }
  }
  const until: MacroStep = {
    kind: 'until',
    name: 'stage',
    checks: stageChecks(stage),
    holdFor: 1,
    limit: STAGE_LIMIT,
    ...(mash === undefined ? {} : { mash }),
  }
  const write: MacroStep = { kind: 'write', name: 'hide-disc', writes: discWrites(stage) }
  return { steps: [until, write], line: HIDDEN_LINE }
}
