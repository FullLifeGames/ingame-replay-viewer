// Showdown's info box over the game (#248), in Chromium and in Firefox: on the stand-in Showdown page,
// the add-on's watcher, frame and style, and a button whose box opens at `mouseover` and closes at
// `mouseout` as Showdown's does. The box goes to the body's end, over the frame. A redraw that takes
// the button away leaves its box open, as in Showdown.
import { expect, type Page, test } from '@playwright/test'

/** Where the button stands: below the frame, with its box over the frame. */
const REST = { x: 100, y: 380 }

interface Frame {
  place(at: typeof AT): void
  hide(): void
}

interface Scope {
  frame: Frame
}

const AT = { frame: { left: 0, top: 56, width: 640, height: 300 }, cut: 0 }

/** The add-on's parts on the page: its style, its watcher and its frame at its place. */
async function room(page: Page): Promise<void> {
  await page.goto('/practice/showdown.html')
  await page.evaluate(
    async ([at, paths]) => {
      const [css, info, frame] = await Promise.all(
        paths.map((path) => import(path) as Promise<unknown>),
      )
      const { document } = globalThis as unknown as {
        document: {
          body: { replaceChildren(): void }
          head: { append(node: unknown): void }
          createElement(tag: string): { textContent: string }
        }
      }
      document.body.replaceChildren()
      const style = document.createElement('style')
      style.textContent = (css as { ROOM_CSS: string }).ROOM_CSS
      document.head.append(style)
      ;(info as { watchInfoBox(on: unknown): void }).watchInfoBox(document)
      const made = (
        frame as {
          roomFrame(parts: unknown, game: string, heard: unknown): Frame
        }
      ).roomFrame({ document, page: undefined }, 'Emerald', { closed: () => undefined })
      made.place(at)
      ;(globalThis as unknown as Scope).frame = made
    },
    [AT, ['/addon/room-css.ts', '/addon/room-info-box.ts', '/addon/room-frame.ts']] as const,
  )
}

/** Showdown draws its controls anew: a button where `REST` is, or none. */
const redraw = (page: Page, button: boolean) =>
  page.evaluate(
    ([{ x, y }, drawn]) => {
      interface Node {
        id: string
        className: string
        textContent: string
        style: { cssText: string }
        append(node: Node): void
        remove(): void
        addEventListener(type: string, heard: () => void): void
      }
      const { document } = globalThis as unknown as {
        document: {
          body: Node
          createElement(tag: string): Node
          getElementById(id: string): Node | null
        }
      }
      document.getElementById('next')?.remove()
      if (!drawn) return
      const close = () => document.getElementById('tooltipwrapper')?.remove()
      const button = document.createElement('button')
      button.id = 'next'
      button.className = 'has-tooltip'
      button.textContent = 'Flamethrower'
      button.style.cssText = `position:fixed;left:${String(x - 40)}px;top:${String(y - 15)}px;width:80px;height:30px`
      button.addEventListener('mouseout', close)
      button.addEventListener('mouseover', () => {
        close()
        const wrapper = document.createElement('div')
        wrapper.id = 'tooltipwrapper'
        wrapper.style.cssText = `position:absolute;left:${String(x - 40)}px;top:${String(y - 20)}px;z-index:50`
        const box = document.createElement('div')
        box.textContent = 'Flamethrower: 90 power'
        box.style.cssText = 'position:absolute;bottom:0;width:300px;height:100px;background:#fff'
        wrapper.append(box)
        document.body.append(wrapper)
      })
      document.body.append(button)
    },
    [REST, button] as const,
  )

const box = (page: Page) => page.getByText('Flamethrower: 90 power')

test('hides a box that opened under the resting mouse, until the mouse moves', async ({ page }) => {
  await room(page)
  await page.mouse.move(REST.x, REST.y)
  await redraw(page, true)
  await expect(box(page)).toBeAttached()
  await expect(box(page)).toBeHidden()
  await page.mouse.move(REST.x + 3, REST.y)
  await expect(box(page)).toBeVisible()
})

// On a scaled display the mouse rests between two CSS pixels, and Chromium gives the click's pointer
// events that place and its mouse events a whole one.
test('hides the box after a click between two pixels', async ({ page }) => {
  await room(page)
  await page.mouse.move(REST.x + 0.5, REST.y + 0.5)
  await page.mouse.down()
  await page.mouse.up()
  await redraw(page, true)
  await expect(box(page)).toBeAttached()
  await expect(box(page)).toBeHidden()
})

// Showdown's controls go while the mouse is on a button, which so hears no `mouseout`.
test('hides a box that lost its button, once the mouse is on the game', async ({ page }) => {
  await room(page)
  await redraw(page, true)
  await page.mouse.move(REST.x, REST.y)
  await expect(box(page)).toBeVisible()
  await redraw(page, false)
  await page.mouse.move(AT.frame.width / 2, AT.frame.top + 20)
  await expect(box(page)).toBeAttached()
  await expect(box(page)).toBeHidden()
})

test('shows a box that the player hovers for, over the game too', async ({ page }) => {
  await room(page)
  await redraw(page, true)
  await page.mouse.move(REST.x, REST.y)
  await expect(box(page)).toBeVisible()
})

test("leaves a resting mouse's box alone in Showdown's own view", async ({ page }) => {
  await room(page)
  await page.mouse.move(REST.x, REST.y)
  await page.evaluate(() => {
    ;(globalThis as unknown as Scope).frame.hide()
  })
  await redraw(page, true)
  await expect(box(page)).toBeVisible()
})
