// The page's meter on a stubbed browser (#266): its wiring to the clock, the page's sight, the
// game's pause, the canvas and the graphics. src/gen5/frame-meter.test.ts holds the rules.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { speedMeter } from './speed'

let now = 0
let frame = 0
let hear: () => void
let page: { visibilityState: string }
let canvas: object | null

beforeEach(() => {
  now = 1000
  frame = 0
  canvas = null
  vi.stubGlobal('performance', { now: () => now })
  vi.stubGlobal('window', { innerWidth: 640, innerHeight: 700, devicePixelRatio: 1.5 })
  const context = {
    RENDERER: 1,
    getExtension: () => null,
    getParameter: () => 'SwiftShader driver',
  }
  page = Object.assign(
    { visibilityState: 'visible' },
    {
      addEventListener: (type: string, heard: () => void) => {
        if (type === 'visibilitychange') hear = heard
      },
      createElement: () => ({ getContext: () => context }),
      querySelector: (selector: string) => (selector === '#game canvas' ? canvas : null),
    },
  )
  vi.stubGlobal('document', page)
})
afterEach(() => vi.unstubAllGlobals())

/** Passes of the loop, each with a frame after 2 ms in the hook and 18 ms in the core. */
function run(meter: ReturnType<typeof speedMeter>, passes: number): void {
  for (let n = 0; n < passes; n += 1) {
    meter.loop.before()
    now += 2
    meter.loop.hooked()
    now += 18
    frame += 1
    meter.loop.after()
  }
}

it('meters the loop by the page’s clock and the core’s frames', () => {
  const meter = speedMeter(() => frame)
  run(meter, 101)
  const { speed } = meter.seen()
  expect(speed.fpsLong).toBeCloseTo(50, 5)
  expect(speed.coreMs).toBeCloseTo(18, 5)
  expect(speed.hookMs).toBeCloseTo(2, 5)
})

it('counts the time out of sight apart', () => {
  const meter = speedMeter(() => frame)
  run(meter, 50)
  page.visibilityState = 'hidden'
  hear()
  now += 4000
  page.visibilityState = 'visible'
  hear()
  run(meter, 50)
  const { speed } = meter.seen()
  expect(speed.hiddenSeconds).toBeCloseTo(4, 5)
  expect(speed.fpsLong).toBeCloseTo(50, 5)
})

// Scene: the page loads in a tab behind another.
it('starts out of sight where the page does', () => {
  page.visibilityState = 'hidden'
  const meter = speedMeter(() => frame)
  now += 3000
  expect(meter.seen().speed.hiddenSeconds).toBeCloseTo(3, 5)
})

it('hands the cover’s lift of the speed cap on', () => {
  const meter = speedMeter(() => frame)
  meter.open(true)
  run(meter, 100)
  meter.open(false)
  expect(meter.seen().speed.startFps).toBeCloseTo(50, 5)
})

// Scene: the visitor presses EmulatorJS's Pause in a replay and plays on ten seconds later.
it('leaves a pause of the game out, and still hands it to the core', () => {
  const meter = speedMeter(() => frame)
  const heard: number[] = []
  const manager = { toggleMainLoop: (playing: number) => void heard.push(playing) }
  meter.watchPauses(manager)
  run(meter, 100)
  manager.toggleMainLoop(0)
  now += 10_000
  manager.toggleMainLoop(1)
  run(meter, 100)
  const { speed } = meter.seen()
  expect(heard).toEqual([0, 1])
  expect(speed.fpsLong).toBeCloseTo(50, 5)
  expect(speed.gaps).toBe(0)
})

it('says what the page shows and on what', () => {
  const meter = speedMeter(() => undefined)
  expect(meter.seen()).toMatchObject({ canvas: undefined, shown: undefined })
  canvas = { width: 256, height: 192, clientWidth: 512, clientHeight: 384 }
  expect(meter.seen()).toMatchObject({
    canvas: { width: 256, height: 192 },
    shown: { width: 512, height: 384 },
    window: { width: 640, height: 700 },
    pixelRatio: 1.5,
    graphics: 'software',
  })
})
