// The test replays (#2) the pages offer, each loaded only when picked. Vite bundles each JSON as
// its own chunk; the dev server serves them from test/fixtures/replays/. The labels come from
// example-replays.json, which scripts/web-examples.ts writes from the same files (#69). The
// doubles replays have a list of their own, which the Gen 3 pages (#160) and the Gen 5 page (#167)
// offer after the singles.
import examples from './example-replays.json'
import { type LabelFields, replayLabel } from './label'

const singles = import.meta.glob<unknown>('../../test/fixtures/replays/*.json', {
  import: 'default',
})

const doubles = import.meta.glob<unknown>('../../test/fixtures/replays/doubles/*.json', {
  import: 'default',
})

/** The replay the page picks first: the one wave 1 plays start to finish (S2a D5). */
export const FIRST_REPLAY = 'smogtours-gen3ou-994052'

export interface TestReplay {
  readonly id: string
  /** The parsed replay JSON, for `streamOfReplay`. */
  readonly load: () => Promise<unknown>
}

/** A test replay as the select "Example replay" offers it, with its replay label (label.ts). */
interface ExampleReplay extends TestReplay {
  readonly label: string
}

const EXAMPLES: Readonly<Record<string, LabelFields | undefined>> = examples

function exampleReplay([path, load]: [string, () => Promise<unknown>]): ExampleReplay {
  const id = path.slice(path.lastIndexOf('/') + 1, -'.json'.length)
  const example = EXAMPLES[id]
  if (example === undefined) {
    throw new Error(`example-replays.json lacks ${id}: run node scripts/web-examples.ts`)
  }
  return { id, label: replayLabel(id, example), load }
}

/** The generation a format names in its "[Gen N]" part ("[Gen 9 Champions]" is Gen 9 too), or
 * nothing. */
export function genOf(format: string | undefined): number | undefined {
  const gen = /^\[Gen (\d+)\b/.exec(format ?? '')?.[1]
  return gen === undefined ? undefined : Number(gen)
}

/** The generation a test replay's format names, or 0 for one that names none. */
export const genOfReplay = ({ id }: { id: string }): number => genOf(EXAMPLES[id]?.format) ?? 0

const byGen = (files: Readonly<Record<string, () => Promise<unknown>>>): readonly ExampleReplay[] =>
  Object.entries(files)
    .map(exampleReplay)
    .toSorted(
      (a, b) =>
        Number(b.id === FIRST_REPLAY) - Number(a.id === FIRST_REPLAY) ||
        genOfReplay(a) - genOfReplay(b) ||
        a.id.localeCompare(b.id),
    )

/** The test replays that are singles, with their labels: `FIRST_REPLAY` first, then by generation,
 * each generation by ID (#229). */
export const TEST_REPLAYS = byGen(singles)

/** The doubles replays (#157), by generation and ID, with their labels. */
export const DOUBLES_REPLAYS = byGen(doubles)

/** The example replays of the Gen 3 pages: the singles, then the doubles (#160). */
export const EXAMPLE_REPLAYS: readonly ExampleReplay[] = [...TEST_REPLAYS, ...DOUBLES_REPLAYS]
