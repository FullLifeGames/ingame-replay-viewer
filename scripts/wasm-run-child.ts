// A module run in a process of its own under the watch of wasm-run-progress.ts (#130, #194): a
// child that prints no frame line for the watch's limit is a hang, timeout's ceiling ends one that
// prints and never ends, and a parent that ends takes it along.
import {
  ceilingMessage,
  CEILING_SECONDS,
  KILL_AFTER_SECONDS,
  type Parent,
  runWatched,
} from './wasm-run-progress.ts'

/** The command of a child: killed at the ceiling, and 10 s later if it ignores that. */
export function childCommand(
  script: string,
  args: readonly string[],
  seconds = CEILING_SECONDS,
): string[] {
  const kill = `--kill-after=${String(KILL_AFTER_SECONDS)}`
  return ['timeout', kill, String(seconds), process.execPath, script, ...args]
}

export interface ChildWatch {
  /** The silence that counts as a hang, SILENCE_SECONDS unless a spec passes a short one. */
  readonly silenceSeconds?: number | undefined
  /** timeout's limit, CEILING_SECONDS unless a spec passes a short one. */
  readonly ceilingSeconds?: number | undefined
  /** The process whose end ends the child's, this one unless a spec passes its own. */
  readonly parent?: Parent | undefined
}

/** Plays `script` with `args` as the run `name` and returns its stdout; a hang, the ceiling and a
 * failed child are thrown. */
export async function playChild(
  name: string,
  script: string,
  args: readonly string[],
  { silenceSeconds, ceilingSeconds = CEILING_SECONDS, parent }: ChildWatch = {},
): Promise<string> {
  const command = childCommand(script, args, ceilingSeconds)
  const { code, stdout } = await runWatched(command, { name, silenceSeconds, parent })
  // timeout's exits when its own limit ended the child: SIGTERM, then SIGKILL.
  if (code === 124 || code === 137) throw new Error(ceilingMessage(name, ceilingSeconds))
  if (code !== 0) throw new Error(`${name}: the run failed (exit ${String(code)})`)
  return stdout
}
