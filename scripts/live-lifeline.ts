// The local Showdown server ends with whoever started it (#230). scripts/live-server.ts loads this
// into the leader of the server's process group with --import, never through NODE_OPTIONS, and
// gives it a fourth pipe that nobody writes. The pipe closes when the parent ends in any way, a
// SIGKILL included, and a write to stdout or stderr fails once nobody reads them. Either way the
// leader ends its whole group, before the server's crash logger can log its own failed writes
// without end.
import { Socket } from 'node:net'
import { isMainThread } from 'node:worker_threads'

/** The lifeline's file descriptor in the leader. */
const LIFELINE_FD = 3

/** The leader leads its group, so this ends every process of the server, itself included. */
function endGroup(): void {
  try {
    process.kill(-process.pid, 'SIGKILL')
  } catch {
    // This process leads no group.
  }
}

// A forked process inherits --import, and its fourth descriptor is its own channel to the leader.
if (isMainThread && process.send === undefined) {
  const lifeline = new Socket({ fd: LIFELINE_FD, readable: true, writable: false })
  lifeline.on('end', endGroup).on('error', endGroup).resume()
  lifeline.unref()
  process.stdout.on('error', endGroup)
  process.stderr.on('error', endGroup)
}
