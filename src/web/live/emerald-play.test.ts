import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { SAID } from '../practice/live-said'
import { atFirstMenu, emeraldPage, reopened, ROOM, teams } from './emerald-testing'
import { emeraldRoomWords } from './emerald-room-words'
import { BAG_LINE, EMERALD, RUN_LINE } from './emerald-words'

/** Alice's refused switch out of Shadow Tag: the page with her pick handed out, the battle it holds,
 * and Showdown's two messages, the error and the request that says she is trapped. */
function trappedSwitch() {
  const tag = { ...setOf('Gothitelle', ['Splash']), ability: 'Shadow Tag' }
  const page = atFirstMenu(new Gen9Game({ ...teams(), p2: [tag] }))
  page.picks('switch', 1)
  const held = page.battle.live.p1
  const before = page.battle.messages.p1.length
  page.battle.offer('p1', 'switch 2')
  const [error, request] = page.battle.messages.p1.slice(before)
  if (error === undefined || request === undefined) throw new Error('no refusal')
  return { page, held, error, request }
}

describe('the Emerald live player before the first menu (#193)', () => {
  // Scene: the add-on passes the battle on while Team Preview is open.
  it('starts nothing before turn 1', () => {
    const { live, game, feed, said: lines } = emeraldPage()
    live.picked(game.channel)
    feed()
    live.tick()
    expect(game.asked).toEqual([])
    expect(live.progress()).toEqual({ phase: 'waiting' })
    expect(lines.at(-1)).toBe(EMERALD.waiting)
  })

  it('starts the game at turn 1 with a part that ends with CHOOSE', () => {
    const { game, live, play, said: lines } = emeraldPage()
    live.picked(game.channel)
    play('team 123', 'team 1')
    expect(game.asked).toEqual(['start'])
    expect(game.lastOps().at(-1)).toBe('choose')
    expect(lines.at(-1)).toBe(EMERALD.starting)
  })

  // The game shows its opening long before the first menu brings the next line.
  it('says that the game plays at its first look after the start', () => {
    const { game, live, play, said: lines } = emeraldPage()
    live.picked(game.channel)
    play('team 123', 'team 1')
    live.tick()
    expect(lines.at(-1)).toBe(EMERALD.playing)
  })

  // Scene: the add-on hands over a whole turn at once, and the game takes no more parts, all before
  // the page looks at the game for the first time.
  it('keeps the sentence of a stop that comes before that look', () => {
    const { game, live, play, said: lines } = emeraldPage()
    game.channel.append = () => {
      throw new Error('The live area is full')
    }
    live.picked(game.channel)
    play('team 123', 'team 1')
    play('move 2', 'move 1')
    const stopped = lines.at(-1)
    expect(live.progress()).toEqual({ phase: 'stopped', stopped })
    live.tick()
    expect(lines.at(-1)).toBe(stopped)
  })

  it('says that the dump is missing once the battle is ready', () => {
    const { live, play, said: lines } = emeraldPage()
    play('team 123', 'team 1')
    expect(lines.at(-1)).toBe(EMERALD.noDump)
    expect(live.progress()).toEqual({ phase: 'waiting' })
  })

  // Scene: a reload with a pick standing on a browser that keeps no game file. The page asks for
  // the file, and no line of the pick offers a game to pick in.
  it('keeps the ask for the dump over a pick that stands', () => {
    const { live, play, rqid, said: lines } = emeraldPage()
    play('team 123', 'team 1')
    live.own(Number(rqid()), 'unknown')
    expect(lines.at(-1)).toBe(EMERALD.noDump)
  })

  // Scene: the dump was picked after the player answered turn 1 in the Showdown tab. The game goes to
  // turn 2 out of sight (#260).
  it('catches up with a battle that moved on before the game was ready', () => {
    const { live, game, play, opens, chosen } = emeraldPage()
    play('team 123', 'team 1')
    play('move 2', 'move 1')
    expect(game.asked).toEqual([])
    live.picked(game.channel)
    expect(game.asked).toEqual(['start'])
    expect(live.progress()).toEqual({ phase: 'playing', going: 2 })
    game.arrives()
    opens(1)
    expect(live.progress()).toMatchObject({ phase: 'menu', menu: 1 })
    expect(chosen).toEqual([])
  })

  it('keeps the running game when a dump is picked again', () => {
    const { live, game } = atFirstMenu()
    live.picked(game.channel)
    expect(game.asked).toEqual(['start'])
  })

  it('refuses a battle by its sentence and starts nothing', () => {
    const page = emeraldPage(new Gen9Game(teams(), 'gen9customgame@@@!Team Preview'))
    page.live.picked(page.game.channel)
    page.feed()
    expect(page.game.asked).toEqual([])
    expect(page.said.at(-1)).toContain('Random Battles and Random Doubles')
    expect(page.live.progress()).toEqual({ phase: 'stopped', stopped: page.said.at(-1) })
  })
})

