// What stands beside the game on the Gen 5 page (#111): `#beside` with the panel (#220), the end
// line and the list of what Black 2 does not show (not-shown.ts), which the pages' own view writes
// (src/web/not-shown-view.ts, #229). The list's rules are the pages' one sheet, taken by an import
// since this page's Vite root ends at src/web/gen5 (#242).
import '../not-shown.css'
import type { NotShownList } from '../not-shown-parts.ts'
import { growList, showList } from '../not-shown-view.ts'
import type { PanelLines } from './panel.ts'

function find(selector: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(selector)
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
  showList(list)
  showEnd('')
}

/** Writes the end line above the list; an empty line hides it. */
export function showEnd(line: string): void {
  const end = find('#replay-end')
  if (!end) return
  end.textContent = line
  end.hidden = line === ''
}

/** Shows the column beside the game without the players' panel, with the list of a battle in play,
 * which grows (#241). */
export function growNotShown(list: NotShownList): void {
  const beside = find('#beside')
  if (beside) beside.hidden = false
  showPanel(undefined)
  growList(list)
}
