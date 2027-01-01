// The change of the scenery in a running battle (#273): backdrop, ground and light give way to
// those of another background, in about 40 frames, and the battle goes on at the same place. One
// write puts our routine (rom/gen5/scenery.c) into the near client in place of the command it runs;
// the routine calls the game's own functions and hands the client back. So the change runs at an
// open menu, at an open move list and with an idle client alike. For a picture of a place the
// change goes without its fade and holds a pose: the new scenery alone, with the Pokémon, the HP
// boxes and the text out of sight and the camera at rest (`quick`, `pose`). Between two turns' blocks alone:
// the code and its order block lie at the end of the adapter's buffer for a command's data, where
// nothing writes while no block plays. Pure: the numbers come in from build/gen5/bw2.json and
// build/gen5/routine.json, and the page plays the steps.
import { BACKGROUND_HOUR, backgroundValues } from './background.ts'
import type { Bw2Numbers, FieldLayout, StructLayout } from './bw2-numbers.ts'
import type { SceneryLight, SceneryNumbers } from './bw2-scenery-numbers.ts'
import { discSteps } from './disc.ts'
import { entryConstant } from './entry-field.ts'
import type { MacroStep } from './macro.ts'
import { littleEndian, type MemoryWrite } from './ram-write.ts'
import { orderBytes } from './routine-order.ts'
import {
  SCENERY_CALLS,
  SCENERY_MEMBERS,
  SCENERY_STAGES,
  type SceneryBuild,
  type SceneryMember,
} from './scenery-order.ts'

/** Frames the change may take: the routine's took 38 to 45. A run past them fails, since the client
 * may still hold our routine. */
export const SCENERY_LIMIT = 300

/** Frames of a pose for one picture. The core writes a picture one or two frames after the page asks,
 * so one asked at the pose's first frame has six left over. */
export const POSE_FRAMES = 8

const WORD = 4

/** The change: where the battle's adapter and near client lie, its style, the background to show
 * by name, whether a single's film set shows its pale disc (disc.ts), whether the change goes
 * `quick`, without its fade, and the frames of its `pose`. */
export interface SceneryChange {
  adapter: number
  client: number
  style: 'single' | 'double'
  background: string
  disc: 'shown' | 'hidden'
  quick?: boolean
  pose?: number
}

/** The parts of build/gen5/bw2.json that the change reads. */
export type ChangeNumbers = Pick<Bw2Numbers, 'scenery' | 'entry' | 'stage' | 'adapter'>

/** Where the routine's code, its order block and the room for the zone's colours lie. */
interface Places {
  code: number
  block: number
  colors: number
}

function fieldOf(
  { layouts }: SceneryNumbers,
  struct: keyof SceneryNumbers['layouts'],
  member: string,
): FieldLayout {
  const field = layouts[struct].fields[member]
  if (field === undefined) throw new Error(`the scenery has no ${struct}.${member}`)
  return field
}

const wordBelow = (address: number) => address - (address % WORD)

/** The three pieces at the end of the adapter's buffer for a command's data, each at a word. */
function placesOf(
  adapter: StructLayout,
  at: number,
  sizes: { code: number; colors: number },
): Places {
  const data = adapter.fields['sendCmd.data']
  if (data === undefined) throw new Error('the adapter has no sendCmd.data')
  const start = at + data.offset
  const colors = wordBelow(start + data.size - sizes.colors)
  const block = colors - SCENERY_MEMBERS.length * WORD
  const code = wordBelow(block - sizes.code)
  if (code < start) {
    throw new Error("the adapter's sendCmd.data has no room for the scenery's routine")
  }
  return { code, block, colors }
}

const halfwords = (low: number, high: number) => (((high & 0xffff) << 16) | (low & 0xffff)) >>> 0

/** A light in the two words that GFL_G3DSysLightSet reads: x and y, then z and the colour. */
const lightWords = ({ x, y, z, color }: SceneryLight) =>
  [halfwords(x, y), halfwords(z, color)] as const

