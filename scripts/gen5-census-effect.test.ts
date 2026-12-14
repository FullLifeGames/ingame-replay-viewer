import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../src/script/build.ts'
import { effectsOf } from './gen5-census-effect.ts'

// Scene: a field effect's end names what ended, in the log's second field (#202). Trick Room ends
// after Tyranitar's Crunch, and the census must file its end under Trick Room, not under the move
// before it.
const LOG = [
  '|gametype|doubles',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|gen|5',
  '|teamsize|p1|2',
  '|teamsize|p2|2',
  '|start',
  '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
  '|switch|p1b: Gengar|Gengar, M|100/100',
  '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
  '|switch|p2b: Snorlax|Snorlax, M|100/100',
  '|turn|1',
  '|move|p2a: Tyranitar|Crunch|p1a: Dugtrio',
  '|-damage|p1a: Dugtrio|60/100',
  '|',
  '|-fieldend|move: Trick Room',
  '|upkeep',
  '|turn|2',
].join('\n')

describe('the effect of a field effect line', () => {
  const lines = LOG.split('\n')
  const effectOf = effectsOf(buildBattleScript(LOG), LOG)

  it('files the end of Trick Room under Trick Room', () => {
    const end = lines.indexOf('|-fieldend|move: Trick Room')
    expect(effectOf(end, 'no sequence')).toBe('Trick Room')
  })

  it('files the start of a field effect under its own name too', () => {
    const start = ['|-fieldstart|move: Gravity']
    const log = [...lines.slice(0, 13), ...start, '|turn|2'].join('\n')
    const at = log.split('\n').indexOf(start[0] ?? '')
    expect(effectsOf(buildBattleScript(log), log)(at, 'no sequence')).toBe('Gravity')
  })
})
