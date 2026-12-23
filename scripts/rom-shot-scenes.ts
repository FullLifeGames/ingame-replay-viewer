// The named scenes of a screenshot run (plan section 7): where in a stream each scene lies, which
// frames the shot tool takes for it, and what its probe expects. A shot is taken `frames` frames
// after the first frame on which the interpreter plays (gReplayProgress.playing) and
// gReplayProgress.done equals `done`: the frame between op `done - 1` and op `done`, or `frames`
// into op `done`.
import { sideOf } from '../src/gen3/stream/format.ts'
import type { BattlerPosition } from '../src/gen3/stream/format.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'
import type { Side } from '../src/script/types.ts'

import { ballScene } from './rom-shot-balls.ts'
import { leadsCheck, outroFrames, singleChanges, spreadScene } from './rom-shot-doubles.ts'
import { dynamaxEndScene, dynamaxScene, dynamaxSpriteScene } from './rom-shot-dynamax.ts'
import { hpChanges } from './rom-shot-hp.ts'
import { illusionScene } from './rom-shot-illusion.ts'
import { barCheck, farRise, healthboxAt, isDouble, WINNERS } from './rom-shot-places.ts'
import type { Outcome } from './rom-shot-places.ts'
import { SCREEN } from './rom-shot-probes.ts'
import type { Check, Region } from './rom-shot-probes.ts'
import { megaScene, megaSpriteScene } from './rom-shot-mega.ts'
import { FORM_SCENES, PRIMAL_SCENES } from './rom-shot-primal.ts'
import { teraScene } from './rom-shot-tera.ts'
import { terrainScene, terrainShownAtEnd } from './rom-shot-terrain.ts'
import { weatherScene } from './rom-shot-weather.ts'
import { zPowerScene } from './rom-shot-zpower.ts'

interface Shot {
  name: string
  done: number
  frames: number
}

export interface Scene {
  name: string
  shots: Shot[]
  check: Check
}

// A move animation runs for longer than this, so the frame shows it under way.
const MOVE_FRAMES = 20

type Active = Readonly<Partial<Record<BattlerPosition, number>>>

// The party slot on the field at each position before each instruction.
function activeSlots(instructions: readonly Instruction[]): Active[] {
  let active: Active = {}
  return instructions.map((instruction) => {
    const before = active
    const { op } = instruction
    if (op === 'sendOut' || op === 'switchIn' || op === 'illusionOff') {
      active = { ...active, [instruction.side]: instruction.slot }
    }
    return before
  })
}

interface Input {
  stream: Stream
  active: Active[]
}

// The frame before op `at` and the frame after it: the op changed what the screen shows.
function changeAt(name: string, at: number, region?: Region): Scene {
  const before = `${name}-before`
  const shots = [
    { name: before, done: at, frames: 0 },
    { name, done: at + 1, frames: 0 },
  ]
  const check: Check = { probe: 'differs', before, after: name }
  return { name, shots, check: region === undefined ? check : { ...check, region } }
}

const firstOf = (input: Input, op: Instruction['op']) =>
  input.stream.instructions.findIndex((instruction) => instruction.op === op)

// The screen fades in from black while the slide starts: measured on the hand-made run (fix step),
// the first 20 frames after the interpreter takes over show one colour, frame 24 three and frame
// 32 thirteen, with the scene drawn and still sliding. The frame after INTRO has both trainers in
// place.
const INTRO_SLIDE_FRAMES = 32

function introScene(input: Input): Scene | undefined {
  const at = firstOf(input, 'intro')
  if (at < 0) return undefined
  const shots = [
    { name: 'intro-before', done: at, frames: INTRO_SLIDE_FRAMES },
    { name: 'intro', done: at + 1, frames: 0 },
  ]
  const check: Check = {
    probe: 'differs',
    before: 'intro-before',
    after: 'intro',
    beforeDrawn: true,
  }
  return { name: 'intro', shots, check }
}

// The SEND_OUT of the last lead: a single's second, a double's fourth.
function lastLeadAt({ stream }: Input): number | undefined {
  const sendOuts = stream.instructions.flatMap(({ op }, at) => (op === 'sendOut' ? [at] : []))
  return sendOuts[isDouble(stream) ? 3 : 1]
}

