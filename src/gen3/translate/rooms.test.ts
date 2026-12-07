// The rooms and Gravity (#171). A room move prints from `gRoomsStringIds` after its animation
// (BattleScript_EffectTrickRoom, BattleScript_EffectMagicRoom): its start, or its end when the
// room was up already. Gravity prints its line after its animation
// (BattleScript_EffectGravityInternal). Each end at the end of a turn prints its own line
// (BattleScript_TrickRoomEnds and the others). None of them changes the background.
import { describe, expect, it } from 'vitest'

import { moveOf } from '../tables/lookup'
import { gen7SceneOf } from '../testing'

const TURN = '|turn|1'

const used = (move: string) => ({
  op: 'move',
  user: 'far',
  target: 'far',
  move: moveOf(move).number,
  animTurn: 0,
})

describe('Trick Room', () => {
  it('says its user twisted the dimensions after the move, and its end in the game words', () => {
    const scene = gen7SceneOf(
      TURN,
      '|move|p2a: Tyranitar|Trick Room|p2a: Tyranitar',
      '|-fieldstart|move: Trick Room|[of] p2a: Tyranitar',
      '|-fieldend|move: Trick Room',
    )
    expect(scene.steps).toEqual([
      'The opposing Tyranitar used Trick Room!',
      used('Trick Room'),
      'The opposing Tyranitar twisted the dimensions!',
      'The twisted dimensions returned to normal!',
    ])
    expect(scene.fallbacks).toEqual([])
  })

  it('says the end line when its move ends the room', () => {
    const scene = gen7SceneOf(
      TURN,
      '|move|p2a: Tyranitar|Trick Room|p2a: Tyranitar',
      '|-fieldend|move: Trick Room',
    )
    expect(scene.steps.at(-1)).toBe('The twisted dimensions returned to normal!')
    expect(scene.fallbacks).toEqual([])
  })

  it('names a near user without a prefix', () => {
    const scene = gen7SceneOf(TURN, '|-fieldstart|move: Trick Room|[of] p1a: Dugtrio')
    expect(scene.steps).toEqual(['Dugtrio twisted the dimensions!'])
  })

  it('says our line and lists it when the log names no user', () => {
    const scene = gen7SceneOf(TURN, '|-fieldstart|move: Trick Room')
    expect(scene.steps).toEqual(['Trick Room took effect!'])
    expect(scene.fallbacks).toMatchObject([{ kind: 'phrase' }])
  })
})

// As the simulator logs them: Gravity names no user, and Magic Room names its user at its end too.
describe('Gravity, Magic Room and Wonder Room', () => {
  const OF = '|[of] p2a: Tyranitar'
  it.each([
    {
      name: 'Gravity',
      startOf: '',
      endOf: '',
      start: 'Gravity intensified!',
      end: 'Gravity returned to normal!',
    },
    {
      name: 'Magic Room',
      startOf: OF,
      endOf: OF,
      start: "It created a bizarre area in which Pokémon's held items lose their effects!",
      end: "Magic Room wore off, and held items' effects returned to normal!",
    },
    {
      name: 'Wonder Room',
      startOf: OF,
      endOf: '',
      start: 'It created a bizarre area in which Defense and Sp. Def stats are swapped!',
      end: 'Wonder Room wore off, and Defense and Sp. Def stats returned to normal!',
    },
  ])(
    'says the start and end of $name in the game words',
    ({ name, startOf, endOf, start, end }) => {
      const scene = gen7SceneOf(
        TURN,
        `|move|p2a: Tyranitar|${name}|p2a: Tyranitar`,
        `|-fieldstart|move: ${name}${startOf}`,
        `|-fieldend|move: ${name}${endOf}`,
      )
      expect(scene.steps).toEqual([`The opposing Tyranitar used ${name}!`, used(name), start, end])
      expect(scene.fallbacks).toEqual([])
    },
  )
})
