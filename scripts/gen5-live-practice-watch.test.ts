import { describe, expect, it } from 'vitest'

import { foeLines } from './gen5-live-practice-watch'

/** A battle's log as the store holds it: Practice Foe's Tyranitar sets sand at the start, its
 * Landorus comes in with Intimidate at turn 3, and its Tyranitar faints at turn 5; the near
 * player's own ability and faint stand beside them. */
const LOG = [
  '|player|p1|Practice Player|',
  '|player|p2|Practice Foe|',
  '|start',
  '|switch|p1a: Jirachi|Jirachi|100/100',
  '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
  '|-weather|Sandstorm|[from] ability: Sand Stream|[of] p2a: Tyranitar',
  '|turn|1',
  '|move|p1a: Jirachi|Iron Head|p2a: Tyranitar',
  '|-ability|p1a: Jirachi|Serene Grace',
  '|turn|2',
  '|turn|3',
  '|switch|p2a: Landorus|Landorus-Therian, M|100/100',
  '|-ability|p2a: Landorus|Intimidate|boost',
  '|-unboost|p1a: Jirachi|atk|1',
  '|-damage|p2a: Landorus|80/100|[from] ability: Rough Skin|[of] p1a: Jirachi',
  '|turn|4',
  '|faint|p1a: Jirachi',
  '|turn|5',
  '|move|p1a: Garchomp|Earthquake|p2a: Tyranitar',
  '|faint|p2a: Tyranitar',
  '|turn|6',
].join('\n')

/** The same battle from the other side: each side's lines swapped. */
const MIRROR = LOG.replaceAll('p1', 'px').replaceAll('p2', 'p1').replaceAll('px', 'p2')

// Scene: while the game plays, the run watches the stored log for the foe's ability pop-up after
// the first turn and for the foe's faint, to take frames of them.
describe('foeLines', () => {
  it('gives the foe’s ability after turn 1 and the foe’s faint, and nothing of the player', () => {
    expect(foeLines(LOG, 'p1')).toEqual([
      { kind: 'ability', turn: 3, line: '|-ability|p2a: Landorus|Intimidate|boost' },
      { kind: 'faint', turn: 5, line: '|faint|p2a: Tyranitar' },
    ])
  })

  it('reads the player as p2 as the mirror', () => {
    expect(foeLines(MIRROR, 'p2')).toEqual([
      { kind: 'ability', turn: 3, line: '|-ability|p1a: Landorus|Intimidate|boost' },
      { kind: 'faint', turn: 5, line: '|faint|p1a: Tyranitar' },
    ])
  })

  it('takes an ability a line names with [from], by its holder in [of] or the line’s subject', () => {
    const log = [
      '|turn|2',
      '|-unboost|p1a: Jirachi|atk|1|[from] ability: Intimidate|[of] p2a: Gyarados',
      '|-immune|p2a: Rotom|[from] ability: Levitate',
      '|-heal|p1a: Jirachi|90/100|[from] ability: Water Absorb',
    ].join('\n')
    expect(foeLines(log, 'p1').map(({ line }) => line)).toEqual([
      '|-unboost|p1a: Jirachi|atk|1|[from] ability: Intimidate|[of] p2a: Gyarados',
      '|-immune|p2a: Rotom|[from] ability: Levitate',
    ])
  })

  it('gives nothing before a battle’s log', () => {
    expect(foeLines('', 'p1')).toEqual([])
  })
})
