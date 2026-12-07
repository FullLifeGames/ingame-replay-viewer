// Phrases for the battle around the Pokémon (plan §5): the intro, switches, weather, conditions on
// one side or the whole field, and the end. The near player is "you" (D8: the win line is ours).
import { effectWords } from '../../script/details'
import type { WeatherName } from '@pkmn/client'
import { toID } from '@pkmn/dex'

import type { Effect, Side } from '../../script/types'
import { type Fitted, fitCharset } from './charset'
import {
  held,
  heldEffectName,
  type Mon,
  moveName,
  nameAtStart,
  teamAtStart,
  teamInside,
} from './names'
import { GMAX_SIDE_ENDS, GMAX_SIDE_STARTS } from './phrases-gmax'
import { ownPhrase, type Phrase, tagged } from './template'

type Phase = 'start' | 'upkeep' | 'end'

export const FIELD_TEMPLATES = {
  challenged: tagged('sText_LinkTrainerWantsToBattle', (far: string) => {
    return `You are challenged by ${far}!`
  }),
  sentOut: tagged('sText_LinkTrainerSentOutPkmn', (far: string, mon: string) => {
    return `${far} sent out ${mon}!`
  }),
  sentOutTwo: tagged('sText_LinkTrainerSentOutTwoPkmn', (far: string, a: string, b: string) => {
    return `${far} sent out ${a} and ${b}!`
  }),
  go: tagged('sText_GoPkmn2', (mon: string) => `Go! ${mon}!`),
  goTwo: tagged('sText_GoTwoPkmn', (a: string, b: string) => `Go! ${a} and ${b}!`),
  comeBack: tagged('sText_PkmnComeBack', (mon: string) => `${mon}, come back!`),
  withdrew: tagged('sText_LinkTrainer1WithdrewPkmn', (far: string, mon: string) => {
    return `${far} withdrew ${mon}!`
  }),
  dragged: tagged(
    'STRINGID_PKMNWASDRAGGEDOUT',
    (who: Mon) => `${nameAtStart(who)} was dragged out!`,
  ),
  rainStart: tagged('STRINGID_STARTEDTORAIN', () => 'It started to rain!'),
  sandStart: tagged('STRINGID_SANDSTORMBREWED', () => 'A sandstorm kicked up!'),
  sunStart: tagged('STRINGID_SUNLIGHTGOTBRIGHT', () => 'The sunlight turned harsh!'),
  hailStart: tagged('STRINGID_STARTEDHAIL', () => 'It started to hail!'),
  snowStart: tagged('STRINGID_STARTEDSNOW', () => 'It started to snow!'),
  rainUpkeep: tagged('STRINGID_RAINCONTINUES', () => 'Rain continues to fall.'),
  sandUpkeep: tagged('STRINGID_SANDSTORMRAGES', () => 'The sandstorm is raging.'),
  sunUpkeep: tagged('STRINGID_SUNLIGHTSTRONG', () => 'The sunlight is strong.'),
  hailUpkeep: tagged('STRINGID_HAILCONTINUES', () => 'The hail is crashing down.'),
  snowUpkeep: tagged('STRINGID_SNOWCONTINUES', () => 'Snow continues to fall.'),
  rainEnd: tagged('STRINGID_RAINSTOPPED', () => 'The rain stopped.'),
  sandEnd: tagged('STRINGID_SANDSTORMSUBSIDED', () => 'The sandstorm subsided.'),
  sunEnd: tagged('STRINGID_SUNLIGHTFADED', () => 'The sunlight faded.'),
  hailEnd: tagged('STRINGID_HAILSTOPPED', () => 'The hail stopped.'),
  snowEnd: tagged('STRINGID_SNOWSTOPPED', () => 'The snow stopped.'),
  electricWeakened: tagged(
    'STRINGID_ELECTRICITYWEAKENED',
    () => "Electricity's power was weakened!",
  ),
  fireWeakened: tagged('STRINGID_FIREWEAKENED', () => "Fire's power was weakened!"),
  spikes: tagged('STRINGID_SPIKESSCATTERED', (team: string) => {
    return `Spikes were scattered on the ground all around ${team} side!`
  }),
  reflect: tagged('STRINGID_PKMNRAISEDDEF', (team: string) => {
    return `Reflect made ${team} side stronger against physical moves!`
  }),
  lightScreen: tagged('STRINGID_PKMNRAISEDSPDEF', (team: string) => {
    return `Light Screen made ${team} side stronger against special moves!`
  }),
  auroraVeil: tagged('STRINGID_PKMNAURORAVEIL', (team: string) => {
    return `Aurora Veil made ${team} side stronger against physical and special moves!`
  }),
  safeguard: tagged('STRINGID_PKMNCOVEREDBYVEIL', (Team: string) => {
    return `${Team} side became cloaked in a mystical veil!`
  }),
  // B_MSG_SET_MIST in `gMistUsedStringIds` (`BattleScript_EffectMist`), with the user as B_ATK.
  mist: tagged('gText_PkmnShroudedInMist', (who: Mon) => {
    return `${nameAtStart(who)} surrounds itself with a protective mist!`
  }),
  tailwind: tagged('STRINGID_TAILWINDBLEW', (team: string) => {
    return `A tailwind started blowing on ${team} side!`
  }),
  stealthRock: tagged('STRINGID_POINTEDSTONESFLOAT', (team: string) => {
    return `Pointed stones float in the air on ${team} side!`
  }),
  toxicSpikes: tagged('STRINGID_POISONSPIKESSCATTERED', (team: string) => {
    return `Toxic spikes were scattered on the ground all around ${team} side!`
  }),
  spikesGone: tagged('STRINGID_PKMNBLEWAWAYSPIKES', (who: Mon) => {
    return `${nameAtStart(who)} blew away Spikes!`
  }),
  // Gen 4's line for Rapid Spin, kept in the pinned file "Not in gen 5+", as Spikes' above.
  stealthRockGone: tagged('STRINGID_PKMNBLEWAWAYSTEALTHROCK', (who: Mon) => {
    return `${nameAtStart(who)} blew away Stealth Rock!`
  }),
  toxicSpikesGone: tagged('STRINGID_PKMNBLEWAWAYTOXICSPIKES', (who: Mon) => {
    return `${nameAtStart(who)} blew away Toxic Spikes!`
  }),
  // A Poison-type Pokémon of the side takes them up as it comes in; B_EFF is that Pokémon.
  toxicSpikesAbsorbed: tagged('STRINGID_TOXICSPIKESABSORBED', (team: string) => {
    return `The toxic spikes disappeared from the ground around ${team} side!`
  }),
  stealthRockCleared: tagged('STRINGID_STEALTHROCKDISAPPEAREDFROMTEAM', (team: string) => {
    return `The pointed stones disappeared from ${team} side!`
  }),
  reflectGone: tagged(
    'STRINGID_REFLECTWOREOFF',
    (Team: string) => `${Team} side's Reflect wore off!`,
  ),
  lightScreenGone: tagged('STRINGID_LIGHTSCREENWOREOFF', (Team: string) => {
    return `${Team} side's Light Screen wore off!`
  }),
  safeguardGone: tagged('STRINGID_PKMNSAFEGUARDEXPIRED', (Team: string) => {
    return `${Team} side is no longer protected by the mystical veil!`
  }),
  // `BattleScript_TailwindEnds`.
  tailwindEnds: tagged('STRINGID_TAILWINDENDS', (Team: string) => {
    return `${Team} side's tailwind petered out!`
  }),
  // `BattleScript_SideStatusWoreOff`, as a side's timer ends a screen; B_BUFF1 is the move.
  woreOff: tagged('STRINGID_PKMNSXWOREOFF', (Team: string, condition: string) => {
    return `${Team} side's ${condition} wore off!`
  }),
  perishSong: tagged('STRINGID_FAINTINTHREE', () => {
    return 'All Pokémon that heard the song will faint in three turns!'
  }),
  electricTerrain: tagged('STRINGID_TERRAINBECOMESELECTRIC', () => {
    return 'An electric current ran across the battlefield!'
  }),
  grassyTerrain: tagged('STRINGID_TERRAINBECOMESGRASSY', () => {
    return 'Grass grew to cover the battlefield!'
  }),
  mistyTerrain: tagged(
    'STRINGID_TERRAINBECOMESMISTY',
    () => 'Mist swirled around the battlefield!',
  ),
  psychicTerrain: tagged('STRINGID_TERRAINBECOMESPSYCHIC', () => 'The battlefield got weird!'),
  electricTerrainEnd: tagged('STRINGID_ELECTRICTERRAINENDS', () => {
    return 'The electricity disappeared from the battlefield.'
  }),
  grassyTerrainEnd: tagged('STRINGID_GRASSYTERRAINENDS', () => {
    return 'The grass disappeared from the battlefield.'
  }),
  mistyTerrainEnd: tagged('STRINGID_MISTYTERRAINENDS', () => {
    return 'The mist disappeared from the battlefield.'
  }),
  psychicTerrainEnd: tagged('STRINGID_PSYCHICTERRAINENDS', () => {
    return 'The weirdness disappeared from the battlefield!'
  }),
  // `gTerrainPreventsStringIds` and the scripts of each terrain's block (#171), with the Pokémon
  // the terrain keeps the move off as B_DEF or B_SCR.
  mistyTerrainBlock: tagged(
    'STRINGID_MISTYTERRAINPREVENTS',
    (who: Mon) => `${nameAtStart(who)} surrounds itself with a protective mist!`,
  ),
  electricTerrainBlock: tagged(
    'STRINGID_ELECTRICTERRAINPREVENTS',
    (who: Mon) => `${nameAtStart(who)} surrounds itself with electrified terrain!`,
  ),
  psychicTerrainBlock: tagged(
    'STRINGID_PSYCHICTERRAINPREVENTS',
    (who: Mon) => `${nameAtStart(who)} is protected by the Psychic Terrain!`,
  ),
  // `BattleScript_EffectIonDeluge`, and Plasma Fists's `BattleScript_MoveEffectIonDeluge` (#171).
  ionDeluge: tagged('STRINGID_IONDELUGEON', () => 'A deluge of ions showers the battlefield!'),
}

