// Which reason of a refused pick leaves the Showdown tab (#270): it can name the move or the
// Pokémon, which the player never told our page. Invented teams and rooms; the open request has the
// ID 7.
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../gen3/live-sim-testing'
import { relayed } from './follow'
import { gamePicked, ownPicked, ownRequest } from './own-pick'
import { battleValue, type Relay } from './relay'
import { after, inRoom, JOIN, member, requestLine, TURN } from './testing'

const SURF = { move: 'Surf', id: 'surf' }
const SPLASH = { move: 'Splash', id: 'splash' }
/** In Gen 5 the request names Hidden Power with its type and power, and the refusal does not. */
const POWER = { move: 'Hidden Power Ice 70', id: 'hiddenpower' }
const MOVE = requestLine({ active: [{ moves: [SURF, SPLASH, POWER] }] })
const NEXT = MOVE.replace('"rqid":7', '"rqid":9')

const WHY = "|error|[Invalid choice] Can't move: Dragonite's Surf is disabled"
const OTHER_MOVE = "|error|[Invalid choice] Can't move: Dragonite's Splash is disabled"
const TRAPPED = "|error|[Unavailable choice] Can't switch: The active Pokémon is trapped"
const CANT_UNDO =
  "|error|[Invalid choice] Can't undo: A trapping/disabling effect would cause undo to leak information"
const INVALID = '|error|[Invalid choice]'
const UNAVAILABLE = '|error|[Unavailable choice]'

const open = () => after(inRoom(JOIN), inRoom(MOVE))
const then = (relay: Relay, ...texts: string[]) =>
  texts.reduce((now, text) => relayed(now, inRoom(text)), relay)
const last = (relay: Relay, text: string) => then(relay, text).messages.at(-1)
const picked = () => ownPicked(open(), 'picked')
/** A tab that reloaded while the server held a pick. */
const standing = () => after(inRoom(JOIN), inRoom(`${MOVE}\n|sentchoice|move 1`))
/** The add-on sent the game's pick last, Surf unless said. */
const played = (relay = open(), choice = 'move 1') => gamePicked(relay, `/choose ${choice}|7`)

