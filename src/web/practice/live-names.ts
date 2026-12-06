// The names live play's pages share with their servers (scripts/live-*.ts). This module imports
// nothing, so the scripts load it under plain Node.

/** Our live page on the page server: the Gen 5 page, where the add-on runs (#178, D1). */
export const LIVE_PAGE_PATH = '/live/'

/** The add-on's file under LIVE_PAGE_PATH on the page server. */
export const ADDON_SCRIPT = 'addon.user.js'

/** Where Showdown's server takes a plain websocket (server/sockets.ts at the pin). */
export const SHOWDOWN_SOCKET = '/showdown/websocket'

/** The random player of the practice battle (scripts/live-opponent.ts). */
export const PRACTICE_FOE = 'Practice Foe'

/** The practice battle's format: random teams, so nobody builds one, and no Team Preview. */
export const PRACTICE_FORMAT = 'gen5randombattle'