describe('a pick in Emerald’s menus (#193)', () => {
  it('becomes the answer to the request, once', () => {
    const { live, picks, rqid, chosen, said: lines } = atFirstMenu()
    expect(live.progress()).toEqual({ phase: 'menu', menu: 1, rqid: Number(rqid()) })
    // The frame of a low window covers Showdown's buttons here (test of stage 3).
    expect(lines.at(-1)).toBe('Pick in the game.')
    picks('move', 1)
    expect(lines.at(-1)).toBe(EMERALD.playing)
    live.tick()
    expect(chosen).toEqual([{ press: 1, choice: `move 2|${rqid()}` }])
    expect(live.choices()).toEqual(chosen)
    expect(live.progress()).toEqual({ phase: 'playing' })
  })

  it('carries the Tera the player picked with START', () => {
    const { picks, rqid, chosen } = atFirstMenu()
    picks('move', 1, true)
    expect(chosen).toEqual([{ press: 1, choice: `move 2 terastallize|${rqid()}` }])
  })

  // Scene: Snorlax came in for Mewtwo, then Blissey for Snorlax. The game's party slots stay, and
  // Showdown's request moved its members twice.
  it.each([
    ['Mewtwo', 0],
    ['Snorlax', 1],
  ])('finds %s, party slot %i, at its place in the request', (name, slot) => {
    const { battle, play, opens, picks, chosen } = atFirstMenu()
    play('switch 2', 'move 1')
    play('switch 3', 'move 1')
    opens(3)
    picks('switch', slot)
    const place = Number(/^switch (\d)\|/.exec(chosen[0]?.choice ?? '')?.[1])
    const member = battle.live.p1.request?.side?.pokemon[place - 1]
    expect(member?.speciesForme).toBe(name)
  })

  // Scene: Mewtwo fainted, so the request asks for the Pokémon to send in.
  it('answers a request for a switch', () => {
    const { p2 } = teams()
    const mine = [setOf('Mewtwo', ['Splash'], 1), setOf('Snorlax', ['Splash'])]
    const page = atFirstMenu(
      new Gen9Game({ p1: mine, p2: [setOf('Gengar', ['Shadow Ball']), ...p2] }),
    )
    page.play('move 1', 'move 1')
    page.opens(2)
    page.picks('switch', 1)
    expect(page.chosen).toEqual([{ press: 1, choice: `switch 2|${page.rqid()}` }])
  })
})