// After the leads' send-outs the near healthbox is drawn. Its HP numbers show under the stream's flag
// alone (patch 0002, #218). A double's four healthboxes show their HP bars.
function sendOutScene(input: Input): Scene | undefined {
  const last = lastLeadAt(input)
  if (last === undefined) return undefined
  const shot = { name: 'send-outs', done: last + 1, frames: 0 }
  const { stream } = input
  const check = isDouble(stream) ? leadsCheck(stream, shot.name) : digitsCheck(stream, shot.name)
  return { name: shot.name, shots: [shot], check }
}

// The place of the near HP digits: the numbers on the healthbox's background, or that alone.
function digitsCheck({ hpNumbers }: Stream, shot: string): Check {
  const [region, colour] = [SCREEN.nearHpDigits, SCREEN.healthboxBackground]
  if (hpNumbers === true) return { probe: 'text', shot, region, background: colour }
  return { probe: 'blank', shot, region, colour }
}

// After the leads' send-outs the far healthbox shows "Lv" and the level of the far mon; the probe
// looks for the "Lv" glyph alone, left of the digits.
function levelScene(input: Input): Scene | undefined {
  const last = lastLeadAt(input)
  const far = input.stream.instructions.find(
    (instruction) => instruction.op === 'sendOut' && instruction.side === 'far',
  )
  const level = far?.op !== 'sendOut' ? undefined : input.stream.parties.far[far.slot]?.level
  if (last === undefined || level === undefined) return undefined
  const { end, height, lvWidth, digitWidth } = SCREEN.farLevel
  const y = SCREEN.farLevel.y - farRise(input.stream)
  const x = end - lvWidth - String(level).length * digitWidth
  const shot = { name: 'level', done: last + 1, frames: 0 }
  const region = { x, y, width: lvWidth, height }
  return { name: shot.name, shots: [shot], check: { probe: 'text', shot: shot.name, region } }
}

function moveScene(input: Input): Scene | undefined {
  const at = firstOf(input, 'move')
  if (at < 0) return undefined
  const shots = [
    { name: 'first-move-before', done: at, frames: 0 },
    { name: 'first-move', done: at, frames: MOVE_FRAMES },
  ]
  const check: Check = { probe: 'differs', before: 'first-move-before', after: 'first-move' }
  return { name: 'first-move', shots, check }
}

// The far HP bar after a far HP change. The first change that leaves the bar partly filled tests
// the scale (a knock-out empties it, a full heal fills it); a stream with none takes its first far
// HP change.
function hpScene(input: Input): Scene | undefined {
  const { stream } = input
  const changes = singleChanges(stream.instructions, hpChanges(input.stream)).filter(
    ({ position }) => sideOf(position) === 'far',
  )
  const change = changes.find(({ hp, maxHp }) => hp > 0 && hp < maxHp) ?? changes[0]
  if (change === undefined) return undefined
  const shot = { name: 'first-hp', done: change.at + 1, frames: 0 }
  return { name: shot.name, shots: [shot], check: barCheck(stream, shot.name, change) }
}

// A status on a mon on the field shows its icon in that mon's healthbox.
function statusScene(input: Input): Scene | undefined {
  const at = input.stream.instructions.findIndex(
    (instruction, i) =>
      instruction.op === 'status' && input.active[i]?.[instruction.side] === instruction.slot,
  )
  const instruction = input.stream.instructions[at]
  if (instruction?.op !== 'status') return undefined
  return changeAt('first-status', at, healthboxAt(input.stream, instruction.side))
}

function switchScene(input: Input): Scene | undefined {
  const at = firstOf(input, 'switchIn')
  return at < 0 ? undefined : changeAt('first-switch', at)
}

function faintScene(input: Input): Scene | undefined {
  const at = firstOf(input, 'faint')
  return at < 0 ? undefined : changeAt('first-faint', at)
}

// The last message, the backend's win line, stays in the text box after it has printed.
function winScene(input: Input): Scene | undefined {
  const at = input.stream.instructions.findLastIndex((instruction) => instruction.op === 'print')
  if (at < 0) return undefined
  const shot = { name: 'win', done: at + 1, frames: 0 }
  return {
    name: shot.name,
    shots: [shot],
    check: { probe: 'text', shot: shot.name, region: SCREEN.message },
  }
}

