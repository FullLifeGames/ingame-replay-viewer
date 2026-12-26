import { describe, expect, it } from 'vitest'

import { gen5Move } from '../../gen5/backend/names'
import type { Bw2Numbers } from '../../gen5/bw2-numbers'
import { STAGE } from '../../gen5/disc.fixtures'
import { MENU_NUMBERS } from '../../gen5/menu.fixtures'
import { enteringPage, liveNumbers, livePage, planNames } from './live-testing'
import { LATE_LINE, LIVE_PLAYING, UNREAD_LINE } from './live-words'

// Invented numbers: sAdapters and the adapter's address in it, and the client's actions. None
// comes from the game.
const ADAPTERS = 0x0213a5c0
const ADAPTER = 0x02180000
const ACTIONS = 0x02190000
const OTHER = 0x021a0000
const NUMBERS = liveNumbers({
  sAdapters: { name: 'sAdapters', kind: 'bss', address: ADAPTERS, module: 'ov1' },
  sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
})
const ROOM_ID = 'battle-gen5customgame-1'
/** The fixtures' action kinds: a move's 11, an item's 9; the kind sits ten bits up. */
const FIGHT = 11 * 2 ** 10
const ITEM = 9 * 2 ** 10

const ADDRESSES = { adapters: ADAPTERS, adapter: ADAPTER, actions: ACTIONS }

/** A page with a fake hook and main RAM, and a battle of @pkmn/sim that feeds it p1's messages. */
const setup = () => livePage(NUMBERS, ROOM_ID, ADDRESSES)
const names = planNames

/** The page during the entry: the dump picked and the battle ready. */
const inEntry = () => enteringPage(NUMBERS, ROOM_ID, ADDRESSES)

/** The page at the battle's first menu: the entry ended. */
async function atFirstMenu() {
  const page = await inEntry()
  page.end()
  page.atPick()
  return page
}

describe('livePlayer before the battle', () => {
  // Scene: the add-on passes the battle's first messages before the player picked the dump.
  it('starts nothing before the dump is picked', async () => {
    const { live, plans, feed, preview } = setup()
    await live.load()
    feed()
    preview()
    expect(plans).toEqual([])
    expect(live.progress().phase).toBe('waiting')
  })

  // Scene: the dump is picked first, and the battle reaches turn 1 later.
  it('queues the entry and starts the emulator once the battle is ready', async () => {
    const { live, plans, feed, preview } = setup()
    await live.load()
    let started = 0
    live.picked(() => {
      started += 1
    })
    feed()
    expect(started).toBe(0)
    preview()
    expect(started).toBe(1)
    expect(plans).toHaveLength(1)
    expect(names(plans[0])).toContain('mark battle')
    expect(live.progress().phase).toBe('entry')
  })
})

// Scene: the visitor ticked "Hide the pale disc"; the battle's room lands on a film set, which a
// Custom Game can give (#182, #222).
it('asks the entry for the disc as the option stands at the start', async () => {
  const numbers: Bw2Numbers = { ...NUMBERS, stage: STAGE }
  const film = 'battle-gen5customgame-2'
  const entryOf = async (disc: 'hidden' | 'shown') =>
    names((await enteringPage(numbers, film, ADDRESSES, { disc: () => disc })).plans[0])
  expect(await entryOf('hidden')).toContain('until stage')
  expect(await entryOf('shown')).not.toContain('until stage')
})

