// The confusion animation (#198): `volatileanimation BS_ATTACKER, VOLATILE_CONFUSION` plays
// B_ANIM_STATUS_CONFUSION in the two scripts that show it with a line of their own. A rampage's
// end plays it before "became confused due to fatigue!" (`BattleScript_ConfusionAfterRampage`);
// each turn of the confusion plays it after "is confused!" and its wait
// (`BattleScript_MoveUsedIsConfused`), then the self-hit or the move follows.
import { describe, expect, it } from 'vitest'

import { moveOf } from '../tables/lookup'
import { doublesSceneOf, gen7SceneOf, pause } from '../testing'

const TURN = '|turn|1'

const duck = (side: 'near' | 'far') => ({ op: 'anim', side, anim: 'confusion' })

describe('the confusion of fatigue', () => {
  it('plays the animation before its line', () => {
    const scene = gen7SceneOf(TURN, '|-start|p1a: Dugtrio|confusion|[fatigue]')
    expect(scene.steps).toEqual([duck('near'), 'Dugtrio became confused due to fatigue!'])
    expect(scene.fallbacks).toEqual([])
  })

  it('plays none for a Pokémon that faints of the recoil in the same move', () => {
    const scene = gen7SceneOf(
      TURN,
      '|move|p1a: Dugtrio|Outrage|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|50/100',
      '|-start|p1a: Dugtrio|confusion|[fatigue]',
      '|-damage|p1a: Dugtrio|0 fnt|[from] Recoil',
      '|faint|p1a: Dugtrio',
    )
    expect(scene.steps).not.toContainEqual(duck('near'))
    expect(scene.steps).toContain('Dugtrio became confused due to fatigue!')
  })
})

describe('the confusion of fatigue, with a faint of the turn’s residual damage', () => {
  it('plays the animation for a Pokémon that is alive when the rampage ends', () => {
    const scene = gen7SceneOf(
      TURN,
      '|move|p1a: Dugtrio|Outrage|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|50/100',
      '|-start|p1a: Dugtrio|confusion|[fatigue]',
      '|',
      '|-damage|p1a: Dugtrio|0 fnt|[from] psn|[silent]',
      '|faint|p1a: Dugtrio',
    )
    const at = scene.steps.indexOf('Dugtrio became confused due to fatigue!')
    expect(scene.steps[at - 1]).toEqual(duck('near'))
  })
})

describe('the confusion of each turn', () => {
  it('plays the animation after its line, then the self-hit', () => {
    const scene = gen7SceneOf(
      TURN,
      '|-activate|p1a: Dugtrio|confusion',
      '|-damage|p1a: Dugtrio|80/100|[from] confusion',
    )
    expect(scene.steps).toEqual([
      'Dugtrio is confused!',
      duck('near'),
      'It hurt itself in its confusion!',
      { op: 'hit', side: 'near', effectiveness: 'normal' },
      { op: 'hp', side: 'near', hp: 80 },
    ])
  })

  it('plays the animation after its line, then the move', () => {
    const scene = gen7SceneOf(
      TURN,
      '|-activate|p2a: Tyranitar|confusion',
      '|move|p2a: Tyranitar|Crunch|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|50/100',
    )
    expect(scene.steps.slice(0, 3)).toEqual([
      'The opposing Tyranitar is confused!',
      duck('far'),
      'The opposing Tyranitar used Crunch!',
    ])
    expect(scene.steps[3]).toEqual(
      expect.objectContaining({ op: 'move', move: moveOf('Crunch').number }),
    )
  })
})

describe('the confusion and the terrain block at a right-hand position of a double', () => {
  it('plays the animation on the near right and the far right mon', () => {
    const fatigue = doublesSceneOf('|-start|p1b: Skarmory|confusion|[fatigue]')
    expect(fatigue).toEqual([
      { op: 'anim', side: 'nearRight', anim: 'confusion' },
      'Skarmory became confused due to fatigue!',
    ])
    const turn = doublesSceneOf('|-activate|p2b: Zapdos|confusion')
    expect(turn.slice(0, 2)).toEqual([
      'The opposing Zapdos is confused!',
      { op: 'anim', side: 'farRight', anim: 'confusion' },
    ])
  })

  it('pauses before the block line of the far right mon', () => {
    const scene = doublesSceneOf('|-activate|p2b: Zapdos|move: Psychic Terrain')
    expect(scene).toEqual([
      pause('short', 0),
      'The opposing Zapdos is protected by the Psychic Terrain!',
    ])
  })
})

// `volatileanimation`, then the line (`BattleScript_MoveEffectConfusion`, #228).
describe('a Pokémon that becomes confused', () => {
  it('plays the animation before its line', () => {
    const scene = gen7SceneOf(TURN, '|-start|p1a: Dugtrio|confusion')
    expect(scene.steps).toEqual([duck('near'), 'Dugtrio became confused!'])
  })

  it('plays none for a Pokémon that the move knocks out', () => {
    const scene = gen7SceneOf(
      TURN,
      '|move|p2a: Tyranitar|Swagger|p1a: Dugtrio',
      '|-start|p1a: Dugtrio|confusion',
      '|-damage|p1a: Dugtrio|0 fnt|[from] Recoil',
      '|faint|p1a: Dugtrio',
    )
    expect(scene.steps).not.toContainEqual(duck('near'))
    expect(scene.steps).toContain('Dugtrio became confused!')
  })
})
