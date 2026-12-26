import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { Gen9Game } from '../src/gen3/live-sim-testing.ts'
import { doubleActor, practiceActor, speciesIn } from './live-emerald-practice-picks.ts'
import { gimmickWish } from './live-emerald-practice-gimmick.ts'
import { DEFAULT_SEED, runFormat, type RunFormat } from './live-emerald-practice-options.ts'
import { gimmickFaults, gimmickShown, sceneLines } from './live-emerald-practice-verdict.ts'
import { pickChoice, seededRandom } from './live-opponent.ts'
import { randomBattle } from './live-random-teams.ts'
import { PRACTICE_TEAMS } from './live-teams.ts'
import { gimmickOf, moveKeys } from './wasm-run-choose-keys.ts'

const BATTLES_MS = 60_000

const bare = (choice: string) => choice.replace(/\|.*$/, '')

/** A battle of the format's sample teams, after the run's pick at Team Preview. */
function started(format: RunFormat): Gen9Game {
  const [near, far] = PRACTICE_TEAMS.filter((team) => team.format === format)
  const doubles = runFormat(format).doubles
  const teams = { p1: [...(near?.sets ?? [])], p2: [...((doubles ? far : near)?.sets ?? [])] }
  const game = new Gen9Game(teams, format)
  const leads = runFormat(format).leads.map((at) => String(at + 1))
  game.offer('p1', `team ${leads.join('')}`)
  game.offer('p2', 'default')
  return game
}

function foeAnswers(game: Gen9Game, random: () => number): void {
  const { request } = game.live.p2
  if (!game.waitsFor('p2') || request === undefined) return
  if (!game.offer('p2', bare(pickChoice(request, random) ?? ''))) game.offer('p2', 'default')
}

/** Plays `choose` for the near side to the end; the choices it handed out. */
function played(game: Gen9Game, choose: (request: Protocol.Request) => string | undefined) {
  const foe = seededRandom(DEFAULT_SEED)
  const choices: string[] = []
  while (game.winner === undefined) {
    const { request } = game.live.p1
    if (game.waitsFor('p1') && request !== undefined) {
      const choice = choose(request)
      if (choice !== undefined) {
        choices.push(bare(choice))
        game.offer('p1', bare(choice))
      }
    }
    foeAnswers(game, foe)
  }
  return choices
}

// Scene: the run picks a Mega Evolution or a Z-Move at the first menu that offers one (#252).
describe('the gimmick that the practice runs pick', () => {
  it('reads it from the keys of the menu', () => {
    expect(gimmickOf(moveKeys(1, 'zmove'))).toBe('zmove')
    expect(gimmickOf(moveKeys(1, 'mega'))).toBe('mega')
    expect(gimmickOf(moveKeys(1))).toBeUndefined()
  })

  it('takes the Mega Evolution of a Champions menu, and nothing where none is offered', () => {
    const move = { id: 'protect', name: 'Protect', pp: 8, maxpp: 8, target: 'self' }
    const request = {
      requestType: 'move',
      active: [{ moves: [move], canMegaEvo: true }],
      side: { id: 'p1', pokemon: [{ condition: '100/100', active: true, moves: ['protect'] }] },
    } as unknown as Protocol.MoveRequest
    expect(gimmickWish({ request, place: 0, picks: [] })).toMatchObject({ gimmick: 'mega' })
    delete (request.active[0] as { canMegaEvo?: boolean }).canMegaEvo
    expect(gimmickWish({ request, place: 0, picks: [] })).toBeUndefined()
  })

  it(
    'shows in the log of a National Dex single',
    () => {
      const game = started('gen9nationaldex')
      const actor = practiceActor(DEFAULT_SEED, 'gen9nationaldex')
      const choices = played(game, (request) => actor(request).choice)
      expect(choices[0]).toMatch(/^move \d zmove$/)
      expect(gimmickShown('zmove', game.live.p1.log.split('\n'))).toBe(true)
    },
    BATTLES_MS,
  )

  it(
    'shows in the log of a National Dex double',
    () => {
      const game = started('gen9nationaldexdoubles')
      const actor = doubleActor(speciesIn('gen9nationaldexdoubles'), DEFAULT_SEED)
      const choices = played(game, (request) => actor(request, game.live.p1.log).choice)
      expect(choices[0]).toMatch(/(mega|zmove)/)
      const log = game.live.p1.log.split('\n')
      expect(gimmickShown('mega', log) || gimmickShown('zmove', log)).toBe(true)
    },
    BATTLES_MS,
  )
})

// Scene: the run of a Gen 8 Random Battle presses Dynamax at the first menu (#259).
describe('the Dynamax that the practice runs pick', () => {
  it('takes it where the request offers it, and reads it from the keys', () => {
    const { format, teams } = randomBattle('plain8')
    const game = new Gen9Game(teams, format)
    const { request } = game.live.p1
    if (request === undefined) throw new Error('no menu')
    expect(gimmickWish({ request, place: 0, picks: [] })).toMatchObject({ gimmick: 'max' })
    expect(gimmickOf(moveKeys(1, 'max'))).toBe('max')
    const act = practiceActor(DEFAULT_SEED, format)(request)
    expect(bare(act.choice ?? '')).toMatch(/^move \d max$/)
    game.offer('p1', bare(act.choice ?? ''))
    game.offer('p2', 'default')
    expect(gimmickShown('max', game.live.p1.log.split('\n'))).toBe(true)
  })

  it('is in the log as the player’s own Dynamax alone', () => {
    expect(gimmickShown('max', ['|-start|p1a: Chansey|Dynamax'])).toBe(true)
    expect(gimmickShown('max', ['|-start|p1a: Lapras|Dynamax|Gmax'])).toBe(true)
    expect(gimmickShown('max', ['|-start|p2a: Lapras|Dynamax|Gmax'])).toBe(false)
    expect(gimmickShown('max', ['|-start|p1a: Chansey|Substitute'])).toBe(false)
    expect(gimmickFaults(['max'], new Map(), [])).toEqual([
      'the run picked no gimmick in the game, not a Dynamax',
    ])
  })
})

describe('the verdict on the gimmicks', () => {
  const log = ['|-mega|p1a: Charizard|Charizard|Charizardite X']

  it('passes a picked gimmick that the log shows, and a format with none', () => {
    expect(gimmickFaults(['mega', 'zmove'], new Map([['mega', 1]]), log)).toEqual([])
    expect(gimmickFaults([], new Map(), [])).toEqual([])
  })

  it('fails a run that picked none, or whose log lacks the pick', () => {
    expect(gimmickFaults(['mega'], new Map(), log)).toEqual([
      'the run picked no gimmick in the game, not a Mega Evolution',
    ])
    expect(gimmickFaults(['zmove'], new Map([['zmove', 1]]), log)).toEqual([
      'the game picked a Z-Move, and the battle’s log lacks it',
    ])
  })

  it('counts the format’s gimmicks among the scenes', () => {
    expect(sceneLines(new Map([['mega', 1]]), false, ['mega', 'zmove'])[1]).toContain('zmove')
    expect(sceneLines(new Map(), false)[1]).not.toContain('zmove')
  })
})
