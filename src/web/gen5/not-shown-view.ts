// What stands beside the game on the Gen 5 page (#111): `#beside` with the panel (#220), the end
// line, the heading, the counts and the rows of what Black 2 does not show (not-shown.ts). The rows come from other
// people's replays, so the view writes them as text, never as markup, and keeps each log line's
// first field in a span that stays on one line, as the Gen 3 page does (#90). The rows that hold
// nothing to show stand in a closed `<details>` under the rows (#204).
import type { RowParts } from '../not-shown-list.ts'
import type { NotShownApart, NotShownList } from './not-shown.ts'
import type { PanelLines } from './panel.ts'

function find(selector: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(selector)
}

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

/** Writes the closed part for `apart`, or hides it when the log has no such line. */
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

/** Writes the panel's three lines, or empties and hides it. */
export function showPanel(lines: PanelLines | undefined): void {
  const panel = find('#panel')
  if (panel) panel.hidden = lines === undefined
  for (const id of ['far', 'near', 'turn'] as const) {
    const line = find(`#panel-${id}`)
    const text = lines?.[id] ?? ''
    if (line && line.textContent !== text) line.textContent = text
  }
}

/** Shows `list` beside the game, with no end line yet; undefined takes the column away. */
export function showNotShown(list: NotShownList | undefined): void {
  const beside = find('#beside')
  if (beside) beside.hidden = list === undefined
  if (list === undefined) return
  const heading = find('#not-shown')
  if (heading) heading.textContent = list.heading
  find('#not-shown-counts')?.replaceChildren(...list.counts.map(itemOf))
  find('#not-shown-rows')?.replaceChildren(...list.rows.map(rowItem))
  showApart(list.apart)
  showEnd('')
}

/** Writes the end line above the list; an empty line hides it. */
export function showEnd(line: string): void {
  const end = find('#replay-end')
  if (!end) return
  end.textContent = line
  end.hidden = line === ''
}