describe('livePlayer at a menu', () => {
  // Scene: the entry stands at the battle's first menu, which belongs to the game.
  it('holds the server at once once the entry ends', async () => {
    const { plans, started, live, said } = await atFirstMenu()
    expect(started()).toBe(1)
    expect(names(plans[1]).slice(0, 2)).toEqual(['write hold', 'until pick'])
    // The line of the start does not stay over the first menu (#185).
    expect(said.at(-1)).toBe(LIVE_PLAYING)
    expect(live.progress()).toMatchObject({ phase: 'menu', menu: 'turn' })
  })

  // Scene: the player picks Starmie's Hydro Pump in the game's menu.
  it('hands out the move the player picked, with the request ID', async () => {
    const { live, game, pick } = await atFirstMenu()
    pick(FIGHT + gen5Move('Hydro Pump'))
    const rqid = game.live.p1.request?.rqid
    expect(live.choices()).toEqual([{ press: 1, choice: `move 1|${String(rqid)}` }])
    expect(live.progress().phase).toBe('playing')
  })

  // Scene: the player opens the bag, which a Showdown battle has no answer for.
  it('prints why a pick has no answer and opens the same menu again', async () => {
    const { live, plans, pick } = await atFirstMenu()
    pick(ITEM)
    expect(live.choices()).toEqual([])
    const again = names(plans.at(-1))
    expect(again[0]).toBe('until refused1-box')
    expect(again).toContain('write menu-turn')
  })

  // Scene: both screens; the Showdown tab chose turn 1 while the game's first menu stood open.
  it('closes the first menu by time and hands out nothing when the other tab chose first', async () => {
    const { live, plans, turn } = await atFirstMenu()
    turn('move 2')
    const close = plans.at(-1)
    expect(names(close)).toContain('write close')
    expect(close?.steps.some(({ kind }) => kind === 'press')).toBe(false)
    expect(live.progress().pressing).toBeUndefined()
    expect(live.choices()).toEqual([])
  })

  // Scene: a later menu stands open, an earlier answer showed the client's actions, and the
  // Showdown tab chose.
  it('closes a later menu through cmdLimitTime', async () => {
    const { live, plans, end, atPick, turn, pick } = await atFirstMenu()
    pick(FIGHT + gen5Move('Hydro Pump'))
    turn('move 1')
    end()
    expect(names(plans.at(-1))).toContain('write menu-turn')
    atPick()
    turn('move 2')
    expect(names(plans.at(-1)).slice(0, 2)).toEqual(['write close', 'until closed'])
    expect(live.choices()).toHaveLength(1)
  })

  // Scene: the add-on says the Showdown tab chose first; the game shows it before the next turn.
  it('prints the late line before the next blocks', async () => {
    const { live, plans, turn, pick } = await atFirstMenu()
    pick(FIGHT + gen5Move('Hydro Pump'))
    live.answered(1, 'late')
    turn('move 2')
    const next = plans.at(-1)
    expect(names(next)[1]).toBe('write refused1')
    const page = next?.steps.find((step) => step.kind === 'write' && step.name === 'refused1-text')
    expect(page).toBeDefined()
    expect(LATE_LINE).toBe('Your Showdown tab chose first.')
  })

  // Scene: the add-on says the Showdown tab chose first; the page's status line says it too (D7).
  it('says the late line in the status line until the next round', async () => {
    const { live, end, turn, said, pick } = await atFirstMenu()
    pick(FIGHT + gen5Move('Hydro Pump'))
    live.answered(1, 'late')
    expect(said.at(-1)).toBe(LATE_LINE)
    turn('move 2')
    expect(said.at(-1)).toBe(LATE_LINE)
    end()
    expect(said.at(-1)).toBe(LIVE_PLAYING)
  })

  // Scene: the Showdown tab lost its connection and sent nothing; the same turn's menu opens again.
  it('opens the menu again for a pick the offline Showdown tab refused', async () => {
    const { live, plans, pick } = await atFirstMenu()
    pick(FIGHT + gen5Move('Hydro Pump'))
    const queued = plans.length
    live.answered(1, 'offline')
    expect(plans).toHaveLength(queued + 1)
    expect(names(plans.at(-1))).toContain('write menu-turn')
    pick(FIGHT + gen5Move('Hydro Pump'))
    expect(live.choices()).toHaveLength(2)
  })

  // Scene: Showdown refuses the same switch twice, a trap the try reveals; each refusal prints.
  it("prints Showdown's refusal each time it comes, the same text too", async () => {
    const { live, plans, game, pick } = await atFirstMenu()
    const error = "|error|[Unavailable choice] Can't switch: The active Pokémon is trapped"
    for (const press of [1, 2]) {
      pick(FIGHT + gen5Move('Hydro Pump'))
      expect(live.choices()).toHaveLength(press)
      const queued = plans.length
      live.receive(ROOM_ID, error)
      expect(plans, `refusal ${String(press)}`).toHaveLength(queued + 1)
      const print = plans.at(-1)?.steps.find((s) => s.kind === 'write' && s.name === 'refused1')
      expect(print, `refusal ${String(press)}`).toBeDefined()
      expect(names(plans.at(-1))).toContain('write menu-turn')
    }
    expect(game.live.p1.error).toBeUndefined()
  })

  // Scene: Showdown's refusal comes with a new request for the same decision; the menu that
  // opens again answers the new request, and a chat line then closes nothing.
  it("answers Showdown's new request after its refusal", async () => {
    const { live, plans, atPick, game, pick } = await atFirstMenu()
    pick(FIGHT + gen5Move('Hydro Pump'))
    const old = game.live.p1.request?.rqid ?? 0
    const json = game.messages.p1.findLast((text) => text.startsWith('|request|')) ?? ''
    live.receive(ROOM_ID, "|error|[Unavailable choice] Can't switch: The active Pokémon is trapped")
    live.receive(ROOM_ID, json.replace(`"rqid":${String(old)}`, `"rqid":${String(old + 50)}`))
    atPick()
    live.receive(ROOM_ID, '|c|☆p2|hi')
    expect(names(plans.at(-1))).not.toContain('until closed')
    expect(live.progress()).toMatchObject({ phase: 'menu', rqid: old + 50 })
    pick(FIGHT + gen5Move('Rapid Spin'))
    expect(live.choices().at(-1)?.choice).toBe(`move 2|${String(old + 50)}`)
  })

  // Scene: a chat line or a timer line reaches the page while the menu stands open.
  it('builds nothing for a message that leaves the log as it was', async () => {
    const { live, plans } = await atFirstMenu()
    const builds = live.progress().builds
    live.receive(ROOM_ID, '|c|☆p2|hi')
    live.receive(ROOM_ID, '|inactive|p2 has 120 seconds left.')
    expect(live.progress().builds).toBe(builds)
    expect(plans).toHaveLength(2)
  })
})

