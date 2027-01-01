// No state of the emulator leaves the visitor's memory (#223): the states of a jump hold the game's
// memory, so every module of the Gen 5 page and of the Gen 5 code, those of the battle room that it
// shares with Emerald (../live/room-*.ts), and the one that keeps the game file (../kept-file.ts), is
// read for a store of the browser or a request. A module that may use one stands in the table with
// what it uses it for; none of them holds a kept state. Comments are left out of what is read.
import { describe, expect, it } from 'vitest'

const SOURCES = import.meta.glob<string>(
  [
    './**/*.ts',
    '../live/room-*.ts',
    '../live/first-kept.ts',
    '../kept-file.ts',
    '../../gen5/**/*.ts',
    '!**/*.test.ts',
    '!**/*-testing.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
)

const SPELLINGS = [
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'caches',
  'fetch(',
  'XMLHttpRequest',
  'sendBeacon',
  'WebSocket',
]

/** What a module may use, and why. */
const ALLOWED: Readonly<Record<string, { uses: readonly string[]; why: string }>> = {
  '../kept-file.ts': {
    uses: ['indexedDB'],
    why: 'the game file the player picked in the battle room, the one file the browser keeps, and beside it the pictures of the sceneries that the player’s game took (#273)',
  },
  './main.ts': {
    uses: ['localStorage', 'sessionStorage', 'fetch('],
    why: 'the disc option, the chosen scenery (scenery-option.ts), the first requests of the battle in the battle room (../live/first-kept.ts), the build files, the save that the address names and the emulator’s core',
  },
  './one-core.ts': {
    uses: ['localStorage'],
    why: 'it hides the browser’s storage from EmulatorJS where the browser refuses it, and keeps nothing there',
  },
  '../live/room-size.ts': {
    uses: ['localStorage'],
    why: 'the size of the frame in the battle room, in the same key of ../live/room-memory.ts',
  },
  './replay-controls.ts': { uses: ['sessionStorage'], why: 'the side the visitor chose' },
  '../live/room-views.ts': {
    uses: ['localStorage'],
    why: 'the choice of view in the battle room, one key of ../live/room-memory.ts with nothing of the game file or the battle',
  },
}

const codeOf = (source: string) => source.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')

const used = (source: string) => SPELLINGS.filter((word) => codeOf(source).includes(word))

describe('what the Gen 5 modules store and send', () => {
  it('reads the modules that hold, load and keep a state', () => {
    const names = Object.keys(SOURCES)
    const read = ['kept-state', 'state-load', 'frame-hook', 'mark-captures', 'turn-jumps']
    for (const name of read) expect(names).toContain(`./${name}.ts`)
    expect(names).toContain('../../gen5/jump-run.ts')
    expect(names).toContain('../live/first-kept.ts')
    expect(names).toContain('../../gen5/backend/jump.ts')
    expect(names.filter((name) => /(\.test|-testing)\.ts$/.test(name))).toEqual([])
  })

  it('keeps the game file in the battle room alone', () => {
    const users = Object.entries(SOURCES).filter(([, source]) =>
      /^import \{[^}]*\} from '\.\.\/kept-file(\.ts)?'/m.test(source),
    )
    expect(users.map(([name]) => name)).toEqual(['../live/room-page.ts'])
  })

  it('uses a store or a request only where the table says', () => {
    const found = Object.entries(SOURCES).flatMap(([name, source]) => {
      const uses = used(source)
      return uses.length === 0 ? [] : [[name, uses]]
    })
    const allowed = Object.entries(ALLOWED).map(([name, { uses }]) => [name, uses])
    expect(Object.fromEntries(found)).toEqual(Object.fromEntries(allowed))
  })
})
