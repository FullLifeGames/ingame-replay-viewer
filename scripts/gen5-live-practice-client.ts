// Showdown's own client as the Showdown tab of the practice run (#185, plan 2.9), served on the
// build machine (scripts/live-client-serve.ts). The tab opens the client with the first sample team
// in its storage, takes its name through "Choose name" (the login stand-in signs it), challenges
// Practice Foe in the team's format through the client's own forms and picks the lead at Team
// Preview. The scenes reload it, close it, crash it, open the battle's address in a new tab, where
// the login's cookie gives the name back, and send a choice through the client's own `send`. The
// selectors were read in the client's source at its pin and live in this module alone.
import type { Page } from '@playwright/test'

import { toID } from '@pkmn/dex'

import type { Tabs } from '../e2e/live-tabs.ts'
import { PRACTICE_FOE } from '../src/web/practice/live-names.ts'
import type { RealClient, ShowdownTab } from './gen5-live-practice-driver.ts'
import { NEW_CLIENT_COOKIE } from './live-client-config.ts'
import { clickOrTell } from './live-client-layout.ts'
import { closeTab, crashTab, tabShot } from './gen5-live-practice-tabs.ts'
import { log } from './gen5-page.ts'
import { TEAMS_KEY, teamLine } from './live-team-line.ts'
import type { PackedTeam } from './live-teams.ts'

/** The player's name in the run; the login stand-in refuses only Practice Foe's. */
export const PLAYER_NAME = 'Practice Player'
/** The client tab's size: a desktop's, since phones are out of scope. */
const DESKTOP = { width: 1280, height: 800 }
/** The address of a battle in `format`. */
export const battleRoom = (format: string): RegExp => new RegExp(`/battle-${format}-\\d+$`)
const STEP_MS = 60_000
const BATTLE_MS = 90_000

/** The longest key the new client gives a team. */
const KEY_LENGTH = 40

/** The key the new client gives the first team of its storage, the value its team dropdown takes
 * (`PSTeams.getKey` in src/client-main.ts at the pin). */
export const teamKey = (team: PackedTeam): string => toID(team.name).slice(0, KEY_LENGTH) || '0'

/** What both clients' objects share: the sender, and each battle room's log as its lines. */
interface ClientObject {
  send(text: string, room: string): void
  rooms: Partial<Record<string, { battle?: { stepQueue: readonly string[] } }>>
}

/** What the client's window offers to `evaluate`; the scripts compile without the DOM types. */
interface ClientScope {
  app: ClientObject & { user: { get(key: 'name'): string } }
  PS: ClientObject & { user: { name: string } }
  BattleFormats: Partial<Record<string, { name: string }>>
  localStorage: { getItem(key: string): string | null; setItem(key: string, v: string): void }
}

/** A frame of the tab by its name. */
type Frame = (name: string) => Promise<void>

/** What differs between the two clients. */
export interface ClientFlow {
  /** Cookies the client's origin gets before the tab opens. */
  readonly cookies: readonly { name: string; value: string }[]
  /** From the named player to the challenge of `foe`, Practice Foe by default, sent with
   * `team`. */
  readonly challenge: (s: Page, frame: Frame, team: PackedTeam, foe?: string) => Promise<void>
  /** Team Preview's button of the member at `place` of the team, from 0, until it is picked. */
  readonly lead: (place: number) => string
  /** The battle's controls at an open request: the tab is in its battle. */
  readonly controls: string
  readonly send: (s: Page, text: string, room: string) => Promise<void>
  readonly name: (s: Page) => Promise<string>
  /** The lines of the room's battle log as the client holds them, none without the battle. */
  readonly log: (s: Page, room: string) => Promise<string[]>
}

/** The value of the team button in a challenge of `team`'s format: `random` for a random one, which
 * takes no team (client-mainmenu.js and panel-teamdropdown.tsx at the pin), else `own`. */
const teamValue = (team: PackedTeam, own: string): string => (team.team === 'null' ? 'random' : own)

