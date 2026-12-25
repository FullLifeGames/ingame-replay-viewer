import { builtinModules } from 'node:module'

import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import prettier from 'eslint-config-prettier'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// Import zone (AGENTS.md): the battle script, the running battle, the Gen 3 game backend, the Gen 5
// modules and the BPS codec are plain TypeScript. They use no DOM or browser API, import nothing
// from the pages and no emulator.
const PURE_MODULES = [
  'src/script/**/*.ts',
  'src/live/**/*.ts',
  'src/gen3/**/*.ts',
  'src/gen5/**/*.ts',
  'src/patch/**/*.ts',
]
const PURE_FOLDERS = 'src/script/, src/live/, src/gen3/, src/gen5/ and src/patch/'

// Environment-neutral helpers that browsers list among their globals and Node has as well.
const NEUTRAL_GLOBALS = new Set([
  'TextDecoder',
  'TextEncoder',
  'URL',
  'URLSearchParams',
  'structuredClone',
])
const BROWSER_GLOBALS = Object.keys(globals.browser).filter((name) => !NEUTRAL_GLOBALS.has(name))
const NO_BROWSER_MESSAGE = `${PURE_FOLDERS} use no DOM or browser API; take data from the caller.`

const PURE_IMPORT_PATTERNS = [
  {
    group: ['**/web', '**/web/**'],
    message: `${PURE_FOLDERS} import nothing from the pages in src/web/.`,
  },
  {
    group: ['@thenick775/*', '@emulatorjs/*'],
    message: `${PURE_FOLDERS} import no emulator.`,
  },
]

const pureZone = {
  files: PURE_MODULES,
  rules: {
    'no-restricted-globals': [
      'error',
      ...BROWSER_GLOBALS.map((name) => ({ name, message: NO_BROWSER_MESSAGE })),
    ],
    // The same names as types (`HTMLElement`, `Document`), which the rule above does not see.
    '@typescript-eslint/no-restricted-types': [
      'error',
      { types: Object.fromEntries(BROWSER_GLOBALS.map((name) => [name, NO_BROWSER_MESSAGE])) },
    ],
    'no-restricted-imports': ['error', { patterns: PURE_IMPORT_PATTERNS }],
  },
}

const noBackend = (folder) => ({
  group: ['**/gen3', '**/gen3/**', '**/gen5', '**/gen5/**'],
  message: `${folder} is game-neutral and imports nothing from a game backend.`,
})

// The battle script is game-neutral (ADR 0004): a game backend imports it, never the other way.
// Flat config replaces a rule's options per file, so this block repeats the pure patterns.
const scriptZone = {
  files: ['src/script/**/*.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      { patterns: [...PURE_IMPORT_PATTERNS, noBackend('src/script/')] },
    ],
  },
}

// A pure folder that also runs on the page imports nothing from Node either. The block repeats the
// pure patterns for the same reason as the one above.
function noNodeZone(folder, message, patterns = []) {
  return {
    files: [`${folder}**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: builtinModules.map((name) => ({ name, message })),
          patterns: [...PURE_IMPORT_PATTERNS, ...patterns, { group: ['node:*'], message }],
        },
      ],
    },
  }
}

// The BPS codec runs in the build and on the page (#8); the Gen 5 modules run in the scripts and
// on the page (#75).
const patchZone = noNodeZone(
  'src/patch/',
  'src/patch/ runs on the page as well; it imports nothing from Node.',
)
const gen5Zone = noNodeZone(
  'src/gen5/',
  'src/gen5/ runs on the page as well; it imports nothing from Node.',
)

// The running battle serves both games (#176). Its specs play the test replays in a game backend.
const liveZone = {
  ...noNodeZone('src/live/', 'src/live/ runs on the page; it imports nothing from Node.', [
    noBackend('src/live/'),
  ]),
  ignores: ['src/live/**/*.test.ts', 'src/live/cuts-testing.ts'],
}

// Emerald's live page takes nothing from Black 2 (#230): what both games share lives in src/live/
// and src/web/practice/. The specs of the link both games use play their battles in Black 2's.
const emeraldLiveZone = {
  files: ['src/web/live/**/*.ts'],
  ignores: ['src/web/live/**/*.test.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/gen5', '**/gen5/**'],
            message:
              "src/web/live/ is Emerald's live page and what both games share in the battle room; it imports nothing from Black 2's code.",
          },
        ],
      },
    ],
  },
}

// The add-on (#178) runs in the player's Showdown tab: it reads no cookie or storage of the site and
// opens no connection. It talks to our page only through the script manager's storage.
const ADDON_MESSAGE =
  'The add-on reads no cookie or storage of the site and opens no connection (#178).'
const addonZone = {
  files: ['src/web/addon/**/*.ts'],
  ignores: ['src/web/addon/**/*.test.ts'],
  rules: {
    'no-restricted-globals': [
      'error',
      ...[
        'fetch',
        'XMLHttpRequest',
        'WebSocket',
        'EventSource',
        'localStorage',
        'sessionStorage',
        'indexedDB',
        'caches',
        'cookieStore',
        'BroadcastChannel',
        'Worker',
        'SharedWorker',
        'navigator',
        'open',
      ].map((name) => ({ name, message: ADDON_MESSAGE })),
    ],
    'no-restricted-properties': [
      'error',
      ...[
        'cookie',
        'localStorage',
        'sessionStorage',
        'fetch',
        'sendBeacon',
        'WebSocket',
        'XMLHttpRequest',
        'indexedDB',
        'open',
      ].map((property) => ({ property, message: ADDON_MESSAGE })),
    ],
    'no-restricted-syntax': ['error', { selector: 'ImportExpression', message: ADDON_MESSAGE }],
    'no-eval': 'error',
  },
}

// Ceilings (AGENTS.md): fixed for every TypeScript file from the first commit.
const ceilings = {
  files: ['**/*.ts'],
  rules: {
    'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
    'max-lines-per-function': [
      'error',
      { max: 60, skipBlankLines: true, skipComments: true, IIFEs: true },
    ],
    complexity: ['error', 10],
    'max-depth': ['error', 3],
    'max-params': ['error', 4],
  },
}

// Specs group their cases in long describe blocks; the file ceiling still holds.
const specs = {
  files: ['**/*.test.ts'],
  rules: { 'max-lines-per-function': 'off' },
}

export default defineConfig([
  globalIgnores(['dist', 'coverage', '.waves', '.cache', 'build', '.claude']),
  {
    files: ['**/*.ts'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      // strict forbids `x!`; this stylistic rule would demand it instead of `as T`.
      '@typescript-eslint/non-nullable-type-assertion-style': 'off',
      eqeqeq: 'error',
      'no-console': 'error',
    },
  },
  {
    files: ['**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/web/**/*.ts'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['*.config.ts', 'scripts/**/*.ts', 'e2e/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  pureZone,
  scriptZone,
  patchZone,
  gen5Zone,
  liveZone,
  emeraldLiveZone,
  addonZone,
  ceilings,
  specs,
  prettier,
])