/** The game's call address behind each call of the block. */
const callWords = ({ functions }: SceneryNumbers) =>
  Object.fromEntries(
    Object.entries(SCENERY_CALLS).map(([member, name]) => {
      const fn = functions[name]
      if (fn === undefined) throw new Error(`the scenery has no function ${name}`)
      return [member, fn.call]
    }),
  ) as Record<keyof typeof SCENERY_CALLS, number>

/** The block's words for the places of the client, the effect work and the background table. */
function placeWords(scenery: SceneryNumbers, client: number) {
  const offset = (struct: keyof SceneryNumbers['layouts'], member: string) =>
    fieldOf(scenery, struct, member).offset
  return {
    cmdProcAt: client + offset('BtlClient', 'cmdProc'),
    mainSeqAt: client + offset('BtlClient', 'mainSeq'),
    effectAt: scenery.effect.address,
    stageOffset: offset('BtlvEffect', 'stage'),
    fieldOffset: offset('BtlvEffect', 'field'),
    heapIdOffset: offset('BtlvEffect', 'heapId'),
    stageModelOffset: offset('BtlvStage', 'models'),
    fieldModelOffset: offset('BtlvField', 'res'),
    rowSize: scenery.layouts.BtlvEffectBgData.size,
    lightOffset: offset('BtlvEffectBgData', 'light'),
    seasonalOffset: offset('BtlvEffectBgData', 'seasonal'),
    fieldIdsOffset: offset('BtlvEffectBgData', 'fieldIds'),
    stageIdsOffset: offset('BtlvEffectBgData', 'stageIds'),
    mcssOffset: offset('BtlvEffect', 'mcss'),
    mcssSysOffset: offset('BtlvMcss', 'mcssSys'),
    countOffset: offset('MCSSSystem', 'count'),
    cameraOffset: offset('BtlvEffect', 'camera'),
    waitOffset: offset('BtlvCamera', 'wait'),
  }
}

/** The words that the routine alone fills, in its pose. */
const POSE_KEEPS = {
  savedCount: 0,
  savedPlanes: 0,
  savedWait: 0,
  savedPosX: 0,
  savedPosY: 0,
  savedPosZ: 0,
  savedTargetX: 0,
  savedTargetY: 0,
  savedTargetZ: 0,
} as const satisfies Partial<Record<SceneryMember, number>>

/** The block as the page writes it: the stage and the client's words clear, which the write's
 * copies fill, and everything the routine calls with. */
function blockBytes(numbers: ChangeNumbers, change: SceneryChange, colors: number): number[] {
  const { scenery, entry } = numbers
  const { constants, lights } = scenery
  const values = backgroundValues(entry.backgrounds, change.background)
  const [defaultLightXY, defaultLightZColor] = lightWords(lights.unlit)
  const [litLightXY, litLightZ] = lightWords({ ...lights.lit, color: 0 })
  const style = change.style === 'double' ? 'BTL_STYLE_DOUBLE' : 'BTL_STYLE_SINGLE'
  const words: Record<SceneryMember, number> = {
    stage: SCENERY_STAGES.none,
    savedCmdProc: 0,
    savedCmdSeq: 0,
    savedMainSeq: 0,
    ...placeWords(scenery, change.client),
    ...callWords(scenery),
    fadeTarget: constants.BTLV_EFFECT_FADE_STAGE_FIELD,
    heapTail: constants.HEAPID_TAIL_BIT,
    vanishStage: constants.BTLV_EFFECT_VANISH_STAGE,
    vanishField: constants.BTLV_EFFECT_VANISH_FIELD,
    archive: constants.ARCID_BATTLE_BG_DATA,
    battleStyle: entryConstant(entry, style),
    bgType: values.bgType,
    terrain: values.terrain,
    season: values.season,
    zoneId: values.zoneId,
    hour: BACKGROUND_HOUR,
    alternateFieldVariant: values.alternateFieldVariant ? 1 : 0,
    defaultLightXY,
    defaultLightZColor,
    litLightXY,
    litLightZ,
    lightColors: colors,
    quick: change.quick ? 1 : 0,
    pose: change.pose ?? 0,
    scenePlane: constants.GX_PLANEMASK_BG0,
    ...POSE_KEEPS,
  }
  return orderBytes(SCENERY_MEMBERS, words)
}

