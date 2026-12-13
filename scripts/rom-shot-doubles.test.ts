import { describe, expect, it } from 'vitest'

import type { BattlerPosition } from '../src/gen3/stream/format.ts'
import type { Instruction } from '../src/gen3/stream/instructions.ts'
import { DOUBLE_LEADS, doubleOf, streamOf } from '../src/gen3/stream/testing.ts'

import { checkShots, SCREEN } from './rom-shot-probes.ts'
import type { Region } from './rom-shot-probes.ts'
import { missingScenes, scenesOf } from './rom-shot-scenes.ts'

const END: Instruction = { op: 'end', outcome: 'tie' }
const double = (...instructions: Instruction[]) => doubleOf([...DOUBLE_LEADS, ...instructions, END])

const sceneOf = (name: string, ...instructions: Instruction[]) =>
  scenesOf(double(...instructions)).find((scene) => scene.name === name)

// The first op after DOUBLE_LEADS.
const FIRST = DOUBLE_LEADS.length

const hp = (side: BattlerPosition, left: number): Instruction => ({ op: 'hp', side, hp: left })
const barOf = (name: string, x: number, y: number, filled: number) => ({
  probe: 'bar',
  shot: name,
  bar: { x, y, width: 48, empty: SCREEN.farHpBar.empty },
  filled,
})

describe('the intro of a double, on the screen (#160)', () => {
  it('shows both ball displays before the first SEND_OUT, the far one 8 pixels above a single’s', () => {
    const cellsOf = (name: string, stream = double()) => {
      const scene = scenesOf(stream).find((found) => found.name === name)
      expect(scene?.shots[0]?.done).toBe(1)
      return scene?.check.probe === 'balls' ? scene.check.cells : []
    }
    const single = streamOf([...DOUBLE_LEADS.slice(0, 1), ...DOUBLE_LEADS.slice(2, 3), END])
    expect(cellsOf('near-balls')).toEqual(cellsOf('near-balls', single))
    const raised = cellsOf('far-balls', single).map((cell) => ({ ...cell, y: cell.y - 8 }))
    expect(cellsOf('far-balls')).toEqual(raised)
  })

  it('looks for the four full HP bars after the last of the four SEND_OUTs', () => {
    const full = (x: number, y: number) => ({
      probe: 'blank',
      shot: 'send-outs',
      region: { x, y, width: 48, height: 1 },
      colour: 0x5ad684,
    })
    expect(sceneOf('send-outs')).toEqual({
      name: 'send-outs',
      shots: [{ name: 'send-outs', done: FIRST, frames: 0 }],
      check: {
        probe: 'all',
        checks: [full(175, 79), full(52, 22), full(187, 104), full(40, 47)],
      },
    })
  })

  it('looks for the "Lv" glyph of the far left healthbox after the last of them', () => {
    const scene = sceneOf('level')
    expect(scene?.shots).toEqual([{ name: 'level', done: FIRST, frames: 0 }])
    expect(scene?.check).toMatchObject({ region: { x: 77, y: 10, width: 8, height: 8 } })
  })
})

describe('the HP bars of a double, on the screen (#160)', () => {
  it('reads the far bar of the position whose HP changed', () => {
    const left = sceneOf('first-hp', hp('near', 10), hp('far', 71))
    expect(left?.shots).toEqual([{ name: 'first-hp', done: FIRST + 2, frames: 0 }])
    expect(left?.check).toEqual(barOf('first-hp', 52, 22, 34))
    const right = sceneOf('first-hp', hp('far', 0), hp('farRight', 71))
    expect(right?.check).toEqual(barOf('first-hp', 40, 47, 34))
  })

  // The progress count jumps over a group, so no frame shows `done` at an op inside one.
  it('takes no HP change inside a TOGETHER', () => {
    const group: Instruction[] = [
      { op: 'together', count: 2 },
      hp('far', 71),
      hp('farRight', 50),
      hp('far', 25),
    ]
    expect(sceneOf('first-hp', ...group)?.shots[0]?.done).toBe(FIRST + 4)
    expect(sceneOf('first-hp', ...group.slice(0, 3))).toBeUndefined()
  })

  it('shoots the first spread on the frame after its bars and reads the bar of each target', () => {
    const scene = sceneOf(
      'first-spread',
      { op: 'together', count: 2 },
      { op: 'hit', side: 'near', effectiveness: 'normal' },
      { op: 'hit', side: 'nearRight', effectiveness: 'normal' },
      { op: 'together', count: 2 },
      hp('near', 94),
      hp('nearRight', 17),
      { op: 'flushTextBox' },
    )
    expect(scene?.shots).toEqual([{ name: 'first-spread', done: FIRST + 6, frames: 0 }])
    expect(scene?.check).toEqual({
      probe: 'all',
      checks: [barOf('first-spread', 175, 79, 45), barOf('first-spread', 187, 104, 8)],
    })
  })

  it('reads three bars when the spread hit the user’s ally too', () => {
    const group = [hp('near', 50), hp('far', 50), hp('farRight', 50)]
    const scene = sceneOf('first-spread', { op: 'together', count: 3 }, ...group)
    expect(scene?.shots[0]?.done).toBe(FIRST + 4)
    expect(scene?.check).toMatchObject({ checks: [{}, {}, {}] })
  })

  it('misses the spread in a double without one, and asks a single for none', () => {
    expect(missingScenes(double())).toContain('first-spread')
    expect(missingScenes(streamOf([END]))).not.toContain('first-spread')
  })
})