describe('the reason of a refused pick', () => {
  it('reaches the page for the game’s own pick, also after one of the player’s', () => {
    expect(last(played(), WHY)).toBe(WHY)
    expect(last(played(picked()), WHY)).toBe(WHY)
    expect(last(played(standing()), WHY)).toBe(WHY)
    expect(last(played(open(), 'switch 3'), TRAPPED)).toBe(TRAPPED)
    expect(last(played(open(), 'switch 3'), `${TRAPPED}\n${NEXT}`)).toBe(`${TRAPPED}\n${NEXT}`)
  })

  it('stays in the Showdown tab for a pick made there', () => {
    expect(last(picked(), WHY)).toBe(INVALID)
    expect(last(picked(), TRAPPED)).toBe(UNAVAILABLE)
    expect(last(picked(), `${TRAPPED}\n${NEXT}`)).toBe(`${UNAVAILABLE}\n${NEXT}`)
    expect(last(ownPicked(played(), 'picked'), WHY)).toBe(INVALID)
    expect(ownRequest(then(picked(), WHY))).toBeUndefined()
  })

  // Scene: a choice typed as `/move Surf`, one from a second tab, one kept while offline: the
  // add-on notes none of them.
  it('stays in the Showdown tab for a pick that the add-on knows nothing of', () => {
    expect(last(open(), WHY)).toBe(INVALID)
    expect(last(ownPicked(open(), 'picked', true), WHY)).toBe(INVALID)
  })

  // Scenes: the player types `/move Splash`, or picks it on another device, after the game's Surf;
  // or clicks Splash and picks Surf in the game before Showdown answers.
  it('stays in the Showdown tab where it names another move than the game’s', () => {
    expect(last(played(), OTHER_MOVE)).toBe(INVALID)
    expect(last(played(picked()), OTHER_MOVE)).toBe(INVALID)
    expect(last(played(standing()), OTHER_MOVE)).toBe(INVALID)
    expect(last(played(open(), 'switch 3'), WHY)).toBe(INVALID)
    expect(last(played(), TRAPPED)).toBe(UNAVAILABLE)
  })

  it('follows the game’s last command', () => {
    const second = played(played(), 'move 2')
    expect(last(second, OTHER_MOVE)).toBe(OTHER_MOVE)
    expect(last(second, WHY)).toBe(INVALID)
  })

  it('stays in the Showdown tab once the game’s pick is refused, answered or taken back', () => {
    expect(last(then(played(), OTHER_MOVE), WHY)).toBe(INVALID)
    expect(last(then(played(), WHY), WHY)).toBe(INVALID)
    expect(last(then(played(), TURN, NEXT), WHY)).toBe(INVALID)
    expect(last(then(played(), JOIN, MOVE), WHY)).toBe(INVALID)
    expect(last(ownPicked(played(), 'undone'), WHY)).toBe(INVALID)
  })

  // Scene: Showdown refuses the Cancel of the game's pick, then the pick itself.
  it('reaches the page for the game’s pick that a refused Cancel left standing', () => {
    const stands = then(ownPicked(played(), 'undone'), CANT_UNDO)
    expect(last(stands, WHY)).toBe(WHY)
    expect(last(stands, OTHER_MOVE)).toBe(INVALID)
  })

  // Scene: the player cancels before Showdown's refusal of the pick arrives.
  it('stays in the Showdown tab for a pick that the player took back', () => {
    expect(last(ownPicked(picked(), 'undone'), WHY)).toBe(INVALID)
  })

  // The page tells these by their words from a refused pick.
  it.each([
    CANT_UNDO,
    '|error|[Invalid choice] Sorry, too late to cancel; the next turn has already started',
    "|error|[Invalid choice] There's nothing to cancel",
    '|error|[Invalid choice] Sorry, too late to make a different move; the next turn has started',
    '|error|/foo is not a command',
    '|c|☆Bob|[Invalid choice] Surf is disabled |error|[Invalid choice] Surf',
  ])('leaves what refuses no pick as it is: %s', (text) => {
    expect(last(picked(), text)).toBe(text)
    expect(last(open(), text)).toBe(text)
  })

  // Scene: the player picks and reloads at once. The server notes a pick before it judges it, so
  // its refusal can come after the join that brought the pick.
  it('stays in the Showdown tab for a pick that the server held at the join', () => {
    expect(last(standing(), WHY)).toBe(INVALID)
    const whole = after(inRoom(`${JOIN}\n${MOVE}\n|sentchoice|move 1`))
    expect(last(whole, TRAPPED)).toBe(UNAVAILABLE)
    expect(battleValue(standing())).not.toHaveProperty('own')
  })
})

