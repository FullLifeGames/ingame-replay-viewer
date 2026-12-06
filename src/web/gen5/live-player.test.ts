import { describe, expect, it } from 'vitest'

import { gen5Move } from '../../gen5/backend/names'
import { REPLAY_NUMBERS } from '../../gen5/backend/replay.fixtures'
import type { Bw2Numbers } from '../../gen5/bw2-numbers'
import { ENTRY } from '../../gen5/direct-entry.fixtures'
import type { RunPlan } from '../../gen5/hook'
import { MENU_NUMBERS } from '../../gen5/menu.fixtures'
import { pkmFormat } from '../../gen5/pkm-members'
import { livePage } from './live-testing'
import { LATE_LINE, LIVE_ENDED, LIVE_PLAYING } from './live-words'

// Invented numbers: sAdapters and the adapter's address in it, the client's actions, and the
// fixtures' layouts with room for six Pokémon. None comes from the game.
const ADAPTERS = 0x0213a5c0
const ADAPTER = 0x02180000
const ACTIONS = 0x02190000
const OTHER = 0x021a0000
const FORMAT = pkmFormat(REPLAY_NUMBERS)
const LAYOUTS = { ...ENTRY.layouts, ...FORMAT.pkm.layouts }
const PARTY = LAYOUTS.PokeParty
const ROOM = 6 * (LAYOUTS.PartyPkm?.size ?? 0)
const NUMBERS = {
  ...REPLAY_NUMBERS,
  ...MENU_NUMBERS,
  battle: { ...REPLAY_NUMBERS.battle, ...MENU_NUMBERS.battle },
  serverCommands: { ...REPLAY_NUMBERS.serverCommands, ...MENU_NUMBERS.serverCommands },
  commandFormats: { ...REPLAY_NUMBERS.commandFormats, ...MENU_NUMBERS.commandFormats },
  entry: {
    ...ENTRY,
    layouts: {
      ...LAYOUTS,
      PokeParty: PARTY && {
        ...PARTY,
        fields: { ...PARTY.fields, pkms: { offset: 0x10, size: ROOM } },
      },
    },
  },
  symbols: {
    sAdapters: { name: 'sAdapters', kind: 'bss', address: ADAPTERS, module: 'ov1' },
    sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
  },
} as unknown as Bw2Numbers
const ROOM_ID = 'battle-gen5customgame-1'
/** The fixtures' action kinds: a move's 11, an item's 9; the kind sits ten bits up. */
const FIGHT = 11 * 2 ** 10
const ITEM = 9 * 2 ** 10

/** A page with a fake hook and main RAM, and a battle of @pkmn/sim that feeds it p1's messages. */
const setup = () =>
  livePage(NUMBERS, ROOM_ID, { adapters: ADAPTERS, adapter: ADAPTER, actions: ACTIONS })

const names = (plan: RunPlan | undefined) =>
  plan?.steps.flatMap((step) => ('name' in step ? [`${step.kind} ${step.name}`] : [])) ?? []

/** The page during the entry: the dump picked and the battle ready. */
async function inEntry() {
  const page = setup()
  expect(await page.live.load()).toBe(true)
  page.feed()
  page.preview()
  let started = 0
  page.live.picked(() => {
    started += 1
  })
  return { ...page, started: () => started }
}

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

describe('livePlayer during the entry', () => {
  // Scene: the Showdown tab answers turn 1 while Black 2 boots; the game's first menu is turn 1's,
  // and a pick there must not go out as the answer to turn 2.
  it('closes the first menu when the Showdown tab answers turn 1 during the entry', async () => {
    const { live, plans, end, atPick, turn, game, pick } = await inEntry()
    turn('move 2')
    end()
    const held = names(plans.at(-1)).filter((name) => /^(write|until)/.test(name))
    expect(held).toEqual(['write hold', 'until closed'])
    end()
    expect(names(plans.at(-1))).toContain('write menu-turn')
    atPick()
    const rqid = game.live.p1.request?.rqid
    expect(live.progress()).toMatchObject({ phase: 'menu', rqid })
    pick(FIGHT + gen5Move('Hydro Pump'))
    expect(live.choices()).toEqual([{ press: 1, choice: `move 1|${String(rqid)}` }])
  })

  // Scene: the foe forfeits while Black 2 boots; the game plays the end and the page says it.
  it('plays the end when the battle ends during the entry', async () => {
    const { live, plans, end, game, feed, said } = await inEntry()
    game.battle.lose('p2')
    game.battle.sendUpdates()
    feed()
    end()
    expect(names(plans.at(-1))).toContain('until closed')
    end()
    end()
    expect(live.progress().phase).toBe('ended')
    expect(said.at(-1)).toBe(LIVE_ENDED)
    expect(live.choices()).toEqual([])
  })
})

describe('livePlayer at a menu', () => {
  // Scene: the entry stands at the battle's first menu, which belongs to the game.
  it('holds the server at once once the entry ends', async () => {
    const { plans, started, live } = await atFirstMenu()
    expect(started()).toBe(1)
    expect(names(plans[1]).slice(0, 2)).toEqual(['write hold', 'until pick'])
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

  // Scene: the Showdown tab chose turn 1 while the game's first menu stood open (D6).
  it('closes the menu by keys and hands out nothing when the other tab chose first', async () => {
    const { live, plans, turn } = await atFirstMenu()
    turn('move 2')
    expect(names(plans.at(-1))).toContain('until closed')
    expect(names(plans.at(-1))).not.toContain('write close')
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
    expect(stopped).toMatch(/block b\d+ \(lines/)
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
