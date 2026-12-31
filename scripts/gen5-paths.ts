// Where the Gen 5 spike (#72) keeps what it fetches and what it makes. Both folders sit under the
// repository's gitignored /.cache/ and /build/ (ADR 0002): nothing of them is committed. The page's
// own folders sit in src/web/gen5/.
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '')

export const GEN5_PATHS = {
  repo: REPO,
  /** The source archives and their bare repositories (scripts/gen5-sources.ts), never committed. */
  sources: `${REPO}/.cache/gen5/sources`,
  /** The fetched EmulatorJS packages: tarballs, a staging folder, and the served site. */
  emulatorjs: `${REPO}/.cache/gen5/emulatorjs`,
  site: `${REPO}/.cache/gen5/emulatorjs/site`,
  page: `${REPO}/src/web/gen5`,
  /** The saves we made from New Game that the servers answer under /saves/ (#78, ADR 0002). */
  saves: `${REPO}/src/web/gen5/saves`,
  /** The saves the run script takes from the game (scripts/gen5-route.ts --take-save), never
   * served or committed. */
  madeSaves: `${REPO}/build/gen5/saves`,
  /** The page as Vite builds it, for the user's own check (scripts/gen5-built.ts). */
  built: `${REPO}/build/gen5/page`,
  /** The core as scripts/gen5-core-build.ts builds it (#266): its checkouts, a folder for each
   * build, and the one file the servers answer. Never committed. */
  core: `${REPO}/build/gen5/core`,
  ownCore: `${REPO}/build/gen5/core/melonds-wasm.data`,
  /** Emscripten at the release that built EmulatorJS's core. */
  emsdk: `${REPO}/.cache/gen5/emsdk`,
  frames: `${REPO}/build/gen5/frames`,
  /** States saved at the route's marks (src/gen5/route.ts), never committed or served. */
  states: `${REPO}/build/gen5/states`,
  runs: `${REPO}/build/gen5/runs`,
  /** The pinned pokebw2 checkout (GPL-3.0; read at run time, never committed). */
  pokebw2: `${REPO}/.cache/gen5/pokebw2`,
  /** The numbers scripts/gen5-bw2.ts generates from it. */
  bw2Json: `${REPO}/build/gen5/bw2.json`,
  /** Our C sources, the direct entry's routine and the scenery's (#273), and what
   * scripts/gen5-routine.ts builds from both. */
  routineSource: `${REPO}/rom/gen5/routine.c`,
  scenerySource: `${REPO}/rom/gen5/scenery.c`,
  routineJson: `${REPO}/build/gen5/routine.json`,
  /** The test replays, as Showdown's replay JSON, that the moment script can play (#106). */
  replays: `${REPO}/test/fixtures/replays`,
  /** The doubles test replays, apart so that the runs over every test replay leave them out
   * (#157); the run scripts play them by ID (#167). */
  doublesReplays: `${REPO}/test/fixtures/replays/doubles`,
  /** The census replays the run scripts can play too: no spec or page reads them as a set (#159). */
  censusReplays: `${REPO}/test/fixtures/gen5-census`,
}