// After END the outro (rom/gen3/src/replay_outro.c) returns the mons still out, slides the
// winner's trainer in and holds the scene for 120 frames before it fades to black. END counts as
// done before the outro starts, so each engine takes the shot 150 frames into its own outro (a
// double's later, outroFrames): after the returns and the slide's 48 frames, inside the hold. BtlController_HandleTrainerSlide ends the
// trainer's 64x64 sprite centred on (80, 80) near and on (176 + 32, 40) far, and starts it 96
// pixels off that place, 2 pixels a frame (U/src/battle_controllers.c:2516-2548,
// SpriteCB_TrainerSlideIn at U/src/battle_gfx_sfx_util.c:432-445).
// Near, that is where PlayerHandleDrawTrainerPic draws the trainer in the intro
// (U/src/battle_controller_player.c:1893-1947), over the same field: the region must match the
// intro frame pixel for pixel, which a frame with no trainer, a fading frame or a black one fails.
// Measured on the 994052 and hand-made frames of step 7: 0 pixels differ. Far, the intro draws the
// trainer centred on (176, 40) (OpponentHandleDrawTrainerPic,
// U/src/battle_controller_opponent.c:374-413), 32 pixels left of the slide's end, and the field
// behind the trainer's clear pixels differs between the two places (524 pixels on six of the seven
// test replays that the far side wins, 514 on 994128, in both engines). So the placed probe (rom-shot-placed.ts) looks for the intro's trainer in the region:
// the best match must lie at the slide's end and nowhere within 16 pixels of it, which a trainer
// a frame short of its end (2 pixels right) fails, as do an empty field, a fading frame and a
// black one. Without an intro either side checks only that the winner's mon went back or its
// trainer came in: the region differs from the win frame, and the win line stays in the text box
// until the fade, so a frame with the box changed is fading or black. A tie has no winner: the
// outro holds the tie line in the text box as the win frame shows it. An unknown end, a log cut
// short, empties the box as its outro starts (Replay_StartOutro, #91): the box shows its empty
// colour alone, which a line, a fading frame and a black one fail. A terrain still up at END keeps
// its background behind the trainer (#146), so that field is not the intro's, and the trainer's clear
// pixels show another field than in the intro. The trainer probe (rom-shot-trainer.ts) then counts
// the pixels equal to the intro's trainer instead, and the text box must stay as the win frame
// shows it (#198).
const OUTRO_FRAMES = 150
const TRAINER_REGIONS: Readonly<Record<Side, Region>> = {
  near: { x: 48, y: 48, width: 64, height: 64 },
  far: { x: 176, y: 8, width: 64, height: 64 },
}
const FAR_SLIDE_END = 32
const FAR_REACH = 16

function trainerCheck(winner: Side, sameField: boolean): Check {
  const to = TRAINER_REGIONS[winner]
  const from = winner === 'near' ? to : { ...to, x: to.x - FAR_SLIDE_END }
  if (!sameField) {
    const trainer = {
      probe: 'trainer',
      before: 'intro',
      after: 'outro',
      from,
      to,
      reach: FAR_REACH,
    } as const
    const box = { probe: 'same', before: 'win', after: 'outro', region: SCREEN.message } as const
    return { probe: 'all', checks: [trainer, box] }
  }
  if (winner === 'near') return { probe: 'same', before: 'intro', after: 'outro', region: to }
  return { probe: 'placed', before: 'intro', after: 'outro', from, to, reach: FAR_REACH }
}

function outroCheck(input: Input, outcome: Outcome): Check {
  const winner = WINNERS[outcome]
  const after = 'outro'
  if (outcome === 'unknown') {
    return { probe: 'blank', shot: after, region: SCREEN.message, colour: SCREEN.messageBackground }
  }
  if (winner === undefined) return { probe: 'same', before: 'win', after, region: SCREEN.message }
  const sameField = !terrainShownAtEnd(input.stream.instructions)
  if (introScene(input) !== undefined) return trainerCheck(winner, sameField)
  const region = TRAINER_REGIONS[winner]
  return { probe: 'differs', before: 'win', after, region, kept: SCREEN.message }
}

function outroScene(input: Input): Scene | undefined {
  const { instructions } = input.stream
  const end = instructions.at(-1)
  if (winScene(input) === undefined || end?.op !== 'end') return undefined
  const frames = isDouble(input.stream) ? outroFrames(input.stream) : OUTRO_FRAMES
  const shot = { name: 'outro', done: instructions.length, frames }
  return { name: shot.name, shots: [shot], check: outroCheck(input, end.outcome) }
}

/**
 * The scenes of the gimmicks, in the order of the plan. Neither default run holds a gimmick: 994052
 * is a Gen 3 battle, and the hand-made battle keeps the frames of the module's baseline (#89, #126,
 * #132, #136).
 */
