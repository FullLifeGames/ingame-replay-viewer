import { describe, expect, it } from 'vitest'

import { readReplay } from '../script/replay'
import { replayLabel } from './label'
import {
  DOUBLES_REPLAYS,
  EXAMPLE_REPLAYS,
  FIRST_REPLAY,
  genOf,
  genOfReplay,
  TEST_REPLAYS,
} from './replays'

/** The label of the census replay of #162: its players' names stay out of the specs, and the
 * last spec here reads them from its JSON. */
const CENSUS_LABEL: unknown = expect.stringMatching(/^Gen 5 OU: .+ vs .+ \(996006\)$/)

/** The label of the Gen 5 random battle of #221, whose players' names stay out of the specs too. */
const RANDOM_LABEL: unknown = expect.stringMatching(
  /^Gen 5 Random Battle: .+ vs .+ \(2732505880\)$/,
)

describe('TEST_REPLAYS', () => {
  it('lists the twenty-nine singles by generation, each by ID, 994052 first', () => {
    expect(FIRST_REPLAY).toBe('smogtours-gen3ou-994052')
    expect(TEST_REPLAYS.map(({ id }) => id)).toEqual([
      'smogtours-gen3ou-994052',
      'smogtours-gen1ou-995161',
      'gen2ou-2718267553',
      'smogtours-gen2ou-993907',
      'gen3ou-2717564545',
      'gen3ou-2718507084',
      'gen3randombattle-2717609379',
      'smogtours-gen3ou-994086',
      'smogtours-gen3ou-994128',
      'smogtours-gen3ou-994141',
      'smogtours-gen3ou-994176',
      'gen4ou-2719079523',
      'smogtours-gen4ou-690421',
      'gen5ou-2718717830',
      'gen5randombattle-2732505880',
      'smogtours-gen5ou-862240',
      'smogtours-gen5ou-996006',
      'gen6ou-2719620803',
      'smogtours-gen6ou-995596',
      'gen7ou-2720097353',
      'gen7ou-2721145220',
      'smogtours-gen7ou-996209',
      'gen8ou-2719665436',
      'gen8ou-2720868989',
      'gen8randombattle-2720945002',
      'gen9ou-2719598518',
      'gen9randombattle-2719775756',
      'gen9randombattle-2719812975',
      'smogtours-gen9ou-886489',
    ])
  })

  it('loads each to the replay JSON of its ID', async () => {
    for (const { id, load } of EXAMPLE_REPLAYS) {
      const replay = readReplay(await load())
      expect(replay.id).toBe(id)
      expect(replay.log).toContain('|win|')
    }
  })
})

// Scene: a visitor looks for a generation in the picker. The singles stand by generation and then
// the doubles by generation; a format such as "[Gen 9 Champions]" counts as Gen 9 (#229).
describe('the order of the picker', () => {
  it('reads a generation from every format', () => {
    for (const replay of EXAMPLE_REPLAYS) expect(genOfReplay(replay)).toBeGreaterThan(0)
    expect(genOf('[Gen 9 Champions] VGC 2026')).toBe(9)
    expect(genOf('[Gen 10] OU')).toBe(10)
    expect(genOf(undefined)).toBeUndefined()
    expect(genOf('Custom Game')).toBeUndefined()
  })

  it('stands by generation, the singles before the doubles', () => {
    const gens = (replays: typeof TEST_REPLAYS) => replays.map(genOfReplay)
    for (const replays of [TEST_REPLAYS.slice(1), DOUBLES_REPLAYS]) {
      expect(gens(replays)).toEqual(gens(replays).toSorted((a, b) => a - b))
    }
  })
})

