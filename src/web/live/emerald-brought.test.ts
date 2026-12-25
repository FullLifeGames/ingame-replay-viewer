// A battle that the player brings part of the team to (#251): the game's party holds the brought
// Pokémon alone, so a slot of the party is not a place in the team. A switch picked in the game
// names the right Pokémon to Showdown, which the simulator takes.
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { emeraldPage } from './emerald-testing'

const SIX = ['Blissey', 'Scizor', 'Snorlax', 'Gengar', 'Lucario', 'Garchomp']
const team = () => SIX.map((name) => setOf(name, ['Splash']))

/** Alice's page at its first menu after her pick at Team Preview, `preview`. */
function begun(format: string, preview: string, foe: string) {
  const page = emeraldPage(new Gen9Game({ p1: team(), p2: team() }, format))
  page.live.picked(page.game.channel)
  page.play(preview, foe)
  page.opens(1)
  return page
}

/** The species that stand on the player's side, the left first. */
const inFront = ({ battle }: ReturnType<typeof begun>) =>
  battle.live.p1.request?.side?.pokemon
    .filter(({ active }) => active)
    .map(({ speciesForme }) => speciesForme)

describe('a battle that brings part of the team (#251)', () => {
  // Scene: Battle Stadium Singles. Alice brings Garchomp in front with Scizor and Snorlax. The
  // party holds Scizor, Snorlax and Garchomp, in the order of the team.
  it('plays three of six, and a switch names the picked Pokémon', () => {
    const page = begun('gen9bssregi', 'team 623', 'team 123')
    page.picks('switch', 1)
    expect(page.chosen).toEqual([{ press: 1, choice: `switch 3|${page.rqid()}` }])
    page.play('switch 3', 'move 1')
    expect(inFront(page)).toEqual(['Snorlax'])
  })

  // Scene: a 1v1 battle shows the team at Team Preview and brings one.
  it('starts a battle that brings one Pokémon', () => {
    const page = begun('gen91v1', 'team 2', 'team 1')
    expect(page.game.lastOps()).toContain('choose')
    page.picks('move', 0)
    expect(page.chosen).toEqual([{ press: 1, choice: `move 1|${page.rqid()}` }])
  })

  // Scene: VGC. Alice brings Garchomp and Scizor in front, Snorlax and Gengar behind, and leaves
  // the first of her team out. The party holds Scizor, Snorlax, Gengar and Garchomp.
  it('plays four of six without the first of the team, and each switch names its Pokémon', () => {
    const page = begun('gen9vgc2025regi', 'team 6234', 'team 1234')
    page.picks('switch', 1)
    page.opens(2)
    page.picks('switch', 2)
    expect(page.chosen).toEqual([{ press: 1, choice: `switch 3, switch 4|${page.rqid()}` }])
    page.play('switch 3, switch 4', 'move 1, move 1')
    expect(inFront(page)).toEqual(['Snorlax', 'Gengar'])
  })
})