export const GIMMICK_SCENES: readonly string[] = [
  'first-tera',
  'first-mega',
  'first-mega-sprite',
  'first-zpower',
  'first-dynamax',
  'first-dynamax-sprite',
  'first-dynamax-end',
]

/**
 * The scenes of a terrain and of Illusion's end, which neither default run holds either: 994052 is
 * a Gen 3 battle, and the hand-made battle sets no terrain and has no Zoroark (#146).
 */
const LOOK_SCENES: readonly string[] = ['first-terrain', 'illusion-off']

/**
 * The scenes a default run may lack, in the order of the plan: the primal weathers' (#227), the
 * looks' and the gimmicks'.
 */
export const OPTIONAL_SCENES: readonly string[] = [
  ...PRIMAL_SCENES.map(([name]) => name),
  ...LOOK_SCENES,
  ...FORM_SCENES.map(([name]) => name),
  ...GIMMICK_SCENES,
]

const SCENES: readonly (readonly [string, (input: Input) => Scene | undefined])[] = [
  ['intro', introScene],
  ['near-balls', (input) => ballScene(input.stream, 'near')],
  ['far-balls', (input) => ballScene(input.stream, 'far')],
  ['send-outs', sendOutScene],
  ['level', levelScene],
  ['weather-start', (input) => weatherScene(input.stream)],
  ...PRIMAL_SCENES.map(
    ([name, sceneOf]) => [name, (input: Input) => sceneOf(input.stream)] as const,
  ),
  ['first-terrain', (input) => terrainScene(input.stream)],
  ['illusion-off', (input) => illusionScene(input.stream)],
  ...FORM_SCENES.map(([name, sceneOf]) => [name, (input: Input) => sceneOf(input.stream)] as const),
  ['first-tera', (input) => teraScene(input.stream)],
  ['first-mega', (input) => megaScene(input.stream)],
  ['first-mega-sprite', (input) => megaSpriteScene(input.stream)],
  ['first-zpower', (input) => zPowerScene(input.stream)],
  ['first-dynamax', (input) => dynamaxScene(input.stream)],
  ['first-dynamax-sprite', (input) => dynamaxSpriteScene(input.stream)],
  ['first-dynamax-end', (input) => dynamaxEndScene(input.stream)],
  ['first-move', moveScene],
  ['first-hp', hpScene],
  ['first-status', statusScene],
  ['first-switch', switchScene],
  ['first-faint', faintScene],
  ['win', winScene],
  ['outro', outroScene],
]

// A single has no spread move, so it never misses the scene of one.
const DOUBLE_SCENES: typeof SCENES = [
  ['first-spread', (input) => spreadScene(input.stream, hpChanges(input.stream))],
]

const scenesFor = (stream: Stream) => (isDouble(stream) ? [...SCENES, ...DOUBLE_SCENES] : SCENES)

const inputOf = (stream: Stream): Input => ({ stream, active: activeSlots(stream.instructions) })

/** The scenes the stream holds, in the order of the plan; a scene it lacks is left out. */
export function scenesOf(stream: Stream): Scene[] {
  const input = inputOf(stream)
  return scenesFor(stream).flatMap(([, scene]) => scene(input) ?? [])
}

/** The names of the scenes the stream lacks, in the order of the plan. */
export function missingScenes(stream: Stream): string[] {
  const input = inputOf(stream)
  return scenesFor(stream)
    .filter(([, scene]) => scene(input) === undefined)
    .map(([name]) => name)
}

/**
 * A refused stream: the tool's last frame shows the refusal screen, its reason in text on the
 * refusal colour (CB2_ReplayRefused in rom/gen3/src/replay_refusal.c, #30; the colour comes from
 * replay_progress.h through readProgressLayout). The probe needs no place for the text: the colour
 * must cover most of the screen, and the text's pixels stand on it.
 */
export function refusalScenes(colour: number): Scene[] {
  const check: Check = { probe: 'text', shot: 'final', region: SCREEN.screen, background: colour }
  return [{ name: 'refused', shots: [], check }]
}

/** The shot tool's arguments `<name>:<done>:<frames>`, one per shot. */
export function shotArgs(scenes: readonly Scene[]): string[] {
  return scenes.flatMap((scene) =>
    scene.shots.map((shot) => `${shot.name}:${String(shot.done)}:${String(shot.frames)}`),
  )
}
