// The bar above the picture in a narrow page of Showdown's battle room (#270). Its buttons keep
// their width, so in one row they would leave the lines too little or nothing. Under a width the
// lines get a row of their own over the buttons, and the bar is higher; the picture is as wide as
// the page, so it loses nothing there while the height has room. The height goes by the width alone,
// so no line and no button moves the picture. Beside the picture the bar keeps its own form
// (room.css). The add-on hides a frame no higher than ROOM_BAR, and reads the height here to size
// the larger frame (../addon/room-large.ts).
import { ROOM_BAR } from './room-port.ts'

/** The widths of the page from which the bar takes one row, and two; under them it takes three. Under
 * each, Firefox cuts a line or wraps the buttons once more (e2e/live-room-narrow.spec.ts). */
const ONE_ROW_FROM = 560
const TWO_ROWS_FROM = 352

/** The bar's height above the picture in a page `width` px wide. A page without a width is out of
 * sight, and keeps one row until it has one. */
export function barFor(width: number): number {
  if (width === 0 || width >= ONE_ROW_FROM) return ROOM_BAR
  return width >= TWO_ROWS_FROM ? 84 : 130
}

/** What `layBar` touches of the page's root element; the e2e reads `barFor` without the DOM's
 * types. */
interface Root {
  readonly classList: { toggle(name: string, on: boolean): unknown }
  readonly style: { setProperty(name: string, value: string): void }
}

/** Gives the bar of `root`, a page `width` px wide, its place, its height and its form. */
export function layBar(root: Root, width: number, bar: 'beside' | 'above'): void {
  const height = barFor(width)
  root.classList.toggle('bar-beside', bar === 'beside')
  root.classList.toggle('bar-narrow', bar === 'above' && height > ROOM_BAR)
  root.style.setProperty('--room-bar', `${String(height)}px`)
}