/** The old client: Find a user, the user's Challenge, the format by its search, the team the
 * client picks for the format, and Challenge (src/oldclient/client-mainmenu.js). */
async function oldChallenge(
  s: Page,
  frame: Frame,
  team: PackedTeam,
  foe = PRACTICE_FOE,
): Promise<void> {
  await clickOrTell(s, 'button[name="finduser"]:not(.disabled)', STEP_MS)
  // Enter, not the prompt's button, whose click Firefox lost in a run of 26 December 2026.
  const name = s.locator('.ps-popup input[name="data"]')
  await name.fill(foe)
  await name.press('Enter')
  await s.locator('.ps-popup button[name="challenge"]').click({ timeout: STEP_MS })
  const pm = s.locator(`.pm-window-${toID(foe)}`)
  await pm.locator('button[name="format"]:not([disabled])').click({ timeout: STEP_MS })
  await s.locator('.ps-popup input[name="search"]').pressSequentially(team.format)
  await s.locator(`button[name="selectFormat"][value="${team.format}"]`).click()
  const value = teamValue(team, '0')
  await pm.locator(`button[name="team"][value="${value}"]`).waitFor({ timeout: STEP_MS })
  await frame('client-challenge')
  await pm.locator('button[name="makeChallenge"]').click()
}

/** The new client: Find a user, the user's Challenge, the format by its search in the challenge
 * form of the direct messages, the team the form picks for the format, and Challenge
 * (src/panel-mainmenu.tsx, src/panel-popups.tsx, src/panel-chat.tsx and src/panel-teamdropdown.tsx).
 * The format's button carries its name, which the client's own formats give. */
async function newChallenge(
  s: Page,
  frame: Frame,
  team: PackedTeam,
  opponent = PRACTICE_FOE,
): Promise<void> {
  const foe = toID(opponent)
  await clickOrTell(s, 'a.mainmenu[href="users"]:not(.disabled)', STEP_MS)
  const users = s.locator('#room-users')
  await users.locator('input[name="username"]').fill(opponent, { timeout: STEP_MS })
  await users.locator('button[type="submit"]').click()
  await users.locator(`button[data-href="challenge-${foe}"]`).click({ timeout: STEP_MS })
  const form = s.locator(`#room-dm-${foe} .challenge`)
  await form.locator('button[name="format"]').click({ timeout: STEP_MS })
  const formats = s.locator('#room-formatdropdown')
  await formats.locator('input[name="search"]').pressSequentially(team.format)
  const name = await s.evaluate(
    (id) => (globalThis as unknown as ClientScope).BattleFormats[id]?.name ?? id,
    team.format,
  )
  await formats.locator(`button.option[value="${name}"]`).click({ timeout: STEP_MS })
  const value = teamValue(team, teamKey(team))
  await form.locator(`button[name="team"][value="${value}"]`).waitFor({ timeout: STEP_MS })
  await frame('client-challenge')
  await form.locator('button[type="submit"]').click()
}

/** The client's own `send` on its object `client`: `app` in the old one, `PS` in the new one. */
const sendThrough =
  (client: 'app' | 'PS') =>
  (s: Page, text: string, room: string): Promise<void> =>
    s.evaluate(
      ([c, t, r]) => {
        ;(globalThis as unknown as ClientScope)[c].send(t, r)
      },
      [client, text, room] as const,
    )

/** The log of a battle room in the client's own object. */
const logThrough =
  (client: 'app' | 'PS') =>
  (s: Page, room: string): Promise<string[]> =>
    s.evaluate(
      ([c, r]) => [
        ...((globalThis as unknown as ClientScope)[c].rooms[r]?.battle?.stepQueue ?? []),
      ],
      [client, room] as const,
    )

