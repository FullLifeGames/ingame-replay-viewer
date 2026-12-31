// The line directly above the game in live play, and the pause of a game that the page stopped
// following (#185).
import { describe, expect, it, vi } from 'vitest'

import { gen5Move } from '../../gen5/backend/names'
import { roundRun } from '../../gen5/live-plan'
import { enteringPage, liveNumbers, livePage } from './live-testing'
import { roomWords } from '../live/room-words'
import { LATE_LINE, LIVE_ENDED, OWN_LINE, SENT_LINE, UNDONE_LINE } from './live-words'
import { HELD_LINE, HELD_WAITS, OWN_WAITS } from '../practice/live-said'

vi.mock('../../gen5/live-plan', async (original) => {
  const plan = await original<{ roundRun: typeof roundRun }>()
  return { ...plan, roundRun: vi.fn(plan.roundRun) }
})

// Invented numbers: sAdapters and the adapter's address in it, and the client's actions. None
// comes from the game.
const ADAPTERS = 0x0213a5c0
const ADDRESSES = { adapters: ADAPTERS, adapter: 0x02180000, actions: 0x02190000 }
const NUMBERS = liveNumbers({
  sAdapters: { name: 'sAdapters', kind: 'bss', address: ADAPTERS, module: 'ov1' },
  sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
})
const ROOM_ID = 'battle-gen5customgame-1'
/** The fixtures' move action: its kind 11 sits ten bits up. */
const FIGHT = 11 * 2 ** 10

/** The page at the battle's first menu: the entry ended. */
async function atFirstMenu() {
  const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES)
  page.end()
  page.atPick()
  return page
}

/** The page after the player picked Hydro Pump at the first menu. */
async function afterPick() {
  const page = await atFirstMenu()
  page.pick(FIGHT + gen5Move('Hydro Pump'))
  return page
}

describe('livePlayer when it stops following the battle', () => {
  // Scene: the entry does not reach the first menu, and the game would play on by itself.
  it('pauses the game once and says the stop above it and in the status line', async () => {
    const { live, end, said, line, halts } = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES)
    end('failed')
    end('failed')
    const { stopped } = live.progress()
    expect(halts()).toBe(1)
    expect(line()).toBe(stopped)
    expect(said.at(-1)).toBe(stopped)
    expect(stopped).toMatch(
      /^Black 2 stopped following this battle\. Your picks here no longer reach Showdown\. /,
    )
  })

  // Scene: the game closed its menu after the tab's answer, and the next round's plan does not build.
  it('stops like any other when a plan does not build after a run ended', async () => {
    const { live, end, turn, said, line, halts } = await atFirstMenu()
    turn('move 2')
    vi.mocked(roundRun).mockImplementationOnce(() => {
      throw new Error('no plan')
    })
    end()
    const { phase, stopped } = live.progress()
    expect(phase).toBe('stopped')
    expect(stopped).toMatch(/Showdown tab\..*no plan/)
    expect(halts()).toBe(1)
    expect(line()).toBe(stopped)
    expect(said.at(-1)).toBe(stopped)
  })

  // Scene: the battle is one Black 2 does not play, and no emulator runs yet.
  it('halts a game that has not started', async () => {
    const page = livePage(NUMBERS, ROOM_ID, ADDRESSES, { format: 'gen4customgame' })
    await page.live.load()
    page.feed()
    page.preview()
    expect(page.live.progress().phase).toBe('stopped')
    expect(page.halts()).toBe(1)
    expect(page.line()).toBe(page.live.progress().stopped)
  })

  // Scene: an answer of the add-on arrives for a battle the page no longer follows.
  it('keeps the stop above the game when an answer arrives after it', async () => {
    const { live, game, line, turn, end } = await afterPick()
    turn('move 1')
    end()
    const log = game.live.p1.log.replace('|Hydro Pump|', '|Rapid Spin|')
    live.receive(ROOM_ID, `|init|battle\n${log}`)
    const { stopped } = live.progress()
    live.answered(1)
    live.answered(1, 'late')
    expect(stopped).toBeDefined()
    expect(line()).toBe(stopped)
  })

  // Scene: the player wins or forfeits; nothing is wrong with the game.
  it('pauses nothing when the battle ends', async () => {
    const { live, end, said, line, halts, game, feed } = await afterPick()
    game.battle.lose('p2')
    game.battle.sendUpdates()
    feed()
    end()
    end()
    expect(live.progress().phase).toBe('ended')
    expect(said.at(-1)).toBe(LIVE_ENDED)
    expect(halts()).toBe(0)
    expect(line()).toBe('')
  })
})

