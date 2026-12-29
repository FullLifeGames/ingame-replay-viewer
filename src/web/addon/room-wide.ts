// The wider column in Showdown's battle room (#268, ADR 0012): one style rule of ours in Showdown's
// page, for the one room by its ID. The chat begins further right and the buttons further down, and
// the column of the new client, which scrolls, is as wide as the frame. No node of Showdown's is
// changed. The new client writes these places into its nodes' own styles, so the rule needs
// `!important`. It stands only while the larger frame does. Both clients scroll the chat's log to its
// end at the window's `resize`, so each change of the rule sends one.

/** The column that the larger frame gives a room. */
export interface Column {
  readonly room: string
  readonly width: number
  /** Where Showdown's buttons begin; none where they stay in their place. */
  readonly buttons: number | undefined
}

const CHAT_PARTS = '.battle-log, .battle-log-add, .chat-log-add, .battle-userlist, .userlist'

const px = (value: number) => `${String(value)}px !important`

/** The style rules for `column`. */
export function columnRules({ room, width, buttons }: Column): string {
  const at = `#room-${room}`
  const rules = [
    `${at} :is(${CHAT_PARTS}) { left: ${px(width)}; }`,
    `${at} .scrollable-battle-container { width: ${px(width)}; }`,
  ]
  if (buttons !== undefined) rules.push(`${at} .battle-controls { top: ${px(buttons)}; }`)
  return rules.join('\n')
}

/** Showdown's page, as far as the rule touches it. */
interface WidePage {
  readonly document: Pick<Document, 'createElement'> & { readonly head: Pick<Element, 'append'> }
  dispatchEvent(event: Event): unknown
}

/** Gives a room its column, or takes it back; a call that changes nothing does nothing. */
export function wideColumn(page: WidePage): (column: Column | undefined) => void {
  const style = page.document.createElement('style')
  let last = ''
  return (column) => {
    const rules = column === undefined ? '' : columnRules(column)
    if (rules === last) return
    last = rules
    style.textContent = rules
    if (!style.isConnected) page.document.head.append(style)
    page.dispatchEvent(new Event('resize'))
  }
}