const T = FIELD_TEMPLATES

/** The far player's challenge that opens a battle (plan §13); `far` is the name for text. */
export const challenged = (far: string) => T.challenged.render(far)

/**
 * A Pokémon sent out: by the far trainer's name, or with "Go!" on the near side. A double's leads
 * share one line, the left one first; `ally` is the right one.
 */
export function sentOut(mon: Mon, trainer: string, ally?: Mon): string {
  if (ally !== undefined) {
    const { name } = mon
    return mon.side === 'far'
      ? T.sentOutTwo.render(trainer, name, ally.name)
      : T.goTwo.render(name, ally.name)
  }
  return mon.side === 'far' ? T.sentOut.render(trainer, mon.name) : T.go.render(mon.name)
}

/** A Pokémon called back before a switch. */
export function withdrawn(mon: Mon, trainer: string): string {
  return mon.side === 'far' ? T.withdrew.render(trainer, mon.name) : T.comeBack.render(mon.name)
}

export const draggedOut = (who: Mon) => T.dragged.render(who)

/** The weathers the expansion has words for: Gen 3's four and snow. */
type SaidWeather = Extract<WeatherName, 'Rain' | 'Sand' | 'Sun' | 'Hail' | 'Snow'>

const WEATHER: Readonly<Record<SaidWeather, Readonly<Record<Phase, () => string>>>> = {
  Rain: { start: T.rainStart.render, upkeep: T.rainUpkeep.render, end: T.rainEnd.render },
  Sand: { start: T.sandStart.render, upkeep: T.sandUpkeep.render, end: T.sandEnd.render },
  Sun: { start: T.sunStart.render, upkeep: T.sunUpkeep.render, end: T.sunEnd.render },
  Hail: { start: T.hailStart.render, upkeep: T.hailUpkeep.render, end: T.hailEnd.render },
  Snow: { start: T.snowStart.render, upkeep: T.snowUpkeep.render, end: T.snowEnd.render },
}

