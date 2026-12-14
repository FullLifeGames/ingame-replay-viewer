// The cross-check of the lines that the Gen 1 to 4 test replays need
// (src/gen5/backend/effect-lines.ts, #162) against the invented C of the flow's fixture; beside
// scripts/gen5-bw2-lines.test.ts, which passed the file ceiling with them.
import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES } from '../src/gen5/backend/effect-lines'
import { FLOW_INPUT } from './gen5-bw2-flow.fixtures'
import { checkLineSources } from './gen5-bw2-lines'
import { TEXT_INPUT } from './gen5-bw2-text.fixtures'
import { textNumbers } from './gen5-bw2-text'

// Scene: the lines that the Gen 1 to 4 test replays need each stand where their function or table
// holds them (#162); a pin that moves one fails the generator by its label.
describe('checkLineSources on the lines of #162', () => {
  const text = textNumbers(TEXT_INPUT)

  it.each([
    ['restSlept', 'SleptBecameHealthy', 'HandlerRest'],
    ['becameConfused', 'BecameConfused', 'GetConditionAddMessage'],
    ['fatigueConfused', 'BecameConfusedDueFatigue', 'HandlerThrashEnd'],
    ['confused', 'Confused', 'ServerDisplay_Confused'],
    ['hurtItself', 'HurtItselfItsConfusion', 'ServerDisplay_ConfusionDamage'],
    ['itemCuredPoison', 'SCuredItsPoison', 'sConditionCureMessages'],
    ['itemCuredBurn', 'SHealedItsBurn', 'sConditionCureMessages'],
    ['itemCuredParalysis', 'SCuredItsParalysis', 'sConditionCureMessages'],
    ['itemWokeUp', 'SWokeUp', 'sConditionCureMessages'],
    ['itemThawed', 'SDefrosted', 'sConditionCureMessages'],
    ['bellyDrum', 'CutItsOwnHp', 'HandlerBellyDrum'],
    ['itemRaisedStat', 'RaisedSAttack', 'ServerDisplay_StatChange'],
    ['reflectSet', 'ReflectRaisedTeamsDefense', 'HandlerReflect'],
    ['reflectEnd', 'TeamsReflectWoreOff', 'ServerDisplay_SideEffectEnd'],
    ['safeguardSet', 'TeamBecameCloakedMystical', 'HandlerSafeguard'],
    ['safeguardEnd', 'TeamNoLongerProtected', 'ServerDisplay_SideEffectEnd'],
    ['safeguardBlocked', 'ProtectedBySafeguard', 'HandlerSideSafeguardFixFail'],
    ['stolen', 'StoleS_2', 'HandlerThief'],
    ['traced', 'TracedS', 'HandlerTrace'],
    ['illusionOver', 'SIllusionWoreOff', 'CommonIllusionBreak'],
    ['statsKept', 'SStatsWereNot', 'HandlerClearBodyGuard'],
    ['perishSong', 'AllPokemonHearingSong', 'HandlerPerishSongStart'],
    ['perishCount', 'SPerishCountFell', 'PerishSongMessage'],
    ['trapped', 'CanNoLongerEscape', 'HandlerSpiderWeb'],
    ['destinyBond', 'TryingTakeItsFoe', 'HandlerDestinyBondReady'],
    ['destinyBondTook', 'TookItsAttackerDown', 'HandlerDestinyBondDamage'],
    ['hitCount', 'HitTimeS', 'ServerControl_DamageMultiHit'],
    ['seeded', 'Seeded', 'GetConditionAddMessage'],
    ['sapped', 'SHealthSappedBy', 'ConditionEndTurnLeechSeed'],
    ['wishCameTrue', 'SWishCameTrue', 'HandlerPosWish'],
    ['wrapped', 'WrappedBy', 'HandlerBindTextSet'],
    ['squeezed', 'SqueezedBy', 'HandlerBindTextSet'],
    ['clamped', 'Clamped', 'HandlerBindTextSet'],
    ['trappedInFire', 'BecameTrappedFieryVortex', 'HandlerBindTextSet'],
    ['trappedBySand', 'BecameTrappedBySand', 'HandlerBindTextSet'],
    ['trappedBySwirling', 'BecameTrappedBySwirling', 'HandlerBindTextSet'],
    ['trappedInVortex', 'BecameTrappedVortex', 'HandlerBindTextSet'],
    ['hurtByBind', 'HurtBy', 'ConditionEndTurnBind'],
    ['freedFromBind', 'FreedFrom', 'sConditionCureMessages'],
    ['encored', 'ReceivedEncore', 'HandlerEncore'],
    ['encoreEnded', 'SEncoreEnded', 'sConditionCureMessages'],
    ['taunted', 'FellTaunt', 'GetConditionAddMessage'],
    ['tauntWoreOff', 'STauntWoreOff', 'sConditionCureMessages'],
    ['tauntBlocked', 'CantUseAfterTaunt', 'ServerDisplay_MoveFailMessage'],
  ] as const)('names %s (%s) when %s holds another line', (name, end, fn) => {
    const line = GEN5_EFFECT_LINES[name]
    expect(line.label.endsWith(`_Text_${end}`)).toBe(true)
    const moved = { ...text, [line.bank]: { ...text[line.bank], [line.label]: 5 } }
    expect(() => {
      checkLineSources(FLOW_INPUT, moved, { [name]: line })
    }).toThrow(new Error(`${line.label} is not what ${fn} puts`))
  })
})
