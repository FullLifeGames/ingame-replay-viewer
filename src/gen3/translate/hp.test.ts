import { describe, expect, it } from 'vitest'

import { phraseDetail } from '../../script/details'
import { Gen3Error } from '../errors'
import { NEXT } from '../../script/testing'
import { itemOf, moveOf } from '../tables/lookup'
import { gen9SceneOf, plain, sceneOf, streamOfLog } from '../testing'
import { STATUS_ANIM } from './status'

const hp = (side: 'near' | 'far', value: number) => ({ op: 'hp', side, hp: value })
const revivedSlot = { op: 'maxHp', side: 'far', slot: 0, maxHp: 100, hp: 50 }
const hit = (side: 'near' | 'far') => ({ op: 'hit', side, effectiveness: 'normal' })

describe('a logged HP on the scale of 100 (D5)', () => {
  it('puts 24/48 at 50 of 100 (X15)', () => {
    expect(sceneOf('|-damage|p2a: Tyranitar|24/48')).toContainEqual(hp('far', 50))
  })
})

describe('damage with a cause', () => {
  it('says the weather, then hits and moves the bar', () => {
    expect(sceneOf('|-damage|p1a: Dugtrio|94/100|[from] Sandstorm').map(plain)).toEqual([
      'Dugtrio is buffeted by the sandstorm!',
      hit('near'),
      hp('near', 94),
    ])
  })

  it('says the poison, then plays its animation and moves the bar', () => {
    expect(sceneOf('|-damage|p2a: Tyranitar|88/100 psn|[from] psn').map(plain)).toEqual([
      'The opposing Tyranitar was hurt by its poisoning!',
      { op: 'anim', side: 'far', anim: 'statusPsn' },
      hp('far', 88),
    ])
  })

  it('plays the animation of the status that hurts, as a status given plays it', () => {
    for (const status of ['psn', 'tox', 'brn'] as const) {
      const scene = sceneOf(`|-damage|p2a: Tyranitar|88/100 ${status}|[from] ${status}`)
      expect(scene[1], status).toEqual({ op: 'anim', side: 'far', anim: STATUS_ANIM[status] })
    }
  })

  it('moves the bar before the line for Spikes and recoil', () => {
    const scene = sceneOf(
      '|-damage|p1a: Dugtrio|88/100|[from] Spikes',
      '|-damage|p2a: Tyranitar|90/100|[from] Recoil|[of] p1a: Dugtrio',
    )
    expect(scene.map(plain)).toEqual([
      hp('near', 88),
      'Dugtrio was hurt by the spikes!',
      hp('far', 90),
      'The opposing Tyranitar was damaged by the recoil!',
    ])
  })

  it("plays a trapping move's turn, says it, then moves the bar", () => {
    const scene = sceneOf('|-damage|p2a: Tyranitar|94/100|[from] move: Fire Spin')
    expect(scene.map(plain)).toEqual([
      { op: 'trapTurn', side: 'far', move: moveOf('Fire Spin').number },
      'The opposing Tyranitar is hurt by Fire Spin!',
      hp('far', 94),
    ])
  })

  it('drains a seeded Pokémon with the seed animation, bar, then the line', () => {
    const scene = sceneOf(
      '|-damage|p2a: Tyranitar|88/100|[from] Leech Seed|[of] p1a: Dugtrio',
      '|-heal|p1a: Dugtrio|100/100|[silent]',
    )
    expect(scene.map(plain)).toEqual([
      { op: 'anim', side: 'far', anim: 'leechSeedDrain' },
      hp('far', 88),
      "The opposing Tyranitar's health is sapped by Leech Seed!",
      hp('near', 100),
    ])
  })

  it('lists damage the game has no line for as a fallback', () => {
    const result = streamOfLog('|-damage|p1a: Dugtrio|50/100|[from] Mystery Wind')
    expect(result.fallbacks).toEqual([
      { line: NEXT, kind: 'phrase', detail: phraseDetail('damage from Mystery Wind') },
    ])
  })
})

