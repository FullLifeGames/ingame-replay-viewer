// The list under the keys of Emerald's live page, as live-emerald-lines.spec.ts reads it (#231):
// what a battle did not show. It stays after a battle's end, Join starts it anew, and while it
// grows its closed part stays as the player left it and the rows that stand stay.
import { expect, type Page } from '@playwright/test'

/** How many rows the list holds, open and apart. */
interface Listed {
  readonly rows: number
  readonly apart: number
}

const listed = async (page: Page): Promise<Listed> => ({
  rows: await page.locator('#not-shown-rows li').count(),
  apart: await page.locator('#not-shown-apart-rows li').count(),
})

const total = ({ rows, apart }: Listed): number => rows + apart

/** Opens the closed part and marks its first row, to know both again. The open list may be empty:
 * what a battle's start holds stands in the closed part (#270). */
async function mark(page: Page): Promise<void> {
  await page.locator('#not-shown-apart summary').click()
  await page
    .locator('#not-shown-apart-rows li')
    .first()
    .evaluate((row) => {
      ;(row as unknown as { irvSeen: boolean }).irvSeen = true
    })
}

/** Whether the closed part is open, and whether its first row is the one `mark` marked. */
const marked = async (page: Page) => ({
  open: await page
    .locator('#not-shown-apart')
    .evaluate((part) => (part as unknown as { open: boolean }).open),
  sameRow: await page
    .locator('#not-shown-apart-rows li')
    .first()
    .evaluate((row) => (row as unknown as { irvSeen?: boolean }).irvSeen === true),
})

/** The list once a battle ended, its closed part then opened. */
export async function listAfterEnd(page: Page): Promise<Listed> {
  const ended = await listed(page)
  expect(ended.apart).toBeGreaterThan(0)
  await expect(page.locator('#not-shown')).toHaveText(
    `Not shown in the game (${String(ended.rows)})`,
  )
  await expect(page.locator('#not-shown-counts')).toHaveCSS('list-style-type', 'none')
  await mark(page)
  return ended
}

/** The list at the first menu of the battle after `ended`, its closed part then opened. */
export async function listAnew(page: Page, ended: Listed): Promise<Listed> {
  expect(await marked(page)).toEqual({ open: false, sameRow: false })
  const anew = await listed(page)
  expect(anew.apart).toBeGreaterThan(0)
  expect(total(anew)).toBeLessThan(total(ended))
  await mark(page)
  return anew
}

/** A turn later the list holds more, and the open part and the first row are as they were. */
export async function listGrows(page: Page, before: Listed): Promise<void> {
  expect(total(await listed(page))).toBeGreaterThan(total(before))
  expect(await marked(page)).toEqual({ open: true, sameRow: true })
}
