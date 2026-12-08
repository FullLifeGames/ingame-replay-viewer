import { describe, expect, it } from 'vitest'

import type { TextNumbers } from '../src/gen5/bw2-numbers'
import { GEN5_EFFECT_LINES } from '../src/gen5/backend/effect-lines'
import { GEN5_LINES } from '../src/gen5/backend/lines'
import { FLOW_INPUT } from './gen5-bw2-flow.fixtures'
import { checkBackendLines, checkLineSources, LINE_TABLES, putIds } from './gen5-bw2-lines'
import { TEXT_INPUT } from './gen5-bw2-text.fixtures'
import { textNumbers } from './gen5-bw2-text'

const FLOW = 'src/battle/btl_server_flow.c'
const ITEMS = 'src/battle/handler/item_handlers.c'
const CONDITIONS = 'src/battle/handler/condition_effects.c'

// Scene: the cross-check needs the message IDs a function puts, by the command they go through.
describe('putIds', () => {
  it('gives the literal IDs of one message command alone', () => {
    const effectiveness = 'ServerDisplay_EffectivenessMessageMulti'
    expect(
      putIds(FLOW_INPUT, { file: FLOW, function: effectiveness, put: 'PutMsg SC_MSG_STD' }),
    ).toEqual([6, 3])
    expect(
      putIds(FLOW_INPUT, { file: FLOW, function: effectiveness, put: 'PutMsg SC_MSG_SET' }),
    ).toEqual([1])
  })

  it('gives the IDs of the set strings a handler sets up, by the string kind', () => {
    const source = { file: ITEMS, function: 'HandlerLeftoversUse', put: 'StrSetup set' } as const
    expect(putIds(FLOW_INPUT, source)).toEqual([2])
  })

  it('refuses a function that puts none, and a file the flow does not read', () => {
    const source = {
      file: FLOW,
      function: 'ServerDisplay_MoveFailed',
      put: 'PutMsg SC_MSG_SET',
    } as const
    expect(() => putIds(FLOW_INPUT, source)).toThrow(
      new Error('ServerDisplay_MoveFailed puts no SC_MSG_SET'),
    )
    expect(() => putIds(FLOW_INPUT, { ...source, file: 'src/battle/other.c' })).toThrow(
      new Error('src/battle/other.c is no source of the flow'),
    )
  })

  it('refuses a message ID that is no literal', () => {
    const named = {
      ...FLOW_INPUT,
      flowC: `${FLOW_INPUT.flowC}\nvoid Named(BtlServerFlow *flow) {\n    BtlServerCmdQueue_PutMsg(flow->queue, SC_MSG_STD, MSG_ID, SC_MSG_ARG_END);\n}\n`,
    }
    const source = { file: FLOW, function: 'Named', put: 'PutMsg SC_MSG_STD' } as const
    expect(() => putIds(named, source)).toThrow(
      new Error('Named: the message of a SC_MSG_STD is no number literal'),
    )
  })
})

// Scene: a status, a side's line or a substitute's hit picks its message by a switch or passes it
// to the function that puts it, so the cross-check takes every number literal of the picker (#109).
describe('putIds of a picker', () => {
  it('gives every number literal of the function that picks a message', () => {
    const source = {
      file: CONDITIONS,
      function: 'GetConditionDamageMessage',
      put: 'message literal',
    } as const
    expect(putIds(FLOW_INPUT, source)).toEqual([10, 2, 49, 1])
  })

  it('takes a literal the picker passes on to the function that puts it', () => {
    const drain = 'ServerControl_DamageDrain'
    const source = { file: FLOW, function: drain, put: 'message literal' } as const
    expect(putIds(FLOW_INPUT, source)).toEqual([29])
  })

  it('refuses a picker with no number literal', () => {
    const named = {
      ...FLOW_INPUT,
      flowC: `${FLOW_INPUT.flowC}\nvoid Named(BtlServerFlow *flow) {\n    Pick(flow, MSG_ID);\n}\n`,
    }
    const source = { file: FLOW, function: 'Named', put: 'message literal' } as const
    expect(() => putIds(named, source)).toThrow(new Error('Named puts no message literal'))
  })
})