const FLOWS: Record<RealClient, ClientFlow> = {
  old: {
    cookies: [],
    challenge: oldChallenge,
    // The old client swaps its buttons at each pick; the tooltip keeps the team's own place.
    lead: (place) =>
      `.battle-controls button[name="chooseTeamPreview"][data-tooltip="switchpokemon|${String(place)}"]`,
    controls: '.battle-controls :is(button[name="chooseMove"], button[name="chooseSwitch"])',
    send: sendThrough('app'),
    name: (s) => s.evaluate(() => (globalThis as unknown as ClientScope).app.user.get('name')),
    log: logThrough('app'),
  },
  new: {
    cookies: [NEW_CLIENT_COOKIE],
    challenge: newChallenge,
    lead: (place) => `.battle-controls .switchmenu button[data-cmd="/switch ${String(place + 1)}"]`,
    // The scenes come at a turn's request, where the move buttons stand (src/panel-battle.tsx).
    controls: '.battle-controls button.movebutton[data-cmd^="/move "]',
    send: sendThrough('PS'),
    name: (s) => s.evaluate(() => (globalThis as unknown as ClientScope).PS.user.name),
    log: logThrough('PS'),
  },
}

/** The flows of the client `kind`. */
export const clientFlow = (kind: RealClient): ClientFlow => FLOWS[kind]

/** Logs the tab's sockets and its requests to Showdown with their answers and times: the old
 * client tries its socket without Showdown's prefix once the first try closed before it opened. */
function watchShowdown(tab: Page): void {
  tab.on('websocket', (socket) => {
    const started = Date.now()
    const after = () => `${String(Date.now() - started)} ms`
    log(`the client's tab: socket ${socket.url()}`)
    socket.on('close', () => {
      log(`the client's tab: socket closed after ${after()}: ${socket.url()}`)
    })
    socket.on('socketerror', (error) => {
      log(`the client's tab: socket error after ${after()}: ${error}`)
    })
  })
  const showdown = (url: string) => new URL(url).pathname.startsWith('/showdown/')
  tab.on('requestfinished', (request) => {
    if (!showdown(request.url())) return
    void request.response().then((answer) => {
      const ms = Math.round(request.timing().responseEnd)
      log(`the client's tab: ${request.url()} ${String(answer?.status())} in ${String(ms)} ms`)
    })
  })
  tab.on('requestfailed', (request) => {
    if (showdown(request.url()))
      log(`the client's tab: ${request.url()} failed: ${request.failure()?.errorText ?? ''}`)
  })
}

/** A tab of the client at `url` at a desktop's size, with `line` in its teams unless it holds
 * teams already; its page errors go to the log. */
function openTab(tabs: Tabs, url: string, line: string): Promise<Page> {
  return tabs.open(url, (tab) => {
    void tab.setViewportSize(DESKTOP)
    watchShowdown(tab)
    void tab.addInitScript(
      ([key, value]) => {
        const storage = (globalThis as unknown as ClientScope).localStorage
        if (storage.getItem(key) === null) storage.setItem(key, value)
      },
      [TEAMS_KEY, line] as const,
    )
    tab.on('pageerror', (error) => {
      log(`the client's tab: pageerror ${error.message}`)
    })
    // A missing sprite or sound answers 404 by design (no sprites in the client's source); any
    // other error the client logs goes to the run's log.
    tab.on('console', (message) => {
      const text = message.text()
      if (message.type() === 'error' && !text.startsWith('Failed to load resource'))
        log(`the client's tab: console error ${text}`)
    })
  })
}

/** "Choose name" with PLAYER_NAME: the same button, field and top bar in both clients. */
async function takeName(s: Page): Promise<void> {
  const choose = s.locator('button[name="login"], a.button[href="login"]')
  await choose.filter({ hasText: 'Choose name' }).first().click({ timeout: STEP_MS })
  await s.locator('input[name="username"]').fill(PLAYER_NAME, { timeout: STEP_MS })
  await s.locator('button[type="submit"]').filter({ hasText: 'Choose name' }).click()
  await s.locator('.usernametext').filter({ hasText: PLAYER_NAME }).waitFor({ timeout: STEP_MS })
}