describe('livePlayer after a pick', () => {
  // Scene: the Showdown tab keeps its move buttons until the other player chose.
  it('says it sent the pick once the add-on answers, and not before', async () => {
    const { live, line } = await afterPick()
    expect(line()).toBe('')
    live.answered(1)
    expect(line()).toBe(SENT_LINE)
    expect(SENT_LINE).toBe('Sent to Showdown. Waiting for the other player.')
  })

  // Scene: the other player chose, and the turn's blocks reach the game.
  it('takes the line off when the next blocks go to the game', async () => {
    const { live, line, turn, plans } = await afterPick()
    live.answered(1)
    const queued = plans.length
    turn('move 1')
    expect(plans.length).toBeGreaterThan(queued)
    expect(line()).toBe('')
  })

  // Scene: the add-on's answer comes after the turn's messages.
  it('says nothing for a pick whose turn already plays', async () => {
    const { live, line, turn } = await afterPick()
    turn('move 1')
    live.answered(1)
    expect(line()).toBe('')
  })

  // Scene: the Showdown tab chose first, or the tab did not send the pick.
  it('says nothing for a refused pick', async () => {
    const { live, line } = await afterPick()
    live.answered(1, 'late')
    expect(line()).toBe('')
  })
})

// Scene: the player in Showdown's battle room picks on Showdown first (#247). The game's text box
// says it too, and the page's own way of writing its lines puts the room's words on the rest.
describe('the late line in the battle room', () => {
  it('stands in the game’s text box in the room’s words', async () => {
    const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES, { words: roomWords })
    page.end()
    page.atPick()
    page.pick(FIGHT + gen5Move('Hydro Pump'))
    page.live.answered(1, 'late')
    page.turn('move 2')
    const [, , options] = vi.mocked(roundRun).mock.lastCall ?? []
    expect(options?.print).toBe('You picked on Showdown first.')
    expect(page.said.at(-1)).toBe(LATE_LINE)
  })
})

// Scene: the player clicks a move among Showdown's own buttons while Black 2 asks (#247).
describe('livePlayer after a pick on Showdown', () => {
  const open = (page: Awaited<ReturnType<typeof atFirstMenu>>) => page.game.live.p1.request?.rqid

  it('says so above the game, keeps the menu open, and takes the line off with Cancel', async () => {
    const page = await atFirstMenu()
    const queued = page.plans.length
    page.live.own(open(page))
    expect(page.line()).toBe(OWN_LINE)
    expect(page.plans).toHaveLength(queued)
    expect(page.live.progress().phase).toBe('menu')
    page.live.own(undefined)
    expect(page.line()).toBe('')
  })

  it('sends the game’s own pick all the same, and says that it went', async () => {
    const page = await atFirstMenu()
    page.live.own(open(page))
    page.pick(FIGHT + gen5Move('Hydro Pump'))
    expect(page.chosen).toHaveLength(1)
    page.live.own(undefined)
    page.live.answered(1)
    expect(page.line()).toBe(SENT_LINE)
  })

  // Scene: the game sent its pick, so its menu is gone, and the player clicks on Showdown.
  it('keeps the line of the pick the game sent', async () => {
    const page = await afterPick()
    page.live.answered(1)
    page.live.own(open(page))
    expect(page.line()).toBe(SENT_LINE)
    page.live.own(undefined)
    expect(page.line()).toBe(SENT_LINE)
  })

  it('says nothing for a pick that answers another request', async () => {
    const page = await atFirstMenu()
    page.live.own((open(page) ?? 0) + 1)
    expect(page.line()).toBe('')
  })

  // Scene: the player is faster than the game's entry.
  it('says that Black 2 starts until the first menu, and drops the line with the turn', async () => {
    const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES)
    page.live.own(open(page))
    expect(page.line()).toBe('You picked on Showdown. Black 2 is starting.')
    page.live.own(open(page), 'unknown')
    expect(page.line()).toBe('Your pick stands. Black 2 is starting.')
    page.end()
    expect(page.line()).toBe('Your pick stands. Black 2 is starting.')
    page.atPick()
    expect(page.line()).toBe(HELD_LINE)
    page.live.own(open(page))
    expect(page.line()).toBe(OWN_LINE)
    page.turn('move 2')
    page.end()
    expect(page.line()).toBe('')
  })

  // Scene: the player picks on Showdown, and the top screen shows alone: the page closes the first
  // menu at once, and the game stands in the battle.
  it('ends the start once the first menu closed at once', async () => {
    const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES, { picksElsewhere: () => true })
    page.live.own(open(page), 'unknown')
    page.end()
    expect(page.line()).toBe('Your pick stands. Black 2 is starting.')
    page.end()
    expect(page.line()).toBe(HELD_LINE)
  })

  // Scene: turn 1 is played on Showdown while Black 2 starts, and the player picks turn 2 there.
  it('says no longer that Black 2 starts once it closed the first menu for a later turn', async () => {
    const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES)
    page.live.own(open(page))
    page.turn('move 2')
    page.live.own(open(page))
    expect(page.line()).toBe('You picked on Showdown. Black 2 is starting.')
    page.end()
    page.end()
    expect(page.line()).toBe(OWN_LINE)
  })

  it('leaves a stop’s sentence above the game', async () => {
    const page = await atFirstMenu()
    const request = open(page)
    vi.mocked(roundRun).mockImplementationOnce(() => {
      throw new Error('no plan')
    })
    page.turn('move 2')
    page.end()
    const { stopped } = page.live.progress()
    page.live.own(request)
    page.live.own(undefined)
    expect(stopped).toBeDefined()
    expect(page.line()).toBe(stopped)
  })
})

