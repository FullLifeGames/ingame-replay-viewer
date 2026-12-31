import type { Page } from '@playwright/test'
import { afterEach, expect, it, vi } from 'vitest'

import { clickOrTell } from './live-client-layout'

const FAULT = 'locator.click: Timeout 60000ms exceeded.'

/** A tab whose button takes the click or never comes; `evaluate` runs in this process. */
const tab = (
  click: () => Promise<void>,
  evaluate = (run: () => string) => Promise.resolve(run()),
) => ({ locator: () => ({ click }), evaluate }) as unknown as Page

const never = () => Promise.reject(new Error(FAULT))

async function told(page: Page): Promise<Error> {
  const error: unknown = await clickOrTell(page, 'button', 60_000).catch((fault: unknown) => fault)
  if (!(error instanceof Error)) throw new Error('the click threw no error')
  return error
}

afterEach(() => {
  vi.unstubAllGlobals()
})

const window = () => {
  vi.stubGlobal('innerWidth', 1600)
  vi.stubGlobal('innerHeight', 900)
  vi.stubGlobal('location', { href: 'http://127.0.0.1:5192/' })
}

// Scene: "Find a user" stays out of sight in a fresh window, and the battle never begins.
it('adds the new client’s layout to the click’s own error', async () => {
  window()
  const rooms = { room: { id: 'rooms' }, leftPanel: { id: '' }, rightPanel: { id: 'rooms' } }
  vi.stubGlobal('PS', { leftPanelWidth: 0, ...rooms, prefs: { onepanel: null } })
  const error = await told(tab(never))
  expect(error.message).toBe(
    `${FAULT}\nthe client's layout: {"window":[1600,900],"at":"http://127.0.0.1:5192/","new":{"leftWidth":0,"room":"rooms","left":"","right":"rooms","onePanel":null}}`,
  )
  expect(error.stack).toContain(error.message)
})

it('adds the old client’s layout, which may hold no side room', async () => {
  window()
  vi.stubGlobal('app', { curRoom: { id: '' }, curSideRoom: null, singlePanelMode: false })
  expect((await told(tab(never))).message).toContain('"old":{"room":"","singlePanel":false}')
})

it('keeps the click’s error where the page cannot be read', async () => {
  const error = await told(tab(never, () => Promise.reject(new Error('the page is closed'))))
  expect(error.message).toBe(`${FAULT}\nthe client's layout: not read: Error: the page is closed`)
})

it('reads nothing after a click that went through', async () => {
  const evaluate = vi.fn()
  await clickOrTell(
    tab(() => Promise.resolve(), evaluate),
    'button',
    60_000,
  )
  expect(evaluate).not.toHaveBeenCalled()
})
