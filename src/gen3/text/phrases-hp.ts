// Phrases for HP changes with a cause (plan §5): damage from weather, hazards, status, recoil,
// items and abilities, and healing. A move's own damage has no line of its own.
import { effectWords } from '../../script/details'
import { Dex, toID } from '@pkmn/dex'

import type { Effect } from '../../script/types'
import {
  abilityName,
  heldEffectName,
  itemName,
  type Mon,
  moveName,
  nameAtStart,
  nameInside,
  ownerAtStart,
  speciesName,
} from './names'
import { GMAX_HURT_BY } from './phrases-gmax'
import { ownPhrase, type Phrase, tagged } from './template'

export const HP_TEMPLATES = {
  sandstorm: tagged('STRINGID_PKMNBUFFETEDBYSANDSTORM', (who: Mon) => {
    return `${nameAtStart(who)} is buffeted by the sandstorm!`
  }),
  hail: tagged('STRINGID_PKMNPELTEDBYHAIL', (who: Mon) => {
    return `${nameAtStart(who)} is buffeted by the hail!`
  }),
  spikes: tagged('STRINGID_PKMNHURTBYSPIKES', (who: Mon) => {
    return `${nameAtStart(who)} was hurt by the spikes!`
  }),
  stealthRock: tagged('STRINGID_STEALTHROCKDMG', (who: Mon) => {
    return `Pointed stones dug into ${nameInside(who)}!`
  }),
  poison: tagged('STRINGID_PKMNHURTBYPOISON', (who: Mon) => {
    return `${nameAtStart(who)} was hurt by its poisoning!`
  }),
  burn: tagged(
    'STRINGID_PKMNHURTBYBURN',
    (who: Mon) => `${nameAtStart(who)} was hurt by its burn!`,
  ),
  recoil: tagged('STRINGID_PKMNHITWITHRECOIL', (who: Mon) => {
    return `${nameAtStart(who)} was damaged by the recoil!`
  }),
  leechSeed: tagged('STRINGID_PKMNSAPPEDBYLEECHSEED', (who: Mon) => {
    return `${ownerAtStart(who)} health is sapped by Leech Seed!`
  }),
  confusion: tagged('STRINGID_ITHURTCONFUSION', () => 'It hurt itself in its confusion!'),
  curse: tagged('STRINGID_PKMNAFFLICTEDBYCURSE', (who: Mon) => {
    return `${nameAtStart(who)} is afflicted by the curse!`
  }),
  nightmare: tagged('STRINGID_PKMNLOCKEDINNIGHTMARE', (who: Mon) => {
    return `${nameAtStart(who)} is locked in a nightmare!`
  }),
  trapped: tagged('STRINGID_PKMNHURTBY', (who: Mon, move: string) => {
    return `${nameAtStart(who)} is hurt by ${move}!`
  }),
  item: tagged('STRINGID_HURTBYITEM', (who: Mon, item: string) => {
    return `${nameAtStart(who)} was hurt by the ${item}!`
  }),
  ability: tagged('STRINGID_PKMNHURTSWITH', (who: Mon, holder: Mon, ability: string) => {
    return `${nameAtStart(who)} was hurt by ${nameInside(holder)}'s ${ability}!`
  }),
  regained: tagged(
    'STRINGID_PKMNREGAINEDHEALTH',
    (who: Mon) => `${ownerAtStart(who)} HP was restored.`,
  ),
  leftovers: tagged('STRINGID_PKMNSITEMRESTOREDHPALITTLE', (who: Mon, item: string) => {
    return `${nameAtStart(who)} restored a little HP using its ${item}!`
  }),
  drained: tagged('STRINGID_PKMNENERGYDRAINED', (target: Mon) => {
    return `${nameAtStart(target)} had its energy drained!`
  }),
  abilityHeal: tagged('STRINGID_PKMNRESTOREDHPUSING', (who: Mon) => {
    return `${nameAtStart(who)} had its HP restored.`
  }),
  // `BattleScript_GrassyTerrainHeals` (#197), with the healed Pokémon as B_ATK.
  grassyHeal: tagged('STRINGID_GRASSYTERRAINHEALS', (who: Mon) => {
    return `${nameAtStart(who)} is healed by the grassy terrain!`
  }),
  wish: tagged(
    'STRINGID_PKMNWISHCAMETRUE',
    (wisher: Mon) => `${ownerAtStart(wisher)} wish came true!`,
  ),
  // `BattleScript_EffectRevivalBlessing`, with the species as B_BUFF1: no nickname, no side (#240).
  revived: tagged('STRINGID_PKMNREVIVEDREADYTOFIGHT', (species: string) => {
    return `${species} was revived and is ready to fight again!`
  }),
  sharedPain: tagged('STRINGID_SHAREDPAIN', () => 'The battlers shared their pain!'),
  // `BattleScript_RecoilIfMiss`, before the bar, as High Jump Kick or Jump Kick misses (#171).
  crashed: tagged('STRINGID_PKMNCRASHED', (who: Mon) => {
    return `${nameAtStart(who)} kept going and crashed!`
  }),
}

