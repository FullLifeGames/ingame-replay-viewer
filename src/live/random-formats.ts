// The random formats that live play holds, by the game whose page plays them without Team Preview:
// Emerald's (#258, D9, and Gen 8's Random Battle of #259) and Black 2's (#269). These lists are the
// one place that knows them, and the spec holds each entry against the simulator's rules: six
// members, Species Clause, Illusion Level Mod, singles or doubles. Gen 5's names no Species Clause;
// the server's generator draws no two of one species there. A format that the server adds stays out
// until it stands here.
//
// What stays out of the server's random formats, by reason:
// - Four players (Free-For-All, Multi): the game plays two.
// - Nine Pokémon (9 for 9): a party holds six.
// - A mod or rules of its own (Champions, Shared Power, Mayhem, Touhoumons, Pet Mods, Mix and Mega,
//   Random Roulette, ChatBats, Super Staff Bros): no spec plays them, and @pkmn/sim lacks the
//   Champions ones.
// - Other species or sets than the rules above check (Hackmons Cup, Challenge Cup, Draft Factory,
//   Broken Cup).
// - The same mechanics, never played in the module (Monotype, which lacks Species Clause, Baby, and
//   Gen 8's BDSP, which has no Dynamax either).
// - Gen 8's Battle Factory, BSS Factory and Hackmons Cup: other teams than the rules above check.
export const RANDOM_FORMATS = {
  emerald: [
    'gen9randombattle',
    'gen9unratedrandombattle',
    'gen9randombattleblitz',
    'gen9randomdoublesbattle',
    'gen8randombattle',
  ],
  black2: ['gen5randombattle'],
} as const

/** A game whose page plays live. */
type RandomGame = keyof typeof RANDOM_FORMATS

const GAMES = Object.keys(RANDOM_FORMATS) as RandomGame[]

/** The game whose page plays the random format with this ID, or undefined for any other format. */
export const randomGame = (format: string): RandomGame | undefined =>
  GAMES.find((game) => (RANDOM_FORMATS[game] as readonly string[]).includes(format))

/** Whether live play holds the random format with this ID in either game, so that no player brings
 * a team. */
export const playsRandom = (format: string): boolean => randomGame(format) !== undefined
