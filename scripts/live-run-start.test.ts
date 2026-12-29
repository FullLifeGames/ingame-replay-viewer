import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

import { runnerImport } from 'vite'
import { describe, expect, it } from 'vitest'

const SCRIPTS = join(import.meta.dirname)

/** Runs `node scripts/<file>` with `args` and no dump; gives its exit code and its stderr. */
function started(file: string, args: readonly string[]) {
  const run = spawnSync(process.execPath, [join(SCRIPTS, file), ...args], {
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, GEN5_DUMP: '' },
  })
  return { status: run.status, stderr: run.stderr }
}

// Scene: a live run starts under plain Node, which loads nothing from src/ whose imports lack an
// extension (#199: the double's inputs once pulled src/live/party.ts into the start). Each script
// reaches its own refusal, so its imports resolved.
describe('the live run scripts start under plain Node', () => {
  const cases: [string, string[], RegExp][] = [
    ['gen5-live.ts', ['--double', '--alike'], /--double and --alike do not go together|GEN5_DUMP/],
    ['gen5-live.ts', [], /set GEN5_DUMP/],
    ['gen5-live-practice.ts', ['--format', 'none'], /--format takes/],
    ['gen5-live-practice.ts', ['--client', 'none'], /--client takes/],
    ['live-emerald-practice.ts', ['--client', 'none'], /--client takes|takes/],
    ['gen5-room-run.ts', ['--no-such-flag'], /Unknown option/],
    ['gen5-live.ts', ['--random', '--seed', '3'], /--random takes no --seed/],
    ['gen5-live.ts', ['--team', 'main'], /--team and --late go with --random alone/],
    ['gen5-live.ts', ['--double', '--late', '2'], /--team and --late go with --random alone/],
  ]
  it.each(cases)('%s %j reaches its own refusal', (file, args, refusal) => {
    const { status, stderr } = started(file, args)
    expect(stderr).not.toMatch(/ERR_MODULE_NOT_FOUND|Cannot find module/)
    expect(status).not.toBe(0)
    expect(stderr).toMatch(refusal)
  })
})

// Scene: past its options, each run script loads its battle, picks and teams through Vite's module
// runner, with the options the scripts give it. Each module loads and holds what the script reads.
describe('the modules the run scripts load through the runner', () => {
  const runner = { configFile: false, logLevel: 'silent' } as const
  const load = (file: string) => runnerImport<Record<string, unknown>>(join(SCRIPTS, file), runner)

  it.each([
    ['gen5-live-battle.ts', ['LiveRun', 'LIVE_SEED', 'ALIKE_SEED', 'ALIKE_SCENES', 'sceneOf']],
    ['gen5-live-double-battle.ts', ['DoubleRun', 'DOUBLE_SEED', 'SCENES', 'LIVE_ROOM']],
    ['gen5-live-practice-picks.ts', ['practicePick', 'practicePrng', 'PracticeBattle']],
    ['live-teams.ts', ['packedTeams', 'foeTeam']],
    ['live-emerald-practice-picks.ts', ['hasEnded']],
  ])(
    '%s',
    async (file, names) => {
      const { module } = await load(file)
      for (const name of names) expect(module[name], `${file} ${name}`).toBeDefined()
    },
    60_000,
  )
})
