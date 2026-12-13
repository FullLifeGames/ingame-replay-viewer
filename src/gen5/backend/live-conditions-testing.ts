// A battle of @pkmn/sim in which the foe's Shuckle taunts the player's Blissey, gives it an Encore
// and wraps it, for the specs of the condition turn check (#202): the live page's and the one on
// the generated numbers.
import { LiveGame, setOf } from './live-testing.ts'

/** What Shuckle does in each turn, by its move's place: Taunt, Encore and Wrap, and a Splash in
 * every turn between. */
export const CONDITION_TURNS = [1, 4, 4, 4, 2, 4, 4, 4, 3, 4, 4, 4, 4, 4, 4, 4]

/** The battle as Blissey's player sees it, each of its requests answered by the first move that is
 * free, up to the turn after the last of CONDITION_TURNS. */
export function conditionGame(): LiveGame {
  const game = new LiveGame({
    p1: [setOf('Blissey', ['Growl', 'Pound', 'Soft-Boiled', 'Sing'], { ability: 'Natural Cure' })],
    p2: [setOf('Shuckle', ['Taunt', 'Encore', 'Wrap', 'Splash'], { ability: 'Sturdy' })],
  })
  const play = (far: string) => {
    game.battle.choose('p1', 'default')
    game.battle.choose('p2', far)
    game.battle.sendUpdates()
  }
  play('default')
  for (const move of CONDITION_TURNS) play(`move ${String(move)}`)
  return game
}
