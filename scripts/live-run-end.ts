// How a run with the local Showdown server ends (#178, #194), for the practice run in Black 2 and the
// one in Emerald: live play stopped within a bound, a watchdog past the deadline, and the hash of the
// fetched checkout's config, which a run leaves as it was.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { log } from './gen5-page.ts'
import type { Live } from './live-serve.ts'
import { REPO_DIR } from './rom-paths.ts'

const CHECKOUT_CONFIG = join(REPO_DIR, '.cache', 'showdown', 'server', 'config', 'config.js')
const STOP_MS = 60_000
/** How long past the deadline the run may take before it exits by itself. */
const WATCHDOG_MS = 5 * 60_000
/** How long the watchdog gives the server's group to end before it exits. */
const EXIT_MS = 10_000

export const configHash = () =>
  createHash('sha256').update(readFileSync(CHECKOUT_CONFIG)).digest('hex')

/** Ends `live` within STOP_MS; its stop once hung with no process left. A stop that hangs leaves the
 * run's process to the watchdog. */
export async function stopLive(live: Live): Promise<void> {
  const late = new Promise((resolve) => setTimeout(resolve, STOP_MS, 'late'))
  const end = await Promise.race([live.stop().then(() => 'stopped'), late])
  log(`live play ${String(end)}`)
}

/** A call into the browser that never answers must not hold the heavy slot past the deadline:
 * five minutes after it the run `name` ends Showdown's process group and exits 1. */
export function watchdog(name: string, live: Live, deadline: number): void {
  setTimeout(
    () => {
      log(`${name}: the deadline passed by five minutes; exit 1`)
      // The stop sends its first signal to the server's group at once.
      void live.stop()
      setTimeout(() => process.exit(1), EXIT_MS)
    },
    deadline + WATCHDOG_MS - Date.now(),
  ).unref()
}
