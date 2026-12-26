// A Dynamax and a form with more HP on a replay's real HP (#218): MAX_HP stands right before the op
// that shows the new maximum, and the silent heal behind the change moves no bar.
import { describe, expect, it } from 'vitest'

import { speciesOf } from '../tables/lookup'
import {
  TOXAPEX,
  SINGLE,
  FLUSH,
  PAUSE,
  battle,
  opsOf,
  single,
  maxHp,
  hp,
  switchIn,
  withdraw,
  DYNAMAX,
  DYNAMAXED,
} from './max-hp-testing'

describe('a Dynamax on real HP', () => {
  it('writes the doubled maximum after its line and before DYNAMAX, then the heal moves nothing', () => {
    const scene = battle(8, SINGLE, DYNAMAX)

    expect(opsOf(scene)).toEqual([...DYNAMAXED, hp('near', 582)])
    const steps = scene.after.map(({ line, instruction }) => [line - scene.first, instruction.op])
    expect(steps).toEqual([
      [0, 'flushTextBox'],
      [0, 'printWait'],
      [0, 'print'],
      [1, 'maxHp'],
      [0, 'dynamax'],
      [1, 'hp'],
    ])
  })

  it("takes no other heal for the change's own, which would show its HP too early", () => {
    const scene = single(
      '|-damage|p1a: Cradily|97/291',
      '|-start|p1a: Cradily|Dynamax|',
      '|-heal|p1a: Cradily|200/582|[from] move: Recover',
    )
    const numbers = scene.filter(({ op }) => op === 'maxHp' || op === 'dynamax' || op === 'hp')

    expect(numbers.slice(1)).toEqual([
      { op: 'dynamax', side: 'near' },
      maxHp('near', 0, 582, 194),
      hp('near', 200),
    ])
  })

  it('writes the usual maximum with the HP left before DYNAMAX_END', () => {
    const scene = single(
      ...DYNAMAX,
      '|-damage|p1a: Cradily|193/582',
      '|-end|p1a: Cradily|Dynamax',
      '|-heal|p1a: Cradily|97/291|[silent]',
    )

    expect(scene.slice(-4)).toEqual([
      FLUSH,
      maxHp('near', 0, 291, 97),
      { op: 'dynamaxEnd', side: 'near' },
      hp('near', 97),
    ])
  })

  it('holds the usual maximum back until "come back!" when its Pokémon leaves', () => {
    const scene = battle(8, SINGLE, [
      '|-start|p2a: Appletun|Dynamax|Gmax',
      '|-heal|p2a: Appletun|600/600|[silent]',
      '|-end|p2a: Appletun|Dynamax',
      '|-heal|p2a: Appletun|300/300|[silent]',
      TOXAPEX,
    ])
    const leaves = scene.after.slice(-9)
    // The Gigantamax leaves its form before the usual maximum (#259).
    const own = speciesOf('Appletun').number
    const form = { op: 'formChange', side: 'far', species: own, look: 'none', lasting: false }

    expect(leaves[0]?.instruction).toMatchObject({ op: 'print' })
    expect(opsOf(scene).slice(4)).toEqual([
      hp('far', 600),
      FLUSH,
      form,
      maxHp('far', 0, 300, 300),
      { op: 'dynamaxEnd', side: 'far' },
      PAUSE,
      withdraw('far'),
      switchIn('far', 1, 206),
    ])
    // Each op keeps the log line it comes from, the heal's included.
    expect(leaves.map(({ line }) => line - scene.first)).toEqual([4, 2, 2, 3, 2, 2, 4, 4, 4])
  })

  // The log writes no end at a faint (`undodynamax BS_FAINTED`).
  it('goes back to the usual maximum at 0 HP before the faint', () => {
    expect(
      single(...DYNAMAX, '|-damage|p1a: Cradily|0 fnt', '|faint|p1a: Cradily').slice(-6),
    ).toEqual([
      hp('near', 0),
      FLUSH,
      maxHp('near', 0, 291, 0),
      { op: 'dynamaxEnd', side: 'near' },
      PAUSE,
      { op: 'faint', side: 'near' },
    ])
  })

  it('plays an end whose heal keeps the maximum as before', () => {
    const scene = single(
      '|-start|p2a: Appletun|Dynamax|',
      '|-end|p2a: Appletun|Dynamax',
      '|-heal|p2a: Appletun|300/300|[silent]',
      TOXAPEX,
    )

    expect(scene.filter(({ op }) => op === 'maxHp' || op === 'hp')).toEqual([hp('far', 300)])
  })
})

describe('a form with another maximum', () => {
  const change = (name: string, look: string) => ({
    op: 'formChange',
    side: 'near',
    species: speciesOf(name).number,
    look,
    lasting: true,
  })
  const formOps = (scene: ReturnType<typeof opsOf>) =>
    scene.filter(({ op }) => op === 'maxHp' || op === 'formChange' || op === 'tera' || op === 'hp')

  it('writes MAX_HP right before Power Construct changes the form', () => {
    const scene = single(
      '|switch|p1a: Zygarde|Zygarde, L70|146/298',
      '|-activate|p1a: Zygarde|ability: Power Construct',
      '|detailschange|p1a: Zygarde|Zygarde-Complete, L70',
      '|-heal|p1a: Zygarde|266/418|[silent]',
    )

    expect(formOps(scene)).toEqual([
      maxHp('near', 1, 418, 266),
      change('Zygarde-Complete', 'powerConstruct'),
      hp('near', 266),
    ])
    const at = scene.findIndex(({ op }) => op === 'maxHp')
    expect(scene[at + 1]?.op).toBe('formChange')
  })

  it('writes it right before Tera Shift, and before the Tera forme that stands before TERA', () => {
    const scene = opsOf(
      battle(9, SINGLE, [
        '|switch|p1a: Terapagos|Terapagos, M|321/321',
        '|-activate|p1a: Terapagos|ability: Tera Shift',
        '|detailschange|p1a: Terapagos|Terapagos-Terastal, M',
        '|-heal|p1a: Terapagos|331/331|[silent]',
        '|-damage|p1a: Terapagos|231/331',
        '|-terastallize|p1a: Terapagos|Stellar',
        '|detailschange|p1a: Terapagos|Terapagos-Stellar, M, tera:Stellar',
        '|-heal|p1a: Terapagos|361/461|[silent]',
      ]),
    )

    expect(formOps(scene)).toEqual([
      maxHp('near', 1, 331, 331),
      change('Terapagos-Terastal', 'change'),
      hp('near', 331),
      hp('near', 231),
      maxHp('near', 1, 461, 361),
      change('Terapagos-Stellar', 'none'),
      expect.objectContaining({ op: 'tera' }),
      hp('near', 361),
    ])
  })

  it('looks no further than the heal of its own change', () => {
    const scene = single(
      '|switch|p1a: Eiscue|Eiscue, M|291/291',
      '|-activate|p1a: Eiscue|ability: Ice Face',
      '|detailschange|p1a: Eiscue|Eiscue-Noice, M',
      '|turn|2',
      '|-start|p1a: Eiscue|Dynamax|',
      '|-heal|p1a: Eiscue|582/582|[silent]',
    )
    const ops = scene.map(({ op }) => op)

    expect(ops.filter((op) => op === 'maxHp')).toHaveLength(1)
    expect(ops.indexOf('maxHp')).toBeGreaterThan(ops.indexOf('turn'))
  })
})
