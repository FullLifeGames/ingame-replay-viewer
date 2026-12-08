// What the lint leaves out (#166): an untracked copy of the tree inside the checkout, such as an
// agent's worktree under .claude/, would double the lint; one run died on ESLint's heap limit.
import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

import { REPO_DIR } from './rom-paths.ts'

const eslint = new ESLint({ cwd: REPO_DIR })
// The first question loads the config with typescript-eslint, which took close to 3 s on an idle
// build machine: under load that alone would pass vitest's 5 s limit, so it runs here with its own.
const CONFIG_LOAD_MS = 30_000
beforeAll(async () => {
  await eslint.isPathIgnored('eslint.config.js')
}, CONFIG_LOAD_MS)

describe('the lint', () => {
  it('ignores a copy of the tree under .claude/', async () => {
    expect(await eslint.isPathIgnored('.claude/worktrees/copy/src/script/events.ts')).toBe(true)
  })

  // A linted file loads the whole lint config for its path, which under load also passes 5 s.
  it(
    'still lints the tree itself',
    async () => {
      expect(await eslint.isPathIgnored('src/script/events.ts')).toBe(false)
    },
    CONFIG_LOAD_MS,
  )
})