const isSaidWeather = (weather: WeatherName): weather is SaidWeather => weather in WEATHER

/** The weather's start (by a move or an ability alike), its turn's end and its end. */
export function weatherText(weather: WeatherName, phase: Phase): Phrase {
  if (isSaidWeather(weather)) return { text: WEATHER[weather][phase]() }
  const own = `The weather changed to ${held(weather)}!`
  return ownPhrase(own, `${effectWords(weather)} at its ${phase}`)
}

const SIDE_STARTS: Readonly<Record<string, (side: Side) => string>> = {
  spikes: (side) => T.spikes.render(teamInside(side)),
  stealthrock: (side) => T.stealthRock.render(teamInside(side)),
  toxicspikes: (side) => T.toxicSpikes.render(teamInside(side)),
  reflect: (side) => T.reflect.render(teamInside(side)),
  lightscreen: (side) => T.lightScreen.render(teamInside(side)),
  auroraveil: (side) => T.auroraVeil.render(teamInside(side)),
  safeguard: (side) => T.safeguard.render(teamAtStart(side)),
  tailwind: (side) => T.tailwind.render(teamInside(side)),
  ...GMAX_SIDE_STARTS,
}

/**
 * The screens Gen 1 sets on their user (`|-start|<mon>|Reflect`) say the side message of the
 * user's side, as in Gen 3, where they guard the whole side.
 */
