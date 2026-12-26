// Whether the frame must leave Showdown's lead buttons free for its page (room-view.ts, #260). From
// the press on it does, since the page has not said yet what it has for the player. The page says
// `waiting` or `show` over its port as soon as it has it (../live/room-waits.ts). A page of an older
// build says only `waiting`, once its game has the file, so a page that answered and then said
// nothing gets the frame after a moment.

/** How long after its answer a page may say nothing of its wait. */
const SILENT_MS = 1000

export function keepsClear(
  page: { readonly waits: boolean | undefined; readonly answeredAt: number | undefined },
  now: number,
): boolean {
  if (page.waits !== undefined) return page.waits
  return page.answeredAt === undefined || now - page.answeredAt < SILENT_MS
}