describe('livePlayer between two menus', () => {
  // Scene: a round that printed a line of ours ended on the game's answer to a block, which points
  // elsewhere; a later menu closes at the client's actions all the same.
  it("keeps the client's actions from the answers to its menus alone", async () => {
    const { live, plans, end, atPick, turn, ram, pick } = await atFirstMenu()
    pick(FIGHT + gen5Move('Hydro Pump'))
    live.answered(1, 'late')
    ram.set(ADAPTER + 0x10, OTHER)
    end()
    turn('move 2')
    end()
    atPick()
    turn('move 1')
    const close = plans.at(-1)?.steps.find((s) => s.kind === 'write' && s.name === 'close')
    const write = close?.kind === 'write' ? close.writes[0] : undefined
    const written = write?.kind === 'bytes' ? write.address : undefined
    expect(written).toBe(ACTIONS - MENU_NUMBERS.action.cmdLimitTime.before)
  })
})

describe('livePlayer when the log breaks', () => {
  // Scene: a reload sends the battle again, and a line the game played already reads otherwise.
  it('says the stop sentence and queues nothing more', async () => {
    const { live, plans, end, turn, game, said, pick } = await atFirstMenu()
    pick(FIGHT + gen5Move('Hydro Pump'))
    turn('move 1')
    end()
    const queued = plans.length
    const log = game.live.p1.log.replace(
      '|move|p1a: Star|Hydro Pump|',
      '|move|p1a: Star|Rapid Spin|',
    )
    expect(log).not.toBe(game.live.p1.log)
    live.receive(ROOM_ID, `|init|battle\n${log}`)
    const { phase, stopped } = live.progress()
    expect(phase).toBe('stopped')
    expect(stopped).toMatch(/Showdown tab/)
    expect(said.at(-1)).toBe(stopped)
    turn('move 1')
    expect(plans).toHaveLength(queued)
  })
})