export function screenRaised(side: Side, id: string): string | undefined {
  return id === 'reflect' || id === 'lightscreen' ? SIDE_STARTS[id]?.(side) : undefined
}

/** The side starts whose line names the Pokémon that set them, by the condition's id. */
const SIDE_STARTS_BY_USER: Readonly<Record<string, (user: Mon) => string>> = {
  mist: T.mist.render,
}

/**
 * A condition set on one side, such as Spikes on the side they hurt; `user` is the Pokémon on
 * that side whose move set it, if one did.
 */
export function sideStarted(side: Side, condition: Effect, user?: Mon): Phrase {
  const id = toID(condition.name)
  const byUser = SIDE_STARTS_BY_USER[id]
  const text = user && byUser ? byUser(user) : SIDE_STARTS[id]?.(side)
  if (text !== undefined) return { text }
  const own = `${heldEffectName(condition.name)} took effect on ${teamInside(side)} side!`
  return ownPhrase(own, `${effectWords(condition.name)} starting on a side`)
}

const SIDE_ENDS: Readonly<Record<string, (side: Side, condition: Effect) => string>> = {
  stealthrock: (side) => T.stealthRockCleared.render(teamInside(side)),
  reflect: (side) => T.reflectGone.render(teamAtStart(side)),
  lightscreen: (side) => T.lightScreenGone.render(teamAtStart(side)),
  auroraveil: (side, veil) => T.woreOff.render(teamAtStart(side), moveName(veil.name)),
  safeguard: (side) => T.safeguardGone.render(teamAtStart(side)),
  tailwind: (side) => T.tailwindEnds.render(teamAtStart(side)),
  ...GMAX_SIDE_ENDS,
}

/** The hazards whose end names the Pokémon that blew them away, by the condition's id. */
const SIDE_ENDS_BY_SOURCE: Readonly<Record<string, (source: Mon) => string>> = {
  spikes: T.spikesGone.render,
  stealthrock: T.stealthRockGone.render,
  toxicspikes: T.toxicSpikesGone.render,
}

