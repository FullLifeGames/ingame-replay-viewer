import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { beginLive } from '../../gen3/live'
import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import type { LiveMirror } from '../wasm/live-channel'
import { partySpecies } from '../../gen3/live-pick'
import { buildBattleScript } from '../../script/build'
import { type Menu, stepAfter } from './emerald-menus'

const SIX = ['Blissey', 'Scizor', 'Snorlax', 'Gengar', 'Lucario', 'Garchomp']
const ENDED: LiveMirror = {
  menu: 1,
  state: 'ended',
  end: 'switch',
  slot: 0,
  gimmick: false,
  target: 0,
}

// Scene: a VGC side brings Garchomp and Scizor in front, Snorlax and Gengar behind, and leaves
// Blissey and Lucario out. The game's party holds Scizor, Snorlax, Gengar and Garchomp.
describe('a pick in a battle with four of six (#251)', () => {
  const team = () => SIX.map((name) => setOf(name, ['Protect']))
  const game = new Gen9Game({ p1: team(), p2: team() }, 'gen9vgc2025regi')
  game.choose('team 6234', 'team 1234')
  const { log, request } = game.live.p1
  const script = buildBattleScript(log, 'p1')
  const { stream } = beginLive(script, request as Protocol.MoveRequest)
  const choose = stream.whole.at(-1)
  if (choose?.op !== 'choose' || request === undefined) throw new Error('no menu is open')
  const menu: Menu = { choose, round: { request, log, picks: [] }, spent: true }
  const species = partySpecies(stream.start, script)

  it.each([
    [1, 'Snorlax'],
    [2, 'Gengar'],
  ])('reads party slot %i as %s', (slot, name) => {
    const step = stepAfter(menu, { ...ENDED, slot }, species)
    const [pick] = 'picks' in step ? step.picks : []
    if (pick?.kind !== 'switch') throw new Error(JSON.stringify(step))
    expect(request.side?.pokemon[pick.slot]?.speciesForme).toBe(name)
  })
})