describe('a pick with no answer (#193)', () => {
  it.each([
    ['bag', BAG_LINE],
    ['run', RUN_LINE],
  ] as const)('prints a line for %s and opens the menu again', (end, line) => {
    const { game, live, opens, picks, rqid, chosen } = atFirstMenu()
    picks(end)
    live.tick()
    expect(game.asked).toEqual(['start', 'append'])
    expect(game.parts.at(-1)).toEqual(reopened(line))
    expect(chosen).toEqual([])
    opens(2)
    picks('move', 0)
    expect(chosen).toEqual([{ press: 1, choice: `move 1|${rqid()}` }])
  })

  // Scene: Gigaton Hammer cannot be used twice in a row.
  it('prints why a disabled move does not go out', () => {
    const { game, play, opens, picks, chosen } = atFirstMenu()
    play('move 3', 'move 1')
    opens(2)
    picks('move', 2)
    expect(game.parts.at(-1)).toEqual(reopened(SAID.reasons.disabled))
    expect(chosen).toEqual([])
  })

  // Scene: Showdown refuses a pick the request allowed.
  it('prints Showdown’s own refusal and opens the menu again', () => {
    const { live, game, opens, picks, rqid, chosen } = atFirstMenu()
    picks('move', 0)
    live.receive(ROOM, "|error|[Invalid choice] Can't move: Mewtwo's Psystrike is disabled")
    live.tick()
    expect(game.parts.at(-1)).toEqual(reopened("Can't move: Mewtwo's Psystrike is disabled"))
    opens(2)
    picks('move', 1)
    expect(chosen.at(-1)).toEqual({ press: 2, choice: `move 2|${rqid()}` })
  })

  // Scene: the foe's Shadow Tag traps Mewtwo, which the request only hints at. Showdown refuses the
  // switch and sends a new request that says so; the menu opens once, for the new request.
  it('opens one menu for the new request after a refused switch', () => {
    const tag = { ...setOf('Gothitelle', ['Splash']), ability: 'Shadow Tag' }
    const page = atFirstMenu(new Gen9Game({ ...teams(), p2: [tag] }))
    page.picks('switch', 1)
    const [first] = page.chosen
    expect(page.battle.offer('p1', first?.choice.split('|')[0] ?? '')).toBe(false)
    page.feed()
    page.live.tick()
    expect(page.game.asked).toEqual(['start', 'append'])
    expect(page.game.parts.at(-1)).toEqual([
      { op: 'print', text: expect.stringContaining('trapped') as string },
      expect.objectContaining({ op: 'choose', trapped: true }),
    ])
    page.opens(2)
    page.picks('move', 1)
    expect(page.chosen[1]?.choice).toBe(`move 2|${page.rqid()}`)
    expect(page.rqid()).not.toBe(first?.choice.split('|')[1])
  })

  // Scenes: the same refusal, its error and its new request told in other ways: with frames drawn
  // between the two, in one text, or with chat and the timer between them.
  it.each<[string, (error: string, request: string) => string[]]>([
    ['between two frames', (error, request) => [error, request]],
    ['in one text', (error, request) => [`${error}\n${request}`]],
    [
      'around chat and the timer',
      (error, request) => [error, '|c|☆Bob|gl', '|inactive|Bob has 60 seconds left.', request],
    ],
  ])('opens one menu with the reason when the new request comes %s', (_, told) => {
    const { page, error, request } = trappedSwitch()
    for (const text of told(error, request)) {
      page.live.receive(ROOM, text)
      page.live.tick()
    }
    expect(page.game.asked).toEqual(['start', 'append'])
    expect(page.game.parts.at(-1)).toEqual([
      { op: 'print', text: expect.stringContaining('trapped') as string },
      expect.objectContaining({ op: 'choose', trapped: true }),
    ])
    page.opens(2)
    page.picks('move', 1)
    expect(page.chosen[1]?.choice).toBe(`move 2|${page.rqid()}`)
  })

  // Scene: the Showdown tab reloads before the new request came, and its battle holds the refused
  // request still. The player gets a menu, and the new request renews it.
  it('opens the menu after a rejoin that brings the refused request again', () => {
    const { page, held, error, request } = trappedSwitch()
    page.live.receive(ROOM, error)
    page.live.tick()
    expect(page.game.asked).toEqual(['start'])
    page.live.rejoin(ROOM, held)
    expect(page.game.asked).toEqual(['start', 'append'])
    expect(page.game.lastOps()).toEqual(['print', 'choose'])
    page.live.receive(ROOM, request)
    expect(page.game.parts.at(-1)).toEqual([
      expect.objectContaining({ op: 'choose', trapped: true }),
    ])
  })

  it('opens the menu after a rejoin that brings the new request', () => {
    const { page, error } = trappedSwitch()
    page.live.receive(ROOM, error)
    page.live.rejoin(ROOM, { ...page.battle.live.p1, error: undefined })
    expect(page.game.asked).toEqual(['start', 'append'])
    expect(page.game.parts.at(-1)?.at(-1)).toMatchObject({ op: 'choose', trapped: true })
  })

  // Scene: the add-on is older than the page and knows no Tera pick.
  it('prints why the add-on refused and opens the menu again, once', () => {
    const { live, game, picks } = atFirstMenu()
    picks('move', 1, true)
    live.answered(1, 'kind')
    live.answered(1, 'kind')
    live.tick()
    live.tick()
    expect(game.asked).toEqual(['start', 'append'])
    expect(game.parts.at(-1)).toEqual(reopened(SAID.refusals.kind))
  })

  it('leaves the game alone when the pick went out or an older press is refused', () => {
    const { live, game, picks } = atFirstMenu()
    picks('move', 1)
    live.answered(1)
    live.answered(0, 'kind')
    live.tick()
    expect(game.asked).toEqual(['start'])
  })
})

// Scene: the page stands in Showdown's battle room, whose player has no other tab (#248).
describe('a line that Emerald prints in the battle room', () => {
  it('says the room’s words, and Showdown’s own as they come', () => {
    const { game, picks, live, opens } = atFirstMenu(undefined, emeraldRoomWords)
    picks('run')
    live.tick()
    expect(game.parts.at(-1)).toEqual(reopened('To give up, forfeit on Showdown.'))
    opens(2)
    picks('bag')
    live.tick()
    expect(game.parts.at(-1)).toEqual(reopened(BAG_LINE))
  })
})
