import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import type { BattleScript } from '../../script/events.ts'
import type { Side } from '../../script/types.ts'
import { shownMembers } from './teams.ts'

// The rule of the name the game shows for a party member, which the party (partyTeams) and the
// count of newer content (#169, scripts/gen5-newer-count.ts) share: the log's name for a member
// sent in, else its base species' name, as Team Preview shows it.

/** A short log of generation `gen` with Team Preview: Ann shows `near`, Bob a lone Starmie, and
 * each sends out the member `sent` names. */
function previewLog(gen: number, near: readonly string[], sent: string): string {
  return [
    '|gametype|singles',
    '|player|p1|Ann|1|',
    '|player|p2|Bob|2|',
    `|gen|${String(gen)}`,
    `|tier|[Gen ${String(gen)}] OU`,
    '|clearpoke',
    ...near.map((species) => `|poke|p1|${species}|item`),
    '|poke|p2|Starmie|item',
    '|teampreview',
    `|teamsize|p1|${String(near.length)}`,
    '|teamsize|p2|1',
    '|start',
    sent,
    '|switch|p2a: Starmie|Starmie|100/100',
    '|turn|1',
    '',
  ].join('\n')
}

const GEN5 = buildBattleScript(
  previewLog(
    5,
    ['Landorus-Therian, M', 'Keldeo', 'Ferrothorn, F'],
    '|switch|p1a: Fé|Ferrothorn, F|100/100',
  ),
)

/** Each shown member's species, name and line. */
const named = (script: BattleScript, side: Side, base?: (species: string) => string) =>
  shownMembers(script, side, [], base).map(({ member, line }) => ({
    species: member.species,
    name: member.name,
    line,
  }))

// The lines of GEN5's Team Preview and its first switch-in, counted from 0.
const TEAMPREVIEW_LINE = 10
const SENT_LINE = 14

describe('the name the game shows for a party member', () => {
  it('is the log’s name for a member sent in and the base species’ for the rest', () => {
    expect(named(GEN5, 'near')).toEqual([
      { species: 'Ferrothorn', name: 'Fé', line: SENT_LINE },
      { species: 'Landorus-Therian', name: 'Landorus', line: TEAMPREVIEW_LINE },
      { species: 'Keldeo', name: 'Keldeo', line: TEAMPREVIEW_LINE },
    ])
  })

  // Scene: Team Preview shows a member the client's team lacks, and the side's team size counts
  // it; it goes by its base species.
  it('is the base species’ for a member Team Preview alone shows', () => {
    const preview = GEN5.preview ?? { near: [], far: [] }
    const thundurus = { species: 'Thundurus-Therian', level: 100 } as const
    const events = GEN5.events.map((event) =>
      event.kind === 'teamSize' && event.side === 'near' ? { ...event, size: 4 } : event,
    )
    const more = { ...GEN5, events, preview: { ...preview, near: [...preview.near, thundurus] } }
    expect(named(more, 'near').at(-1)).toEqual({
      species: 'Thundurus-Therian',
      name: 'Thundurus',
      line: TEAMPREVIEW_LINE,
    })
  })

  // Scene: a Gen 9 team with a forme Gen 5 lacks; the party's own base refuses it, and a count
  // passes @pkmn's base of every generation.
  it('takes the base species from the base it is given', () => {
    const script = buildBattleScript(
      previewLog(9, ['Slowking-Galar', 'Kingambit, M'], '|switch|p1a: Gambit|Kingambit, M|100/100'),
    )
    expect(() => named(script, 'near')).toThrow('no Gen 5 species Slowking-Galar')
    const base = (species: string) => Dex.species.get(species).baseSpecies
    expect(named(script, 'near', base)).toEqual([
      { species: 'Kingambit', name: 'Gambit', line: SENT_LINE - 1 },
      { species: 'Slowking-Galar', name: 'Slowking', line: TEAMPREVIEW_LINE - 1 },
    ])
  })
})