// Scene: Heal Bell's cure says the line that a row of condition_effects.c holds for the status (#159).
// The row's third column holds the line of a cure by an item, such as a Lum Berry (#162).
describe('putIds of a message table', () => {
  const source = {
    file: CONDITIONS,
    function: 'sConditionCureMessages',
    put: 'message row',
  } as const

  it("gives each row's message, the second of its columns", () => {
    expect(putIds(FLOW_INPUT, source)).toEqual([78, 36, 13, 82, 22, 80, 115, 113, 111])
  })

  it("gives each row's line of a cure by an item, the third of its columns, and no -1", () => {
    const byItem = { ...source, put: 'item row' } as const
    expect(putIds(FLOW_INPUT, byItem)).toEqual([100, 84, 92, 98, 88, 111])
  })

  it('refuses a file without the table, and a message that is no literal', () => {
    expect(() => putIds(FLOW_INPUT, { ...source, function: 'sOther' })).toThrow(
      new Error('no table sOther[] = { ... } in the source'),
    )
    const conditionsC = FLOW_INPUT.conditionsC.replace(
      'CONDITION_SLEEP, 36',
      'CONDITION_SLEEP, MSG',
    )
    expect(() => putIds({ ...FLOW_INPUT, conditionsC }, source)).toThrow(
      new Error('sConditionCureMessages: the message of a message row is no number literal'),
    )
  })
})

// Scene: a pin that moves a line in its bank fails the generator by the line's label (D9).
describe('checkLineSources', () => {
  const text = textNumbers(TEXT_INPUT)

  it('passes when every label is what its function puts', () => {
    expect(() => {
      checkLineSources(FLOW_INPUT, text, GEN5_LINES)
    }).not.toThrow()
  })

  it('names a label its function does not put', () => {
    const moved: TextNumbers = {
      ...text,
      standard: { ...text.standard, Bank0019_Text_CriticalHit: 6 },
    }
    expect(() => {
      checkLineSources(FLOW_INPUT, moved, GEN5_LINES)
    }).toThrow(
      new Error('Bank0019_Text_CriticalHit is not what ServerDisplay_CriticalHitMessage puts'),
    )
  })

  it('names a set string put with the standard kind', () => {
    const moved: TextNumbers = {
      ...text,
      set: { ...text.set, Bank0018_Text_RestoredLittleHpUsing: 3 },
    }
    expect(() => {
      checkLineSources(FLOW_INPUT, moved, GEN5_LINES)
    }).toThrow(
      new Error('Bank0018_Text_RestoredLittleHpUsing is not what HandlerLeftoversUse puts'),
    )
  })

  it('names a label its bank lacks', () => {
    const lacking: TextNumbers = { ...text, set: {} }
    expect(() => {
      checkLineSources(FLOW_INPUT, lacking, GEN5_LINES)
    }).toThrow(new Error('the set bank has no Bank0018_Text_AvoidedAttack'))
  })
})

// Scene: a status, a side's line or a substitute's hit sends the line its picker holds; a pin that
// moves one fails the generator by its label and the picker's name (#109).
describe('checkLineSources on the effect lines', () => {
  const text = textNumbers(TEXT_INPUT)

  it('passes when every label is what its function puts or picks', () => {
    expect(() => {
      checkLineSources(FLOW_INPUT, text, GEN5_EFFECT_LINES)
    }).not.toThrow()
  })

  it("names a picker without the label's ID", () => {
    const moved: TextNumbers = { ...text, set: { ...text.set, Bank0018_Text_Burned: 8 } }
    expect(() => {
      checkLineSources(FLOW_INPUT, moved, GEN5_EFFECT_LINES)
    }).toThrow(new Error('Bank0018_Text_Burned is not what GetConditionAddMessage puts'))
  })

  it('names a standard line its picker lacks', () => {
    const moved: TextNumbers = {
      ...text,
      standard: { ...text.standard, Bank0019_Text_PointedStonesFloatAir: 7 },
    }
    expect(() => {
      checkLineSources(FLOW_INPUT, moved, GEN5_EFFECT_LINES)
    }).toThrow(new Error('Bank0019_Text_PointedStonesFloatAir is not what HandlerStealthRock puts'))
  })
})

