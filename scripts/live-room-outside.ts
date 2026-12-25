// What stands around a run with a real game in Showdown's battle room (#247, #248): the game file
// under a name of the run's own, and what the windows threw, asked for and left behind.
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import type { RoomStack } from '../e2e/live-room-stack.ts'
import type { onePc } from '../e2e/live-room-windows.ts'
import type { Tabs } from '../e2e/live-tabs.ts'
import { RequestLog } from './gen5-requests.ts'
import { unexpectedRefusals } from './live-refused.ts'

/** The part of a report (live-room-report.ts) that these checks write. */
interface OutsideReport {
  check(name: 'errors' | 'requests' | 'store', ok: boolean, saw: string): void
}

/** The game file under a name of ours, so that its own reaches neither a page nor a log. */
export function namedDump(dump: string, name: string): { path: string; remove: () => void } {
  const folder = mkdtempSync(join(tmpdir(), 'irv-room-'))
  const path = join(folder, name)
  symlinkSync(resolve(dump), path)
  return {
    path,
    remove: () => {
      rmSync(folder, { recursive: true })
    },
  }
}

/** Every request to our page's server, held to the rules of the Gen 5 runs. */
export function watchPage(tabs: Tabs, page: string): RequestLog {
  const requests = new RequestLog(true, page)
  tabs.context.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith(`${page}/`)) return
    const bodyBytes = request.postDataBuffer()?.length
    requests.seen({ method: request.method(), url, bodyBytes })
  })
  return requests
}

/** What the windows threw, asked for and left behind. */
export function checkOutside(
  report: OutsideReport,
  { live }: Pick<RoomStack, 'live'>,
  { tabs, errors }: Awaited<ReturnType<typeof onePc>>,
  requests: RequestLog,
): void {
  const thrown = [...errors, ...tabs.errors]
  report.check('errors', thrown.length === 0, thrown.join('; ') || 'none')
  const asked = [...tabs.aborted, ...unexpectedRefusals(live.showdown.refused())]
  const refused = asked.length === 0 ? '' : `; refused: ${asked.join(', ')}`
  report.check(
    'requests',
    asked.length === 0 && !requests.failed,
    `${requests.summary()}${refused}`,
  )
  const left = [...tabs.store.keys()]
  report.check('store', left.length === 0, left.join(', ') || 'empty')
}
