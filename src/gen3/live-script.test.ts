import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { NO_BATTLE, receive } from '../live/battle'
import { buildBattleScript } from '../script/build'
import { zoroark } from './live-disguise-testing'
import { LiveScripts } from './live-script'
import { Gen9Game, setOf } from './live-sim-testing'

const MOVES = ['Splash', 'Memento']
const RANDOM = 'gen9randombattle'
const team = (...names: readonly string[]) => names.map((name) => setOf(name, MOVES))
const battleOf = (p1: PokemonSet[], format = RANDOM, preview?: string) => {
  const game = new Gen9Game({ p1, p2: team('Mewtwo', 'Snorlax') }, format)
  if (preview !== undefined) game.choose(preview, 'team 12')
  return game
}
const namesOf = (script: ReturnType<LiveScripts['at']>) =>
  script?.teams.near.map(({ name }) => name)

describe('the script of a live battle (#258)', () => {
  it('is none before the first request for a move', () => {
    expect(new LiveScripts().at(NO_BATTLE)).toBeUndefined()
    const game = battleOf(team('Mewtwo', 'Snorlax'), 'gen9ou')
    expect(new LiveScripts().at(game.live.p1)).toBeUndefined()
  })

  it('is the log’s own with Team Preview and no Illusion', () => {
    const { live } = battleOf(team('Scizor', 'Snorlax'), 'gen9ou', 'team 21')
    const built = buildBattleScript(live.p1.log, 'p1')
    expect(new LiveScripts().at(live.p1)).toEqual({
      ...built,
      spent: expect.any(Function) as unknown,
    })
  })

  it('stays the same object while the log is the same', () => {
    for (const p1 of [team('Scizor', 'Snorlax'), [zoroark(MOVES), ...team('Scizor')]]) {
      const { live } = battleOf(p1, 'gen9ou', 'team 12')
      const scripts = new LiveScripts()
      const script = scripts.at(live.p1)
      expect(script).toBeDefined()
      expect(scripts.at(live.p1)).toBe(script)
    }
  })

  // Scene: Alice switches Snorlax for Scizor or for a Zoroark that shows as Scizor. The log reads
  // the same; the request after it lists the party in its new order.
  it.each([
    ['Zoroark', 'switch 2', new Map([[0, 2]])],
    ['Scizor', 'switch 3', new Map()],
  ])('waits for the request where the log leaves two answers: %s', (name, choice, poses) => {
    const game = battleOf([...team('Snorlax'), zoroark(MOVES), ...team('Scizor')])
    const scripts = new LiveScripts()
    scripts.at(game.live.p1)
    const from = game.messages.p1.length
    const before = game.live.p1
    game.choose(choice, 'move 1')
    const [update = '', ...rest] = game.messages.p1.slice(from).filter((text) => text !== '')
    const between = receive(before, update)
    expect(between.log).toContain('|switch|p1a: Scizor|')
    expect(between.request).toBeUndefined()
    expect(scripts.at(between)).toBeUndefined()

    const script = scripts.at(rest.reduce(receive, between))
    expect(namesOf(script)).toEqual(['Snorlax', name])
    expect([...(script?.poses?.values() ?? [])]).toEqual([...poses.values()])
  })

  // Scene: the log's lines go to the page's list as Showdown wrote them.
  it('keeps the text of a dropped line as the log has it', () => {
    const { live } = battleOf([zoroark(MOVES), ...team('Scizor')])
    const log = `${live.p1.log}|-newkind|p1a: Scizor\n`
    const script = new LiveScripts().at({ ...live.p1, log })
    expect(script?.dropped.at(-1)?.text).toBe('|-newkind|p1a: Scizor')
  })

  // Scene: two Scizors of different levels in a custom battle, the second one last.
  it('tells two alike by the details that the disguise shows', () => {
    const p1 = [zoroark(MOVES), setOf('Scizor', MOVES, 50), setOf('Scizor', MOVES, 80)]
    const { live } = battleOf(p1, 'gen9customgame', 'team 123')
    const script = new LiveScripts().at(live.p1)
    expect([...(script?.poses?.values() ?? [])]).toEqual([2])
    expect(namesOf(script)).toEqual(['Zoroark', 'Scizor', 'Scizor'])
  })

  // Scene (#261): Zoroark is nicknamed "Scizor", so both go by one name in the log.
  it.each([80, 50])('gives the copied row where Zoroark has its name, of level %i', (level) => {
    const named = { ...zoroark(MOVES), name: 'Scizor' }
    const p1 = [named, ...team('Snorlax'), setOf('Scizor', MOVES, level)]
    const { live } = battleOf(p1, 'gen9customgame', 'team 123')
    const script = new LiveScripts().at(live.p1)
    expect([...(script?.poses?.values() ?? [])]).toEqual([2])
  })
})
