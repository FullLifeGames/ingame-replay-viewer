// The Showdown tab of the practice run (#178, #185) as one driver per client: our stand-in
// (scripts/gen5-live-practice-tabs.ts), or Showdown's own client served on the build machine, old or
// new (scripts/gen5-live-practice-client.ts). The scenes (gen5-live-practice-scenes.ts) act on the
// tab through the driver alone. This module also holds what the run's browser may reach per client:
// the origins, the sockets and the add-on's matches.
import type { Page } from '@playwright/test'

import type { SocketEntry, Tabs } from '../e2e/live-tabs.ts'
import { SHOWDOWN_SOCKET } from '../src/web/practice/live-names.ts'
import { clientTab } from './gen5-live-practice-client.ts'
import { standInTab } from './gen5-live-practice-tabs.ts'
import type { PackedTeam } from './live-teams.ts'

/** The Showdown tab the run plays in: the stand-in (the default), the old or the new client. */
export const CLIENT_CHOICES = ['stand-in', 'old', 'new'] as const
export type ClientChoice = (typeof CLIENT_CHOICES)[number]
export type RealClient = Exclude<ClientChoice, 'stand-in'>

/** `--client`'s value; the stand-in when none is given. Throws on any other. */
export function parseClient(value: string | undefined): ClientChoice {
  const choice = value ?? 'stand-in'
  const known = CLIENT_CHOICES.find((each) => each === choice)
  if (known === undefined) {
    throw new RangeError(`gen5-live-practice: --client takes stand-in, old or new, not "${choice}"`)
  }
  return known
}

/** The builders' ports (plan section 0 and 2.9): the Gen 5 dev server takes 5183 by itself. */
export const PRACTICE_PORTS = { page: 5186, standIn: 5187, showdown: 5191, client: 5192 } as const

/** The ports `startLive` gets: the client's port only when the run plays in the client, so the
 * stand-in's run starts no client server, as before. */
export function portsFor(choice: ClientChoice) {
  const { client, ...today } = PRACTICE_PORTS
  return choice === 'stand-in' ? today : { ...today, client }
}

/** What the run's browser may reach besides the Gen 5 page, and the add-on's match for it. */
export interface ShowdownSetup {
  readonly origin: string
  readonly origins: readonly string[]
  readonly sockets: readonly SocketEntry[]
  readonly header: { readonly practiceOrigin?: string; readonly clientOrigin?: string }
}

/** The socket each Showdown tab opens: the stand-in's and the new client's own socket, and the
 * old client's SockJS socket, whose path holds a server and a session of its own. `wss` for a tab
 * that came over https (#248). */
export function socketOf(
  choice: ClientChoice,
  host: string,
  scheme: 'ws' | 'wss' = 'ws',
): SocketEntry {
  if (choice !== 'old') return `${scheme}://${host}${SHOWDOWN_SOCKET}`
  const escaped = host.replaceAll('.', '\\.')
  return new RegExp(`^${scheme}://${escaped}/showdown/[^/.]+/[^/.]+/websocket$`)
}

/** The origins, sockets and match of `choice`, beside the game's page at `page` and the page's own
 * socket: Vite's on a dev server, none on a built page. `name` is the host of the Showdown tab. */
export function showdownSetup(
  choice: ClientChoice,
  page: string,
  pageSocket?: string,
  name = '127.0.0.1',
): ShowdownSetup {
  const port = choice === 'stand-in' ? PRACTICE_PORTS.standIn : PRACTICE_PORTS.client
  const host = `${name}:${String(port)}`
  const origin = `http://${host}`
  return {
    origin,
    origins: [page, origin],
    sockets: [socketOf(choice, host), ...(pageSocket === undefined ? [] : [pageSocket])],
    header: choice === 'stand-in' ? { practiceOrigin: origin } : { clientOrigin: origin },
  }
}

/** The tab and its battle's room, once the tab is in its battle. */
export interface BattleFound {
  readonly s: Page
  readonly room: string
}

/** What the run and its scenes do in the Showdown tab. */
export interface ShowdownTab {
  readonly kind: ClientChoice
  /** Opens the tab, takes the name and the team, starts the battle and picks the lead. */
  findBattle(tabs: Tabs, frames: string): Promise<BattleFound>
  /** Reloads the tab; resolves once it is in its battle again. */
  reload(tabs: Tabs, s: Page): Promise<void>
  /** Closes the tab as a player does. */
  close(s: Page): Promise<void>
  /** Ends the tab with no warning; true once it crashed. */
  crash(s: Page): Promise<boolean>
  /** Opens the battle's address in a new tab; resolves once it is in its battle. */
  reopen(tabs: Tabs, room: string, name: string): Promise<Page>
  /** The tab's own client sends `choice` for the open request. */
  ownChoice(s: Page, room: string, choice: string): Promise<void>
  /** The player's name as the tab keeps it. */
  name(s: Page): Promise<string>
  /** A frame of the tab named `name` in `frames`. */
  frame(s: Page, frames: string, name: string): Promise<void>
}

/** Where the player's team stands in the stand-in's list, and its lead's place in the team. A real
 * client can pick several members at Team Preview, the leads first. */
export interface TabPlaces {
  readonly at?: number
  readonly lead?: number | readonly number[]
}

/** One driver per client. */
const SHOWDOWN_TABS: Record<
  ClientChoice,
  (origin: string, team: PackedTeam, places: TabPlaces) => ShowdownTab
> = {
  'stand-in': (origin, _team, { at, lead }) =>
    standInTab(origin, at, Array.isArray(lead) && lead.length === 0 ? null : [lead].flat()[0]),
  old: (origin, team, { lead }) => clientTab('old', origin, team, lead),
  new: (origin, team, { lead }) => clientTab('new', origin, team, lead),
}

/** The driver of `choice` for its tab at `origin`; a real client gets `team` in its storage, the
 * stand-in picks the team at place `at` of its list (all the sample teams, in order). Each leads
 * with the member at place `lead`. */
export const showdownTab = (
  choice: ClientChoice,
  origin: string,
  team: PackedTeam,
  places: TabPlaces = {},
): ShowdownTab => SHOWDOWN_TABS[choice](origin, team, places)
