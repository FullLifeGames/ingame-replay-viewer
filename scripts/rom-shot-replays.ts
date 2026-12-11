// The test replays of rom:shots and wasm:run: the files of test/fixtures/replays/ and its
// doubles/, each named by the id that ends its file name.
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

import { REPO_DIR } from './rom-paths.ts'

export const REPLAY_DIR = join(REPO_DIR, 'test', 'fixtures', 'replays')

// The files of test/fixtures/replays/ and then those of its doubles/, named from the former.
const replayNames = (): string[] =>
  ['', 'doubles'].flatMap((dir) =>
    readdirSync(join(REPLAY_DIR, dir)).map((name) => join(dir, name)),
  )

/** The ids of the test replays among the files of test/fixtures/replays/, in their order. */
function testReplayIds(files: readonly string[]): string[] {
  return files.flatMap((name) => /-(\d+)\.json$/.exec(name)?.[1] ?? [])
}

/** The file in test/fixtures/replays/ of the test replay with this id, a double's in its doubles/. */
export function replayFile(id: string, files: readonly string[] = replayNames()): string {
  const file = files.find((name) => name.endsWith(`-${id}.json`))
  if (file === undefined) {
    const ids = testReplayIds(files)
    throw new Error(`no test replay ${id} in test/fixtures/replays/; there are ${ids.join(', ')}`)
  }
  return file
}

/** The named streams, then every test replay not named among them (wasm:run --all, #66). */
export function withEveryTestReplay(
  names: readonly string[],
  files: readonly string[] = replayNames(),
): string[] {
  return [...names, ...testReplayIds(files).filter((id) => !names.includes(id))]
}
