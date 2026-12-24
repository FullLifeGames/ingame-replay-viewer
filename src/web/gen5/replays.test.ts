import { describe, expect, it } from 'vitest'

import { entryOf, GEN5_REPLAYS, replayOptions } from './replays'

/** The label of the census replay of #162, whose players' names stay out of the specs: the label
 * spec of the Gen 3 page reads them from its JSON. */
const CENSUS_LABEL: unknown = expect.stringMatching(/^Gen 5 OU: .+ vs .+ \(996006\)$/)

/** The label of the Gen 5 random battle of #221, by format and number alone. */
const RANDOM_LABEL: unknown = expect.stringMatching(
  /^Gen 5 Random Battle: .+ vs .+ \(2732505880\)$/,
)

/** The test replays of Gen 1 to 5 by generation (#204), inside a generation in the Gen 3 page's
 * order (the replay it picks first, then the rest by id), then the doubles (#167). */
const PLAYED = [
  { id: 'smogtours-gen1ou-995161', label: 'Gen 1 OU: DADDY TAUROS vs koalacancee (995161)' },
  { id: 'gen2ou-2718267553', label: 'Gen 2 OU: GSCKING vs denyro (2718267553)' },
  { id: 'smogtours-gen2ou-993907', label: 'Gen 2 OU: dark premonitions vs tylerkehne (993907)' },
  { id: 'smogtours-gen3ou-994052', label: 'Gen 3 OU: A Welcome Guest vs xXEricXx (994052)' },
  {
    id: 'gen3ou-2717564545',
    label: 'Gen 3 OU: chronosxsonorhc vs oldsmellybastard (2717564545)',
  },
  { id: 'gen3ou-2718507084', label: 'Gen 3 OU: second children vs nya420 (2718507084)' },
  {
    id: 'gen3randombattle-2717609379',
    label: 'Gen 3 Random Battle: NewbiePlsForgiveMe vs joltylocks (2717609379)',
  },
  { id: 'smogtours-gen3ou-994086', label: 'Gen 3 OU: dataexpunged vs Halbert Simpson (994086)' },
  { id: 'smogtours-gen3ou-994128', label: 'Gen 3 OU: Bugsileus vs Christos (994128)' },
  { id: 'smogtours-gen3ou-994141', label: 'Gen 3 OU: SoggyBagel64 vs Nametab (994141)' },
  { id: 'smogtours-gen3ou-994176', label: 'Gen 3 OU: Mindnight vs KeshBa45 (994176)' },
  { id: 'gen4ou-2719079523', label: 'Gen 4 OU: beanstockg vs Model Magneton (2719079523)' },
  { id: 'smogtours-gen4ou-690421', label: "Gen 4 OU: UnMecQuiS'enBranle vs Malekith (690421)" },
  { id: 'gen5ou-2718717830', label: 'Gen 5 OU: isolatedstar vs abc2158 (2718717830)' },
  { id: 'gen5randombattle-2732505880', label: RANDOM_LABEL },
  { id: 'smogtours-gen5ou-862240', label: 'Gen 5 OU: tizio potente ao vs Monai (862240)' },
  { id: 'smogtours-gen5ou-996006', label: CENSUS_LABEL },
  {
    id: 'gen5vgc2013-2715845058',
    label: 'Gen 5 VGC 2013: defiantvgc vs 12lonbiatiger (2715845058)',
  },
]

// Scene: the Gen 5 page offers the test replays of Gen 1 to 5 alone, singles and doubles, each
// with the label the Gen 3 page gives it, from the one list of example replays.
describe('GEN5_REPLAYS', () => {
  it('lists the eighteen test replays of Gen 1 to 5 by generation, the double last', () => {
    expect(GEN5_REPLAYS.map(({ id, label }) => ({ id, label }))).toEqual(PLAYED)
  })

  it('opens Gen 3 on the replay the Gen 3 page picks first', () => {
    const gen3 = GEN5_REPLAYS.filter(({ label }) => label.startsWith('Gen 3'))
    expect(gen3[0]?.id).toBe('smogtours-gen3ou-994052')
  })

  it('loads a replay as its JSON', async () => {
    const [first] = GEN5_REPLAYS
    await expect(first?.load()).resolves.toMatchObject({ id: 'smogtours-gen1ou-995161' })
  })
})

// Scene: the page opens on no replay, so every run script that picks the dump on / keeps its
// own plan (lane plan D5); the visitor picks a replay by its label.
describe('replayOptions', () => {
  it('offers "None: start the game only" first, then each Gen 1 to 5 replay by label', () => {
    expect(replayOptions()).toEqual([
      { value: '', text: 'None: start the game only' },
      ...PLAYED.map(({ id, label }) => ({ value: id, text: label })),
    ])
  })
})

// Scene: a pick in a run that does not build, after which the picker names the replay that runs.
describe('entryOf', () => {
  it('finds the option of a test replay by its loader', () => {
    const options = replayOptions().map(({ value }) => value)
    for (const choice of GEN5_REPLAYS) {
      expect(options[entryOf({ load: choice.load })]).toBe(choice.id)
    }
  })

  it('names none for a replay of the visitor’s own', () => {
    expect(entryOf({ load: () => Promise.resolve({}) })).toBe(-1)
  })
})
