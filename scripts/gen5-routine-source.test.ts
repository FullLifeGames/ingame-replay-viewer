// The tracked C files of the direct entry's routine and of the scenery's (#273), read as text: it
// runs in CI, which has no ARM compiler (D7).
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { ORDER_MEMBERS, ROUTINE_STAGES } from '../src/gen5/routine-order.ts'
import { SCENERY_CALLS, SCENERY_MEMBERS, SCENERY_STAGES } from '../src/gen5/scenery-order.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import {
  cDefines,
  checkOrderMembers,
  cStructMembers,
  LITERAL_BOUND,
  literalsAbove,
} from './gen5-routine-text.ts'

const SOURCE = readFileSync(GEN5_PATHS.routineSource, 'utf8')

const camel = (name: string) =>
  name.toLowerCase().replace(/_([a-z])/g, (_all, letter: string) => letter.toUpperCase())

describe('rom/gen5/routine.c', () => {
  it("declares the order block's members as the TypeScript list does", () => {
    const members = cStructMembers(SOURCE, 'OrderBlock')
    expect(members).toEqual([...ORDER_MEMBERS])
    expect(() => {
      checkOrderMembers(members, ORDER_MEMBERS)
    }).not.toThrow()
  })

  it('fails on a member added in C alone', () => {
    const added = SOURCE.replace('    u32 setup;\n', '    u32 setup;\n    u32 cheer;\n')
    expect(() => {
      checkOrderMembers(cStructMembers(added, 'OrderBlock'), ORDER_MEMBERS)
    }).toThrow(/cheer/)
  })

  it("switches both displays on at the go, before the music and the battle's proc", () => {
    const main = SOURCE.slice(SOURCE.indexOf('BOOL RoutineProc_Main('))
    const at = (call: string) => main.indexOf(`order->${call})(`)
    expect(at('enableEngines')).toBeGreaterThan(main.indexOf('order->go == FALSE'))
    expect(at('enableEngines')).toBeLessThan(at('bgmPlay'))
    expect(at('bgmPlay')).toBeLessThan(at('replaceProc'))
  })

  it('gives each stage the value the TypeScript side reads', () => {
    const stages = Object.fromEntries(
      Object.entries(cDefines(SOURCE, 'STAGE_')).map(([name, value]) => [camel(name), value]),
    )
    expect(stages).toEqual(ROUTINE_STAGES)
  })

  it(`holds no number of the game: no literal at or above ${String(LITERAL_BOUND)}`, () => {
    expect(literalsAbove(SOURCE, LITERAL_BOUND)).toEqual([])
  })

  it('includes no header', () => {
    expect(SOURCE).not.toMatch(/^\s*#\s*include/m)
  })
})

const SCENERY = readFileSync(GEN5_PATHS.scenerySource, 'utf8')

describe('rom/gen5/scenery.c', () => {
  // Scene: the page writes the block by the TypeScript list, and the routine calls through it. A
  // member in another place would call another function of the game.
  it("declares the order block's members as the TypeScript list does", () => {
    expect(cStructMembers(SCENERY, 'SceneryBlock')).toEqual([...SCENERY_MEMBERS])
  })

  it('fails on a member added in C alone', () => {
    const added = SCENERY.replace('    u32 season;\n', '    u32 season;\n    u32 cheer;\n')
    expect(() => {
      checkOrderMembers(cStructMembers(added, 'SceneryBlock'), SCENERY_MEMBERS)
    }).toThrow(/cheer/)
  })

  it('calls the game through every call word of the block, and through no other', () => {
    const called = [...SCENERY.matchAll(/\(\(\w+Func\)order->(\w+)\)\(/g)].map(([, name]) => name)
    expect(new Set(called)).toEqual(new Set(Object.keys(SCENERY_CALLS)))
  })

  it('gives each stage the value the TypeScript side reads', () => {
    const stages = Object.fromEntries(
      Object.entries(cDefines(SCENERY, 'STAGE_')).map(([name, value]) => [camel(name), value]),
    )
    expect(stages).toEqual(SCENERY_STAGES)
  })

  // Scene: a change at the open menu. TRUE would tell the client that its command is over.
  it('returns FALSE to the client from its first frame to its last', () => {
    const run = SCENERY.slice(SCENERY.indexOf('BOOL Scenery_Run('))
    const returns = [...run.matchAll(/\breturn (\w+);/g)].map(([, value]) => value)
    expect(new Set(returns)).toEqual(new Set(['FALSE']))
  })

  // Scene: a change at the menu. The swap reads files for longer than a frame, and the console draws
  // the last frame's scene again meanwhile. With the old place still in it, the new textures and
  // colours showed on it at full light, in the black middle of the fade (#273). So the old place
  // leaves the draw in one frame, and the swap comes in a later one, with the fade and without it.
  it('draws a frame without the old place before it loads the new one', () => {
    const run = SCENERY.slice(SCENERY.indexOf('BOOL Scenery_Run('))
    const steps = [...run.matchAll(/\n {4}if \(order->stage == (\w+)\) \{([\s\S]*?)\n {4}\}/g)]
    const stepOf = (stage: string) => steps.find(([, name]) => name === stage)?.[2] ?? ''
    expect(run.match(/SwapScenery|ShowScenery/g)).toEqual(['ShowScenery'])
    expect(stepOf('STAGE_CLEARED')).toContain('ShowScenery(order);')
    expect(run.match(/STAGE_CLEARED;/g)).toHaveLength(1)
    const clears = /HideScenery\(order\);\s+order->stage = STAGE_CLEARED;\s+return FALSE;/
    expect(stepOf('STAGE_FADING_OUT')).toMatch(clears)
    const hides = SCENERY.slice(SCENERY.indexOf('static inline void HideScenery('))
    expect(hides.slice(0, hides.indexOf('\n}\n'))).toMatch(
      /order->vanishStage, TRUE\);[\s\S]*order->vanishField, TRUE\);/,
    )
  })

  // Scene: the walk's way back, which the cover leaves as soon as the change is done. The new place
  // comes on the screen one frame after the swap, and the change ends no sooner (#273).
  it('lets a frame of the new place reach the screen before a change can end', () => {
    const run = SCENERY.slice(SCENERY.indexOf('BOOL Scenery_Run('))
    const swapped = run.indexOf('order->stage = STAGE_SWAPPED;')
    const passed =
      /if \(order->stage == STAGE_SWAPPED\) \{\s+order->stage = STAGE_FADING_IN;\s+return FALSE;/
    expect(swapped).toBeGreaterThan(run.indexOf('ShowScenery(order)'))
    expect(run.slice(swapped)).toMatch(passed)
    expect(run.slice(swapped).search(passed)).toBeLessThan(
      run.slice(swapped).indexOf('HandBack(order, seq)'),
    )
  })

  // Scene: a picture of a place, then the battle again. The Pokémon, the HP boxes and the camera
  // must be back before the client runs its own command, or the player picks at an empty scene.
  it('gives back what the pose took before it hands the client back', () => {
    const body = (name: string) => {
      const from = SCENERY.indexOf(`static inline void ${name}(`)
      return SCENERY.slice(from, SCENERY.indexOf('\n}\n', from))
    }
    for (const word of ['savedCount', 'savedPlanes', 'savedPosX', 'savedTargetX']) {
      expect(body('HidePlanes') + body('Pose'), word).toContain(`order->${word}`)
      expect(body('Unpose'), word).toContain(`order->${word}`)
    }
    const run = SCENERY.slice(SCENERY.indexOf('BOOL Scenery_Run('))
    expect(run.indexOf('Unpose(order)')).toBeGreaterThan(run.indexOf('--order->pose'))
    expect(run.indexOf('Unpose(order)')).toBeLessThan(run.indexOf('HandBack(order, seq)'))
  })

  // Scene: the walk starts while the menu still opens, or after a long wait at it, when the game
  // moves its camera by itself. A move that went on would push the picture beside the place, and one
  // that ended inside the pose would leave the camera on its way. So each frame of the pose holds
  // the move by its wait and puts the camera to its rest, and the wait comes back at the end.
  it('holds the move of the camera through the pose', () => {
    const body = (name: string) => {
      const from = SCENERY.indexOf(`static inline void ${name}(`)
      return SCENERY.slice(from, SCENERY.indexOf('\n}\n', from))
    }
    expect(body('RestCamera')).toContain('*CameraWait(order) = CAMERA_HELD;')
    expect(body('RestCamera')).toContain('order->defaultCamera')
    expect(body('Pose')).toContain('RestCamera(order)')
    expect(body('Unpose')).toContain('*CameraWait(order) = order->savedWait;')
    const run = SCENERY.slice(SCENERY.indexOf('BOOL Scenery_Run('))
    expect(run.indexOf('RestCamera(order)')).toBeGreaterThan(0)
    expect(run.indexOf('RestCamera(order)')).toBeLessThan(run.lastIndexOf('order->isFading'))
  })

  // Scene: the menu prints its text while the pose stands, and the game shows the text's plane for
  // it. The picture must not show it, and the plane must be there after the pose.
  it('keeps a plane that the game shows inside the pose for the time after it', () => {
    const keep = 'order->savedPlanes |= ((GetPlanesFunc)order->getPlanes)();'
    expect(SCENERY).toContain(keep)
    const run = SCENERY.slice(SCENERY.indexOf('BOOL Scenery_Run('))
    expect(run.indexOf('HidePlanes(order)')).toBeGreaterThan(0)
    expect(run.indexOf('HidePlanes(order)')).toBeLessThan(run.lastIndexOf('order->isFading'))
  })

  // The darkest level of the DS's blend and a halfword's bits are 16, so the bound is above it.
  it('holds no number of the game: no hexadecimal one and no literal above 31', () => {
    expect(SCENERY).not.toMatch(/\b0[xX]/)
    expect(literalsAbove(SCENERY, 32)).toEqual([])
  })

  it('includes no header', () => {
    expect(SCENERY).not.toMatch(/^\s*#\s*include/m)
  })
})
