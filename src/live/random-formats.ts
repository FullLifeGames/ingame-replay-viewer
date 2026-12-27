// The random formats that live play holds (#258, D9, and Gen 8's Random Battle of #259): Emerald's
// page plays these without Team Preview, and the add-on offers it in them. This list is the one
// place that knows them, and the spec holds each entry against the simulator's rules: six members,
// Species Clause, Illusion Level Mod, singles or doubles. A format that the server adds stays out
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
export const RANDOM_FORMATS = [
  'gen9randombattle',
  'gen9unratedrandombattle',
  'gen9randombattleblitz',
  'gen9randomdoublesbattle',
  'gen8randombattle',
] as const

/** Whether live play holds the random format with this ID. */
export const playsRandom = (format: string): boolean =>
  (RANDOM_FORMATS as readonly string[]).includes(format)