/** Causes whose line names the damaged Pokémon alone, by the effect's id. */
const HURT_BY: Readonly<Record<string, (who: Mon) => string>> = {
  sandstorm: HP_TEMPLATES.sandstorm.render,
  hail: HP_TEMPLATES.hail.render,
  spikes: HP_TEMPLATES.spikes.render,
  stealthrock: HP_TEMPLATES.stealthRock.render,
  psn: HP_TEMPLATES.poison.render,
  tox: HP_TEMPLATES.poison.render,
  brn: HP_TEMPLATES.burn.render,
  recoil: HP_TEMPLATES.recoil.render,
  leechseed: HP_TEMPLATES.leechSeed.render,
  confusion: HP_TEMPLATES.confusion.render,
  curse: HP_TEMPLATES.curse.render,
  nightmare: HP_TEMPLATES.nightmare.render,
  highjumpkick: HP_TEMPLATES.crashed.render,
  jumpkick: HP_TEMPLATES.crashed.render,
  axekick: HP_TEMPLATES.crashed.render,
  supercellslam: HP_TEMPLATES.crashed.render,
  ...GMAX_HURT_BY,
}

/** Wrap, Fire Spin and the other moves that trap and hurt each turn, by @pkmn's data. */
export const isTrapping = (name: string) =>
  Dex.moves.get(name).volatileStatus === 'partiallytrapped'

function hurtByKind(who: Mon, cause: Effect, source: Mon | undefined): string | undefined {
  if (cause.kind === 'item') return HP_TEMPLATES.item.render(who, itemName(cause.name))
  if (cause.kind === 'ability' && source !== undefined) {
    return HP_TEMPLATES.ability.render(who, source, abilityName(cause.name))
  }
  if (isTrapping(cause.name)) return HP_TEMPLATES.trapped.render(who, moveName(cause.name))
  return undefined
}

/** Damage the log names a cause for; `source` is the Pokémon of `[of]`. */
export function hurt(who: Mon, cause: Effect, source: Mon | undefined): Phrase {
  const text = HURT_BY[toID(cause.name)]?.(who) ?? hurtByKind(who, cause, source)
  if (text !== undefined) return { text }
  const own = `${nameAtStart(who)} was hurt by ${heldEffectName(cause.name)}!`
  return ownPhrase(own, `damage from ${effectWords(cause.name)}`)
}

/** Whether the heal's cause is Grassy Terrain's heal each turn. */
export const isGrassyHeal = (cause: Effect | undefined) =>
  toID(cause?.name ?? '') === 'grassyterrain'

/**
 * A heal: by an item, by draining `source`, by an ability, or else plain. Wish prints
 * `wishCameTrue` first and then this line, as the game does.
 */
export function healed(who: Mon, cause: Effect | undefined, source: Mon | undefined): string {
  if (isGrassyHeal(cause)) return HP_TEMPLATES.grassyHeal.render(who)
  if (cause?.kind === 'item') return HP_TEMPLATES.leftovers.render(who, itemName(cause.name))
  if (cause?.kind === 'ability') return HP_TEMPLATES.abilityHeal.render(who)
  if (cause?.name === 'drain' && source !== undefined) return HP_TEMPLATES.drained.render(source)
  return HP_TEMPLATES.regained.render(who)
}

/** The line of a revival, which names the revived Pokémon by its species. */
export const revived = (species: string) => HP_TEMPLATES.revived.render(speciesName(species))

export const wishCameTrue = (wisher: Mon) => HP_TEMPLATES.wish.render(wisher)

/** The line of HP set outright: Pain Split's, or none for HP set any other way. */
export const hpSet = (cause: Effect | undefined) =>
  cause !== undefined && toID(cause.name) === 'painsplit'
    ? HP_TEMPLATES.sharedPain.render()
    : undefined
