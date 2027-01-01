import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { readSources } from './gen5-bw2'
import {
  checkout,
  type CheckoutTools,
  CLASS_WORDS,
  checkoutSteps,
  listedReader,
  POKEBW2,
  POKEBW2_FILES,
} from './gen5-bw2-source'
import { FORM_FILES } from './gen5-bw2-forms'
import { TEXT_BANKS } from './gen5-moment-scene'
import { WEATHER_SOURCES } from './gen5-room-scenery-weather'
import { VIEW_SOURCES } from './gen5-scenery-view'

const DIR = '/invented/pokebw2'

/** A reader of invented text that records each path it is asked for. */
function fakeText() {
  const asked: string[] = []
  const readText = (path: string) => {
    asked.push(path)
    return `invented text of ${path}\n`
  }
  return { asked, readText }
}

// Scene: a read outside the list must fail before the generator parses anything.
describe('listedReader', () => {
  it("returns a listed path's text, read under the checkout", () => {
    const { asked, readText } = fakeText()
    const read = listedReader(DIR, ['a/listed.c'], readText)
    expect(read('a/listed.c')).toBe(`invented text of ${DIR}/a/listed.c\n`)
    expect(asked).toEqual([`${DIR}/a/listed.c`])
  })

  it('throws with the path for any other, before it reads', () => {
    const { asked, readText } = fakeText()
    const read = listedReader(DIR, ['a/listed.c'], readText)
    expect(() => read('a/unlisted.c')).toThrow('a/unlisted.c is not in POKEBW2_FILES')
    expect(asked).toEqual([])
  })

  // Scene (#204): the class words are a folder of the pin, whose list of classes the pin holds.
  it('admits a path below the folder of class words and refuses one beside it', () => {
    const { asked, readText } = fakeText()
    const read = listedReader(DIR, ['a/listed.c'], readText)
    expect(read(`${CLASS_WORDS}zorble.json`)).toContain('invented text')
    expect(asked).toEqual([`${DIR}/${CLASS_WORDS}zorble.json`])
    expect(() => read(`${CLASS_WORDS.slice(0, -1)}.json`)).toThrow('is not in POKEBW2_FILES')
    expect(() => read(`${CLASS_WORDS.slice(0, -1)}x/zorble.json`)).toThrow('is not in')
    expect(() => read(`${CLASS_WORDS}../zorble.json`)).toThrow('is not in POKEBW2_FILES')
    expect(asked).toHaveLength(1)
  })

  // Scene: pokebw2 keeps a record for some formes alone, so git checks out no file for the others
  // (#158).
  it("gives no text for a forme's record that the tree lacks, and throws for any other file", () => {
    const gone = (path: string) => {
      throw Object.assign(new Error(`no file ${path}`), { code: 'ENOENT' })
    }
    const read = listedReader(DIR, POKEBW2_FILES, gone)
    expect(read(FORM_FILES['Landorus-Therian'] ?? '')).toBe('')
    expect(() => read('src/battle/btl_server.c')).toThrow('no file')
    const denied = listedReader(DIR, POKEBW2_FILES, () => {
      throw new Error('denied')
    })
    expect(() => denied(FORM_FILES['Landorus-Therian'] ?? '')).toThrow('denied')
  })
})

// Scene: the generator reads only listed files, all of them before it parses one.
describe('readSources', () => {
  it('passes on the list', () => {
    const { readText } = fakeText()
    expect(() => readSources(listedReader(DIR, POKEBW2_FILES, readText))).not.toThrow()
  })

  it('throws at the first unlisted read, naming its path', () => {
    const gone = 'include/battle/btl_server.h'
    const files = POKEBW2_FILES.filter((path) => path !== gone)
    const { asked, readText } = fakeText()
    expect(() => readSources(listedReader(DIR, files, readText))).toThrow(
      `${gone} is not in POKEBW2_FILES`,
    )
    expect(asked).not.toContain(`${DIR}/${gone}`)
  })
})

