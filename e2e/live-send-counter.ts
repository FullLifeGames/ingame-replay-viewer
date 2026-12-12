// A count of what a Showdown tab's client sends (#196). The tab's own client object, `app` in the
// old client and `PS` in the new one, gets its `send` wrapped as soon as the object exists; each
// call is kept in a list on the window. The add-on calls the client's `send` through the object, so
// its commands and the player's own clicks land in the list alike.
import type { BrowserContext, Page } from '@playwright/test'

import { CLIENT_OBJECT } from './live-tabs.ts'

/** What the tab's window holds for the count; the e2e compiles without the DOM types. */
interface CountScope {
  top: unknown
  irvSends: [string, string][]
}

type Wrapped = (text: string, room: string) => unknown

/** Runs in each top frame before its scripts: wraps `send` of the object `name` once it exists. */
function installCounter(name: string): void {
  const scope = globalThis as unknown as CountScope & Record<string, { send?: Wrapped } | undefined>
  if (scope.top !== globalThis) return
  scope.irvSends = []
  const wrap = (): boolean => {
    const client = scope[name]
    const original = client?.send
    if (client === undefined || original === undefined) return false
    client.send = function (this: unknown, text: string, room: string) {
      scope.irvSends.push([text, room])
      return original.call(this, text, room)
    }
    return true
  }
  const timer = setInterval(() => {
    if (wrap()) clearInterval(timer)
  }, 5)
}

/** Every tab the context opens from now on counts the sends of its client `kind`. */
export async function countSends(context: BrowserContext, kind: keyof typeof CLIENT_OBJECT) {
  await context.addInitScript(installCounter, CLIENT_OBJECT[kind])
}

/** The `/choose` commands the tab's client sent for `room`, in order. */
export async function chooses(tab: Page, room: string): Promise<string[]> {
  const sent = await tab.evaluate(() => (globalThis as unknown as CountScope).irvSends)
  return sent
    .filter(([text, at]) => text.startsWith('/choose ') && at === room)
    .map(([text]) => text)
}
