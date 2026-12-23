// The hand-made battles `looks` and `looks-single` (#227, #228): invented battle logs for what no
// test replay holds, translated like a replay. `looks` is a double with the Primal Reversions, both
// Ultra Bursts, the Tera formes of Ogerpon and Terapagos, a Gem, a weakening berry, Booster Energy,
// Dream Eater on a Pokémon that is awake, a Prankster move at a Dark Pokémon beside a Sap Sipper and
// two Wish users. `looks-single` holds Power Construct and a hit that strong winds weaken. A form
// that stays leaves the field and comes back. src/gen3/ imports without file extensions, so this
// module loads through Vite's module runner (rom-shot-stream.ts, wasm-jump-plan.ts).
import { buildGen3Stream } from '../src/gen3/backend.ts'
import { buildBattleScript } from '../src/script/build.ts'
import { LOOKS, LOOKS_SINGLE } from './wasm-looks-name.ts'

const head = (doubles: boolean, size: number): string[] => [
  '|gen|9',
  ...(doubles ? ['|gametype|doubles'] : []),
  '|player|p1|Ann|brendan|',
  '|player|p2|Bob|red|',
  `|teamsize|p1|${String(size)}`,
  `|teamsize|p2|${String(size)}`,
  '|start',
]

const enter = (at: string, species: string, details = 'L50', hp = '100/100'): string =>
  `|switch|${at}: ${species.split('-')[0] ?? species}|${species}, ${details}|${hp}`

const move = (user: string, name: string, target: string): string =>
  `|move|${user}|${name}|${target}`

const [GROUDON, NECROZMA, OGERPON] = ['p1a: Groudon', 'p1b: Necrozma', 'p1a: Ogerpon']
const [KYOGRE, TERAPAGOS, TYRANITAR] = ['p2a: Kyogre', 'p2b: Terapagos', 'p2b: Tyranitar']

const LEADS: readonly string[] = [
  enter('p1a', 'Groudon'),
  enter('p1b', 'Necrozma-Dusk-Mane'),
  enter('p2a', 'Kyogre'),
  enter('p2b', 'Terapagos'),
  '|-activate|p2b: Terapagos|ability: Tera Shift',
  '|detailschange|p2b: Terapagos|Terapagos-Terastal, L50',
  '|-heal|p2b: Terapagos|100/100|[silent]',
  '|detailschange|p1a: Groudon|Groudon-Primal, L50',
  '|-primal|p1a: Groudon',
  '|detailschange|p2a: Kyogre|Kyogre-Primal, L50',
  '|-primal|p2a: Kyogre',
  '|turn|1',
]

const BURST: readonly string[] = [
  `|detailschange|${NECROZMA}|Necrozma-Ultra, L50`,
  `|-burst|${NECROZMA}|Necrozma-Dusk-Mane|Ultranecrozium Z`,
  move(GROUDON, 'Protect', GROUDON),
  `|-singleturn|${GROUDON}|Protect`,
  '|turn|2',
]

// Terapagos takes its Stellar form, then Ogerpon comes in and takes its Water form.
const TERA: readonly string[] = [
  `|-terastallize|${TERAPAGOS}|Stellar`,
  `|detailschange|${TERAPAGOS}|Terapagos-Stellar, L50, tera:Stellar`,
  enter('p1a', 'Ogerpon', 'L50, F'),
  `|-terastallize|${OGERPON}|Water`,
  `|detailschange|${OGERPON}|Ogerpon-Wellspring-Tera, L50, F, tera:Water`,
  move(OGERPON, 'Ivy Cudgel', KYOGRE),
  '|-damage|p2a: Kyogre|60/100',
  '|turn|3',
]

const AWAY: readonly string[] = [
  enter('p1a', 'Groudon-Primal'),
  enter('p1b', 'Whimsicott', 'L50, M'),
  enter('p2a', 'Azumarill', 'L50, M'),
  enter('p2b', 'Tyranitar', 'L50, M'),
  '|turn|4',
]

const COTTON: readonly string[] = [
  `${move('p1b: Whimsicott', 'Cotton Spore', 'p2a: Azumarill')}|[spread] `,
  '|-immune|p2a: Azumarill|[from] ability: Sap Sipper',
  `|-immune|${TYRANITAR}`,
  move(TYRANITAR, 'Crunch', GROUDON),
  `|-enditem|${TYRANITAR}|Dark Gem|[from] gem|[move] Crunch`,
  '|-damage|p1a: Groudon|70/100',
  move(GROUDON, 'Brick Break', TYRANITAR),
  `|-supereffective|${TYRANITAR}`,
  `|-enditem|${TYRANITAR}|Chople Berry|[eat]`,
  `|-enditem|${TYRANITAR}|Chople Berry|[weaken]`,
  `|-damage|${TYRANITAR}|40/100`,
  '|turn|5',
]