/** The members of the client that the change takes over, with the block's word that keeps each. */
const TAKEN = [
  ['cmdProc', 'savedCmdProc'],
  ['cmdSeq', 'savedCmdSeq'],
  ['mainSeq', 'savedMainSeq'],
] as const

/** The copies of the client's members into the block, in the frame that writes over them: a value
 * read earlier could be out of date by then. */
const savedWrites = (scenery: SceneryNumbers, client: number, block: number): MemoryWrite[] =>
  TAKEN.map(([member, saved]) => {
    const { offset, size } = fieldOf(scenery, 'BtlClient', member)
    return {
      kind: 'copy',
      field: `saved ${member}`,
      from: { address: client + offset },
      to: { address: block + SCENERY_MEMBERS.indexOf(saved) * WORD },
      length: size,
    }
  })

/** The writes that hand the client to the routine: the count to the camera's next idle play back
 * to 0, so none starts during the change, then the client's words, its own step last. */
function takeWrites(
  scenery: SceneryNumbers,
  client: number,
  { run, block }: { run: number; block: number },
): MemoryWrite[] {
  const timer = fieldOf(scenery, 'BtlvEffect', 'idleEffectTimer')
  const taken = (member: string, value: number): MemoryWrite => {
    const { offset, size } = fieldOf(scenery, 'BtlClient', member)
    const field = `client.${member}`
    return {
      kind: 'bytes',
      field,
      address: client + offset,
      bytes: littleEndian(value, size, field),
    }
  }
  return [
    {
      kind: 'bytes',
      field: 'idleEffectTimer',
      address: scenery.effect.address,
      hops: [timer.offset],
      bytes: Array.from({ length: timer.size }, () => 0),
    },
    taken('cmdSeq', block),
    taken('cmdProc', run),
    taken('mainSeq', scenery.constants.CLIENT_MAIN_SEQ_RUN_CMD),
  ]
}

/** The wait for one of the routine's `stages` in the block at `block`. */
const untilStage = (name: string, block: number, stages: readonly number[]): MacroStep => ({
  kind: 'until',
  name,
  checks: [{ name: 'scenery stage', address: block, width: WORD, oneOf: stages }],
  holdFor: 1,
  limit: SCENERY_LIMIT,
})

/** The change of the scenery: one write, one wait for its end, and in a single's film set the hide
 * of the disc where `disc` asks for it, since the new ground has its own scale. With a pose a wait
 * named `posed` comes between, whose end is the pose's first frame: the moment for a picture. A
 * reader that missed the whole pose finds the change done there, and the wait `scenery-done` passes
 * in the same frame without beginning, so nobody takes a picture then. The run must queue the steps
 * with no block in play. */
export function scenerySteps(
  numbers: ChangeNumbers,
  build: SceneryBuild,
  change: SceneryChange,
): MacroStep[] {
  if (build.order.join() !== SCENERY_MEMBERS.join()) {
    throw new Error("the scenery's build has another order block than SCENERY_MEMBERS")
  }
  const { scenery, adapter, stage } = numbers
  const { client, style, background } = change
  const sizes = { code: build.size, colors: scenery.layouts.BtlvEffectLightColors.size }
  const { code, block, colors } = placesOf(adapter, change.adapter, sizes)
  // The routine is Thumb code, as its call's lowest bit says.
  const run = code + build.run + 1
  const writes: MemoryWrite[] = [
    { kind: 'bytes', field: 'scenery code', address: code, bytes: build.bytes },
    {
      kind: 'bytes',
      field: 'scenery block',
      address: block,
      bytes: blockBytes(numbers, change, colors),
    },
    ...savedWrites(scenery, client, block),
    ...takeWrites(scenery, client, { run, block }),
  ]
  const { posed, done } = SCENERY_STAGES
  return [
    { kind: 'write', name: 'scenery', writes },
    ...(change.pose ? [untilStage('posed', block, [posed, done])] : []),
    untilStage('scenery-done', block, [done]),
    ...(change.disc === 'hidden' ? discSteps(stage, { background, style }, undefined).steps : []),
  ]
}
