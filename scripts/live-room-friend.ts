// The other player of the run in Showdown's battle room (#247): Blue in a window of Showdown without
// the add-on. Every pick is a click on Showdown's own button: a move when the run says so, and a
// Pokémon to send in as soon as Showdown asks for one. In a double (#251) Blue's picks are
// Showdown's own `default` for both Pokémon. Blue's window also gives the battle's log, since it
// knows nothing of our page.
import type { Page } from '@playwright/test'

import { SHOWDOWN_BUTTONS } from '../e2e/live-room-windows.ts'
import { clientFlow } from './gen5-live-practice-client.ts'
import type { RealClient } from './gen5-live-practice-driver.ts'
import { log } from './gen5-page.ts'

interface OpenRequest {
  readonly rqid?: number
  readonly forceSwitch?: readonly boolean[]
}
interface ClientRooms {
  rooms: Record<string, { request?: OpenRequest | null } | undefined>
}

/** Runs in Showdown's page: the client's open request in the room. The new client sets it to null
 * once the battle is over. */
export function requestIn(room: string): OpenRequest | undefined {
  const { app, PS } = globalThis as unknown as { app?: ClientRooms; PS?: ClientRooms }
  const request = (app ?? PS)?.rooms[room]?.request
  if (!request) return undefined
  const { rqid, forceSwitch } = request
  return { ...(rqid === undefined ? {} : { rqid }), ...(forceSwitch ? { forceSwitch } : {}) }
}

/** The client plays the last turn first, then shows its buttons. */
const BUTTONS_MS = 90_000
const CLICK_MS = 5_000

export interface Friend {
  /** Clicks a move; gives the button's words. */
  move(): Promise<string>
  /** Sends a Pokémon in when Showdown asks Blue for one; else does nothing. */
  sendIn(): Promise<void>
  /** The battle's log as Blue's client holds it. */
  log(): Promise<string[]>
  forfeit(): Promise<void>
}

export function friendIn(
  client: RealClient,
  blue: Page,
  room: string,
  prng: { random(below: number): number; readonly double?: boolean },
): Friend {
  const { moves, switches } = SHOWDOWN_BUTTONS[client]
  const flow = clientFlow(client)
  let answered: number | undefined
  const byDefault = () => flow.send(blue, '/choose default', room)
  return {
    move: async () => {
      if (prng.double === true) {
        await byDefault()
        log('Blue picks by default')
        return 'default'
      }
      const buttons = blue.locator(moves)
      await buttons.first().waitFor({ timeout: BUTTONS_MS })
      const button = buttons.nth(prng.random(await buttons.count()))
      const words = (await button.innerText()).split('\n')[0]?.trim() ?? ''
      await button.click({ timeout: BUTTONS_MS })
      log(`Blue clicks ${words}`)
      return words
    },
    sendIn: async () => {
      const request = await blue.evaluate(requestIn, room)
      if (request?.forceSwitch === undefined || request.rqid === answered) return
      if (prng.double === true) {
        await byDefault()
        answered = request.rqid
        log('Blue sends in by default')
        return
      }
      const button = blue.locator(switches).first()
      if (!(await button.isVisible())) return
      // The client may redraw its buttons under the click; the next look tries again.
      const clicked = await button.click({ timeout: CLICK_MS }).then(
        () => true,
        () => false,
      )
      if (!clicked) return
      answered = request.rqid
      log('Blue sends a Pokémon in')
    },
    log: () => flow.log(blue, room),
    forfeit: () => flow.send(blue, '/forfeit', room),
  }
}