// Scene: Black 2 sent the pick, and the player presses Cancel on Showdown (#260).
describe('livePlayer after a Cancel on Showdown', () => {
  const open = (page: Awaited<ReturnType<typeof atFirstMenu>>) => page.game.live.p1.request?.rqid
  async function cancelled() {
    const page = await afterPick()
    page.live.answered(1)
    page.live.undone(open(page))
    return page
  }

  it('says where to pick again, and leaves the menu closed', async () => {
    const page = await afterPick()
    page.live.answered(1)
    const queued = page.plans.length
    page.live.undone(open(page))
    expect(page.line()).toBe(UNDONE_LINE)
    expect(UNDONE_LINE).toBe('You took your pick back. Pick again in your Showdown tab.')
    expect(page.plans).toHaveLength(queued)
  })

  it('says that the pick is sent again once Showdown refused the Cancel or got a new pick', async () => {
    const page = await cancelled()
    page.live.undone(undefined)
    expect(page.line()).toBe(SENT_LINE)
  })

  it('goes with the turn', async () => {
    const page = await cancelled()
    page.turn('move 2')
    expect(page.line()).toBe('')
  })

  it('says nothing where the game handed out no pick: its menu is still open', async () => {
    const page = await atFirstMenu()
    page.live.own(open(page))
    page.live.own(undefined)
    page.live.undone(open(page))
    expect(page.line()).toBe('')
    expect(page.live.progress().phase).toBe('menu')
  })

  it('opens the menu when Showdown asks anew for the same turn', async () => {
    const page = await cancelled()
    const { request } = page.game.live.p1
    if (request === undefined) throw new Error('no open request')
    const again = { ...request, rqid: request.rqid + 1 }
    page.live.receive(ROOM_ID, `|request|${JSON.stringify(again)}`)
    page.live.undone(undefined)
    page.atPick()
    expect(page.line()).toBe('')
    expect(page.live.progress()).toMatchObject({ phase: 'menu', menu: 'turn' })
  })
})

// Scene: a reload with a pick standing on a browser that keeps no game file: the page asks for it,
// and no game is there to pick in.
describe('livePlayer with a pick standing before it has the game file', () => {
  it('offers no pick in the game, and says that Black 2 starts once it has the file', async () => {
    const page = livePage(NUMBERS, ROOM_ID, ADDRESSES)
    await page.live.load()
    page.feed()
    page.preview()
    const request = () => page.game.live.p1.request?.rqid
    page.live.own(request(), 'unknown')
    expect(page.line()).toBe(HELD_WAITS)
    page.live.own(request())
    expect(page.line()).toBe(OWN_WAITS)
    page.live.picked(() => undefined)
    expect(page.line()).toBe('You picked on Showdown. Black 2 is starting.')
  })
})

// Scene: the lead was picked on Showdown, then the page was reloaded at Team Preview. No lead is
// picked in the game, so the line offers none (#270).
describe('livePlayer after a lead picked on Showdown', () => {
  it('says that the pick stands, and nothing about replacing it', async () => {
    const page = livePage(NUMBERS, ROOM_ID, ADDRESSES)
    await page.live.load()
    page.feed()
    page.live.own(page.game.live.p1.request?.rqid)
    expect(page.game.live.p1.request?.requestType).toBe('team')
    expect(page.line()).toBe(OWN_WAITS)
    page.live.own(page.game.live.p1.request?.rqid, 'unknown')
    expect(page.line()).toBe(HELD_WAITS)
    page.live.own(undefined)
    expect(page.line()).toBe('')
  })
})