// Scene: Rocky Helmet's hit, Black Sludge's heal, a move's recoil, a status move's heal of its
// user and Trick's swap each send the line their function sets up or puts (#141); a pin that
// moves one fails the generator by its label and function.
describe('checkLineSources on the lines of #141', () => {
  const text = textNumbers(TEXT_INPUT)
  const moved = (label: string, id: number): TextNumbers => ({
    ...text,
    set: { ...text.set, [label]: id },
  })

  it.each([
    ['Bank0018_Text_HurtByRockyHelmet', 'HandlerRockyHelmet'],
    ['Bank0018_Text_RestoredLittleHpUsing', 'HandlerBlackSludge'],
    ['Bank0018_Text_DamagedByRecoil', 'ServerControl_CalcRecoil'],
    ['Bank0018_Text_SHpRestored', 'ServerControl_SimpleRecover'],
    ['Bank0018_Text_HurtBySpikes', 'HandlerSideSpikes'],
    ['Bank0018_Text_BreaksMold', 'HandlerMoldBreakerMemberIn'],
    ['Bank0018_Text_RadiatingBurstingAura', 'HandlerMoldBreakerMemberIn'],
    ['Bank0018_Text_RadiatingBlazingAura', 'HandlerMoldBreakerMemberIn'],
    ['Bank0018_Text_ExertingItsPressure', 'HandlerPressureMemberIn'],
    ['Bank0018_Text_SwitchedItemsItsTarget', 'HandlerTrick'],
    ['Bank0018_Text_ObtainedOne', 'HandlerTrick'],
  ])('names %s when %s puts another line', (label, fn) => {
    const { set } = textNumbers(TEXT_INPUT)
    const other = set.Bank0018_Text_FillerZeta ?? Number.NaN
    expect(() => {
      checkLineSources(FLOW_INPUT, moved(label, other), GEN5_EFFECT_LINES)
    }).toThrow(new Error(`${label} is not what ${fn} puts`))
  })

  // Spikes' set and end lines are the standard bank's, picked by HandlerSpikes' literal and by
  // ServerDisplay_SideEffectEnd's switch.
  it.each([
    ['Bank0019_Text_SpikesWereScatteredAll', 'HandlerSpikes'],
    ['Bank0019_Text_SpikesDisappearedFromAround', 'ServerDisplay_SideEffectEnd'],
  ])('names %s when %s picks another line', (label, fn) => {
    const other = text.standard.Bank0019_Text_FillerGamma ?? Number.NaN
    const standard = { ...text.standard, [label]: other }
    expect(() => {
      checkLineSources(FLOW_INPUT, { ...text, standard }, GEN5_EFFECT_LINES)
    }).toThrow(new Error(`${label} is not what ${fn} puts`))
  })
})

// Scene: U-turn's went-back line, an absorbing ability's heal and its line at full HP, Flash Fire's
// line and Sticky Hold's after Knock Off each send the line their handler sets up (#142); a pin
// that moves one fails the generator by its label and function.
describe('checkLineSources on the lines of #142', () => {
  const text = textNumbers(TEXT_INPUT)
  const other = text.set.Bank0018_Text_FillerZeta ?? Number.NaN

  it('names the went-back line when HandlerUturn puts another line', () => {
    const set = { ...text.set, Bank0018_Text_WentBack: other }
    expect(GEN5_LINES).toHaveProperty('wentBack.label', 'Bank0018_Text_WentBack')
    expect(() => {
      checkLineSources(FLOW_INPUT, { ...text, set }, GEN5_LINES)
    }).toThrow(new Error('Bank0018_Text_WentBack is not what HandlerUturn puts'))
  })

  it.each([
    ['absorbHeal', 'Bank0018_Text_SHpRestored', 'CommonTypeRecoverHP'],
    ['noEffect', 'Bank0018_Text_DoesntAffect', 'CommonTypeRecoverHP'],
    ['flashFire', 'Bank0018_Text_PowerSFireType', 'HandlerFlashFireCheckNoEffect'],
    ['itemCannotBeStolen', 'Bank0018_Text_SItemCannotStolen', 'HandlerStickyHoldReaction'],
  ] as const)('names %s (%s) when %s puts another line', (name, label, fn) => {
    expect(GEN5_EFFECT_LINES).toHaveProperty(`${name}.label`, label)
    const lines = { [name]: GEN5_EFFECT_LINES[name] }
    expect(() => {
      checkLineSources(FLOW_INPUT, { ...text, set: { ...text.set, [label]: other } }, lines)
    }).toThrow(new Error(`${label} is not what ${fn} puts`))
  })
})

