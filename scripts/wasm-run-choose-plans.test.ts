import { describe, expect, it } from 'vitest'

import { decodeStream } from '../src/gen3/stream/decode.ts'
import { nearAct } from './wasm-run-choose-acts.ts'
import { choosePlan, type NamedPlan } from './wasm-run-choose-plans.ts'

/** The stream the slot holds once every part is in: the start, then each menu's next part. */
function wholeOf(plan: NamedPlan): Uint8Array {
  const parts = [
    plan.stream,
    ...plan.menus.flatMap(({ next }) => (next === undefined ? [] : [next])),
  ]
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  parts.reduce((at, part) => (bytes.set(part, at), at + part.length), 0)
  // The header's length is the worker's to raise (live-channel.ts); the decoder reads it.
  const view = new DataView(bytes.buffer)
  view.setUint32(0x0c, bytes.length - view.getUint32(0x08, true), true)
  return bytes
}

describe('the plans of the module run (#192)', () => {
  it('opens each of Emerald’s menus in the menus battle', () => {
    const plan = choosePlan('menus')
    expect(plan.menus.map(({ want }) => want.end)).toEqual([
      'move',
      'bag',
      'run',
      'switch',
      'switch',
      'closed',
      'switch',
      'closed',
    ])
    expect(plan.menus[6]?.want.slot).toBe(2)
    expect(plan.menus[0]?.want.gimmick).toBe(true)
    const whole = decodeStream(wholeOf(plan))
    // A live battle's near HP are real, so the near box prints them, and the run looks for that.
    expect(whole).toMatchObject({ live: true, hpNumbers: true })
    expect(whole.instructions.filter(({ op }) => op === 'choose')).toHaveLength(8)
    expect(whole.instructions.at(-1)).toEqual({ op: 'end', outcome: 'nearWon' })
  })

  it('reads the near side’s act from the next part', () => {
    const part = ['|-terastallize|p1a: Rotom|Water', '|move|p1a: Rotom|Hydro Pump|p2a: X'].join(
      '\n',
    )
    expect(nearAct(part)).toEqual({ kind: 'move', name: 'Hydro Pump', tera: true })
    expect(nearAct('|switch|p1a: Rotom|Rotom-Wash|100/100')).toEqual({
      kind: 'switch',
      name: 'Rotom',
      species: 'Rotom-Wash',
    })
    expect(nearAct('|cant|p1a: Rotom|slp')).toEqual({ kind: 'none' })
  })

  // Scene: the Gen 9 OU test replay with a near Tera and many near switches, played live.
  it(
    'presses each move the log shows, the Tera and the forced lists of the Gen 9 OU replay',
    { timeout: 300_000 },
    () => {
      const plan = choosePlan('gen9ou-2719598518')
      expect(plan.count.menus).toBeGreaterThan(20)
      expect(plan.count.unshown).toBe(0)
      expect(plan.count.tera).toBe(1)
      expect(plan.count.forced).toBeGreaterThan(0)
      expect(plan.menus.at(-1)?.next).toBeDefined()
      const ops = decodeStream(wholeOf(plan)).instructions.map(({ op }) => op)
      // The part of a stand-in wait follows a menu before that menu's next part (#265).
      expect(ops).toContain('partEnd')
      expect(ops.at(-1)).toBe('end')
    },
  )
})
