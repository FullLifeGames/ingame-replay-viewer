import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { decodeStream } from '../../gen3/stream/decode'
import { startLive } from './emerald-start'
import { teams } from './emerald-testing'
import { errorLine } from './emerald-words'

const PREVIEW = 'team 1'

/** Alice's battle at her first request for a move. */
function started(format: string, p1: PokemonSet[] = teams().p1, choice: string | null = PREVIEW) {
  const game = new Gen9Game({ ...teams(), p1 }, format)
  if (choice !== null) game.choose(choice, choice)
  return game.live.p1
}

/** The status line for the refusal of `battle`. */
function refusal(battle: ReturnType<typeof started>): string {
  try {
    startLive(battle)
  } catch (error) {
    return errorLine(error, false)
  }
  throw new Error('the battle starts')
}

describe('the start of a live battle in Emerald (#193)', () => {
  it('gives the first part of a Gen 9 single with Team Preview', () => {
    const first = startLive(started('gen9ou'))
    const { instructions, live } = decodeStream(first?.stream.bytes ?? new Uint8Array())
    expect(live).toBe(true)
    expect(instructions.at(-1)?.op).toBe('choose')
  })

  it('gives nothing while Team Preview is open', () => {
    expect(startLive(new Gen9Game(teams(), 'gen9ou').live.p1)).toBeUndefined()
  })

  // Scene: the player joined a Gen 8 battle from the Showdown tab.
  it('refuses another generation by its number', () => {
    expect(refusal(started('gen8ou'))).toBe(
      'Emerald plays Gen 9 battles live, and this one is Gen 8. Play it in your Showdown tab.',
    )
  })

  it('gives the first part of a double, whose menu asks the left Pokémon', () => {
    const first = startLive(started('gen9doublescustomgame', undefined, 'team 12'))
    const { battleType, instructions } = decodeStream(first?.stream.bytes ?? new Uint8Array())
    expect(battleType).toBe('double')
    expect(instructions.at(-1)).toMatchObject({ op: 'choose', position: 'near', back: false })
  })

  // Scene: the foe brings one Pokémon to a double.
  it('refuses a double in which a side leads one Pokémon', () => {
    const { log, ...rest } = started('gen9doublescustomgame', undefined, 'team 12')
    const lone = log.replace(/^\|switch\|p2b.*\n/m, '')
    expect(lone).not.toBe(log)
    expect(refusal({ ...rest, log: lone })).toBe(
      'Emerald cannot play this battle. Live play in Emerald needs two Pokémon a side at the start of a double. Finish it in your Showdown tab.',
    )
  })

  // Scene: a triple, a multi battle or a free-for-all, which the battle script itself refuses.
  it.each(['triples', 'multi', 'freeforall'])('refuses the game type %s by its name', (type) => {
    const { log, ...rest } = started('gen9ou')
    expect(refusal({ ...rest, log: log.replace('|gametype|singles', `|gametype|${type}`) })).toBe(
      `Emerald plays single and double battles live, and this one is of the type ${type}. Play it in your Showdown tab.`,
    )
  })

  // Scene: a random battle sends the leads in at once, so the foe's team stays unknown.
  it('refuses a battle with no Team Preview', () => {
    const battle = started('gen9customgame@@@!Team Preview', undefined, null)
    expect(battle.log).toContain('|turn|1')
    expect(refusal(battle)).toBe(
      'Emerald plays live battles with Team Preview only. Play it in your Showdown tab.',
    )
  })

  // Scene: the ability decides, whatever Pokémon has it, and the last of the team is the disguise.
  it.each(['Zoroark', 'Zoroark-Hisui', 'Zorua', 'Mew'])(
    'starts with a lead %s under Illusion’s disguise (#258)',
    (species) => {
      const fox = { ...setOf(species, ['Splash']), ability: 'Illusion' }
      const battle = started('gen9customgame', [fox, setOf('Mewtwo', ['Splash'])], 'team 12')
      expect(startLive(battle)?.stream.held).toContainEqual({
        op: 'disguise',
        side: 'near',
        slot: 1,
      })
    },
  )

  // Scene: the player joined with the battle at turn 2, with or without a Zoroark on the bench.
  it.each([
    ['', []],
    [' with a Zoroark', [{ ...setOf('Zoroark', ['Splash']), ability: 'Illusion' }]],
  ])('refuses a battle past turn 1%s', (_, foxes) => {
    const game = new Gen9Game({ ...teams(), p1: [...teams().p1, ...foxes] }, 'gen9ou')
    game.choose(PREVIEW, PREVIEW)
    game.choose('move 2', 'move 1')
    expect(refusal(game.live.p1)).toBe(
      'Emerald cannot play this battle. Live play in Emerald starts at turn 1, and this battle is at turn 2. Finish it in your Showdown tab.',
    )
  })
})