/**
 * The hazards a Pokémon of their side takes up as it comes in, by the condition's id: the log
 * names it by `[of]` and gives no cause.
 */
const SIDE_ENDS_ABSORBED: Readonly<Record<string, (side: Side) => string>> = {
  toxicspikes: (side) => T.toxicSpikesAbsorbed.render(teamInside(side)),
}

function sideEndText(side: Side, condition: Effect, source?: Mon, cause?: Effect) {
  const id = toID(condition.name)
  const absorbed = SIDE_ENDS_ABSORBED[id]
  if (source && !cause && absorbed) return absorbed(side)
  const bySource = SIDE_ENDS_BY_SOURCE[id]
  return source && bySource ? bySource(source) : SIDE_ENDS[id]?.(side, condition)
}

/**
 * A condition gone from a side; `source` blew a hazard away by `cause`, as with Rapid Spin, or
 * took it up with no cause, as a Poison-type Pokémon takes up Toxic Spikes.
 */
export function sideEnded(
  side: Side,
  condition: Effect,
  source: Mon | undefined,
  cause: Effect | undefined,
): Phrase {
  const text = sideEndText(side, condition, source, cause)
  if (text !== undefined) return { text }
  const own = T.woreOff.render(teamAtStart(side), heldEffectName(condition.name))
  return ownPhrase(own, `${effectWords(condition.name)} ending on a side`)
}

/** The lines of a condition that acts on the whole field, by its id. */
const FIELD_ACTS: Readonly<Record<string, () => string>> = {
  perishsong: T.perishSong.render,
  iondeluge: T.ionDeluge.render,
}

export function fieldActivated(effect: Effect): Phrase {
  const text = FIELD_ACTS[toID(effect.name)]?.()
  if (text !== undefined) return { text }
  return ownPhrase(
    `${heldEffectName(effect.name)} took effect!`,
    `${effectWords(effect.name)} on the field`,
  )
}

type TerrainPhase = 'start' | 'end'

/** The terrains' lines by the terrain's id: `BattleScript_*SurgeActivates`, `gTerrainStringIds`. */
const TERRAINS: Readonly<Record<string, Readonly<Record<TerrainPhase, () => string>>>> = {
  electricterrain: { start: T.electricTerrain.render, end: T.electricTerrainEnd.render },
  grassyterrain: { start: T.grassyTerrain.render, end: T.grassyTerrainEnd.render },
  mistyterrain: { start: T.mistyTerrain.render, end: T.mistyTerrainEnd.render },
  psychicterrain: { start: T.psychicTerrain.render, end: T.psychicTerrainEnd.render },
}

/** The terrains' blocks by the terrain's id; Grassy Terrain blocks no move. */
const TERRAIN_BLOCKS: Readonly<Record<string, (who: Mon) => string>> = {
  electricterrain: T.electricTerrainBlock.render,
  mistyterrain: T.mistyTerrainBlock.render,
  psychicterrain: T.psychicTerrainBlock.render,
}

/** The line of a terrain that keeps a move off `who`, if `terrain` is one. */
export const terrainBlocked = (who: Mon, terrain: Effect): string | undefined =>
  TERRAIN_BLOCKS[toID(terrain.name)]?.(who)

/** A terrain's start, by its move or an ability alike, and its end. */
export function terrainText(terrain: Effect, phase: TerrainPhase): Phrase {
  const text = TERRAINS[toID(terrain.name)]?.[phase]()
  if (text !== undefined) return { text }
  const own =
    phase === 'start'
      ? `${heldEffectName(terrain.name)} took effect!`
      : `${heldEffectName(terrain.name)} ended.`
  return ownPhrase(own, `${effectWords(terrain.name)} at its ${phase}`)
}

/** The win and tie lines (D8), shared with the Gen 5 backend. */
export { tie, won } from '../../script/end-words'

/** A line of the simulator's own, such as a forfeit, as it reads. */
export const simulatorMessage = (text: string): Fitted => fitCharset(text)
