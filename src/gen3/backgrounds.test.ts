import { describe, expect, it } from 'vitest'

import type { FormatKind } from '../script/format-group'
import { DOUBLES_REPLAYS, REPLAYS, replayScript } from '../script/testing'
import { buildBattleScript } from '../script/build'
import { backgroundOf, FLOORS } from './backgrounds'
import { buildGen3Stream } from './backend'
import { streamFromTurn } from './jump'
import { decodeStream } from './stream/decode'
import { BACKGROUND } from './stream/format'
import type { Background } from './stream/instructions'

const ALL = [...REPLAYS, ...DOUBLES_REPLAYS]
const KINDS = Object.keys(FLOORS) as FormatKind[]
const OU = 'smogtours-gen3ou-994052'
const ouScript = () => replayScript(OU)

const floorOf = (bytes: Uint8Array): Background => decodeStream(bytes).background ?? 'frontier'

describe('the floors of each kind of format (#219)', () => {
  it('lists the floors of each kind', () => {
    expect(FLOORS).toEqual({
      ou: ['sidney', 'phoebe', 'glacia', 'drake', 'champion'],
      ubers: ['groudon', 'kyogre', 'rayquaza'],
      random: ['grass', 'longGrass', 'sand', 'mountain', 'cave', 'water', 'pond', 'underwater'],
      doubles: ['gym', 'leader'],
      other: ['frontier', 'building', 'plain', 'magma', 'aqua'],
    })
  })

  it('gives every background of the game to one kind alone', () => {
    const listed = KINDS.flatMap((kind) => FLOORS[kind])
    expect(listed.toSorted()).toEqual(Object.keys(BACKGROUND).toSorted())
    expect(new Set(listed).size).toBe(listed.length)
  })
})

describe('the floor of a replay', () => {
  it('takes one of the kind’s floors by the replay’s ID', () => {
    expect(backgroundOf(ouScript(), OU)).toBe('champion')
    expect(backgroundOf(ouScript(), 'smogtours-gen3ou-994086')).toBe('sidney')
    expect(
      backgroundOf(replayScript('gen3randombattle-2717609379'), 'gen3randombattle-2717609379'),
    ).toBe('water')
  })

  it('is the same with and without the password part of a private replay’s ID', () => {
    for (const { id } of ALL) {
      const script = replayScript(id)
      const floor = backgroundOf(script, id)
      expect([id, backgroundOf(script, `${id}-0123456789abcdefghijklmnopqrstupw`)]).toEqual([
        id,
        floor,
      ])
    }
  })

  it('is the first floor of the kind without an ID', () => {
    for (const { id } of ALL) {
      const script = replayScript(id)
      expect(FLOORS.ou.concat(FLOORS.random, FLOORS.doubles)).toContain(backgroundOf(script))
    }
    expect(backgroundOf(ouScript())).toBe('sidney')
    expect(backgroundOf({ format: '[Gen 9] Ubers' })).toBe('groudon')
    expect(backgroundOf({ format: '' })).toBe('frontier')
  })
})

describe('the floor in the stream', () => {
  it('is in the header of the replay’s stream', () => {
    expect(floorOf(buildGen3Stream(ouScript(), { id: OU }).bytes)).toBe('champion')
    expect(floorOf(buildGen3Stream(ouScript()).bytes)).toBe('sidney')
  })

  it('is the same from both sides', () => {
    for (const { id, log } of ALL) {
      const far = buildGen3Stream(buildBattleScript(log, 'p2'), { id }).bytes
      expect([id, floorOf(far)]).toEqual([id, backgroundOf(replayScript(id), id)])
    }
  })

  it('stays after a jump to a turn', () => {
    const { bytes } = buildGen3Stream(ouScript(), { id: OU })
    expect(floorOf(streamFromTurn(bytes, 5).bytes)).toBe('champion')
  })
})
