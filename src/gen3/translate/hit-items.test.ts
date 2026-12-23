// Items whose lines the game says after the hit that used them (#105, D8): Focus Sash, which Showdown
// logs before the hit's `-damage` and the game says as the hit's result (`Cmd_resultmessage`,
// `BattleScript_HangedOnMsg`), and a berry that weakens a hit (`[weaken]`), which the game says in
// `MoveEndResistBerryMessage` after the hit's lines (`BattleScript_BerryReduceDmg`). Focus Sash's
// line comes after its pop-up and the hang-on animation, as `BattleScript_HangedOnMsg` plays them
// (#134).
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { itemOf } from '../tables/lookup'
import { doublesSceneOf, plain, streamOfLog } from '../testing'

/** The instructions of the log lines from `first` on, with plain spaces, without the END. */
const sceneFrom = (result: ReturnType<typeof streamOfLog>, first: number) =>
  result.instructions
    .filter(({ line, instruction }) => line >= first && instruction.op !== 'end')
    .map(({ instruction }) => plain(instruction))

/** The scene from the hit's HIT on. */
const fromHit = (result: ReturnType<typeof streamOfLog>) => {
  const scene = sceneFrom(result, NEXT)
  return scene.slice(scene.findIndex((step) => typeof step !== 'string' && step.op === 'hit'))
}

const fallbacksFrom = (result: ReturnType<typeof streamOfLog>, first: number) =>
  result.fallbacks.filter(({ line }) => line >= first)

const BRICK_BREAK = '|move|p1a: Dugtrio|Brick Break|p2a: Tyranitar'
const SUPER = '|-supereffective|p2a: Tyranitar'
const SASH = '|-enditem|p2a: Tyranitar|Focus Sash'
const HUNG_ON = 'The opposing Tyranitar hung on using its Focus Sash!'
const SUPER_LINE = "It's super effective!"
const ITEM_GONE = { op: 'item', side: 'far', slot: 0, item: 0 }
const SASH_ITEM = itemOf('Focus Sash').number

/** What `BattleScript_HangedOnMsg` plays on `side` before its line: the pop-up, the hang-on. */
const hangsOnBy = (side: 'far' | 'near', item = SASH_ITEM) => [
  { op: 'itemPopUp', side, item, flush: true },
  { op: 'anim', side, anim: 'hangedOn' },
]

describe.each([
  {
    side: 'far' as const,
    hit: [BRICK_BREAK, SUPER, SASH, '|-damage|p2a: Tyranitar|1/100'],
    line: HUNG_ON,
    gone: ITEM_GONE,
  },
  {
    side: 'near' as const,
    hit: [
      '|move|p2a: Tyranitar|Surf|p1a: Dugtrio',
      '|-supereffective|p1a: Dugtrio',
      '|-enditem|p1a: Dugtrio|Focus Sash',
      '|-damage|p1a: Dugtrio|1/100',
    ],
    line: 'Dugtrio hung on using its Focus Sash!',
    gone: { ...ITEM_GONE, side: 'near' },
  },
])('Focus Sash on the $side side (#105, D8; #134)', ({ side, hit, line, gone }) => {
  it('shows its pop-up and the hang-on after the bar, says its line, clears the item', () => {
    const result = streamOfLog(...hit)
    const scene = fromHit(result)
    expect(scene[0]).toEqual({ op: 'hit', side, effectiveness: 'super' })
    expect(scene[1]).toMatchObject({ op: 'hp', side })
    expect(scene.slice(2)).toEqual([...hangsOnBy(side), line, gone, SUPER_LINE])
    expect(fallbacksFrom(result, NEXT)).toEqual([])
  })
})

describe('Focus Sash after a critical hit (#105, D8)', () => {
  it('plays it after the critical hit line', () => {
    const result = streamOfLog(
      BRICK_BREAK,
      SUPER,
      '|-crit|p2a: Tyranitar',
      SASH,
      '|-damage|p2a: Tyranitar|1/100',
    )
    expect(fromHit(result).slice(2)).toEqual([
      'A critical hit!',
      ...hangsOnBy('far'),
      HUNG_ON,
      ITEM_GONE,
      SUPER_LINE,
    ])
  })
})

describe('a berry that weakens a hit (#105, D8)', () => {
  it('shows the berry as it is eaten, then says it lessened the damage after the hit', () => {
    const result = streamOfLog(
      BRICK_BREAK,
      SUPER,
      '|-enditem|p2a: Tyranitar|Chople Berry|[eat]',
      '|-enditem|p2a: Tyranitar|Chople Berry|[weaken]',
      '|-damage|p2a: Tyranitar|32/100',
    )
    const scene = sceneFrom(result, NEXT)
    const hit = scene.findIndex((step) => typeof step !== 'string' && step.op === 'hit')
    expect(scene.slice(hit - 3, hit)).toEqual([
      { op: 'itemPopUp', side: 'far', item: itemOf('Chople Berry').number, flush: false },
      { op: 'anim', side: 'far', anim: 'heldItemBerry' },
      ITEM_GONE,
    ])
    expect(fromHit(result).slice(2)).toEqual([
      SUPER_LINE,
      "The opposing Tyranitar's Chople Berry lessened the damage it took!",
    ])
    expect(fallbacksFrom(result, NEXT)).toEqual([])
  })
})

describe('an item end that no hit follows', () => {
  it('says its line where the log has it', () => {
    const result = streamOfLog(SASH, '|-enditem|p2a: Tyranitar|Chople Berry|[weaken]')
    expect(sceneFrom(result, NEXT)).toEqual([
      ...hangsOnBy('far'),
      HUNG_ON,
      ITEM_GONE,
      "The opposing Tyranitar's Chople Berry lessened the damage it took!",
    ])
  })
})

// Focus Band activates before the hit's `-damage` and stays held; the game says it as the hit's
// result, as Focus Sash (`BattleScript_HangedOnMsg`, #164).
describe('Focus Band', () => {
  const BAND = '|-activate|p2a: Tyranitar|item: Focus Band'
  const BAND_ITEM = itemOf('Focus Band').number
  const BAND_LINE = 'The opposing Tyranitar hung on using its Focus Band!'

  it('shows its pop-up and the hang-on after the bar, says its line, keeps the item', () => {
    const result = streamOfLog(BRICK_BREAK, SUPER, BAND, '|-damage|p2a: Tyranitar|1/100')
    const scene = fromHit(result)
    expect(scene[1]).toMatchObject({ op: 'hp', side: 'far' })
    expect(scene.slice(2)).toEqual([...hangsOnBy('far', BAND_ITEM), BAND_LINE, SUPER_LINE])
    expect(fallbacksFrom(result, NEXT)).toEqual([])
  })

  // gen3doublesou-2723383886: Earthquake, one foe immune, the other hangs on.
  it('says its line in the hit on its holder in a spread move', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar|[spread] p2a,p2b',
      '|-immune|p2b: Zapdos',
      SUPER,
      BAND,
      '|-damage|p2a: Tyranitar|1/100',
    )
    const bar = scene.findIndex((step) => typeof step === 'object' && step.op === 'hp')
    const said = scene.indexOf(BAND_LINE)
    expect(bar).toBeGreaterThan(-1)
    expect(scene.slice(said - 2, said + 2)).toEqual([
      ...hangsOnBy('far', BAND_ITEM),
      BAND_LINE,
      "It's super effective on the opposing Tyranitar!",
    ])
    expect(said).toBeGreaterThan(bar)
    expect(scene).not.toContainEqual(expect.objectContaining({ op: 'item' }))
  })
})
