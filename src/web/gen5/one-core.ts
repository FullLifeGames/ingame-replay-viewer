// The settings that leave EmulatorJS one core to ask for (#266): the one the page has fetched. By
// itself EmulatorJS picks among its builds of melonDS and two other cores, by its menu's settings
// of an earlier visit and by a report it fetches, and it asks its public CDN for a core that its
// server does not give. So the page writes the three settings anew at each start, into the ones
// EmulatorJS saved and into its defaults, and takes them out of the menu. The address picks the
// core (../../gen5/pacing.ts). scripts/gen5-one-core-real.test.ts runs EmulatorJS's own choice on
// them.
import { CONTENT_NAME } from '../../gen5/save-file.ts'
import type { CoreKind } from '../../gen5/unpacker.ts'

/** Where EmulatorJS 4.2.3 keeps its menu's settings for the page's game in localStorage. */
export const SAVED_SETTINGS = `ejs-1-nds-${CONTENT_NAME}-settings`

/** The part of the browser's Storage that this uses. */
export interface SettingsStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** EmulatorJS's settings that pick the core, for the core of `kind`. */
export function oneCore(kind: CoreKind) {
  const threads = kind === 'thread' || kind === 'thread legacy'
  const webgl2 = kind === 'plain' || kind === 'thread'
  return {
    retroarch_core: 'melonds',
    ejs_threads: threads ? 'enabled' : 'disabled',
    webgl2Enabled: webgl2 ? 'enabled' : 'disabled',
  }
}

/** Their names, for window.EJS_hideSettings: the menu does not offer them. */
export const CORE_SETTINGS: readonly string[] = Object.keys(oneCore('plain'))

/** Writes them into the settings EmulatorJS saved, which come before its defaults. Settings that
 * cannot be read or written go, and EmulatorJS starts from its defaults. */
export function settleCore(store: SettingsStore, kind: CoreKind): void {
  const text = store.getItem(SAVED_SETTINGS)
  if (text === null) return
  try {
    const saved = JSON.parse(text) as { settings?: object }
    // EmulatorJS then goes by its defaults.
    if (!saved.settings) return
    const settings = { ...saved.settings, ...oneCore(kind) }
    store.setItem(SAVED_SETTINGS, JSON.stringify({ ...saved, settings }))
  } catch {
    store.removeItem(SAVED_SETTINGS)
  }
}