// Scene: the sparse checkout holds exactly what the code reads, and nothing else.
describe('POKEBW2_FILES', () => {
  it("equals the paths the generator reads plus the run scripts' own", () => {
    const read: string[] = []
    readSources((path) => {
      read.push(path)
      return ''
    })
    const expected = new Set([
      ...read,
      ...Object.values(TEXT_BANKS),
      ...Object.values(VIEW_SOURCES),
      ...Object.values(WEATHER_SOURCES),
    ])
    expect(new Set(POKEBW2_FILES)).toEqual(expected)
    expect(POKEBW2_FILES).toHaveLength(expected.size)
  })
})

// Scene: CI fetches the pin with no history and no blob that no code reads.
describe('checkoutSteps', () => {
  const git = (...args: string[]) => ['-C', DIR, ...args]
  const sparse = git(
    'sparse-checkout',
    'set',
    '--no-cone',
    ...POKEBW2_FILES.map((p) => `/${p}`),
    `/${CLASS_WORDS}`,
  )

  it('holds the folder of class words in its pattern', () => {
    expect(CLASS_WORDS.endsWith('/')).toBe(true)
    expect(checkoutSteps('sparse', DIR)[0]).toContain(`/${CLASS_WORDS}`)
  })

  it('fetches the pinned commit at depth 1 without blobs, sparse before the checkout', () => {
    expect(checkoutSteps('none', DIR)).toEqual([
      git('init', '-q'),
      git('remote', 'add', 'origin', POKEBW2.repository),
      sparse,
      git('fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', POKEBW2.commit),
      git('checkout', '-q', '--detach', 'FETCH_HEAD'),
    ])
  })

  it('sets the list again on a sparse checkout, so a list that grew reaches it', () => {
    expect(checkoutSteps('sparse', DIR)).toEqual([sparse])
  })

  it('leaves a full checkout as it is', () => {
    expect(checkoutSteps('full', DIR)).toEqual([])
  })
})

/** A checkout's state as the fake git shows it: its `.git`, its sparse key, its head, and the
 * subcommand that fails as a fetch without network does. */
interface FakeCheckout {
  git?: boolean
  sparseKey?: string | undefined
  head?: string
  failAt?: string
}

const FETCH_FAILED = new Error('fatal: unable to access the invented remote')
const NO_COMMIT = new Error('fatal: ambiguous argument HEAD: unknown revision')

/** Tools for checkout() that run no git and touch no file, and record each call. */
function fakeTools(state: FakeCheckout) {
  const calls: string[][] = []
  const made: string[] = []
  const said: string[] = []
  let clock = 1000
  const git = (...args: string[]) => {
    calls.push(args)
    const command = args[2]
    if (command === state.failAt) throw FETCH_FAILED
    if (command === 'config') {
      if (state.sparseKey === undefined) throw new Error('git config exits 1 when the key is unset')
      return `${state.sparseKey}\n`
    }
    if (command !== 'rev-parse') return ''
    if (state.head === undefined) throw NO_COMMIT
    return `${state.head}\n`
  }
  const tools: CheckoutTools = {
    git,
    exists: (path) => path === `${DIR}/.git` && state.git === true,
    mkdir: (dir) => made.push(dir),
    say: (line) => said.push(line),
    now: () => (clock += 2500),
  }
  return { tools, calls, made, said }
}

const REV_PARSE = ['-C', DIR, 'rev-parse', 'HEAD']
const CONFIG = ['-C', DIR, 'config', '--get', 'core.sparseCheckout']
const OTHER_COMMIT = 'deadbeef'.repeat(5)

