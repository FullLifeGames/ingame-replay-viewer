import { describe, expect, it } from 'vitest'

import { gen5, nameOfNumber } from '../src/gen5/backend/names'
import { REPLAY_NUMBERS as NUMBERS } from '../src/gen5/backend/replay.fixtures'
import { MENU_CHOICES, menuBattle } from './gen5-menu-battle'

const battle = menuBattle(NUMBERS)

// Scene: a battle of seven turns in which the player picks each time in Black 2's own menu (#175).
describe('menuBattle', () => {
  it('asks for a move, a switch after a faint, U-turn, its switch, a switch and a move', () => {
    expect(battle.updates.slice(0, 6).map(({ menu, pick }) => `${menu}: ${pick}`)).toEqual([
      'turn: move Surf',
      'fainted: switch Flygon',
      'turn: move U-turn',
      'midTurn: switch Politoed',
      'turn: switch Ferrothorn',
      'turn: move Power Whip',
    ])
  })

  it('plays every event of its log', () => {
    expect(battle.replay.fallbacks.filter((one) => 'event' in one)).toEqual([])
  })

  it('plays each block of the replay in one update, in order', () => {
    expect(battle.updates.flatMap(({ blocks }) => blocks)).toEqual(battle.replay.blocks)
    for (const { blocks } of battle.updates) expect(blocks.length).toBeGreaterThan(0)
  })

  // Scene: U-turn hits, and the party list opens while its user still stands.
  it('keeps the hit of U-turn apart from the switch it makes', () => {
    const commands = (k: number) =>
      battle.updates[k]?.blocks.flatMap((block) => block.commands.map(({ command }) => command))
    expect(commands(2)).toContain('SC_MOVE_ANIM')
    expect(commands(2)).not.toContain('SC_OP_SEND_IN')
    expect(commands(3)).toContain('SC_OP_SEND_IN')
  })

  // Scene: the party list computes the level from the experience and the max HP from the level, so
  // the near party holds what a player's own Pokémon have.
  it('gives the near party its real max HP at level 100', () => {
    const party = battle.replay.parties.player.map(({ species, level, hp, maxHp }) => {
      const name = nameOfNumber('species', species) ?? ''
      const base = gen5.species.get(name)?.baseStats.hp ?? 0
      return {
        name,
        level,
        full: hp === maxHp,
        right: gen5.stats.calc('hp', base, 31, 0) === maxHp,
      }
    })
    expect(party).toEqual(
      ['Starmie', 'Flygon', 'Politoed', 'Ferrothorn'].map((name) => ({
        name,
        level: 100,
        full: true,
        right: true,
      })),
    )
  })

  // Scene: Body Slam takes all of Starmie's HP, 20 % of Snorlax's 100 stay 20.
  it("takes a near Pokémon's HP on its own scale and a far one's on the replay's", () => {
    const taken = battle.updates[0]?.blocks.flatMap(({ commands }) =>
      commands
        .filter(({ command }) => command === 'SC_OP_SUBTRACT_HP')
        .map(({ args }) => args.slice(1)),
    )
    expect(taken).toEqual([[20], [battle.replay.parties.player[0]?.maxHp]])
  })

  it('gives each near Pokémon four moves', () => {
    const { player } = battle.replay.parties
    expect(player.map(({ moves }) => moves.length)).toEqual([4, 4, 4, 4])
  })

  // Scene: Ferrothorn used Power Whip in turn 4, so turn 5's menu shows one PP less.
  it("sets the front's PP before each menu of a turn but the first", () => {
    const set = (k: number) =>
      battle.updates[k]?.pp
        .filter(({ command }) => command === 'SC_OP_ADD_PP')
        .map(({ args }) => args[2])
    expect(set(0)).toEqual([])
    expect(set(1)).toEqual([])
    expect(set(5)).toEqual([10, 5, 10, 20])
    expect(set(6)).toEqual([9, 5, 10, 20])
  })

  it('presses the keys that lead to each pick', () => {
    expect(battle.updates.slice(0, 5).map(({ keys }) => keys.join(' '))).toEqual([
      'X Up A X Up Left A',
      'Right A A',
      'X Up A X Up Left Right A',
      'Down A A',
      'X Up Right A Down Right A A',
    ])
    expect(battle.updates).toHaveLength(MENU_CHOICES.length)
  })

  // Scene: the player picks a move that the script refuses; the reason prints, and the same menu
  // opens again for a move it takes.
  it('refuses Leech Seed in turn 5 with a printed reason, then takes Gyro Ball', () => {
    const update = battle.updates[6]
    expect(update?.pick).toBe('move Gyro Ball')
    expect(update?.refused?.pick).toBe('move Leech Seed')
    expect(update?.refused?.keys.join(' ')).toBe('X Up A X Up Left Down A')
    expect(update?.refused?.blocks.map(({ print }) => print.replace('\n', ' '))).toEqual([
      "Ferrothorn can't use Leech Seed now. Pick another move.",
    ])
  })

  // Scene: the opponent leaves while turn 6's menu stands open; the script closes it, and turn 7's
  // menu opens and takes a pick.
  it("closes turn 6's menu from outside and opens the next one after it", () => {
    expect(battle.updates.slice(7).map(({ pick, closed }) => [pick, closed])).toEqual([
      ['move Power Whip', true],
      ['move Gyro Ball', undefined],
    ])
  })

  it('taps the buttons that lead to each pick', () => {
    const taps = (k: number) => battle.updates[k]?.taps.map(({ name }) => name).join(' ')
    expect([0, 1, 2, 3, 4].map(taps)).toEqual([
      'FIGHT move1',
      'slot2 SHIFT',
      'FIGHT move2',
      'slot3 SHIFT',
      'POKEMON slot4 SHIFT',
    ])
  })
})
