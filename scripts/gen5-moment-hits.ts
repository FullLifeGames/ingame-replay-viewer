// The hits scene of the moment script (#107, lane plan D14): a turn written by hand for the leads
// of the test replay gen5ou-2718717830, Politoed on the near side and Darmanitan on the far one.
// Darmanitan's Grass Knot hits Politoed super effectively and critically, Politoed's Focus Blast
// misses, and Politoed's Leftovers heal it at the turn's end. `handLog` is the one rule of every
// hand scene: the log keeps the test replay's lines before its first turn, so the parties, the
// names and their fallbacks stay the replay's, and the hand turns follow (here they reveal
// Politoed's Leftovers; gen5-moment-switches.ts holds the switches scene's). A scene with teams of
// its own (#162) writes its start in its turns. The start names the format, so the test replay's ID
// then picks the background among that format's places.

/** The hand turn, in the order Showdown writes its lines. */
export const HITS_TURN: readonly string[] = [
  '|turn|1',
  '|move|p2a: Darmanitan|Grass Knot|p1a: Politoed',
  '|-supereffective|p1a: Politoed',
  '|-crit|p1a: Politoed',
  '|-damage|p1a: Politoed|38/100',
  '|move|p1a: Politoed|Focus Blast|p2a: Darmanitan|[miss]',
  '|-miss|p1a: Politoed|p2a: Darmanitan',
  '|',
  '|-heal|p1a: Politoed|44/100|[from] item: Leftovers',
  '|upkeep',
]

/** Whether hand turns bring their own start (a `|start` line): then they are the whole log, and
 * the test replay gives its ID alone, which picks the background among the places of the start's
 * format. */
export const ownStart = (turns: readonly string[]): boolean => turns.includes('|start')

/** `log`'s lines before its first `|turn|` line, then the hand turns; turns of their own start
 * (`ownStart`) are the whole log. */
export function handLog(log: string, turns: readonly string[]): string {
  if (ownStart(turns)) return `${turns.join('\n')}\n`
  const lines = log.split('\n')
  const turn = lines.findIndex((line) => line.startsWith('|turn|'))
  if (turn < 0) throw new Error('the log has no |turn| line')
  return `${[...lines.slice(0, turn), ...turns].join('\n')}\n`
}

/** One side of a hand scene's own start: the trainer's name, the avatar that gives the far
 * trainer's class, and the team as Showdown's details, such as `Muk, F`, the lead first. */
interface HandSide {
  readonly name: string
  readonly avatar: string
  readonly team: readonly string[]
}

/** A Pokémon's name in a hand scene: its species, the details' first field. */
const handName = (details: string): string => details.split(',')[0] ?? details

/** The start of a Gen 5 single, or with `leads` 2 of a double, for two hand sides, as Showdown
 * writes it: the players, the format, Team Preview, the team sizes and each side's leads at full
 * HP, the left one first. */
export function handStart(near: HandSide, far: HandSide, leads: 1 | 2 = 1): string[] {
  const sides = [
    ['p1', near],
    ['p2', far],
  ] as const
  const lead = (id: string, side: HandSide) =>
    side.team.slice(0, leads).map((details, at) => {
      const place = at === 0 ? 'a' : 'b'
      return `|switch|${id}${place}: ${handName(details)}|${details}|100/100`
    })
  return [
    `|gametype|${leads === 2 ? 'doubles' : 'singles'}`,
    ...sides.map(([id, side]) => `|player|${id}|${side.name}|${side.avatar}|`),
    '|gen|5',
    leads === 2 ? '|tier|[Gen 5] Doubles OU' : '|tier|[Gen 5] OU',
    '|rule|HP Percentage Mod: HP is shown in percentages',
    '|clearpoke',
    ...sides.flatMap(([id, side]) => side.team.map((details) => `|poke|${id}|${details}|`)),
    '|teampreview',
    ...sides.map(([id, side]) => `|teamsize|${id}|${String(side.team.length)}`),
    '|start',
    ...sides.flatMap(([id, side]) => lead(id, side)),
  ]
}