// Scene: Heal Bell's chime, a cure's line and Red Card's line each stand where their handler or
// their table holds them (#159); a pin that moves one fails the generator by its label.
describe('checkLineSources on the lines of #159', () => {
  const text = textNumbers(TEXT_INPUT)

  it.each([
    ['standard', 'Bank0019_Text_BellChimed', 'HandlerHealBell'],
    ['standard', 'Bank0019_Text_SoothingAromaWaftedThrough', 'HandlerAromatherapy'],
    ['set', 'Bank0018_Text_CuredItsPoisoning', 'sConditionCureMessages'],
    ['set', 'Bank0018_Text_SBurnHealed', 'sConditionCureMessages'],
    ['set', 'Bank0018_Text_CuredParalysis', 'sConditionCureMessages'],
    ['set', 'Bank0018_Text_HeldUpItsRed', 'HandlerRedCard'],
  ] as const)('names the %s line %s when %s holds another', (bank, label, fn) => {
    const moved = { ...text, [bank]: { ...text[bank], [label]: 7 } }
    const lines = Object.entries(GEN5_EFFECT_LINES).filter(([, line]) => line.label === label)
    expect(() => {
      checkLineSources(FLOW_INPUT, moved, Object.fromEntries(lines))
    }).toThrow(new Error(`${label} is not what ${fn} puts`))
  })
})

// Scene: the lines that the Gen 1 to 4 test replays need each stand where their function or table
// holds them (#162); a pin that moves one fails the generator by its label.
describe('checkLineSources on the lines of #162', () => {
  const text = textNumbers(TEXT_INPUT)

  it.each([
    ['restSlept', 'SleptBecameHealthy', 'HandlerRest'],
    ['becameConfused', 'BecameConfused', 'GetConditionAddMessage'],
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
    ['hurtByBind', 'HurtBy', 'ConditionEndTurnBind'],
    ['freedFromBind', 'FreedFrom', 'sConditionCureMessages'],
    ['encored', 'ReceivedEncore', 'HandlerEncore'],
    ['encoreEnded', 'SEncoreEnded', 'sConditionCureMessages'],
    ['taunted', 'FellTaunt', 'GetConditionAddMessage'],
    ['tauntWoreOff', 'STauntWoreOff', 'sConditionCureMessages'],
  ] as const)('names %s (%s) when %s holds another line', (name, end, fn) => {
    const line = GEN5_EFFECT_LINES[name]
    expect(line.label.endsWith(`_Text_${end}`)).toBe(true)
    const moved = { ...text, [line.bank]: { ...text[line.bank], [line.label]: 5 } }
    expect(() => {
      checkLineSources(FLOW_INPUT, moved, { [name]: line })
    }).toThrow(new Error(`${line.label} is not what ${fn} puts`))
  })
})

// Scene: the generator holds both of the backend's tables to the C, the lines of hits, faints and
// drags and the lines of the effects.
describe('checkBackendLines', () => {
  const text = textNumbers(TEXT_INPUT)

  it('holds the lines and the effect lines', () => {
    expect(LINE_TABLES).toEqual({ lines: GEN5_LINES, 'effect lines': GEN5_EFFECT_LINES })
    expect(() => {
      checkBackendLines(FLOW_INPUT, text)
    }).not.toThrow()
  })

  it('names a label of the effect lines its bank lacks', () => {
    const set = Object.fromEntries(
      Object.entries(text.set).filter(([label]) => label !== 'Bank0018_Text_SSubstituteFaded'),
    )
    expect(() => {
      checkBackendLines(FLOW_INPUT, { ...text, set })
    }).toThrow(new Error('the set bank has no Bank0018_Text_SSubstituteFaded'))
  })
})
