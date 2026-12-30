import { describe, expect, it } from 'vitest'

import type { Browser, Page } from '@playwright/test'

import { openTabs } from '../e2e/live-tabs'

const YOU = 'http://127.0.0.1:1'
const ADDON = 'startAddon()'

/** One script that runs at a page's start: its text, or the function and what it gets. */
type Init = readonly [script: unknown, arg: unknown]

/** A list of init scripts, each of which goes with its `dispose`. */
function inits() {
  const list: Init[] = []
  const add = (script: unknown, arg?: unknown) => {
    const one: Init = [script, arg]
    list.push(one)
    const dispose = () => {
      if (list.includes(one)) list.splice(list.indexOf(one), 1)
      return Promise.resolve()
    }
    return Promise.resolve({ dispose })
  }
  return { list, add }
}

/** A browser of one context, as far as `openTabs` touches it, and what ran at a tab's last load. */
function fakeBrowser() {
  const everywhere = inits()
  type Write = (source: { page: unknown }, key: string, value: unknown, deleted: boolean) => unknown
  let write: Write = () => undefined
  const context = {
    addInitScript: everywhere.add,
    exposeBinding: (_name: string, take: Write) => {
      write = take
      return Promise.resolve()
    },
    route: () => Promise.resolve(),
    routeWebSocket: () => Promise.resolve(),
    on: () => undefined,
    pages: () => [],
  }
  const tabAt = (url: string) => {
    const own = inits()
    const ran: Init[] = []
    const load = () => {
      ran.splice(0, ran.length, ...everywhere.list, ...own.list)
      return Promise.resolve()
    }
    const tab = { url: () => url, addInitScript: own.add, reload: load }
    return { tab: tab as unknown as Page, ran, load }
  }
  return {
    browser: { newContext: () => Promise.resolve(context) } as unknown as Browser,
    tabAt,
    write: (key: string, value: unknown) => write({ page: undefined }, key, value, false),
  }
}

const addons = (ran: readonly Init[]) => ran.filter(([script]) => textOf(script).includes(ADDON))
const seeds = (ran: readonly Init[]) =>
  ran.flatMap(([script, arg]) => (typeof script === 'function' ? [arg] : []))
const textOf = (script: unknown) =>
  typeof script === 'object' ? (script as { content: string }).content : ''

describe('a reload of a tab', () => {
  it('runs the add-on once, with the store as it is now', async () => {
    const { browser, tabAt, write } = fakeBrowser()
    const tabs = await openTabs(browser, ADDON, [YOU])
    const { tab, ran } = tabAt(`${YOU}/battle-1`)
    await tabs.reload(tab)
    await write('wanted', 7)
    await tabs.reload(tab)
    expect(addons(ran)).toHaveLength(1)
    expect(seeds(ran)).toEqual([{ wanted: 7 }])
  })

  // Scene: the start page opens the window, so the add-on stands ready for each window there (#270).
  it('does so where every window at the origin has it already', async () => {
    const { browser, tabAt, write } = fakeBrowser()
    const tabs = await openTabs(browser, ADDON, [YOU])
    await tabs.everyWindowAt(YOU)
    const { tab, ran, load } = tabAt(`${YOU}/battle-1`)
    await load()
    expect([addons(ran).length, seeds(ran)]).toEqual([1, [{}]])
    for (const value of [7, 8]) {
      await write('wanted', value)
      await tabs.reload(tab)
      expect(addons(ran)).toHaveLength(1)
      expect(seeds(ran)).toEqual([{ wanted: value }])
    }
  })
})
