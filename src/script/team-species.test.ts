// A team member keeps the species it first showed, also when a later `|detailschange|` turns it
// into another forme for good. The game's party table holds that species, and the backend plays
// the change where the game has an op for it: a Mega's MEGA_EVOLVE gives the Mega forme, and a
// lasting form change the others (#171). A change no ability makes stays a dropped line, so the
// game shows the first species throughout.
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from './build'
import type { BattleScript } from './events'
import type { Side } from './types'

const PLAYERS = ['|player|p1|Alice|1|', '|player|p2|Bob|2|']

const build = (gen: number, ...lines: string[]) =>
  buildBattleScript(`${[`|gen|${String(gen)}`, ...PLAYERS, ...lines].join('\n')}\n`)

const speciesIn = (script: BattleScript, side: Side) =>
  script.teams[side].map(({ species }) => species)

const droppedAs = (script: BattleScript, text: string) =>
  script.dropped.find((dropped) => dropped.text === text)?.reason

describe('a team member whose forme changed for good', () => {
  // Scene: Bob's Delphox Mega Evolves on turn 1 and lives to the end of the log.
  const megaLines = [
    '|detailschange|p2a: Delphox|Delphox-Mega, L50, M',
    '|-mega|p2a: Delphox|Delphox|Delphoxite',
  ]
  const megaLog = [
    '|clearpoke',
    '|poke|p1|Kingambit, L50, F|',
    '|poke|p2|Delphox, L50, M|',
    '|poke|p2|Golurk, L50|',
    '|teampreview|2',
    '|start',
    '|switch|p1a: Kingambit|Kingambit, L50, F|100/100',
    '|switch|p2a: Delphox|Delphox, L50, M|100/100',
    '|turn|1',
    ...megaLines,
  ]

  it('keeps the species of a Mega that lives to the end', () => {
    const script = build(9, ...megaLog, '|turn|2', '|win|Bob')

    expect(speciesIn(script, 'far')).toEqual(['Delphox', 'Golurk'])
    expect(script.events).toContainEqual(
      expect.objectContaining({ kind: 'megaEvolve', species: 'Delphox-Mega' }),
    )
  })

  it('keeps it when the Mega comes back in its Mega forme', () => {
    const script = build(
      9,
      ...megaLog,
      '|switch|p2a: Golurk|Golurk, L50|100/100',
      '|turn|2',
      '|switch|p2a: Delphox|Delphox-Mega, L50, M|100/100',
      '|win|Bob',
    )

    expect(speciesIn(script, 'far')).toEqual(['Delphox', 'Golurk'])
  })

  it('keeps the species of a Primal that lives to the end', () => {
    const primalLines = ['|detailschange|p2a: Groudon|Groudon-Primal', '|-primal|p2a: Groudon']
    const script = build(
      7,
      '|start',
      '|switch|p1a: Kyogre|Kyogre|100/100',
      '|switch|p2a: Groudon|Groudon|100/100',
      ...primalLines,
      '|win|Bob',
    )

    expect(speciesIn(script, 'far')).toEqual(['Groudon'])
    expect(primalLines.map((line) => droppedAs(script, line))).toEqual([
      'unsupported',
      'unsupported',
    ])
  })

  it('keeps the species of a Palafin that comes back as Palafin-Hero', () => {
    const hero = '|detailschange|p1a: Palafin|Palafin-Hero, L50, F'
    const script = build(
      9,
      '|start',
      '|switch|p1a: Palafin|Palafin, L50, F|100/100',
      '|switch|p2a: Golurk|Golurk, L50|100/100',
      '|turn|1',
      hero,
      '|switch|p1a: Arcanine|Arcanine-Hisui, L50, M|100/100',
      '|turn|2',
      '|switch|p1a: Palafin|Palafin-Hero, L50, F|100/100',
      '|-activate|p1a: Palafin|ability: Zero to Hero',
      '|win|Alice',
    )

    expect(speciesIn(script, 'near')).toEqual(['Palafin', 'Arcanine-Hisui'])
    expect(droppedAs(script, hero)).toBeUndefined()
    expect(script.events).toContainEqual(
      expect.objectContaining({ kind: 'formChange', species: 'Palafin-Hero', lasting: true }),
    )
  })

  it('takes the species of the switch line over a forme Team Preview hides', () => {
    const script = build(
      9,
      '|clearpoke',
      '|poke|p1|Urshifu-*, L50, F|',
      '|poke|p2|Golurk, L50|',
      '|teampreview|1',
      '|start',
      '|switch|p1a: Urshifu|Urshifu-Rapid-Strike, L50, F|100/100',
      '|switch|p2a: Golurk|Golurk, L50|100/100',
      '|win|Alice',
    )

    expect(speciesIn(script, 'near')).toEqual(['Urshifu-Rapid-Strike'])
  })
})