// Scene: the first run fetches the pin; every later one sets the sparse list and checks the head.
describe('checkout', () => {
  it('fetches the pin into a new folder in five steps, checks the head and says so once', () => {
    const { tools, calls, made, said } = fakeTools({ head: POKEBW2.commit })
    expect(checkout(DIR, tools)).toBe(DIR)
    expect(made).toEqual([DIR])
    expect(calls).toEqual([...checkoutSteps('none', DIR), REV_PARSE])
    expect(said).toEqual([`gen5-bw2: fetched pokebw2 at ${POKEBW2.commit} in 2.5 s\n`])
  })

  it('sets the list again on a sparse checkout and says nothing', () => {
    const { tools, calls, made, said } = fakeTools({
      git: true,
      sparseKey: 'true',
      head: POKEBW2.commit,
    })
    expect(checkout(DIR, tools)).toBe(DIR)
    expect(calls).toEqual([CONFIG, ...checkoutSteps('sparse', DIR), REV_PARSE])
    expect(made).toEqual([])
    expect(said).toEqual([])
  })

  it.each([
    ['unset', undefined],
    ['set to false', 'false'],
  ])('leaves a full checkout, its sparse key %s, as it is', (_key, sparseKey) => {
    const { tools, calls, said } = fakeTools({ git: true, sparseKey, head: POKEBW2.commit })
    expect(checkout(DIR, tools)).toBe(DIR)
    expect(calls).toEqual([CONFIG, REV_PARSE])
    expect(said).toEqual([])
  })

  it('throws on a head at another commit, naming both commits', () => {
    const { tools } = fakeTools({ git: true, sparseKey: 'true', head: OTHER_COMMIT })
    expect(() => checkout(DIR, tools)).toThrow(
      `pokebw2 stands at ${OTHER_COMMIT}, not the pinned ${POKEBW2.commit}`,
    )
  })

  // Scene: CI's runner cannot reach GitHub. The step must fail with git's own message.
  it("throws git's error on a failed fetch, says nothing and never reads the head", () => {
    const { tools, calls, said } = fakeTools({ failAt: 'fetch', head: POKEBW2.commit })
    expect(() => checkout(DIR, tools)).toThrow(FETCH_FAILED)
    expect(calls.at(-1)?.[2]).toBe('fetch')
    expect(calls).not.toContainEqual(REV_PARSE)
    expect(said).toEqual([])
  })

  // Scene: a local fetch failed after the sparse list was set, and the next run meets a .git
  // with no commit. The error names the folder to remove.
  it('throws on a sparse checkout with no commit, naming the folder to remove', () => {
    const { tools, calls } = fakeTools({ git: true, sparseKey: 'true' })
    expect(() => checkout(DIR, tools)).toThrow(
      `pokebw2 has no commit in ${DIR}, as a failed fetch leaves it: remove ${DIR} and run again`,
    )
    expect(calls).toEqual([CONFIG, ...checkoutSteps('sparse', DIR), REV_PARSE])
  })
})

/** The steps of CI's workflow, each from its dash to the next. */
function ciSteps(): string[] {
  const ci = readFileSync(join(import.meta.dirname, '../.github/workflows/ci.yml'), 'utf8')
  return ci.split(/^(?= {6}- )/m)
}

/** The one step of CI's workflow that runs `command`. */
function ciStep(command: string): string {
  const found = ciSteps().filter((step) => step.includes(`run: ${command}\n`))
  expect(found).toHaveLength(1)
  return found[0] ?? ''
}

// Scene: CI cannot fetch the pin. The generator's step must fail, and the check must still run,
// so the real specs turn the job red by name instead of skipping.
describe("CI's path after a failed fetch", () => {
  it('fails the step that fetches and generates: it carries no continue-on-error', () => {
    expect(ciStep('node scripts/gen5-bw2.ts --quiet')).not.toContain('continue-on-error')
  })

  // Scene: the clang step carries no `if`, so a failed fetch skips it too, and under CI the
  // WebAssembly divide guard (scripts/wasm-divide-wasm.test.ts) fails beside the real specs.
  it('skips the clang step after a failed fetch: it follows the fetch and carries no if', () => {
    const steps = ciSteps()
    const at = (part: string) => steps.findIndex((step) => step.includes(part))
    expect(at('Make clang and wasm-ld')).toBe(at('run: node scripts/gen5-bw2.ts --quiet\n') + 1)
    expect(steps[at('Make clang and wasm-ld')]).not.toMatch(/^ +(- )?if:/m)
  })

  it('runs the check after a failed step, once the dependencies are in', () => {
    expect(ciStep('npm ci')).toContain('- id: deps\n')
    expect(ciStep('npm run check')).toContain(
      "- if: ${{ !cancelled() && steps.deps.outcome == 'success' }}\n",
    )
  })
})