// Scene: the Gen 3 pages offer the doubles after the singles (#160), and the Gen 5 page offers
// those of Gen 1 to 5 after its singles (#167, src/web/gen5/replays.ts).
describe('EXAMPLE_REPLAYS', () => {
  it('lists the five doubles replays after the test replays', () => {
    expect(DOUBLES_REPLAYS.map(({ id, label }) => ({ id, label }))).toEqual([
      {
        id: 'gen5vgc2013-2715845058',
        label: 'Gen 5 VGC 2013: defiantvgc vs 12lonbiatiger (2715845058)',
      },
      {
        id: 'gen7vgc2019ultraseries-1056095123',
        label: 'Gen 7 VGC 2019 Ultra Series: dragonborn2601 vs KPB1331 (1056095123)',
      },
      {
        id: 'gen9championsvgc2026regmcbo3-2724414270',
        label: 'Gen 9 Champions VGC 2026 Reg M-C (Bo3): royalblaz vs greazypancakes (2724414270)',
      },
      {
        id: 'gen9vgc2026regf-2630713962',
        label: 'Gen 9 VGC 2026 Reg F: Hoxeel vs victorianvalues (2630713962)',
      },
      {
        id: 'gen9vgc2026regi-2630412269',
        label: 'Gen 9 VGC 2026 Reg I: normalizer1111 vs SecretOrg09 (2630412269)',
      },
    ])
    expect(EXAMPLE_REPLAYS).toEqual([...TEST_REPLAYS, ...DOUBLES_REPLAYS])
  })
})

describe('the labels of the example replays', () => {
  it('names the format, the players and the number of each test replay', () => {
    expect(TEST_REPLAYS.map(({ label }) => label)).toEqual([
      'Gen 3 OU: A Welcome Guest vs xXEricXx (994052)',
      'Gen 1 OU: DADDY TAUROS vs koalacancee (995161)',
      'Gen 2 OU: GSCKING vs denyro (2718267553)',
      'Gen 2 OU: dark premonitions vs tylerkehne (993907)',
      'Gen 3 OU: chronosxsonorhc vs oldsmellybastard (2717564545)',
      'Gen 3 OU: second children vs nya420 (2718507084)',
      'Gen 3 Random Battle: NewbiePlsForgiveMe vs joltylocks (2717609379)',
      'Gen 3 OU: dataexpunged vs Halbert Simpson (994086)',
      'Gen 3 OU: Bugsileus vs Christos (994128)',
      'Gen 3 OU: SoggyBagel64 vs Nametab (994141)',
      'Gen 3 OU: Mindnight vs KeshBa45 (994176)',
      'Gen 4 OU: beanstockg vs Model Magneton (2719079523)',
      "Gen 4 OU: UnMecQuiS'enBranle vs Malekith (690421)",
      'Gen 5 OU: isolatedstar vs abc2158 (2718717830)',
      RANDOM_LABEL,
      'Gen 5 OU: tizio potente ao vs Monai (862240)',
      CENSUS_LABEL,
      'Gen 6 OU: Johnald714 vs primary trout (2719620803)',
      'Gen 6 OU: White Atoq vs ManOfMany (995596)',
      'Gen 7 OU: SMLT3YEX Fireworks vs smlt3yex epic (2720097353)',
      'Gen 7 OU: SMLT3YEX Mwoon vs SMLT3YEX arkos (2721145220)',
      'Gen 7 OU: he who is i vs deutzias (996209)',
      'Gen 8 OU: lxxznn vs Quamtam2099 (2719665436)',
      'Gen 8 OU: nfyhsueryfgius vs Diegoobrando (2720868989)',
      'Gen 8 Random Battle: Flippy1200 vs Guest 817722 (2720945002)',
      'Gen 9 OU: hat_fm vs Snurke (2719598518)',
      'Gen 9 Random Battle: yourmomisaduck vs mmesmerizer (2719775756)',
      'Gen 9 Random Battle: yiurfhasa+ vs aroki 5.0 (2719812975)',
      'Gen 9 OU: Setsu vs badcluelesswashed (886489)',
    ])
  })

  it("takes the format and the players from each replay's own JSON", async () => {
    for (const { id, label, load } of EXAMPLE_REPLAYS) {
      const { format, players } = readReplay(await load())
      expect(label).toBe(replayLabel(id, { format, players }))
    }
  })
})
