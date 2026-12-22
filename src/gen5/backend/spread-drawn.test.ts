import type { Battle } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { type Draw, drawnBattle, nameOf, namesOf } from './drawn-testing.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { percentOf } from './sim-testing.ts'

// Scenes: drawn doubles full of spread moves and Substitutes (#225), with guards, immunities and
// what an item does at a hit between them. Each doll that @pkmn/sim strikes or breaks must be
// struck or broken once in the game and each Pokémon it hits must be hit once, and as each turn
// begins the game must hold the simulator's HP and dolls.
const DRAW: Draw = {
  near: ['Snorlax', 'Zapdos', 'Garchomp', 'Blissey', 'Starmie', 'Skarmory'],
  far: ['Tyranitar', 'Dragonite', 'Umbreon', 'Milotic', 'Gengar', 'Ferrothorn'],
  pool: [
    ...Array<string>(9).fill('Substitute'),
    ...['Rock Slide', 'Earthquake', 'Surf', 'Discharge', 'Blizzard', 'Heat Wave', 'Muddy Water'],
    ...['Icy Wind', 'Lava Plume', 'Hyper Voice', 'Snarl', 'Bulldoze', 'Razor Leaf', 'Explosion'],
    ...['Protect', 'Wide Guard', 'Recover', 'Crunch', 'Thunderbolt', 'Growl'],
  ],
  rounds: 24,
  rest: (prng) => ({
    item: prng.sample(['', 'Leftovers', 'Focus Sash', 'Chople Berry', 'Life Orb', 'Yache Berry']),
    ability: prng.sample(['', 'Telepathy', 'Sturdy', 'Water Absorb', 'Levitate', 'Rough Skin']),
  }),
}

/** The Pokémon in place with HP left, as name, HP and doll. */
const standingIn = (battle: Battle) =>
  battle
    .getAllActive()
    .filter(({ fainted }) => !fainted)
    .map(
      (mon) =>
        `${nameOf(mon)} ${String(percentOf(mon.hp, mon.maxhp))}${mon.volatiles.substitute ? ' doll' : ''}`,
    )
    .sort()

/** What the commands leave in the game: each Pokémon's HP and who has a doll. */
function gameOf(names: ReadonlyMap<number, string>) {
  const hp = new Map([...names.keys()].map((monId) => [monId, 100]))
  const dolls = new Set<number>()
  const follow = ({ command, args: [monId = -1, amount = 0] }: ServerCommand) => {
    if (command === 'SC_OP_SUBTRACT_HP') hp.set(monId, (hp.get(monId) ?? 0) - amount)
    if (command === 'SC_OP_ADD_HP') hp.set(monId, (hp.get(monId) ?? 0) + amount)
    if (command === 'SC_OP_CREATE_SUBSTITUTE') dolls.add(monId)
    const gone = ['SC_OP_DELETE_SUBSTITUTE', 'SC_OP_CLEAR_FOR_SWITCH', 'SC_FAINT']
    if (gone.includes(command)) dolls.delete(monId)
  }
  const words = () =>
    new Map(
      [...names].map(([monId, name]) => [
        name,
        `${name} ${String(hp.get(monId))}${dolls.has(monId) ? ' doll' : ''}`,
      ]),
    )
  return { follow, words }
}

/** What each command hits: `doll`, `break` or `hit` with the Pokémon. */
function hitsOf({ command, args, bytes }: ServerCommand, names: ReadonlyMap<number, string>) {
  const of = (monId = -1) => String(names.get(monId))
  if (command === 'SC_DAMAGE_EFFECT') return [`doll ${of(args[0])}`]
  if (command === 'SC_OP_DELETE_SUBSTITUTE') return [`break ${of(args[0])}`]
  return command === 'SC_DAMAGE_PLURAL' ? (bytes ?? []).map((monId) => `hit ${of(monId)}`) : []
}

const LOGGED = /^\|-(damage|activate|end)\|(p\d)[ab]: ([^|]+)\|([^|]+)(\|\[damage\])?$/

/** What `line` of the log says is hit, in the words of `hitsOf`. The damage right after a doll's
 * start, the line `before`, pays for the doll. */
function loggedHits(line: string, before: string): string[] {
  const [, kind, side, name, what = '', damage] = LOGGED.exec(line) ?? []
  const who = `${String(side)} ${String(name)}`
  if (kind === 'damage') return /^\|-start\|.*\|Substitute$/.test(before) ? [] : [`hit ${who}`]
  if (!what.endsWith('Substitute')) return []
  if (kind === 'end') return [`doll ${who}`, `break ${who}`]
  return damage === undefined ? [] : [`doll ${who}`]
}

/** A drawn battle in the log and in the game, turn by turn: who is hit, and who stands how as the
 * turn begins. */
function comparedOf(seed: number) {
  const { log, kept } = drawnBattle(seed, DRAW, standingIn)
  const script = buildBattleScript(log)
  const names = namesOf(script)
  const game = gameOf(names)
  const actions = writeScript(script, NUMBERS).actions.flat()
  const written = new Map(actions.map(({ line, commands }) => [line, commands]))
  const turns: { seed: number; turn: number; sim: string[]; game: string[] }[] = []
  let sim: string[] = []
  let played: string[] = []
  const lines = log.split('\n')
  for (const [at, line] of lines.entries()) {
    const commands = written.get(at) ?? []
    commands.forEach(game.follow)
    sim.push(...loggedHits(line, lines[at - 1] ?? ''))
    played.push(...commands.flatMap((command) => hitsOf(command, names)))
    const turn = Number(/^\|turn\|(\d+)$/.exec(line)?.[1])
    const standing = kept.get(turn)
    if (standing === undefined) continue
    const words = game.words()
    const held = standing.map((one) => words.get(one.split(' ').slice(0, 2).join(' ')) ?? '')
    turns.push({ seed, turn, sim: [...sim.sort(), ...standing], game: [...played.sort(), ...held] })
    sim = []
    played = []
  }
  return turns
}

describe('spread moves and dolls in drawn doubles', () => {
  it('hit whom the simulator hits, and leave its HP and dolls', { timeout: 60_000 }, () => {
    const turns = Array.from({ length: 30 }, (_, i) => i + 1).flatMap(comparedOf)
    expect(turns.filter(({ sim, game }) => sim.join() !== game.join())).toEqual([])
    const all = turns.flatMap(({ sim }) => sim)
    for (const what of ['doll ', 'break ', 'hit ']) {
      expect(all.filter((one) => one.startsWith(what)).length).toBeGreaterThan(100)
    }
  })
})