/** The tab's frames of one run, numbered in their order, into the folder `into` names. */
function numberedFrames() {
  let folder = ''
  let shots = 0
  return {
    into: (next: string) => {
      folder = next
    },
    frame: async (s: Page, name: string) => {
      shots += 1
      if (folder !== '') await tabShot(s, folder, `${String(shots).padStart(2, '0')}-${name}`)
    },
  }
}

/** The tab at Team Preview, before the player's lead. */
export interface BattlePreview {
  readonly s: Page
  readonly room: string
  /** Picks the lead; resolves once the tab is asked for its first turn. */
  readonly pickLead: () => Promise<void>
}

/** From the open client to its battle's Team Preview; gives the battle's room. */
async function atPreview(
  s: Page,
  {
    flow,
    buttons,
    team,
    frame,
  }: { flow: ClientFlow; buttons: readonly string[]; team: PackedTeam; frame: Frame },
): Promise<string> {
  await takeName(s)
  await frame('client-named')
  await flow.challenge(s, frame, team)
  await s.waitForURL(battleRoom(team.format), { timeout: BATTLE_MS })
  // A format without Team Preview asks for no lead: the battle's controls come next.
  const [lead] = buttons
  if (lead === undefined) return new URL(s.url()).pathname.slice(1)
  await s.locator(lead).first().waitFor({ timeout: BATTLE_MS })
  await frame('client-lead')
  return new URL(s.url()).pathname.slice(1)
}

/** The driver of the client `kind` at `origin`, with `team` in its storage; at Team Preview it
 * picks the members at `places` of the team, the leads first, and none where no place is given. */
export function clientTab(
  kind: RealClient,
  origin: string,
  team: PackedTeam,
  places: number | readonly number[] = 0,
): ShowdownTab & { preview(tabs: Tabs, folder: string): Promise<BattlePreview> } {
  const flow = FLOWS[kind]
  const buttons = [places].flat().map((place) => flow.lead(place))
  const line = teamLine(team)
  const { into, frame } = numberedFrames()
  const inBattle = async (s: Page, name: string) => {
    await s.locator(flow.controls).first().waitFor({ timeout: BATTLE_MS })
    await frame(s, name)
  }
  /** Opens the tab and brings it to Team Preview, with a frame and the refused requests at a fault. */
  const preview = async (tabs: Tabs, folder: string): Promise<BattlePreview> => {
    into(folder)
    await tabs.context.addCookies(flow.cookies.map((cookie) => ({ ...cookie, url: origin })))
    const s = await openTab(tabs, `${origin}/`, line)
    try {
      const room = await atPreview(s, { flow, buttons, team, frame: (name) => frame(s, name) })
      const pickLead = async () => {
        for (const button of buttons) await s.locator(button).first().click()
        await inBattle(s, 'client-joined')
      }
      return { s, room, pickLead }
    } catch (error) {
      await frame(s, 'client-fault').catch(() => undefined)
      log(`the client's tab at the fault: ${s.url()}; aborted ${JSON.stringify(tabs.aborted)}`)
      throw error
    }
  }
  return {
    kind,
    preview,
    findBattle: async (tabs, folder) => {
      const { s, room, pickLead } = await preview(tabs, folder)
      try {
        await pickLead()
      } catch (error) {
        await frame(s, 'client-fault').catch(() => undefined)
        throw error
      }
      return { s, room }
    },
    reload: async (tabs, s) => {
      await tabs.reload(s)
      await inBattle(s, 'client-reloaded')
    },
    close: closeTab,
    crash: crashTab,
    reopen: async (tabs, room) => {
      const s = await openTab(tabs, `${origin}/${room}`, line)
      await inBattle(s, 'client-reopened')
      return s
    },
    ownChoice: (s, room, choice) => flow.send(s, `/choose ${choice}`, room),
    name: flow.name,
    frame: (s, folder, name) => tabShot(s, folder, name),
  }
}
