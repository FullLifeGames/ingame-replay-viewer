// Illusion's end (#98, #146) in the stream. Showdown logs `|replace|` after the hit's `-damage` that
// broke the disguise, and the pinned expansion ends it after the hit too (`TryClearIllusion` in
// `MoveEndAbilities`, then `BattleScript_IllusionOff`). ILLUSION_OFF puts the real Pokémon at the
// disguise's position in place, at its HP, with the morph and the health box's name, and the game's
// own line follows.
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build'
import { buildGen3Stream, type Gen3Stream } from '../backend'
import { plain } from '../testing'

const INTRO = [
  '|gen|5',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|teamsize|p1|2',
  '|teamsize|p2|1',
  '|start',
  '|switch|p1a: Latios|Latios, M|100/100',
  '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
  '|turn|1',
  '|move|p2a: Tyranitar|Crunch|p1a: Latios',
  '|-supereffective|p1a: Latios',
]

/** The index of the hit's `-damage`, the first line after the intro. */
const DAMAGE = INTRO.length
const REPLACE = DAMAGE + 1

/** Alice's Zoroark, disguised as Latios, takes Tyranitar's Crunch, then `lines`. */
const streamOf = (...lines: string[]) =>
  buildGen3Stream(buildBattleScript(`${[...INTRO, ...lines].join('\n')}\n`))

/** The instructions of the log lines from `first` on, with plain spaces, without the END. */
const sceneFrom = (stream: Gen3Stream, first: number) =>
  stream.instructions
    .filter(({ line, instruction }) => line >= first && instruction.op !== 'end')
    .map(({ instruction }) => plain(instruction))

/** The HP op of the hit on the disguise, whose HP the real Pokémon takes over. */
function hpOfHit(stream: Gen3Stream) {
  const hp = stream.instructions.find(
    ({ line, instruction }) => line === DAMAGE && instruction.op === 'hp',
  )?.instruction
  if (hp?.op !== 'hp') throw new Error('the hit has no HP op')
  return hp.hp
}

const WORE_OFF = "Zoroark's illusion wore off!"

describe("Illusion's end (#98, #146)", () => {
  it('plays ILLUSION_OFF and its line, no switch', () => {
    const stream = streamOf(
      '|-damage|p1a: Latios|40/100',
      '|replace|p1a: Zoroark|Zoroark, M',
      '|-end|p1a: Zoroark|Illusion',
      '|move|p1a: Zoroark|Focus Blast|p2a: Tyranitar',
      '|-supereffective|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|0 fnt',
      '|faint|p2a: Tyranitar',
      '|win|Alice',
    )
    const scene = sceneFrom(stream, REPLACE)

    expect(scene.slice(0, 2)).toEqual([{ op: 'illusionOff', side: 'near', slot: 1 }, WORE_OFF])
    expect(scene[2]).toBe('Zoroark used Focus Blast!')
    expect(scene[3]).toMatchObject({ op: 'move', user: 'near' })
    const ops = scene.flatMap((step) => (typeof step === 'string' ? [] : [step.op]))
    expect(ops).not.toContain('withdraw')
    expect(ops).not.toContain('switchIn')
    expect(stream.fallbacks.filter(({ line }) => line >= DAMAGE)).toEqual([])
  })

  it('takes over the HP the hit left, which the ROM carries from the disguise', () => {
    const stream = streamOf('|-damage|p1a: Latios|40/100', '|replace|p1a: Zoroark|Zoroark, M')

    expect(hpOfHit(stream)).toBe(40)
    expect(sceneFrom(stream, REPLACE)).toEqual([{ op: 'illusionOff', side: 'near', slot: 1 }])
  })

  it('ends the disguise at 0 HP before the real Pokémon faints when the hit knocks it out', () => {
    const stream = streamOf(
      '|-damage|p1a: Latios|0 fnt',
      '|replace|p1a: Zoroark|Zoroark, M',
      '|-end|p1a: Zoroark|Illusion',
      '|faint|p1a: Zoroark',
      '|win|Bob',
    )

    expect(hpOfHit(stream)).toBe(0)
    expect(sceneFrom(stream, REPLACE).slice(0, 4)).toEqual([
      { op: 'illusionOff', side: 'near', slot: 1 },
      WORE_OFF,
      { op: 'faint', side: 'near' },
      'Zoroark fainted!',
    ])
  })

  it("lists a fallback of the real Pokémon's name on the line that first shows it", () => {
    const stream = streamOf('|-damage|p1a: Latios|40/100', '|replace|p1a: Fox🦊|Zoroark, M')

    expect(stream.fallbacks.filter(({ kind }) => kind === 'character')).toEqual([
      expect.objectContaining({ line: REPLACE }),
    ])
  })
})

// Scenes of #197 (R15): a Zoroark the log never showed, which stood as Bronzong.
describe('a Zoroark the log never showed (#197)', () => {
  const HIDDEN = [
    '|gen|9',
    '|player|p1|Alice|1|',
    '|player|p2|Bob|2|',
    '|teamsize|p1|2',
    '|teamsize|p2|3',
    '|start',
    '|switch|p1a: Regice|Regice|100/100',
    '|switch|p2a: Bronzong|Bronzong|100/100',
  ]
  const streamFor = (...lines: string[]) =>
    buildGen3Stream(buildBattleScript(`${[...HIDDEN, ...lines].join('\n')}\n`))
  const textsOf = (stream: Gen3Stream) =>
    stream.instructions.flatMap(({ instruction }) => {
      const text = plain(instruction)
      return typeof text === 'string' ? [text] : []
    })

  it('says the Wish of the disguise that used it came true', () => {
    const stream = streamFor(
      '|move|p2a: Bronzong|Wish|p2a: Bronzong',
      '|switch|p2a: Sharpedo|Sharpedo, M|50/100',
      '|-heal|p2a: Sharpedo|100/100|[from] move: Wish|[wisher] Zoroark',
    )

    expect(textsOf(stream)).toContain("The opposing Bronzong's wish came true!")
  })

  it('plays on after a Revival Blessing it dropped', () => {
    const stream = streamFor(
      '|faint|p2a: Bronzong',
      '|-heal|p2: Zoroark|50/100|[from] move: Revival Blessing',
      '|switch|p2a: Zoroark|Zoroark, M|50/100',
    )

    expect(stream.instructions.at(-1)?.instruction.op).toBe('end')
  })

  it('plays on after a replace it dropped', () => {
    const stream = streamFor('|faint|p2a: Bronzong', '|replace|p2a: Zoroark|Zoroark, F')

    expect(stream.instructions.at(-1)?.instruction.op).toBe('end')
  })
})
