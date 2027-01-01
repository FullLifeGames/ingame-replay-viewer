import type { Protocol } from '@pkmn/protocol'
import { TeamValidator, Teams } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { LiveGame } from '../src/gen5/backend/live-testing'
import { PRACTICE_FORMAT } from '../src/web/practice/live-names'
import { BLUE_SETS, RED_SETS, SCENERY_TEAMS, SCENERY_TURNS } from './gen5-room-scenery-teams'

/** `move <place>` of the move `id` in the request. */
function moveIn(request: Protocol.Request | undefined, id: string): string {
  const moves = request?.requestType === 'move' ? (request.active[0]?.moves ?? []) : []
  return `move ${String(moves.findIndex((move) => move.id === id) + 1)}`
}

describe('the battle of the run with the sceneries (#273)', () => {
  it.each(['red', 'blue'] as const)('has a team for %s that passes the format', (side) => {
    const team = Teams.unpack(SCENERY_TEAMS[side].team)
    expect(new TeamValidator(PRACTICE_FORMAT).validateTeam(team)).toBeNull()
  })

  // The server rolls its own seed.
  it.each(['1,2,3,4', '5,6,7,8', '9,10,11,12'] as const)(
    'holds the weather, the burn, the stages, the hazards and a foe in the air, seed %s',
    (seed) => {
      const teams = { p1: [...RED_SETS], p2: [...BLUE_SETS] }
      const game = new LiveGame(teams, 'gen5customgame', seed)
      const both = (red: string, blue: string) => {
        game.battle.choose('p1', red)
        game.battle.choose('p2', blue)
        game.battle.sendUpdates()
      }
      both('team 1', 'team 1')
      const [p1, p2] = game.battle.sides
      const asked: (string | undefined)[] = []
      for (const { red, blue } of SCENERY_TURNS) {
        both(moveIn(game.live.p1.request, red), moveIn(game.live.p2.request, blue))
        if (red === 'uturn') {
          asked.push(game.live.p1.request?.requestType)
          both('switch 2', '')
        }
        if (red === 'stealthrock') {
          expect(p2.active[0]?.volatiles).toHaveProperty('fly')
          expect(game.battle.field.weather).toBe('sandstorm')
        }
      }
      expect(asked).toEqual(['switch'])
      expect(p2.active[0]?.status).toBe('brn')
      expect(p2.active[0]?.boosts.atk).toBe(2)
      expect(p1.active[0]?.boosts).toMatchObject({ atk: 1, def: 1, spe: -1 })
      expect(Object.keys(p1.sideConditions)).toEqual(['spikes'])
      expect(Object.keys(p2.sideConditions)).toEqual(['stealthrock'])
      expect(game.live.p1.request?.requestType).toBe('move')
    },
  )
})
