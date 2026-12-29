// The names live play's pages share with their servers (scripts/live-*.ts). This module imports
// nothing, so the scripts load it under plain Node.

/** Our live page on the page server: the Gen 5 page, where the add-on runs (#178, D1). */
export const LIVE_PAGE_PATH = '/live/'

/** Emerald's live page on the page server (#194). */
export const EMERALD_LIVE_PATH = '/live/emerald/'

/** The add-on's file under LIVE_PAGE_PATH on the page server. */
export const ADDON_SCRIPT = 'addon.user.js'

/** Where Showdown's server takes a plain websocket (server/sockets.ts at the pin). */
export const SHOWDOWN_SOCKET = '/showdown/websocket'

/** The random player of the practice battle (scripts/live-opponent.ts). */
export const PRACTICE_FOE = 'Practice Foe'

/** The practice battle's format for Black 2: Gen 5 OU at level 100 with Team Preview (D2). */
export const PRACTICE_FORMAT = 'gen5ou'

/** Black 2's double: Gen 5 Doubles OU with Team Preview (#199). */
export const DOUBLES_FORMAT = 'gen5doublesou'

/** The random formats the practice battle offers for Emerald (#258), which take no team. Each is
 * on Emerald's list in src/live/random-formats.ts. */
export const EMERALD_RANDOM_FORMATS = [
  'gen9randombattle',
  'gen9randomdoublesbattle',
  'gen8randombattle',
] as const

/** The random formats the practice battle offers: Emerald's, and Black 2's Gen 5 Random Battle
 * (#269). */
export const PRACTICE_RANDOM_FORMATS = [...EMERALD_RANDOM_FORMATS, 'gen5randombattle'] as const

/** The formats the practice battle offers: Black 2's Gen 5 OU and its Doubles OU (#199), and for
 * Emerald Gen 9 OU (#194), Gen 9 Doubles OU and VGC, which brings four of six (#251), and
 * Champions OU and VGC, National Dex in singles and doubles (#252), and the random formats. Each
 * sample team names its own. */
export const PRACTICE_FORMATS = [
  'gen5ou',
  'gen9ou',
  DOUBLES_FORMAT,
  'gen9doublesou',
  'gen9vgc2025regi',
  'gen9championsou',
  'gen9championsvgc2026regmd',
  'gen9nationaldex',
  'gen9nationaldexdoubles',
  ...PRACTICE_RANDOM_FORMATS,
] as const

/** What the stand-in's team list says of each format. */
export const FORMAT_LABELS: Readonly<Record<(typeof PRACTICE_FORMATS)[number], string>> = {
  gen5ou: 'Gen 5 OU',
  gen9ou: 'Gen 9 OU',
  gen5doublesou: 'Gen 5 Doubles OU',
  gen9doublesou: 'Gen 9 Doubles OU',
  gen9vgc2025regi: 'Gen 9 VGC 2025 Reg I',
  gen9championsou: 'Champions OU',
  gen9championsvgc2026regmd: 'Champions VGC 2026 Reg M-D',
  gen9nationaldex: 'National Dex',
  gen9nationaldexdoubles: 'National Dex Doubles',
  gen9randombattle: 'Gen 9 Random Battle',
  gen9randomdoublesbattle: 'Gen 9 Random Doubles',
  gen8randombattle: 'Gen 8 Random Battle',
  gen5randombattle: 'Gen 5 Random Battle',
}

/** Where the stand-in serves the practice teams: each one's name and its packed sets. */
export const PRACTICE_TEAMS_PATH = '/teams.json'

/** Where the stand-in hears the team the player took, by its place from 0; the random player
 * takes another. */
export const PICKED_TEAM_PATH = '/picked-team/'
