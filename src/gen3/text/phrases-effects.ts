// Phrases for effects on one Pokémon (plan §5): Substitute, Leech Seed, confusion, the perish
// count, partial traps and the like as they start, act and end. Effects for one turn or one move,
// and blocks, are in `phrases-turn.ts`.
import { effectWords } from '../../script/details'
import { toID } from '@pkmn/dex'

import type { Effect } from '../../script/types'
import {
  heldEffectName,
  itemName,
  type Mon,
  moveName,
  nameAtStart,
  nameInside,
  ownerAtStart,
  speciesName,
} from './names'
import { FIELD_TEMPLATES, screenRaised } from './phrases-field'
import { isTrapping } from './phrases-hp'
import { STATUS_TEMPLATES } from './phrases-status'
import { statName } from './phrases'
import { type TypeChange, typeAdded, typeChanged } from './phrases-types'
import { ownPhrase, type Phrase, tagged } from './template'

export type Line = (who: Mon) => string

/** A line that starts with `who`'s name. */
export const start =
  (rest: string): Line =>
  (who) =>
    `${nameAtStart(who)} ${rest}`

export const EFFECT_TEMPLATES = {
  substitute: tagged('STRINGID_PKMNMADESUBSTITUTE', start('put in a substitute!')),
  // `battle_move_resolution.c`'s Stockpile line, with the count as B_BUFF1, and the line of its end
  // (`BattleScript_MoveEffectStockpileWoreOff`, #197).
  stockpiled: tagged('STRINGID_PKMNSTOCKPILED', (who: Mon, count: string) => {
    return `${nameAtStart(who)} stockpiled ${count}!`
  }),
  stockpileWoreOff: tagged('STRINGID_STOCKPILEDEFFECTWOREOFF', (who: Mon) => {
    return `${ownerAtStart(who)} stockpiled effect wore off!`
  }),
  seeded: tagged('STRINGID_PKMNSEEDED', start('was seeded!')),
  perish: tagged('STRINGID_PKMNPERISHCOUNTFELL', (who: Mon, count: string) => {
    return `${ownerAtStart(who)} perish count fell to ${count}!`
  }),
  confused: tagged('STRINGID_PKMNWASCONFUSED', start('became confused!')),
  pumped: tagged('gText_PkmnGettingPumped', start('is getting pumped!')),
  taunted: tagged('STRINGID_PKMNFELLFORTAUNT', start('fell for the taunt!')),
  encored: tagged('STRINGID_PKMNGOTENCORE', start('must do an encore!')),
  inLove: tagged('STRINGID_PKMNFELLINLOVE', start('fell in love!')),
  // `BattleScript_MoveUsedIsInLove`, with the one in love as B_ATK and the one it loves as B_SCR.
  inLoveWith: tagged('STRINGID_PKMNINLOVE', (who: Mon, love: Mon) => {
    return `${nameAtStart(who)} is in love with ${nameInside(love)}!`
  }),
  // `BattleScript_EffectLockOn` (Lock-On, Mind Reader), with the user as B_ATK and its target
  // as B_DEF.
  tookAim: tagged('STRINGID_PKMNTOOKAIM', (who: Mon, target: Mon) => {
    return `${nameAtStart(who)} took aim at ${nameInside(target)}!`
  }),
  drowsy: tagged('STRINGID_PKMNWASMADEDROWSY', start('grew drowsy!')),
  nightmare: tagged('STRINGID_PKMNFELLINTONIGHTMARE', start('began having a nightmare!')),
  cursed: tagged('STRINGID_PKMNLAIDCURSE', (user: Mon, target: Mon) => {
    return `${nameAtStart(user)} cut its own HP and put a curse on ${nameInside(target)}!`
  }),
  substituteHit: tagged('STRINGID_SUBSTITUTEDAMAGED', (who: Mon) => {
    return `The substitute took damage for ${nameInside(who)}!`
  }),
  nothing: tagged('STRINGID_BUTNOTHINGHAPPENED', () => 'But nothing happened!'),
  isConfused: tagged('STRINGID_PKMNISCONFUSED', start('is confused!')),
  substituteFaded: tagged('STRINGID_PKMNSUBSTITUTEFADED', (who: Mon) => {
    return `${ownerAtStart(who)} substitute faded!`
  }),
  confusionEnded: tagged('STRINGID_PKMNHEALEDCONFUSION', start('snapped out of its confusion!')),
  seedShed: tagged('STRINGID_PKMNSHEDLEECHSEED', start('was freed from Leech Seed!')),
  encoreEnded: tagged('STRINGID_PKMNENCOREENDED', start('ended its encore!')),
  disableEnded: tagged('STRINGID_PKMNMOVEDISABLEDNOMORE', (who: Mon) => {
    return `${ownerAtStart(who)} move is no longer disabled!`
  }),
  freed: tagged('STRINGID_PKMNFREEDFROM', (who: Mon, move: string) => {
    return `${nameAtStart(who)} was freed from ${move}!`
  }),
  tookFoe: tagged('STRINGID_PKMNTOOKFOE', start('took its attacker down with it!')),
  squeezed: tagged('STRINGID_PKMNSQUEEZEDBYBIND', (who: Mon, trapper: Mon) => {
    return `${nameAtStart(who)} was squeezed by ${nameInside(trapper)}!`
  }),
  wrapped: tagged('STRINGID_PKMNWRAPPEDBY', (who: Mon, trapper: Mon) => {
    return `${nameAtStart(who)} was wrapped by ${nameInside(trapper)}!`
  }),
  vortex: tagged('STRINGID_PKMNTRAPPEDINVORTEX', start('became trapped in the vortex!')),
  clamped: tagged('STRINGID_PKMNCLAMPED', (who: Mon, trapper: Mon) => {
    return `${nameAtStart(trapper)} clamped down on ${nameInside(who)}!`
  }),
  quicksand: tagged('STRINGID_PKMNTRAPPEDBYSANDTOMB', start('became trapped by the quicksand!')),
  // B_MSG_WRAPPED_MAGMA_STORM in `gWrappedStringIds`, with the trapped Pokémon as B_EFF (#171).
  magma: tagged('STRINGID_TRAPPEDBYSWIRLINGMAGMA', start('became trapped by swirling magma!')),
  // `BattleScript_MoveEffectSmackDown`, with the target as B_EFF (#171).
  fellDown: tagged('STRINGID_FELLSTRAIGHTDOWN', start('fell straight down!')),
  // `BattleScript_PoltergeistMessage` before the attack, with the target as B_EFF and its item as
  // B_LAST_ITEM (#171).
  poltergeist: tagged('STRINGID_ABOUTTOUSEPOLTERGEIST', (who: Mon, item: string) => {
    return `${nameAtStart(who)} is about to be attacked by its ${item}!`
  }),
  // `BattleScript_EffectMeanLook` (data/battle_scripts_1.s), with the target as B_DEF.
  cantEscape: tagged('STRINGID_TARGETCANTESCAPENOW', start('can no longer escape!')),
  // `BattleScript_EffectDisable`, with the target as B_DEF and its move as B_BUFF1.
  disabled: tagged('STRINGID_PKMNMOVEWASDISABLED', (who: Mon, move: string) => {
    return `${ownerAtStart(who)} ${move} was disabled!`
  }),
  // B_MSG_TRANSFORMED in `gTransformUsedStringIds`; B_BUFF1 is the target's species.
  transformed: tagged('STRINGID_PKMNTRANSFORMEDINTO', (who: Mon, species: string) => {
    return `${nameAtStart(who)} transformed into ${species}!`
  }),
  // `BattleScript_BattlerFormChangeWithString`, after the form change (Castform's Forecast).
  formChanged: tagged('STRINGID_PKMNTRANSFORMED', start('transformed!')),
  // Bide's second turn (`BattleScript_BideStoringEnergy`) and its third (`BattleScript_BideAttack`).
  // `BattleScript_Terastallization` says it first too, then the change with B_BUFF1 the type.
  storingEnergy: tagged('STRINGID_PKMNSTORINGENERGY', start('is storing energy!')),
  terastallized: tagged('STRINGID_PKMNTERASTALLIZEDINTO', (who: Mon, type: string) => {
    return `${nameAtStart(who)} terastallized into the ${type} type!`
  }),
  // `BattleScript_MegaEvolution` says the first line, changes the form, then the second, with
  // B_BUFF1 the new species' name. B_ATK_TRAINER_NAME is the player of the Pokémon's side.
  megaReacting: tagged(
    'STRINGID_MEGAEVOREACTING',
    (who: Mon, item: string, trainer: string) =>
      `${ownerAtStart(who)} ${item} is reacting to ${trainer}'s Mega Ring!`,
  ),
  megaEvolved: tagged('STRINGID_MEGAEVOEVOLVED', (who: Mon, species: string) => {
    return `${nameAtStart(who)} has Mega Evolved into Mega ${species}!`
  }),
  // `BattleScript_WishMegaEvolution` says it in place of the first line, for Rayquaza.
  megaWish: tagged('STRINGID_FERVENTWISHREACHED', (trainer: string, who: Mon) => {
    return `${trainer}'s fervent wish has reached ${nameInside(who)}!`
  }),
  // `BattleScript_EffectCelebrate`, after the animation. B_PLAYER_NAME is the near player's name,
  // whichever side celebrates (#131, plan D13).
  celebrated: tagged('STRINGID_CELEBRATEMESSAGE', (player: string) => {
    return `Congratulations, ${player}!`
  }),
  unleashedEnergy: tagged('STRINGID_PKMNUNLEASHEDENERGY', start('unleashed its energy!')),
  // `BattleScript_RageIsBuilding` says it after a hit raises the Attack of a Pokémon in a rage
  // (`rage.ts`); a `-start|<mon>|Rage` line says it as Rage starts.
  rageBuilding: tagged('STRINGID_PKMNRAGEBUILDING', (who: Mon) => {
    return `${ownerAtStart(who)} rage is building!`
  }),
  // B_MSG_FUTURE_SIGHT and B_MSG_DOOM_DESIRE in `gFutureMoveUsedStringIds`; the hit
  // (`BattleScript_MonTookFutureAttack`) names the move as B_BUFF1.
  foresaw: tagged('STRINGID_PKMNFORESAWATTACK', start('foresaw an attack!')),
  choseDestiny: tagged('STRINGID_PKMNCHOSEXASDESTINY', start('chose Doom Desire as its destiny!')),
  tookAttack: tagged('STRINGID_PKMNTOOKATTACK', (who: Mon, move: string) => {
    return `${nameAtStart(who)} took the ${move} attack!`
  }),
  // `BattleScript_BufferEndTurn`, as a timer ends at the turn's end; B_BUFF1 is the move (Taunt).
  bufferEnds: tagged('STRINGID_BUFFERENDS', (who: Mon, move: string) => {
    return `${ownerAtStart(who)} ${move} wore off!`
  }),
  // `BattleScript_EffectPsychUp`, with the user as B_SCR and the target as B_EFF.
  copiedStats: tagged('STRINGID_PKMNCOPIEDSTATCHANGES', (who: Mon, from: Mon) => {
    return `${nameAtStart(who)} copied ${nameInside(from)}'s stat changes!`
  }),
  // `BattleScript_EffectTrick`, with the user as B_ATK, before the two items' lines.
  switchedItems: tagged('STRINGID_PKMNSWITCHEDITEMS', start('switched items with its target!')),
  // `BattleScript_IllusionOff`, after the hit that broke the disguise (#98).
  illusionWoreOff: tagged('STRINGID_ILLUSIONWOREOFF', (who: Mon) => {
    return `${nameAtStart(who)}'s illusion wore off!`
  }),
  // `BattleScript_SnatchedMove`, with the snatcher as B_ATK and the Pokémon it robbed as B_SCR.
  snatched: tagged('STRINGID_PKMNSNATCHEDMOVE', (who: Mon, robbed: Mon) => {
    return `${nameAtStart(who)} snatched ${nameInside(robbed)}'s move!`
  }),
  // `BattleScript_EffectGuardSplit` and `BattleScript_EffectPowerSplit`, with the user as B_ATK.
  sharedGuard: tagged('STRINGID_SHAREDITSGUARD', start('shared its guard with the target!')),
  sharedPower: tagged('STRINGID_SHAREDITSPOWER', start('shared its power with the target!')),
  // `BattleScript_EffectSpeedSwap`, with the user as B_ATK; `BS_SwapStats` gives B_BUFF1 the
  // stat's name.
  switchedStat: tagged('STRINGID_ATTACKERSWITCHEDSTATWITHTARGET', (who: Mon, stat: string) => {
    return `${nameAtStart(who)} switched ${stat} with its target!`
  }),
  // `BattleScript_NeutralizingGasExits`, with no pop-up.
  neutralizingGasOver: tagged(
    'STRINGID_NEUTRALIZINGGASOVER',
    () => 'The effects of the neutralizing gas wore off!',
  ),
}

