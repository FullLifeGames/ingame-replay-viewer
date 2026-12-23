// Writes the list of not-shown-parts.ts into a page: the heading `#not-shown`, the counts, the rows
// and the closed `<details id="not-shown-apart">` under them (#204, #229). The pages hold those
// elements under the same ids. A replay page writes each list anew; the live page's list grows
// while the battle plays (#231). The rows come from other people's replays, so the view writes them
// as text, never as markup, and keeps each log line's first field in a span that stays on one line
// (#90).
import type { RowParts } from './not-shown-list.ts'
import type { NotShownApart, NotShownList } from './not-shown-parts.ts'

const find = (selector: string): HTMLElement | null => document.querySelector<HTMLElement>(selector)

/** The row each item of a list was made from, as one text: its line, words, log line and detail. */
const madeFrom = new WeakMap<Element, string>()

const textOf = ({ head, kind, rest }: RowParts): string => `${head}${kind}${rest}`

function rowItem(row: RowParts): HTMLLIElement {
  const { head, kind, rest } = row
  const item = document.createElement('li')
  const span = Object.assign(document.createElement('span'), {
    className: 'log-kind',
    textContent: kind,
  })
  item.append(head, ...(kind === '' ? [] : [span]), rest)
  madeFrom.set(item, textOf(row))
  return item
}

const itemOf = (textContent: string): HTMLLIElement =>
  Object.assign(document.createElement('li'), { textContent })

type WriteRows = (selector: string, rows: readonly RowParts[]) => void

const newRows: WriteRows = (selector, rows) => find(selector)?.replaceChildren(...rows.map(rowItem))

/** `rows` in the list at `selector`, each row that stands there already keeping its item. A row
 * that changed, told by its text, gets a new one. */
const keptRows: WriteRows = (selector, rows) => {
  const list = find(selector)
  if (list === null) return
  const standing = new Map<string | undefined, Element[]>()
  for (const item of list.children) {
    const text = madeFrom.get(item)
    standing.set(text, [...(standing.get(text) ?? []), item])
  }
  list.replaceChildren(...rows.map((row) => standing.get(textOf(row))?.shift() ?? rowItem(row)))
}

/** Fills the closed part, or hides it when there is no such row. */
function fillApart(apart: NotShownApart | undefined, write: WriteRows): void {
  const details = find('#not-shown-apart')
  if (details === null) return
  details.hidden = apart === undefined
  if (apart === undefined) return
  find('#not-shown-apart-summary')?.replaceChildren(apart.summary)
  find('#not-shown-apart-counts')?.replaceChildren(...apart.counts.map(itemOf))
  write('#not-shown-apart-rows', apart.rows)
}

function fill(list: NotShownList, write: WriteRows): void {
  find('#not-shown')?.replaceChildren(list.heading)
  find('#not-shown-counts')?.replaceChildren(...list.counts.map(itemOf))
  write('#not-shown-rows', list.rows)
  fillApart(list.apart, write)
}

/** A new list, such as another replay's: the closed part closes. */
export function showList(list: NotShownList): void {
  const apart = find('#not-shown-apart')
  if (apart instanceof HTMLDetailsElement) apart.open = false
  fill(list, newRows)
}

/** The list of a battle in play, which grows (#231): the closed part stays as the visitor left it,
 * and the rows that stand already stay. */
export function growList(list: NotShownList): void {
  fill(list, keptRows)
}
