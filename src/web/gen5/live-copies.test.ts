// The moves that Black 2's menu shows for a Pokémon that copied some (#241): by Imposter, by
// Transform and by Mimic, beside what @pkmn/sim holds. Every number of the game is invented.
import { describe, expect, it } from 'vitest'

import { setOf } from '../../gen5/backend/live-testing'
import { gen5Move, nameOfNumber } from '../../gen5/backend/names'
import { REPLAY_NUMBERS as NUMBERS } from '../../gen5/backend/replay.fixtures'
import { CopyBattle } from './live-copies-testing'

const EVS = { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const bulky = (species: string, moves: readonly string[], ability = 'Natural Cure') =>
  setOf(species, moves, { ability, evs: EVS })

const DITTO = setOf('Ditto', ['Transform'], { ability: 'Imposter', evs: EVS })
const MEW = bulky('Mew', ['Transform', 'Splash', 'Memento', 'Soft-Boiled'])
const BLISSEY = bulky('Blissey', ['Mimic', 'Splash', 'Soft-Boiled', 'Seismic Toss'])
const STARMIE = bulky('Starmie', ['Recover', 'Surf', 'Splash', 'Outrage'])
const UNOWN = bulky('Unown', ['Hidden Power'])
const SNORLAX = bulky('Snorlax', ['Splash'])
const FOES = [STARMIE, UNOWN]

const names = (moves: readonly { move: number }[]) =>
  moves.map(({ move }) => nameOfNumber('move', move))
const COPY = ['Recover', 'Surf', 'Splash', 'Outrage'].map((name) => ({
  move: gen5Move(name),
  ...{ pp: 5, maxPp: 5 },
}))

describe('the menu of a Pokémon with Imposter', () => {
  // Scene: Ditto leads and copies Starmie before turn 1. The party holds Ditto's own move.
  it('shows the foe’s four moves at 5 of 5 as Ditto leads', () => {
    const battle = new CopyBattle({ p1: [DITTO, MEW], p2: FOES }, NUMBERS)
    expect(battle.follow.start?.teams.parties.near[0]).toMatchObject({
      species: 'Ditto',
      moves: ['Transform'],
    })
    expect(battle.shown()).toEqual(COPY)
    expect(battle.menu.copies[0]?.count).toBe(4)
  })

  // Scene: Ditto comes in by a switch, uses a copied move, leaves and comes back.
  it('shows them after a switch, with their own PP, and copies anew after its return', () => {
    const battle = new CopyBattle({ p1: [MEW, DITTO], p2: FOES }, NUMBERS)
    expect(names(battle.shown())).toEqual(['Transform', 'Splash', 'Memento', 'Soft-Boiled'])
    battle.turn('switch 2', 'move 3')
    expect(battle.shown()).toEqual(COPY)
    battle.turn('move 2', 'move 3')
    expect(battle.shown()).toEqual(battle.held())
    expect(battle.shown()[1]).toMatchObject({ pp: 4 })
    battle.turn('switch 2', 'move 3')
    expect(battle.shown()).toEqual(battle.held())
    battle.turn('switch 2', 'move 3')
    expect(battle.shown()).toEqual(COPY)
  })

  // Scene: Mew faints by Memento, and the player sends Ditto in.
  it('shows them after a faint', () => {
    const battle = new CopyBattle({ p1: [MEW, DITTO], p2: FOES }, NUMBERS)
    battle.shown()
    battle.turn('move 3', 'move 3').turn('switch 2')
    expect(battle.shown()).toEqual(COPY)
  })

  // Scene: Unown knows one move, and Mew's Transform copies it into a list of four.
  it('shows one move of a foe that knows one', () => {
    const lead = new CopyBattle({ p1: [DITTO, MEW], p2: [UNOWN, STARMIE] }, NUMBERS)
    const one = [{ move: gen5Move('Hidden Power'), pp: 5, maxPp: 5 }]
    expect(lead.shown()).toEqual(one)
    expect(lead.menu.copies[0]?.count).toBe(1)
    const own = new CopyBattle({ p1: [MEW, DITTO], p2: [UNOWN, STARMIE] }, NUMBERS)
    own.turn('move 1')
    expect(own.shown()).toEqual(one)
    expect(own.menu.copies).toMatchObject([{ slots: one, count: 1, all: true }])
  })
})

// Scene: the game's own entry played the Imposter of a leading Ditto before the page holds the
// server, so a slot may hold another move than the party, which the page's write must cover.
describe('the menu of a leading Ditto whose slots the game’s entry filled', () => {
  // Scene: a foe's Zoroark leads as Starmie. Showdown's Imposter fails against it, and the game,
  // whose foe has no Illusion, copies it.
  it('holds Transform alone against a disguised Zoroark, and sends its pick', () => {
    const zoroark = bulky('Zoroark', ['Splash'], 'Illusion')
    const battle = new CopyBattle({ p1: [DITTO, SNORLAX], p2: [zoroark, STARMIE] }, NUMBERS)
    expect(battle.shown()).toEqual(battle.held())
    expect(battle.pick('Transform').choice).toBe('move 1')
    battle.turn('move 1')
    expect(battle.shown()).toEqual(battle.held())
    expect(battle.menu.open().ownAt(0)).toEqual(battle.held())
  })

  // Scene: the Showdown tab joins after Team Preview, so Ditto's party takes the copied moves, and
  // those of 5 PP read like its own.
  it('has every slot written where the tab joined after Team Preview', () => {
    const foe = bulky('Starmie', ['Splash', 'Fire Blast', 'Surf', 'Hydro Pump'])
    const teams = { p1: [DITTO, SNORLAX], p2: [foe, SNORLAX] }
    const battle = new CopyBattle(teams, NUMBERS, { late: true })
    expect(battle.shown()).toEqual(battle.held())
    expect(battle.shown()).toHaveLength(4)
  })
})

describe('the menu after Transform and Mimic', () => {
  // Scene: Mew uses Transform, plays a copied move, leaves and returns with its own moves.
  it('shows the copy until Mew leaves, then its own moves with their PP', () => {
    const battle = new CopyBattle({ p1: [MEW, BLISSEY], p2: FOES }, NUMBERS)
    battle.turn('move 1', 'move 3')
    expect(battle.shown()).toEqual(COPY)
    battle.turn('move 3', 'move 3')
    expect(battle.shown()).toEqual(battle.held())
    battle.turn('switch 2', 'move 3')
    expect(names(battle.shown())).toEqual(BLISSEY.moves)
    battle.turn('switch 2', 'move 3')
    expect(names(battle.shown())).toEqual(MEW.moves)
    expect(battle.shown()).toEqual(battle.held())
    expect(battle.shown()[0]).toMatchObject({ pp: 15, maxPp: 16 })
    expect(battle.menu.copies).toEqual([])
  })

  // Scene: the log never showed a move of Starmie, so the game's own copy of it knows none, and
  // neither does what Transform copies from it.
  it('writes every slot and the count, whatever the client copied', () => {
    const battle = new CopyBattle({ p1: [MEW, BLISSEY], p2: FOES }, NUMBERS)
    expect(battle.follow.start?.teams.parties.far[0]?.moves).toEqual([])
    battle.turn('move 1', 'move 3')
    const menu = battle.menu.open()
    expect(battle.menu.copies).toMatchObject([{ count: 4, all: true }])
    expect(battle.menu.copies[0]?.slots.map(({ slot }) => slot)).toEqual([0, 1, 2, 3])
    expect(battle.menu.commands).toBe(0)
    expect(names(menu.ownAt(0))).toEqual(MEW.moves)
  })

  // Scene: Sketch has 1 PP for both, so the copied slot reads as the party's own.
  it('links no copied slot to the party’s own move', () => {
    const sketcher = bulky('Mew', ['Sketch', 'Transform'])
    const foe = bulky('Smeargle', ['Sketch', 'Splash'])
    const battle = new CopyBattle({ p1: [sketcher, BLISSEY], p2: [foe] }, NUMBERS)
    battle.turn('move 2', 'move 2')
    expect(battle.shown()).toEqual(battle.held())
    expect(battle.menu.copies[0]?.slots.map(({ own }) => own)).toEqual([undefined, undefined])
    expect(battle.menu.commands).toBe(0)
  })

  // Scene: Mew copies a Blissey that Taunts it in the same turn, and no copied move is left. The
  // game bars each by the Taunt and picks Struggle by itself, so they keep their PP (#272).
  it('keeps the PP of the copied moves where Showdown asks for Struggle by a Taunt', () => {
    const taunter = bulky('Blissey', ['Taunt', 'Splash', 'Recover'])
    const battle = new CopyBattle({ p1: [MEW, BLISSEY], p2: [taunter] }, NUMBERS)
    battle.turn('move 1', 'move 1')
    expect(names(battle.shown())).toEqual(taunter.moves)
    expect(battle.shown().map(({ pp }) => pp)).toEqual([5, 5, 5])
    const bars = [...battle.menu.open().barsAt(0).values()]
    expect(bars).toEqual(['Taunt', 'Taunt', 'Taunt'])
  })

  // Scene: Blissey mimics Starmie's Recover, which stands in Mimic's slot at its base PP.
  it('writes the one slot of Mimic and sets the PP of the three others', () => {
    const battle = new CopyBattle({ p1: [BLISSEY, MEW], p2: FOES }, NUMBERS)
    battle.turn('move 2', 'move 1').turn('move 1', 'move 1')
    expect(battle.shown()).toEqual(battle.held())
    expect(battle.shown()[0]).toEqual({ move: gen5Move('Recover'), pp: 10, maxPp: 10 })
    expect(battle.menu.copies.map(({ slots }) => slots.length)).toEqual([1])
    expect(battle.menu.commands).toBe(3)
    battle.turn('switch 2', 'move 3')
    battle.shown()
    battle.turn('switch 2', 'move 3')
    expect(names(battle.shown())).toEqual(BLISSEY.moves)
    expect(battle.shown()).toEqual(battle.held())
  })

  // Scene: Ditto is locked into the Outrage it copied; the request lists that move alone, with no
  // PP, and the log tells how often Ditto used it.
  it('counts the PP for a lock whose list has none', () => {
    const battle = new CopyBattle({ p1: [DITTO, MEW], p2: FOES }, NUMBERS)
    battle.shown()
    battle.turn('move 4', 'move 1')
    expect(battle.shown()).toEqual(battle.held())
    expect(battle.shown()[3]).toMatchObject({ pp: 4, maxPp: 5 })
    expect(battle.pick('Outrage').choice).toBe('move 1')
  })

  // Scene: Showdown takes the PP of Outrage once, on its first turn.
  it('takes no PP for the turns that the lock plays by itself', () => {
    const battle = new CopyBattle({ p1: [DITTO, MEW], p2: FOES }, NUMBERS)
    battle.shown()
    battle.turn('move 4', 'move 1')
    const locked = () => {
      const { request } = battle.follow.battle
      return request?.requestType === 'move' && request.active[0]?.moves.length === 1
    }
    let turns = 0
    for (; locked() && turns < 3; turns += 1) {
      expect(battle.shown()[3]).toMatchObject({ pp: 4, maxPp: 5 })
      battle.turn('move 1', 'move 1')
    }
    expect(turns).toBeGreaterThan(1)
  })
})

// Scene: in a double Mew stands on the left and Ditto on the right, and each copies a foe.
describe('the menus of a double', () => {
  const DOUBLE = 'gen5doublescustomgame'

  it.each([
    ['left', [DITTO, BLISSEY, MEW], 0],
    ['right', [BLISSEY, DITTO, MEW], 1],
  ])('show the copy at the %s place alone', (_, near, place) => {
    const battle = new CopyBattle({ p1: near, p2: FOES }, NUMBERS, { format: DOUBLE })
    const menus = [battle.shown(0), battle.shown(1)]
    expect(menus).toEqual([battle.held(0), battle.held(1)])
    expect(names(menus[1 - place] ?? [])).toEqual(BLISSEY.moves)
    expect(menus[place]?.[0]).toMatchObject({ pp: 5 })
    expect(battle.menu.copies).toHaveLength(1)
  })
})

describe('a seal on a Ditto that copied its foe', () => {
  const sealer = (...moves: string[]) => bulky('Starmie', moves, 'Prankster')
  /** Ditto came in for Mew and copied the foe of `moves`. */
  const ditto = (...moves: string[]) =>
    new CopyBattle({ p1: [MEW, DITTO], p2: [sealer(...moves), UNOWN] }, NUMBERS).turn(
      'switch 2',
      'move 3',
    )

  // Scene: the foe seals Ditto; the menu bars the copied moves that Showdown bars, and a free one
  // goes out as the move picked.
  it('bars the copied status moves under Taunt', () => {
    const battle = ditto('Taunt', 'Surf', 'Splash', 'Psychic')
    battle.shown()
    battle.turn('move 2', 'move 1')
    expect(battle.pick('Splash')).toEqual({ bar: 'Taunt', choice: 'disabled' })
    expect(battle.pick('Psychic')).toEqual({ bar: undefined, choice: 'move 4' })
  })

  it('bars every move but the encored one', () => {
    const battle = ditto('Encore', 'Surf', 'Splash', 'Psychic')
    battle.shown()
    battle.turn('move 3', 'move 3')
    battle.shown()
    battle.turn('move 3', 'move 1')
    expect(battle.pick('Psychic')).toEqual({ bar: 'Encore', choice: 'disabled' })
    expect(battle.pick('Splash')).toEqual({ bar: undefined, choice: 'move 3' })
  })

  it('bars the disabled move', () => {
    const battle = ditto('Disable', 'Surf', 'Splash', 'Psychic')
    battle.shown()
    battle.turn('move 3', 'move 3')
    battle.shown()
    battle.turn('move 2', 'move 1')
    const [barred, free] = ['Splash', 'Psychic'].map((move) => battle.pick(move))
    expect(barred).toEqual({ bar: 'Disable', choice: 'disabled' })
    expect(free).toEqual({ bar: undefined, choice: 'move 4' })
  })

  it('bars the move used last under Torment', () => {
    const battle = ditto('Torment', 'Surf', 'Splash', 'Psychic')
    battle.shown()
    battle.turn('move 3', 'move 1')
    expect(battle.pick('Splash')).toEqual({ bar: 'Torment', choice: 'disabled' })
    expect(battle.pick('Surf')).toEqual({ bar: undefined, choice: 'move 2' })
  })
})