const E = EFFECT_TEMPLATES

const STARTS: Readonly<Record<string, Line>> = {
  substitute: E.substitute.render,
  leechseed: E.seeded.render,
  confusion: E.confused.render,
  focusenergy: E.pumped.render,
  taunt: E.taunted.render,
  encore: E.encored.render,
  attract: E.inLove.render,
  yawn: E.drowsy.render,
  nightmare: E.nightmare.render,
  firespin: E.vortex.render,
  whirlpool: E.vortex.render,
  sandtomb: E.quicksand.render,
  magmastorm: E.magma.render,
  smackdown: E.fellDown.render,
  // Mean Look's `-activate|<target>|trapped`, which the parser reads as a start.
  trapped: E.cantEscape.render,
  rage: E.rageBuilding.render,
  // Gen 1 and 2 log Mist as a start on its user; Gen 3 as a side start (`sideStarted`).
  mist: FIELD_TEMPLATES.mist.render,
  futuresight: E.foresaw.render,
  doomdesire: E.choseDestiny.render,
  // Gen 3 logs the sports as starts on their user; the game's line names the type they weaken.
  mudsport: FIELD_TEMPLATES.electricWeakened.render,
  watersport: FIELD_TEMPLATES.fireWeakened.render,
}

/**
 * The start lines of the partial traps that name their trapper, by the move's id, as
 * `gWrappedStringIds` keys the game's lines by the move; Fire Spin's, Whirlpool's and Sand Tomb's
 * name none and sit in `STARTS`. `scripts/gen3-traps.test.ts` ties these ids to that table.
 */
