import { describe, expect, expectTypeOf, it } from 'vitest'

import { type Figures, figuresLine, graphicsKind } from './figures'

const MEASURED: Figures = {
  core: { kind: 'plain', builder: 'emulatorjs' },
  capped: true,
  vsync: false,
  layout: 'top',
  speed: {
    fpsShort: 36.44,
    fpsLong: 35.04,
    longSeconds: 60.4,
    coreMs: 24.14,
    hookMs: 0.21,
    idleShare: 0.018,
    gaps: 3,
    longestGapMs: 210.4,
    soundLost: 0.414,
    startFps: 41.02,
    hiddenSeconds: 2.4,
  },
  canvas: { width: 256, height: 192 },
  shown: { width: 485, height: 364 },
  window: { width: 640, height: 700 },
  pixelRatio: 1.25,
  graphics: 'software',
  cores: 6,
  calibration: { cores: 6, loopTurns: 764_854_272, loopMs: 2000 },
  frames: 4120,
  userAgent: 'Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/141.0.0.0',
}

const NOTHING: Figures = {
  ...MEASURED,
  core: { kind: 'thread', builder: 'emulatorjs' },
  capped: false,
  vsync: true,
  layout: 'stacked',
  speed: {
    fpsShort: undefined,
    fpsLong: undefined,
    longSeconds: 0,
    coreMs: undefined,
    hookMs: undefined,
    idleShare: undefined,
    gaps: 0,
    longestGapMs: undefined,
    soundLost: undefined,
    startFps: undefined,
    hiddenSeconds: 0,
  },
  canvas: undefined,
  shown: undefined,
  graphics: 'unknown',
  calibration: undefined,
  frames: 0,
}

describe('figuresLine', () => {
  it('names the rates, the times, the gaps, the sound, the page and the machine', () => {
    expect(figuresLine(MEASURED)).toBe(
      'Black 2 speed: 36.4 frames a second over 10 s, 35.0 over 60 s (a DS draws 59.8); ms a frame: 24.1 in the core, 0.2 in the page’s hook; gaps over 64 ms: 3, the longest 210 ms; passes without a frame: 2%; sound lost: 41%; under the first cover without the speed cap: 41.0 frames a second; plain core, EmulatorJS build; speed cap on; vsync off; layout top; canvas 256x192 shown at 485x364; window 640x700, pixel ratio 1.25; software graphics; 6 logical cores; 764.9 million loop turns in 2 s; 2 s out of sight; 4120 frames; Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/141.0.0.0',
    )
  })

  it('says what is not measured yet', () => {
    expect(figuresLine(NOTHING)).toBe(
      'Black 2 speed: not measured yet; ms a frame: not measured yet; gaps over 64 ms: 0; sound lost: not measured yet; under the first cover without the speed cap: not measured yet; thread core, EmulatorJS build; speed cap off; vsync on; layout stacked; canvas not there yet; window 640x700, pixel ratio 1.25; unknown graphics; 6 logical cores; 0 s out of sight; 0 frames; Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/141.0.0.0',
    )
  })

  // The line goes into a chat: no room, player, team, replay or file name may get into it. So no
  // field takes text of any kind but the browser's name, which `tsc -b` holds here.
  it('takes free text in the browser’s name alone', () => {
    type FreeText<T> = {
      [K in keyof T]-?: string extends T[K] ? K : never
    }[keyof T]
    expectTypeOf<FreeText<Figures>>().toEqualTypeOf<'userAgent'>()
    expectTypeOf<FreeText<Figures['speed']>>().toEqualTypeOf<never>()
  })

  // Scene (#266): the line is copied while the core loads.
  it('names no core before the page has one', () => {
    expect(figuresLine({ ...MEASURED, core: undefined })).toContain('; no core yet; speed cap on; ')
  })

  it('keeps to one line', () => {
    expect(figuresLine({ ...MEASURED, userAgent: 'a\nb' })).not.toContain('\n')
  })
})

describe('graphicsKind', () => {
  it('says software for a renderer that draws on the processor, and keeps no name', () => {
    expect(graphicsKind('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader)')).toBe(
      'software',
    )
    expect(graphicsKind('llvmpipe (LLVM 19.1.7, 256 bits)')).toBe('software')
    expect(graphicsKind('ANGLE (Microsoft, Microsoft Basic Render Driver)')).toBe('software')
    expect(graphicsKind('ANGLE (Intel, Intel(R) UHD Graphics)')).toBe('card')
    expect(graphicsKind(undefined)).toBe('unknown')
  })
})