describe('damage with no cause', () => {
  it('moves the bar alone for a silent change and for HP a move user pays itself', () => {
    const scene = sceneOf(
      '|-damage|p2a: Tyranitar|50/100|[silent]',
      '|move|p1a: Dugtrio|Substitute|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|75/100',
    )
    expect(scene.map(plain)).toEqual([
      hp('far', 50),
      'Dugtrio used Substitute!',
      { op: 'move', user: 'near', target: 'near', move: expect.any(Number) as number, animTurn: 0 },
      hp('near', 75),
    ])
  })

  it('forgets the last user at the next turn', () => {
    const scene = sceneOf(
      '|move|p1a: Dugtrio|Substitute|p1a: Dugtrio',
      '|turn|2',
      '|-damage|p1a: Dugtrio|75/100',
    )
    expect(scene.slice(2).map(plain)).toEqual([
      { op: 'turn', number: 2 },
      hit('near'),
      hp('near', 75),
    ])
  })
})

describe('heals', () => {
  it('shows the item pop-up, plays the held item effect and the heal, then moves the bar', () => {
    expect(sceneOf('|-heal|p1a: Dugtrio|56/100|[from] item: Leftovers').map(plain)).toEqual([
      { op: 'itemPopUp', side: 'near', item: itemOf('Leftovers').number, flush: true },
      { op: 'anim', side: 'near', anim: 'heldItemEffect' },
      { op: 'anim', side: 'near', anim: 'simpleHeal' },
      hp('near', 56),
    ])
  })

  it('plays a Wish, says whose it was, moves the bar and says the HP came back', () => {
    const scene = sceneOf('|-heal|p2a: Tyranitar|100/100|[from] move: Wish|[wisher] Tyranitar')
    expect(scene.map(plain)).toEqual([
      { op: 'anim', side: 'far', anim: 'wishHeal' },
      "The opposing Tyranitar's wish came true!",
      hp('far', 100),
      "The opposing Tyranitar's HP was restored.",
    ])
  })

  it('moves the bar before the line of a recovery move or a drain', () => {
    const scene = sceneOf(
      '|-heal|p1a: Dugtrio|100/100',
      '|-heal|p2a: Tyranitar|60/100|[from] drain|[of] p1a: Dugtrio',
    )
    expect(scene.map(plain)).toEqual([
      hp('near', 100),
      "Dugtrio's HP was restored.",
      hp('far', 60),
      'Dugtrio had its energy drained!',
    ])
  })

  // gen9ou-2719658327: Revival Blessing heals a fainted Pokémon on the bench (#163).
  it('writes the slot and prints the line for a heal of a Pokémon on the bench', () => {
    const scene = gen9SceneOf(
      '|-damage|p2a: Tyranitar|0 fnt',
      '|faint|p2a: Tyranitar',
      '|switch|p2a: Metagross|Metagross|100/100',
      '|move|p2a: Metagross|Revival Blessing|p2a: Metagross',
      '|-heal|p2: Tyranitar|50/100|[from] move: Revival Blessing',
    )
    const heal = scene.steps.filter((_, index) => scene.lines[index] === NEXT + 4)
    expect(heal).toEqual([revivedSlot, "The opposing Tyranitar's HP was restored."])
  })
})

// `BattleScript_GrassyTerrainHeals`: the heal animation, the line, then the bar (#197).
describe('the heal of Grassy Terrain', () => {
  it('plays the animation and says the terrain healed it before the bar', () => {
    const scene = gen9SceneOf('|turn|2', '|-heal|p1a: Dugtrio|60/100|[from] Grassy Terrain')
    expect(scene.steps).toEqual([
      { op: 'anim', side: 'near', anim: 'simpleHeal' },
      'Dugtrio is healed by the grassy terrain!',
      hp('near', 60),
    ])
    expect(scene.fallbacks).toEqual([])
  })

  it('keeps the status icon after the bar', () => {
    const scene = gen9SceneOf(
      '|turn|2',
      '|-status|p1a: Dugtrio|brn',
      '|-heal|p1a: Dugtrio|60/100|[from] Grassy Terrain',
    )
    const heal = scene.steps.filter((_, index) => scene.lines[index] === NEXT + 2)
    expect(heal.slice(-2)).toEqual([
      hp('near', 60),
      { op: 'status', side: 'near', slot: 0, status: 'none' },
    ])
  })
})