const TRAPPED_BY: Readonly<Record<string, (who: Mon, trapper: Mon) => string>> = {
  bind: E.squeezed.render,
  wrap: E.wrapped.render,
  clamp: E.clamped.render,
}

/** The start lines of the effects the protocol counts in their ID (`perish3`, `stockpile2`). */
const COUNTED_STARTS: Readonly<Partial<Record<string, (who: Mon, count: string) => string>>> = {
  perish: E.perish.render,
  stockpile: E.stockpiled.render,
}

function countedStart(who: Mon, id: string): string | undefined {
  const [, stem = '', count = ''] = /^(perish|stockpile)(\d)$/.exec(id) ?? []
  return COUNTED_STARTS[stem]?.(who, count)
}

function startText(who: Mon, id: string, source: Mon | undefined): string | undefined {
  const counted = countedStart(who, id)
  if (counted !== undefined) return counted
  if (id === 'curse') return source && E.cursed.render(source, who)
  const trapped = TRAPPED_BY[id]
  if (trapped !== undefined) return source && trapped(who, source)
  return STARTS[id]?.(who) ?? screenRaised(who.side, id)
}

/** The start lines that read the effect's detail or its cause, by the effect's id. */
const STARTS_READING: Readonly<Record<string, (who: Mon, by: Started) => string | undefined>> = {
  disable: (who, { detail }) => detail && E.disabled.render(who, moveName(detail)),
  typechange: typeChanged,
  typeadd: typeAdded,
}

