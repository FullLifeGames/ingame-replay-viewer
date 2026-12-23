import { Dex } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { formatKind } from './format-group'
import type { FormatKind } from './format-group'
import { DOUBLES_REPLAYS, REPLAYS, replayScript } from './testing'

const RANDOM_REPLAYS = [
  'gen3randombattle-2717609379',
  'gen5randombattle-2732505880',
  'gen8randombattle-2720945002',
  'gen9randombattle-2719775756',
  'gen9randombattle-2719812975',
]

const kindOf = (format: string, gametype?: 'doubles'): FormatKind =>
  formatKind(gametype === undefined ? { format } : { format, doubles: { line: 0 } })

describe('formatKind', () => {
  it.each(REPLAYS.map(({ id }) => id))('sorts %s as a random battle or as OU', (id) => {
    const kind = RANDOM_REPLAYS.includes(id) ? 'random' : 'ou'
    expect(formatKind(replayScript(id))).toBe(kind)
  })

  it.each(DOUBLES_REPLAYS.map(({ id }) => id))('sorts %s as doubles', (id) => {
    expect(formatKind(replayScript(id))).toBe('doubles')
  })

  it.each<[FormatKind, string]>([
    ['random', '[Gen 9] Random Doubles Battle'],
    ['random', '[Gen 9] BSS Factory'],
    ['random', '[Gen 9] Hackmons Cup'],
    ['random', '[Gen 9] Challenge Cup 2v2'],
    ['random', '[Gen 9] Broken Cup'],
    ['random', '[Gen 8] CAP 1v1'],
    ['random', '[Gen 9] Super Staff Bros Ultimate'],
    ['random', '[Gen 9] ChatBats'],
    ['random', '[Gen 9 Champions] Roster Ranch Rumble'],
    ['doubles', '[Gen 9] Doubles OU'],
    ['doubles', '[Gen 9] Doubles Ubers'],
    ['doubles', '[Gen 9 Champions] VGC 2026 Reg M-C (Bo3)'],
    ['doubles', '[Gen 9] 2v2'],
    ['ubers', '[Gen 9] Ubers'],
    ['ubers', '[Gen 9] Anything Goes'],
    ['ubers', '[Gen 9] National Dex AG'],
    ['ou', '[Gen 9] OU'],
    ['ou', '[Gen 9] National Dex OU'],
    ['other', '[Gen 9] UU'],
    ['other', '[Gen 9] Pure Hackmons'],
    ['other', '[Gen 9 Champions] National Dex'],
    ['other', ''],
  ])('reads %s from "%s"', (kind, format) => {
    expect(kindOf(format)).toBe(kind)
  })

  it('knows a double by its game type where the name does not tell it', () => {
    expect(kindOf('[Gen 9] Metronome Battle', 'doubles')).toBe('doubles')
    expect(kindOf('[Gen 9] Metronome Battle')).toBe('other')
    expect(kindOf('[Gen 9] Ubers', 'doubles')).toBe('doubles')
    expect(kindOf('[Gen 9] Random Battle', 'doubles')).toBe('random')
  })

  // The simulator's own list, so that no name of a format with generated teams is missed.
  it('reads as random exactly the formats whose teams the simulator generates', () => {
    const formats = Dex.formats.all()
    const generated = formats.filter(({ team }) => team !== undefined).map(({ name }) => name)
    const random = formats.map(({ name }) => name).filter((name) => kindOf(name) === 'random')

    expect(generated).toContain('[Gen 9] Random Battle')
    expect(random).toEqual(generated)
  })
})