describe('livePlayer through a reloaded Showdown tab', () => {
  // Scene: the Showdown tab reloads while the game's menu stands open, and the battle holds nothing
  // new.
  it('keeps the open menu through a rejoin that adds nothing', async () => {
    const { live, plans, game } = await atFirstMenu()
    live.rejoin(ROOM_ID, game.live.p1)
    expect(plans).toHaveLength(2)
    expect(live.progress()).toMatchObject({ phase: 'menu', menu: 'turn' })
  })

  // Scene: the reloaded tab's log reads a line the game played otherwise.
  it('stops by name when a rejoin changes a played block', async () => {
    const { live, end, turn, game, pick } = await atFirstMenu()
    pick(FIGHT + gen5Move('Hydro Pump'))
    turn('move 1')
    end()
    const log = game.live.p1.log.replace('|Hydro Pump|', '|Rapid Spin|')
    live.rejoin(ROOM_ID, { ...game.live.p1, log })
    const { phase, stopped } = live.progress()
    expect(phase).toBe('stopped')
    expect(stopped).toMatch(/block b\d+ \(log lines? \d/)
  })

  // Scene: the game's pick went into the store while the Showdown tab was closed; the tab comes
  // back with the same request and no choice of the server's (D4).
  it('opens the menu again for a lost pick', async () => {
    const { live, plans, game, pick } = await atFirstMenu()
    pick(FIGHT + gen5Move('Hydro Pump'))
    live.rejoin(ROOM_ID, game.live.p1)
    const queued = plans.length
    live.answered(1, 'lost')
    expect(plans).toHaveLength(queued + 1)
    expect(names(plans.at(-1))).toContain('write menu-turn')
    expect(names(plans.at(-1))).not.toContain('write refused1')
  })

  // Scene: the player picks in the game; the add-on gets the choice at once.
  it('hands each choice to chose as it is made', async () => {
    const { live, end, answer, chosen } = await atFirstMenu()
    answer(FIGHT + gen5Move('Hydro Pump'))
    expect(chosen).toEqual([])
    end()
    expect(chosen).toEqual(live.choices())
    expect(chosen).toHaveLength(1)
  })
})

// Scene: Showdown sends something that the page cannot read (#262).
describe('a message of Showdown’s that the page cannot read', () => {
  it('stops the play with its sentence, once, and sends no pick afterwards', async () => {
    const { live, said, halts, plans, pick, line } = await atFirstMenu()
    const queued = plans.length
    live.unread()
    live.unread()
    expect(said.filter((each) => each === UNREAD_LINE)).toHaveLength(1)
    expect(line()).toBe(UNREAD_LINE)
    expect(halts()).toBe(1)
    pick(FIGHT + gen5Move('Hydro Pump'))
    expect(live.choices()).toEqual([])
    expect(plans).toHaveLength(queued)
    expect(live.progress()).toMatchObject({ phase: 'stopped', stopped: UNREAD_LINE })
  })

  it('stops a game that has not started, which then never starts', async () => {
    const { live, plans, feed, preview, halts } = setup()
    await live.load()
    live.unread()
    let started = 0
    live.picked(() => {
      started += 1
    })
    feed()
    preview()
    expect([plans.length, started, halts()]).toEqual([0, 0, 1])
    expect(live.progress()).toMatchObject({ phase: 'stopped', stopped: UNREAD_LINE })
  })
})