/**
 * What a start line can read beside its Pokémon: `source` is the Pokémon of `[of]` (Curse's user,
 * the trapper of a partial trap), `cause` the effect of `[from]`, `detail` what the line names
 * beside the effect (Disable's move, a new type).
 */
type Started = TypeChange

/** A start listed with what it names: our line, or the game's line that leaves the detail out. */
function ownStart(who: Mon, effect: Effect, detail: string | undefined, game?: string): Phrase {
  const text = game ?? `${nameAtStart(who)} is under ${heldEffectName(effect.name)}!`
  const what = detail === undefined ? 'starting' : `starting with ${detail}`
  return ownPhrase(text, `${effectWords(effect.name)} ${what}`)
}

/**
 * An effect that starts on `who`. A line that does not read the detail lists it, so it never
 * goes unseen.
 */
export function effectStarted(who: Mon, effect: Effect, by: Started = {}): Phrase {
  const id = toID(effect.name)
  const reading = STARTS_READING[id]
  const game = reading === undefined ? startText(who, id, by.source) : reading(who, by)
  if (game === undefined) return ownStart(who, effect, by.detail)
  if (reading === undefined && by.detail !== undefined)
    return ownStart(who, effect, by.detail, game)
  return { text: game }
}

const ACTS: Readonly<Record<string, Line>> = {
  substitute: E.substituteHit.render,
  confusion: E.isConfused.render,
  destinybond: E.tookFoe.render,
  bide: E.storingEnergy.render,
  trick: E.switchedItems.render,
  switcheroo: E.switchedItems.render,
  guardsplit: E.sharedGuard.render,
  powersplit: E.sharedPower.render,
  speedswap: (who) => E.switchedStat.render(who, statName('spe')),
  // Heal Bell's shape from Gen 5 on; Gen 2 to 4 log `-cureteam`, which says the same line.
  healbell: STATUS_TEMPLATES.bell.render,
}

