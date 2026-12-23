// The primal weathers of #227 and the looks of #228 on the screen: each weather's start with its line
// and 60 frames of its animation, a later turn's animation, the line that ends a weather a switch
// ends, the line of a stopped move and of a weakened hit, and the first sprite of each look that no
// other scene shoots. Plain Node runs this module, so the lines are told apart by their words; its
// spec holds them to the backend's phrases.
import type { BattlerPosition } from '../src/gen3/stream/format.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'

import { monAt, skyOf } from './rom-shot-places.ts'
import { SCREEN } from './rom-shot-probes.ts'
import type { Check } from './rom-shot-probes.ts'
import type { Scene } from './rom-shot-scenes.ts'

const WEATHERS = {
  heavyRain: { name: 'heavy-rain', anim: 'rainContinues' },
  harshSun: { name: 'harsh-sun', anim: 'sunContinues' },
  strongWinds: { name: 'strong-winds', anim: 'strongWinds' },
} as const

type Primal = keyof typeof WEATHERS

// As WEATHER_FRAMES of rom-shot-weather.ts: the animation is well under way.
const ANIM_FRAMES = 60

const STOPPED = /evaporated|fizzled out/
const WEAKENED = /weakened the attack/

type Ops = readonly Instruction[]

const isPrimal = (weather: string): weather is Primal => Object.hasOwn(WEATHERS, weather)

const startAt = (ops: Ops, primal: Primal): number =>
  ops.findIndex((op) => op.op === 'weather' && op.weather === primal)

/** The first `op` after `from` that `holds`, or -1. */
const after = (ops: Ops, from: number, holds: (op: Instruction) => boolean): number =>
  ops.findIndex((op, at) => at > from && holds(op))

const isPrint = (op: Instruction): boolean => op.op === 'print'

function textShot(name: string, print: number): Scene {
  const check: Check = { probe: 'text', shot: name, region: SCREEN.message }
  return { name, shots: [{ name, done: print + 1, frames: 0 }], check }
}

function animShots(name: string, stream: Stream, anim: number) {
  const before = `${name}-before`
  const shots = [
    { name: before, done: anim, frames: 0 },
    { name, done: anim, frames: ANIM_FRAMES },
  ]
  const check: Check = { probe: 'differs', before, after: name, region: skyOf(stream) }
  return { name, shots, check }
}

function startScene(stream: Stream, primal: Primal): Scene | undefined {
  const ops = stream.instructions
  const at = startAt(ops, primal)
  if (at < 0) return undefined
  const print = after(ops, at, isPrint)
  const anim = after(ops, print, (op) => op.op === 'anim')
  if (print < 0 || anim < 0) return undefined
  const scene = animShots(WEATHERS[primal].name, stream, anim)
  const line = { name: `${scene.name}-line`, done: print + 1, frames: 0 }
  return { ...scene, shots: [...scene.shots, line] }
}

// The first turn's end that plays a primal weather's animation again, before any other weather.
function turnScene(stream: Stream): Scene | undefined {
  const ops = stream.instructions
  let set: Primal | undefined
  let started = false
  for (const [at, op] of ops.entries()) {
    if (op.op === 'weather') {
      set = isPrimal(op.weather) ? op.weather : undefined
      started = false
    }
    if (set === undefined || op.op !== 'anim' || op.anim !== WEATHERS[set].anim) continue
    if (started) return animShots('primal-turn', stream, at)
    started = true
  }
  return undefined
}

// The first end of a primal weather that follows the withdraw of its Pokémon.
function endScene(stream: Stream): Scene | undefined {
  const ops = stream.instructions
  let set = false
  for (const [at, op] of ops.entries()) {
    if (op.op !== 'weather') continue
    const left = ops.slice(Math.max(0, at - 2), at).some((one) => one.op === 'withdraw')
    if (set && op.weather === 'none' && left) {
      const print = after(ops, at, isPrint)
      return print < 0 ? undefined : textShot('primal-end', print)
    }
    set = isPrimal(op.weather)
  }
  return undefined
}

function lineScene(stream: Stream, name: string, words: RegExp): Scene | undefined {
  const at = stream.instructions.findIndex((op) => op.op === 'print' && words.test(op.text))
  return at < 0 ? undefined : textShot(name, at)
}

type SceneOf = (stream: Stream) => Scene | undefined

/** The primal weathers' scenes, by name. */
export const PRIMAL_SCENES: readonly (readonly [string, SceneOf])[] = [
  ['heavy-rain', (stream) => startScene(stream, 'heavyRain')],
  ['harsh-sun', (stream) => startScene(stream, 'harshSun')],
  ['strong-winds', (stream) => startScene(stream, 'strongWinds')],
  ['primal-turn', turnScene],
  ['primal-end', endScene],
  ['move-stopped', (stream) => lineScene(stream, 'move-stopped', STOPPED)],
  ['winds-weakened', (stream) => lineScene(stream, 'winds-weakened', WEAKENED)],
]

interface Change {
  /** The FORM_CHANGE's op, and the last op of what shows it. */
  readonly at: number
  readonly done: number
  readonly side: BattlerPosition
}

// The frame before the form change and the second frame after `done`, as megaCheck shoots a Mega.
function formScene(stream: Stream, name: string, { at, done, side }: Change): Scene {
  const before = `${name}-before`
  const shots = [
    { name: before, done: at, frames: 0 },
    { name, done: done + 1, frames: 1 },
  ]
  const check: Check = { probe: 'differs', before, after: name, region: monAt(stream, side) }
  return { name, shots, check }
}

function lookScene(stream: Stream, name: string, look: string): Scene | undefined {
  const at = stream.instructions.findIndex((op) => op.op === 'formChange' && op.look === look)
  const op = stream.instructions[at]
  return op?.op === 'formChange'
    ? formScene(stream, name, { at, done: at, side: op.side })
    : undefined
}

// A Terastallized Pokémon's own form: a change without a look, then the TERA of its position.
function teraFormScene(stream: Stream): Scene | undefined {
  const ops = stream.instructions
  for (const [at, op] of ops.entries()) {
    const tera = ops[at + 1]
    if (op.op !== 'formChange' || op.look !== 'none' || tera?.op !== 'tera') continue
    if (tera.side !== op.side) continue
    return formScene(stream, 'look-tera-forme', { at, done: at + 1, side: op.side })
  }
  return undefined
}

/** The looks' scenes, by name. */
export const FORM_SCENES: readonly (readonly [string, SceneOf])[] = [
  ['look-primal', (stream) => lookScene(stream, 'look-primal', 'primal')],
  ['look-ultra-burst', (stream) => lookScene(stream, 'look-ultra-burst', 'ultraBurst')],
  ['look-tera-forme', teraFormScene],
  ['look-power-construct', (stream) => lookScene(stream, 'look-power-construct', 'powerConstruct')],
]

const scenesIn = (table: typeof PRIMAL_SCENES, stream: Stream): Scene[] =>
  table.flatMap(([, sceneOf]) => sceneOf(stream) ?? [])

export const primalScenes = (stream: Stream): Scene[] => scenesIn(PRIMAL_SCENES, stream)
export const lookScenes = (stream: Stream): Scene[] => scenesIn(FORM_SCENES, stream)
