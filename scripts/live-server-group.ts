// The process group of the local Showdown server (scripts/live-server.ts, #178): the server and the
// processes it forks, ended together, and the signals that end a script that serves it (#230).
import type { ChildProcess } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

/** How long the server may take to end after SIGTERM before the whole group gets SIGKILL. */
const STOP_MS = 10_000

/** A terminal's Ctrl-C, a `kill` without a signal, and a terminal or tmux session that closes. */
const END_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const

/** Calls `end` at the first of the signals; a second of the same one ends the process by itself. */
export function onEndSignals(end: () => void): void {
  let called = false
  for (const signal of END_SIGNALS) {
    process.once(signal, () => {
      if (called) return
      called = true
      end()
    })
  }
}

/** Sends `signal` to the server's process group: the server and the processes it forked. */
function signalGroup(child: ChildProcess, signal: NodeJS.Signals): void {
  try {
    if (child.pid !== undefined) process.kill(-child.pid, signal)
  } catch {
    // The group has ended.
  }
}

/** Whether a process of the group is left, one its new parent has not reaped yet included. */
function hasGroup(pgid: number): boolean {
  try {
    process.kill(-pgid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Ends the group: SIGTERM, then SIGKILL after STOP_MS. Resolves once every pipe of it closed and no
 * process of it is left.
 */
export async function stopGroup(child: ChildProcess, closed: Promise<void>): Promise<void> {
  const kill = setTimeout(() => {
    signalGroup(child, 'SIGKILL')
  }, STOP_MS)
  signalGroup(child, 'SIGTERM')
  try {
    await closed
    const deadline = Date.now() + STOP_MS
    while (child.pid !== undefined && hasGroup(child.pid) && Date.now() < deadline) await delay(20)
  } finally {
    clearTimeout(kill)
  }
}
