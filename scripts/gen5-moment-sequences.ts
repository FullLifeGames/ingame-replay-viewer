// The sequences scene of the moment script (#142, plan §3): hand turns written after the start of
// the test replay gen5ou-2718717830, whose leads are Politoed on the near side and Darmanitan on
// the far one; Politoed's Drizzle keeps the rain up until Ninetales' Drought brings the sun. The
// scene holds each sequence #142 plays as the server does, with that team's own Pokémon alone.
// 142-2's turns: turn 1, Politoed's Scald and Darmanitan's Rock Slide, so the action menu's first
// move is one the log names; turn 2, Politoed goes back for Scizor; turn 3, Scizor's U-turn
// sends Ferrothorn in with the went-back line and U-turn's effect; turn 4, Darmanitan's Fire Blast
// knocks Ferrothorn out (the faint's line, then the fall), and Thundurus comes in; turn 5,
// Thundurus' Volt Switch brings Scizor back; turn 6, Blissey comes in for Darmanitan and Scizor's
// Swords Dance raises its Attack; turn 7, Scizor's Baton Pass sends Tentacruel in with no recall
// line; turn 8, Tentacruel's Toxic badly poisons Blissey; turn 9, Blissey goes back for Ninetales
// and Natural Cure cures it after the recall; turn 10, Ninetales' Roar drags Politoed in after
// Roar's look. Every line plays through the backend as buildGen5Replay writes it.

/** A turn's close in the rain, which Black 2 shows nothing for, and in the sun. */
const RAIN = ['|', '|-weather|RainDance|[upkeep]'] as const
const SUN = ['|', '|-weather|SunnyDay|[upkeep]'] as const

/** The hand turns, in the order Showdown writes their lines. */
export const SEQUENCES_TURNS: readonly string[] = [
  '|turn|1',
  '|move|p1a: Politoed|Scald|p2a: Darmanitan',
  '|-supereffective|p2a: Darmanitan',
  '|-damage|p2a: Darmanitan|60/100',
  '|move|p2a: Darmanitan|Rock Slide|p1a: Politoed',
  '|-damage|p1a: Politoed|80/100',
  ...RAIN,
  '|upkeep',
  '|turn|2',
  '|switch|p1a: Scizor|Scizor, F|100/100',
  '|move|p2a: Darmanitan|Rock Slide|p1a: Scizor',
  '|-damage|p1a: Scizor|88/100',
  ...RAIN,
  '|upkeep',
  '|turn|3',
  '|move|p2a: Darmanitan|Rock Slide|p1a: Scizor',
  '|-damage|p1a: Scizor|76/100',
  '|move|p1a: Scizor|U-turn|p2a: Darmanitan',
  '|-damage|p2a: Darmanitan|45/100',
  '|switch|p1a: Ferrothorn|Ferrothorn, F, shiny|100/100|[from] U-turn',
  ...RAIN,
  '|upkeep',
  '|turn|4',
  '|move|p2a: Darmanitan|Fire Blast|p1a: Ferrothorn',
  '|-supereffective|p1a: Ferrothorn',
  '|-damage|p1a: Ferrothorn|0 fnt',
  '|faint|p1a: Ferrothorn',
  ...RAIN,
  '|upkeep',
  '|switch|p1a: Thundurus|Thundurus-Therian, M|100/100',
  '|turn|5',
  '|move|p1a: Thundurus|Volt Switch|p2a: Darmanitan',
  '|-damage|p2a: Darmanitan|25/100',
  '|switch|p1a: Scizor|Scizor, F|76/100|[from] Volt Switch',
  '|move|p2a: Darmanitan|Rock Slide|p1a: Scizor',
  '|-damage|p1a: Scizor|64/100',
  ...RAIN,
  '|upkeep',
  '|turn|6',
  '|switch|p2a: Blissey|Blissey, F|100/100',
  '|move|p1a: Scizor|Swords Dance|p1a: Scizor',
  '|-boost|p1a: Scizor|atk|2',
  ...RAIN,
  '|upkeep',
  '|turn|7',
  '|move|p1a: Scizor|Baton Pass|p1a: Scizor',
  '|switch|p1a: Tentacruel|Tentacruel, F|100/100|[from] Baton Pass',
  '|move|p2a: Blissey|Seismic Toss|p1a: Tentacruel',
  '|-damage|p1a: Tentacruel|70/100',
  ...RAIN,
  '|-heal|p1a: Tentacruel|76/100|[from] ability: Rain Dish',
  '|-heal|p1a: Tentacruel|82/100|[from] item: Black Sludge',
  '|upkeep',
  '|turn|8',
  '|move|p1a: Tentacruel|Toxic|p2a: Blissey',
  '|-status|p2a: Blissey|tox',
  '|move|p2a: Blissey|Seismic Toss|p1a: Tentacruel',
  '|-damage|p1a: Tentacruel|52/100',
  ...RAIN,
  '|-heal|p1a: Tentacruel|58/100|[from] ability: Rain Dish',
  '|-heal|p1a: Tentacruel|64/100|[from] item: Black Sludge',
  '|-damage|p2a: Blissey|94/100 tox|[from] psn',
  '|upkeep',
  '|turn|9',
  '|-curestatus|p2a: Blissey|tox|[from] ability: Natural Cure|[silent]',
  '|switch|p2a: Ninetales|Ninetales, M|100/100',
  '|-weather|SunnyDay|[from] ability: Drought|[of] p2a: Ninetales',
  '|move|p1a: Tentacruel|Surf|p2a: Ninetales',
  '|-supereffective|p2a: Ninetales',
  '|-damage|p2a: Ninetales|55/100',
  ...SUN,
  '|-heal|p1a: Tentacruel|70/100|[from] item: Black Sludge',
  '|upkeep',
  '|turn|10',
  '|move|p1a: Tentacruel|Surf|p2a: Ninetales',
  '|-supereffective|p2a: Ninetales',
  '|-damage|p2a: Ninetales|10/100',
  '|move|p2a: Ninetales|Roar|p1a: Tentacruel',
  '|drag|p1a: Politoed|Politoed, M|80/100',
  '|-weather|RainDance|[from] ability: Drizzle|[of] p1a: Politoed',
]