describe('the reasons that fit the game’s command', () => {
  it.each([
    ['move 1 1', "Can't move: Surf needs a target"],
    ['move 1 2', "Can't move: Invalid target for Surf"],
    ['move 1 2', "Can't move: You can't choose a target for Surf"],
    ['move 1 terastallize', "Can't move: Dragonite's Surf is disabled"],
    ['move 3', "Can't move: Dragonite's Hidden Power is disabled"],
    ['switch 2', "Can't switch: You can't switch to a fainted Pokémon"],
    ['switch 1', "Can't switch: You can't switch to an active Pokémon"],
    ['switch 3', "Can't switch: You have to pass to a fainted Pokémon"],
  ])('%s: %s', (choice, why) => {
    const text = `${INVALID} ${why}`
    expect(last(played(open(), choice), text)).toBe(text)
  })

  // The add-on cannot place these words, so they could be the player's.
  it.each([
    ['move 1', "Can't move: Your Dragonite doesn't have a move matching surf"],
    ['move 1', "Can't move: Dragonite's Max Geyser is disabled"],
    ['move 1', "Can't move: Zapdos's Surf is disabled"],
    ['move 4', "Can't move: Dragonite's Surf is disabled"],
    ['move 1', 'Conflicting arguments for "move": Splash max mega'],
    ['move 1', 'Unrecognized choice: Splash'],
    ['switch 3', 'Can\'t switch: You do not have a Pokémon named "Surf" to switch to'],
    ['switch 3', "Can't switch: The active Pokémon is trapped by Surf"],
  ])('and none that names what it cannot place, after %s: %s', (choice, why) => {
    expect(last(played(open(), choice), `${INVALID} ${why}`)).toBe(INVALID)
  })

  it('takes none for a request that the tab does not hold', () => {
    const lost: Relay = { ...played(), messages: [JOIN] }
    expect(last(lost, WHY)).toBe(INVALID)
  })

  it('counts each part of a double, with the Pokémon that stands in its place', () => {
    const two = requestLine({ active: [{ moves: [SURF, SPLASH] }, { moves: [SPLASH, SURF] }] }, [
      member('Dragonite', { active: true }),
      member('Zapdos', { active: true }),
      member('Skarmory'),
    ])
    const at = (choice: string) => played(after(inRoom(JOIN), inRoom(two)), choice)
    const says = (who: string, move: string) =>
      `${INVALID} Can't move: ${who}'s ${move} is disabled`
    const both = at('move 1 1, move 1 2')
    for (const why of [says('Dragonite', 'Surf'), says('Zapdos', 'Splash')])
      expect(last(both, why)).toBe(why)
    for (const why of [says('Dragonite', 'Splash'), says('Zapdos', 'Surf')])
      expect(last(both, why)).toBe(INVALID)
    expect(last(at('pass, move 2'), says('Zapdos', 'Surf'))).toBe(says('Zapdos', 'Surf'))
    expect(last(at('pass, move 2'), says('Dragonite', 'Splash'))).toBe(INVALID)
    expect(last(at('move 1 1, switch 3'), TRAPPED)).toBe(TRAPPED)
  })
})

/** What leaves the tab of `game`'s refusal of `sent`, after the game's own `command`. */
function refusedIn(game: Gen9Game, sent: string, command: string) {
  const before = game.messages.p1.length
  const relay = after(inRoom('|init|battle'), ...game.messages.p1.map((text) => inRoom(text)))
  game.offer('p1', sent)
  const error = game.messages.p1.slice(before).find((text) => text.startsWith('|error|')) ?? ''
  const request = String(relay.requestId)
  return { error, left: last(gamePicked(relay, `/choose ${command}|${request}`), error) }
}

// The words are the simulator's own, so a change of them shows here.
describe('a refusal of Showdown’s simulator', () => {
  /** Red after the moves of turn 1: Imprison seals Tackle, which the request only hints at. */
  const sealed = () => {
    const game = new Gen9Game({
      p1: [setOf('Snorlax', ['Tackle', 'Splash', 'Tail Whip']), setOf('Blissey', ['Splash'])],
      p2: [setOf('Gengar', ['Imprison', 'Tackle', 'Tail Whip'])],
    })
    game.choose('team 12', 'team 1')
    game.choose('move 2', 'move 1')
    return game
  }
  it('passes for the game’s move and stays for another', () => {
    const { error, left } = refusedIn(sealed(), 'move 1', 'move 1')
    expect(error).toContain("Snorlax's Tackle is disabled")
    expect(left).toBe(error)
    expect(refusedIn(sealed(), 'move 3', 'move 1').left).toBe(UNAVAILABLE)
  })

  /** Red after turn 1, held by Mean Look. */
  const held = () => {
    const game = new Gen9Game({
      p1: [setOf('Snorlax', ['Splash']), setOf('Blissey', ['Splash'])],
      p2: [setOf('Gengar', ['Mean Look'])],
    })
    game.choose('team 12', 'team 1')
    game.choose('move 1', 'move 1')
    return game
  }

  it('passes on a trapped Pokémon for the game’s switch and stays for its move', () => {
    const { error, left } = refusedIn(held(), 'switch 2', 'switch 2')
    expect(error).toContain("Can't switch: The active Pokémon is trapped")
    expect(left).toBe(error)
    expect(refusedIn(held(), 'switch 2', 'move 1').left).toBe(INVALID)
  })
})