/** The act lines that name the Pokémon of `[of]` too, by the effect's id. */
const ACTS_WITH_SOURCE: Readonly<Record<string, (who: Mon, source: Mon) => string>> = {
  attract: E.inLoveWith.render,
  snatch: E.snatched.render,
  lockon: E.tookAim.render,
  mindreader: E.tookAim.render,
}

/** The act lines that name the item the effect names, by the effect's id. */
const ACTS_WITH_ITEM: Readonly<Record<string, (who: Mon, item: string) => string>> = {
  poltergeist: E.poltergeist.render,
}

/** What an act line can read beside its Pokémon: the Pokémon of `[of]`, the item it names. */
interface Acted {
  readonly source?: Mon | undefined
  readonly item?: string | undefined
}

/** The game's act line of `who`, if it has one for the effect `id`. */
function actText(who: Mon, id: string, { source, item }: Acted): string | undefined {
  const withSource = source && ACTS_WITH_SOURCE[id]
  if (withSource) return withSource(who, source)
  const withItem = item && ACTS_WITH_ITEM[id]
  if (withItem) return withItem(who, itemName(item))
  return ACTS[id]?.(who)
}

/** An effect that acts, with what it names beside; Splash's "nothing" names no Pokémon. */
export function effectActivated(who: Mon | undefined, effect: Effect, by: Acted = {}): Phrase {
  const id = toID(effect.name)
  if (id === 'splash') return { text: E.nothing.render() }
  const text = who && actText(who, id, by)
  if (text !== undefined) return { text }
  const name = heldEffectName(effect.name)
  const own = who === undefined ? `${name} took effect!` : `${nameAtStart(who)} used ${name}!`
  return ownPhrase(own, `${effectWords(effect.name)} acting`)
}

const ENDS: Readonly<Record<string, Line>> = {
  substitute: E.substituteFaded.render,
  confusion: E.confusionEnded.render,
  leechseed: E.seedShed.render,
  encore: E.encoreEnded.render,
  disable: E.disableEnded.render,
  bide: E.unleashedEnergy.render,
  neutralizinggas: E.neutralizingGasOver.render,
  illusion: E.illusionWoreOff.render,
  stockpile: E.stockpileWoreOff.render,
}

/** The end lines that name the effect's move, by the effect's id. */
const ENDS_NAMING_MOVE: Readonly<Record<string, (who: Mon, move: string) => string>> = {
  futuresight: E.tookAttack.render,
  doomdesire: E.tookAttack.render,
  taunt: E.bufferEnds.render,
}

export function effectEnded(who: Mon, effect: Effect): Phrase {
  const namingMove = isTrapping(effect.name) ? E.freed.render : ENDS_NAMING_MOVE[toID(effect.name)]
  const text = namingMove ? namingMove(who, moveName(effect.name)) : ENDS[toID(effect.name)]?.(who)
  if (text !== undefined) return { text }
  const own = `${ownerAtStart(who)} ${heldEffectName(effect.name)} wore off!`
  return ownPhrase(own, `${effectWords(effect.name)} ending`)
}

/** `who`'s rage builds as a hit raises its Attack. */
export const rageBuilding = (who: Mon) => E.rageBuilding.render(who)

/** `who` took the stat stages of `from` (Psych Up). */
export const copiedStats = (who: Mon, from: Mon) => E.copiedStats.render(who, from)

/** `who` turned into the species `species`, by the expansion's name for it. */
export const transformed = (who: Mon, species: string) =>
  E.transformed.render(who, speciesName(species))

/** Celebrate's line, which names the near player `player`. */
export const celebrated = (player: string) => E.celebrated.render(player)

/** `who` took another form of its species. */
export const formChanged = (who: Mon) => E.formChanged.render(who)

/** The two lines of `who`'s Terastallization into `type`, in the order the game says them. */
export const terastallizing = (who: Mon, type: string): readonly [string, string] => [
  E.storingEnergy.render(who),
  E.terastallized.render(who, type),
]

/**
 * The two lines of `who`'s Mega Evolution into `species` by `item`, held by `trainer`'s side, in
 * the order the game says them. With no stone (Rayquaza) the wish takes the first line's place.
 */
export const megaEvolving = (
  who: Mon,
  item: string | undefined,
  trainer: string,
  species: string,
): readonly [string, string] => [
  item === undefined
    ? E.megaWish.render(trainer, who)
    : E.megaReacting.render(who, itemName(item), trainer),
  E.megaEvolved.render(who, speciesName(species)),
]
