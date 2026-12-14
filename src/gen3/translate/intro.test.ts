// The avatar of each side (#161): a reconnect that names none keeps it, and one the game has no
// picture for is listed.
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build'
import { buildGen3Stream } from '../backend'
import { decodeStream } from '../stream/decode'
import pics from '../tables/trainer-pics.json'

/** The trainer pics and the avatar rows of a battle that starts with the lines `players`. */
function avatarsOf(...players: string[]) {
  const log = [
    '|gen|3',
    ...players,
    '|start',
    '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
    '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
  ]
  const { bytes, fallbacks } = buildGen3Stream(buildBattleScript(log.join('\n')))
  const { near, far } = decodeStream(bytes).trainers
  const rows = fallbacks.filter(({ kind }) => kind === 'avatar')
  return { near: near.trainerPic, far: far.trainerPic, rows }
}

// Scene: Bob's connection drops and he joins again; the log's second line of his names no avatar.
describe('the avatar of a side with several player lines', () => {
  const near = '|player|p1|Alice|steven|'

  it('stays when a reconnect names none', () => {
    const { far, rows } = avatarsOf(near, '|player|p2|Bob|red|', '|player|p2|Bob|')
    expect(far).toBe(pics.TRAINER_PIC_RED)
    expect(rows).toEqual([])
  })

  it('is the one a later line names', () => {
    const late = avatarsOf(near, '|player|p2|Bob|', '|player|p2|Bob|red|')
    expect(late.far).toBe(pics.TRAINER_PIC_RED)
    const changed = avatarsOf(near, '|player|p2|Bob|266|', '|player|p2|Bob|red|')
    expect(changed.far).toBe(pics.TRAINER_PIC_RED)
    expect(changed.rows).toEqual([])
  })

  it('lists one row when the lines name one avatar twice', () => {
    const { rows } = avatarsOf(near, '|player|p2|Bob|266|', '|player|p2|Bob|266|')
    expect(rows.map(({ line }) => line)).toEqual([3])
  })
})

// Scene: an avatar is a number, or a trainer the game draws from the front alone.
describe('an avatar with no picture in the game', () => {
  it('lists one row on each side, at its player line', () => {
    const { near, far, rows } = avatarsOf('|player|p1|Alice|norman|', '|player|p2|Bob|266|')
    expect([near, far]).toEqual([pics.TRAINER_PIC_BRENDAN, pics.TRAINER_PIC_MAY])
    expect(rows).toEqual([
      { line: 1, kind: 'avatar', detail: 'no back picture in the game matches "norman"' },
      { line: 2, kind: 'avatar', detail: 'no front picture in the game matches "nate"' },
    ])
  })

  it('lists none for a side with no avatar', () => {
    expect(avatarsOf('|player|p1|Alice|', '|player|p2|Bob|').rows).toEqual([])
  })

  it('lists none for an avatar that is the stand-in itself', () => {
    expect(avatarsOf('|player|p1|Alice|brendan|', '|player|p2|Bob|may|').rows).toEqual([])
  })
})