const BOOSTER: readonly string[] = [
  enter('p1b', 'Flutter Mane'),
  '|-enditem|p1b: Flutter Mane|Booster Energy',
  '|-activate|p1b: Flutter Mane|ability: Protosynthesis|[fromitem]',
  '|-start|p1b: Flutter Mane|protosynthesisspe',
  enter('p1a', 'Hypno', 'L50, M'),
  '|turn|6',
  move('p1a: Hypno', 'Dream Eater', 'p2a: Azumarill'),
  '|-immune|p2a: Azumarill',
  '|turn|7',
]

const WISHES: readonly string[] = [
  enter('p2a', 'Umbreon', 'L50, M', '50/100'),
  enter('p2b', 'Blissey', 'L50, F', '50/100'),
  '|turn|8',
  move('p2a: Umbreon', 'Wish', 'p2a: Umbreon'),
  move('p2b: Blissey', 'Wish', 'p2b: Blissey'),
  '|turn|9',
  '|-heal|p2a: Umbreon|100/100|[from] move: Wish|[wisher] Umbreon',
  '|-heal|p2b: Blissey|100/100|[from] move: Wish|[wisher] Blissey',
  '|turn|10',
]

const BACK: readonly string[] = [
  enter('p1a', 'Ogerpon-Wellspring-Tera', 'L50, F, tera:Water'),
  enter('p1b', 'Necrozma-Ultra'),
  enter('p2a', 'Kyogre-Primal', 'L50', '60/100'),
  enter('p2b', 'Terapagos-Stellar', 'L50, tera:Stellar'),
  '|turn|11',
  '|win|Ann',
]

const DOUBLE = [...head(true, 6), ...LEADS, ...BURST, ...TERA, ...AWAY, ...COTTON]
const LOOKS_LOG = [...DOUBLE, ...BOOSTER, ...WISHES, ...BACK]

const ZYGARDE = 'p1a: Zygarde'

const SINGLE_LOG: readonly string[] = [
  ...head(false, 2),
  enter('p1a', 'Zygarde', 'L70'),
  enter('p2a', 'Tyranitar', 'L70, M'),
  '|turn|1',
  move('p2a: Tyranitar', 'Crunch', ZYGARDE),
  `|-damage|${ZYGARDE}|40/100`,
  `|-activate|${ZYGARDE}|ability: Power Construct`,
  `|detailschange|${ZYGARDE}|Zygarde-Complete, L70`,
  `|-heal|${ZYGARDE}|64/100|[silent]`,
  '|turn|2',
  enter('p1a', 'Dugtrio', 'L70, M'),
  enter('p2a', 'Rayquaza', 'L70'),
  '|turn|3',
  '|detailschange|p2a: Rayquaza|Rayquaza-Mega, L70',
  '|-mega|p2a: Rayquaza|Rayquaza|',
  '|-weather|DeltaStream|[from] ability: Delta Stream|[of] p2a: Rayquaza',
  move('p1a: Dugtrio', 'Rock Slide', 'p2a: Rayquaza'),
  '|-fieldactivate|Delta Stream',
  '|-damage|p2a: Rayquaza|70/100',
  '|turn|4',
  enter('p1a', 'Zygarde-Complete', 'L70', '64/100'),
  '|turn|5',
  '|win|Ann',
]

const LOGS: Readonly<Record<string, readonly string[]>> = {
  [LOOKS]: LOOKS_LOG,
  [LOOKS_SINGLE]: SINGLE_LOG,
}

/** The stream of the hand-made battle `name`, or undefined for another name. */
export function looksBytes(name: string): Uint8Array | undefined {
  const log = LOGS[name]
  if (log === undefined) return undefined
  return buildGen3Stream(buildBattleScript(`${log.join('\n')}\n`), { id: name }).bytes
}

/** The battle script and the stream of a hand-made battle, for its spec. */
export function looksOf(name: string) {
  const script = buildBattleScript(`${(LOGS[name] ?? []).join('\n')}\n`)
  return { script, stream: buildGen3Stream(script, { id: name }) }
}
