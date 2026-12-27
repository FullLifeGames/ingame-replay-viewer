// The full screen of the page in Showdown's battle room (#257). The page alone enters and leaves
// it: the core leaves full screen when its layout changes, and full screen changes the layout of a
// game with two screens. So the page keeps the browser's own `exitFullscreen` for its callers and
// puts one that leaves nothing on `document`, where the core calls it. Escape stays the browser's.

/** The browser's own way out of full screen; none before the page took it, or in a browser without
 * full screen. */
let browsers: (() => Promise<void>) | undefined

/** Takes the way out of full screen for the page: once, as the room's page starts. A tab of its own
 * keeps the browser's, which EmulatorJS's own button calls. */
export function takeFullScreen(): void {
  const page: Partial<Pick<Document, 'exitFullscreen'>> = document
  browsers = page.exitFullscreen?.bind(document)
  if (browsers !== undefined) page.exitFullscreen = () => Promise.resolve()
}

export const isFullScreen = (): boolean => document.fullscreenElement !== null

export function enterFullScreen(): void {
  // A browser that refuses leaves the game where it is.
  document.documentElement.requestFullscreen().catch(() => undefined)
}

/** Leaves full screen, if the page is in it. */
export function leaveFullScreen(): void {
  if (isFullScreen()) void browsers?.()
}
