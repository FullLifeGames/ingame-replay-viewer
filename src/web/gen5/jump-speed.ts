// The emulator's speed on the Gen 5 page (#242): without a limit under the cover and with the page's
// box on, and else EmulatorJS's own again. Its menu has a fast-forward switch and a ratio, and the
// core keeps neither once the page has set its own, so the way back goes through EmulatorJS's handler
// for the ratio, which turns the fast-forward on again when the menu says so. On the way in, a menu
// fast-forward that is on goes off once before the limit does, as around that handler. The cover
// (cover-view.ts) and the box (page-hook.ts) both use this.

/** The menu's own ratio where the visitor chose none. */
const MENU_RATIO = '3.0'

/** The parts of EmulatorJS that set the speed. */
export interface SpeedGame {
  gameManager?:
    | {
        setFastForwardRatio(ratio: number): void
        toggleFastForward(active: number): void
      }
    | undefined
  /** True while the menu's fast-forward is on. */
  isFastForward?: boolean
  getSettingValue?: (id: string) => string | null
  handleSpecialOptions?: (option: string, value: string) => void
}

/** The cores that run without a limit, so a repeat switches nothing off. */
const unlimited = new WeakSet<object>()

/** The limit goes, with a menu fast-forward switched off first where it was not gone yet. */
function lift(game: SpeedGame, core: NonNullable<SpeedGame['gameManager']>): void {
  if (!unlimited.has(core) && game.isFastForward === true) core.toggleFastForward(0)
  unlimited.add(core)
  core.setFastForwardRatio(0)
  core.toggleFastForward(1)
}

export function setSpeed(game: SpeedGame | undefined, open: boolean): void {
  const core = game?.gameManager
  if (game === undefined || core === undefined) return
  if (open) {
    lift(game, core)
    return
  }
  unlimited.delete(core)
  core.toggleFastForward(0)
  game.handleSpecialOptions?.('ff-ratio', game.getSettingValue?.('ff-ratio') ?? MENU_RATIO)
}