describe('the probe of several places at once (#160)', () => {
  const white = { width: 4, height: 1, rgb: new Uint8Array(12).fill(255) }
  const left = { x: 0, y: 0, width: 2, height: 1 }
  const blank = (colour: number) => ({ probe: 'blank', shot: 'a', region: left, colour }) as const
  const verdict = (...colours: number[]) =>
    checkShots({ probe: 'all', checks: colours.map(blank) }, new Map([['a', white]]))

  it('passes when each of its checks passes, and says what each saw', () => {
    expect(verdict(0xffffff, 0xffffff)).toEqual({
      pass: true,
      detail: 'one colour, 0xffffff; one colour, 0xffffff',
    })
  })

  it('fails when one of them fails, and when it has none', () => {
    expect(verdict(0xffffff, 0).pass).toBe(false)
    expect(verdict().pass).toBe(false)
  })
})

describe('the outro of a double, on the screen (#160)', () => {
  type Outcome = Extract<Instruction, { op: 'end' }>['outcome']
  const framesAfter = (outcome: Outcome, ...instructions: Instruction[]) => {
    const stream = doubleOf([
      ...DOUBLE_LEADS,
      ...instructions,
      { op: 'print', text: 'Alice won!' },
      { op: 'end', outcome },
    ])
    return scenesOf(stream).find((scene) => scene.name === 'outro')?.shots[0]?.frames
  }
  const framesOf = (...instructions: Instruction[]) => framesAfter('nearWon', ...instructions)
  const faints = (['far', 'farRight', 'near'] as const).map(
    (side) => ({ op: 'faint', side }) as const,
  )

  it('waits for each mon that goes back into its ball before the trainer comes in', () => {
    expect(framesOf()).toBe(270)
    expect(framesOf(...faints.slice(0, 2))).toBe(204)
    expect(framesOf(...faints)).toBe(171)
    expect(framesAfter('farWon')).toBe(270)
  })

  // Without a winner Outro_SlideWinnerIn returns at once and the hold lasts 120 frames, so the fade
  // starts after the returns and 120 more; the shot lies 90 frames into the hold, as with a winner.
  it('leaves the trainer’s slide out when no winner comes in', () => {
    expect(framesAfter('tie')).toBe(222)
    expect(framesAfter('unknown')).toBe(222)
    expect(framesAfter('tie', ...faints)).toBe(123)
  })

  it('counts a replacement and no mon that went back before END', () => {
    const replacement: Instruction = {
      op: 'switchIn',
      side: 'far',
      slot: 2,
      hp: 100,
      status: 'none',
    }
    expect(framesOf({ op: 'withdraw', side: 'far' })).toBe(237)
    expect(framesOf({ op: 'faint', side: 'far' }, replacement)).toBe(270)
  })
})

const overlaps = (a: Region, b: Region) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

describe('a position’s own places on the screen (#160)', () => {
  const POSITIONS: BattlerPosition[] = ['near', 'far', 'nearRight', 'farRight']
  const regionOf = (name: string, ...instructions: Instruction[]) => {
    const check = sceneOf(name, ...instructions)?.check
    if (check?.probe !== 'differs' || check.region === undefined) throw new Error(`no ${name}`)
    return check.region
  }
  const slotAt = (position: BattlerPosition) => (position.endsWith('Right') ? 1 : 0)
  const healthboxes = () =>
    POSITIONS.map((side) =>
      regionOf('first-status', { op: 'status', side, slot: slotAt(side), status: 'par' }),
    )

  it('has a healthbox for each of the four, which do not overlap', () => {
    const boxes = healthboxes()
    expect(boxes.map(({ x, y }) => [x, y])).toEqual([
      [128, 62],
      [13, 5],
      [140, 87],
      [1, 30],
    ])
    const pairs = boxes.flatMap((a, i) => boxes.slice(i + 1).map((b) => [a, b] as const))
    expect(pairs.filter(([a, b]) => overlaps(a, b))).toEqual([])
  })

  it('looks at that healthbox for a Tera, a Mega and a Dynamax', () => {
    const boxes = healthboxes()
    POSITIONS.forEach((side, i) => {
      const box = boxes[i]
      expect(regionOf('first-tera', { op: 'tera', side, teraType: 1 })).toEqual(box)
      const mega: Instruction = { op: 'megaEvolve', side, species: 1 }
      expect(regionOf('first-mega', mega)).toEqual(box)
      expect(regionOf('first-dynamax', { op: 'dynamax', side })).toEqual(box)
    })
  })

  it('looks at the mon of the position for its sprite', () => {
    const sprites = POSITIONS.map((side) =>
      regionOf('first-dynamax-sprite', { op: 'dynamax', side }),
    )
    expect(sprites).toEqual([
      { x: 0, y: 48, width: 64, height: 64 },
      { x: 168, y: 8, width: 64, height: 64 },
      { x: 58, y: 52, width: 64, height: 64 },
      { x: 120, y: 0, width: 64, height: 64 },
    ])
  })

  it('looks for a weather and a Z-Power above the far healthboxes', () => {
    const weather = regionOf(
      'weather-start',
      { op: 'weather', weather: 'sand' },
      { op: 'anim', side: 'near', anim: 'sandstormContinues' },
    )
    const zPower = regionOf('first-zpower', { op: 'zPower', side: 'near' })
    for (const sky of [weather, zPower]) {
      expect(sky.width * sky.height).toBeGreaterThan(500)
      expect(healthboxes().filter((box) => overlaps(box, sky))).toEqual([])
    }
  })
})
