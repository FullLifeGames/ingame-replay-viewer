// Writes the list of not-shown-parts.ts into a page: the heading `#not-shown`, the counts, the rows
// and the closed `<details id="not-shown-apart">` under them (#204, #229). The pages hold those
// elements under the same ids. The rows come from other people's replays, so the view writes them
// as text, never as markup, and keeps each log line's first field in a span that stays on one line
// (#90).
import type { RowParts } from './not-shown-list.ts'
import type { NotShownApart, NotShownList } from './not-shown-parts.ts'

const find = (selector: string): HTMLElement | null => document.querySelector<HTMLElement>(selector)

function rowItem({ head, kind, rest }: RowParts): HTMLLIElement {
  const item = document.createElement('li')
  const span = Object.assign(document.createElement('span'), {
    className: 'log-kind',
    textContent: kind,
  })
  item.append(head, ...(kind === '' ? [] : [span]), rest)
  return item
}

const itemOf = (textContent: string): HTMLLIElement =>
  Object.assign(document.createElement('li'), { textContent })

/** Closes the part at each new list and fills it, or hides it when there is no such row. */
function showApart(apart: NotShownApart | undefined): void {
  const details = find('#not-shown-apart')
  if (!(details instanceof HTMLDetailsElement)) return
  details.open = false
  details.hidden = apart === undefined
  if (apart === undefined) return
  find('#not-shown-apart-summary')?.replaceChildren(apart.summary)
  find('#not-shown-apart-counts')?.replaceChildren(...apart.counts.map(itemOf))
  find('#not-shown-apart-rows')?.replaceChildren(...apart.rows.map(rowItem))
}

export function showList(list: NotShownList): void {
  find('#not-shown')?.replaceChildren(list.heading)
  find('#not-shown-counts')?.replaceChildren(...list.counts.map(itemOf))
  find('#not-shown-rows')?.replaceChildren(...list.rows.map(rowItem))
  showApart(list.apart)
}