// A heal of a Pokémon off the field is Revival Blessing's, on a Pokémon that fainted (#163); any
// other bench heal names a state the script does not know, so it fails by its log line (#197).
describe('a heal of a Pokémon off the field', () => {
  const FAINT = [
    '|-damage|p2a: Tyranitar|0 fnt',
    '|faint|p2a: Tyranitar',
    '|switch|p2a: Metagross|Metagross|100/100',
  ]

  it('writes the slot of a fainted Pokémon, whatever the cause', () => {
    const scene = gen9SceneOf(
      '|turn|2',
      ...FAINT,
      '|-heal|p2: Tyranitar|50/100|[from] move: Healing Wish',
    )
    const heal = scene.steps.filter((_, index) => scene.lines[index] === NEXT + 4)
    expect(heal).toEqual([revivedSlot, "The opposing Tyranitar's HP was restored."])
  })

  // gen9challengecup6v6--48: the Zorua fainted in its disguise's name, so no faint names it.
  it("takes Revival Blessing's heal for a Pokémon whose faint the log hides", () => {
    const scene = gen9SceneOf(
      '|turn|2',
      '|switch|p2a: Metagross|Metagross|100/100',
      '|-heal|p2: Tyranitar|50/100|[from] move: Revival Blessing',
    )
    expect(scene.steps.filter((_, index) => scene.lines[index] === NEXT + 2)).toEqual([
      revivedSlot,
      "The opposing Tyranitar's HP was restored.",
    ])
  })

  it('refuses a heal of a benched Pokémon that never fainted, by its log line', () => {
    const lines = [
      '|turn|2',
      '|switch|p2a: Metagross|Metagross|100/100',
      '|-heal|p2: Tyranitar|50/100|[from] move: Healing Wish',
    ]
    expect(() => gen9SceneOf(...lines)).toThrow(/log line \d+ \(the far side's Tyranitar\)/)
  })

  it('refuses a second heal of a Pokémon the first one revived', () => {
    const lines = [
      '|turn|2',
      ...FAINT,
      '|-heal|p2: Tyranitar|50/100|[from] move: Revival Blessing',
      '|-heal|p2: Tyranitar|90/100|[from] move: Healing Wish',
    ]
    expect(() => gen9SceneOf(...lines)).toThrow(Gen3Error)
  })
})

// `BattleScript_EffectHealingWishRestore` clears the status after the bar (`clearstatus`,
// `updatestatusicon`); the log gives the heal's HP with no status (smogtours-gen6ou-995596, #164).
describe('a heal that cures the status', () => {
  const HEALING_WISH = '[from] move: Healing Wish'
  const healAt = (...lines: string[]) =>
    streamOfLog(...lines)
      .instructions.filter(({ line, instruction }) => line === NEXT + 1 && instruction.op !== 'end')
      .map(({ instruction }) => plain(instruction))

  it('clears the status icon right after the bar when the HP shows none', () => {
    const steps = healAt('|-status|p1a: Dugtrio|brn', `|-heal|p1a: Dugtrio|100/100|${HEALING_WISH}`)
    expect(steps.slice(0, 2)).toEqual([
      hp('near', 100),
      { op: 'status', side: 'near', slot: 0, status: 'none' },
    ])
    expect(steps).toHaveLength(3)
  })

  // The rule reads the HP line, not the cause: the icon follows the HP line Showdown sends, which
  // carries the status whenever the Pokémon has one. Six simulated doubles heal by Leftovers,
  // Grassy Terrain or no cause a Pokémon whose name and index a disguised Zoroark shares, and
  // their HP shows no status while the icon knows one.
  it('clears the status icon after a heal by an item when the HP shows none', () => {
    const steps = healAt(
      '|-status|p1a: Dugtrio|brn',
      '|-heal|p1a: Dugtrio|100/100|[from] item: Leftovers',
    )
    expect(steps).toEqual([
      { op: 'itemPopUp', side: 'near', item: itemOf('Leftovers').number, flush: true },
      { op: 'anim', side: 'near', anim: 'heldItemEffect' },
      { op: 'anim', side: 'near', anim: 'simpleHeal' },
      hp('near', 100),
      { op: 'status', side: 'near', slot: 0, status: 'none' },
    ])
  })

  it('leaves the icon of a heal whose HP shows the status', () => {
    const steps = healAt(
      '|-status|p1a: Dugtrio|brn',
      `|-heal|p1a: Dugtrio|100/100 brn|${HEALING_WISH}`,
    )
    expect(steps.map((step) => (typeof step === 'string' ? 'print' : step.op))).toEqual([
      'hp',
      'print',
    ])
  })
})

/** The ops from the line `from` on, without the closing END. */
const opsFrom = (from: number, ...lines: string[]) =>
  streamOfLog(...lines)
    .instructions.filter(({ line, instruction }) => line >= from && instruction.op !== 'end')
    .map(({ instruction }) => plain(instruction))

// `BattleScript_EffectPainSplit`: the user's bar, the target's bar, then STRINGID_SHAREDPAIN.
describe('Pain Split', () => {
  it("moves the user's bar, then the target's, then says the battlers shared their pain", () => {
    const ops = opsFrom(
      NEXT + 1,
      '|move|p1a: Dugtrio|Pain Split|p2a: Tyranitar',
      '|-sethp|p2a: Tyranitar|60/100|[from] move: Pain Split|[silent]',
      '|-sethp|p1a: Dugtrio|60/100|[from] move: Pain Split',
    )
    expect(ops).toEqual([hp('near', 60), hp('far', 60), 'The battlers shared their pain!'])
  })

  it('reads the older line that names both Pokémon in either order, the user first', () => {
    const move = '|move|p2a: Tyranitar|Pain Split|p1a: Dugtrio'
    const shared = 'The battlers shared their pain!'
    const userLast = '|-sethp|p1a: Dugtrio|60|p2a: Tyranitar|60|[from] move: Pain Split'
    const userFirst = '|-sethp|p2a: Tyranitar|60|p1a: Dugtrio|60|[from] move: Pain Split'
    expect(opsFrom(NEXT + 1, move, userLast)).toEqual([hp('far', 60), hp('near', 60), shared])
    expect(opsFrom(NEXT + 1, move, userFirst)).toEqual([hp('far', 60), hp('near', 60), shared])
  })

  it('moves the bar alone for HP set outright with no Pain Split, and the next hit from there', () => {
    const ops = opsFrom(NEXT, '|-sethp|p1a: Dugtrio|50/100', '|-damage|p1a: Dugtrio|40/100')
    expect(ops).toEqual([hp('near', 50), hit('near'), hp('near', 40)])
  })
})

// A missed kick crashes: the miss, then the crash line and the bar (`BattleScript_RecoilIfMiss`).
describe('the crash of a missed kick', () => {
  it.each(['High Jump Kick', 'Jump Kick', 'Axe Kick', 'Supercell Slam'])(
    'says the miss after its pause, then the crash and the bar for %s',
    (name) => {
      const scene = gen9SceneOf(
        '|turn|2',
        `|move|p1a: Dugtrio|${name}|p2a: Tyranitar|[miss]`,
        '|-miss|p1a: Dugtrio|p2a: Tyranitar',
        `|-damage|p1a: Dugtrio|50/100|[from] ${name}|[of] p1a: Dugtrio`,
      )
      expect(scene.steps.slice(1)).toEqual([
        { op: 'pause', wait: 'short', lead: 0 },
        'The opposing Tyranitar avoided the attack!',
        'Dugtrio kept going and crashed!',
        hp('near', 50),
      ])
    },
  )
})
