// The lines of Black 2's text banks that the Gen 5 backend sends for a battle's effects (#109,
// #110, #141, #142): statuses, stat stages, a weather's damage, the hazards, held items, abilities
// and the moves' own effects, each by its label in pokebw2's bank and with the C that puts or picks
// it. The generator holds each label to the message IDs its function puts
// (scripts/gen5-bw2-lines.ts), as for GEN5_LINES, and the backend finds the line's ID in bw2.json
// by its label (`lineId`). Each label is the player's row; the game picks the wild or the foe's row
// itself.
import { FLOW, type Gen5Line, setLine, standardLine } from './lines.ts'

const HANDLERS = 'src/battle/handler'
const ITEMS = `${HANDLERS}/item_handlers.c`
const MOVES = `${HANDLERS}/move_handlers.c`
const ABILITIES = `${HANDLERS}/ability_handlers.c`
const SIDE = `${HANDLERS}/side_handlers.c`

/** The source of a line put in `file` by `put`, by its function. */
const putIn =
  <Put extends Gen5Line['source']['put']>(file: string, put: Put) =>
  (fn: string) => ({ file, function: fn, put })

const flowSet = putIn(FLOW, 'PutMsg SC_MSG_SET')
const flowString = putIn(FLOW, 'StrSetup set')
const flowPicked = putIn(FLOW, 'message literal')
const itemString = putIn(ITEMS, 'StrSetup set')
const itemPicked = putIn(ITEMS, 'message literal')
const moveString = putIn(MOVES, 'StrSetup set')
const movePicked = putIn(MOVES, 'message literal')
const sideString = putIn(SIDE, 'StrSetup set')
const abilityString = putIn(ABILITIES, 'StrSetup set')
const abilityPicked = putIn(ABILITIES, 'message literal')
const conditionPicked = putIn(`${HANDLERS}/condition_effects.c`, 'message literal')
const conditionRow = putIn(`${HANDLERS}/condition_effects.c`, 'message row')
const conditionItemRow = putIn(`${HANDLERS}/condition_effects.c`, 'item row')
const conditionString = putIn(`${HANDLERS}/condition_effects.c`, 'StrSetup set')
const flowStandard = putIn(FLOW, 'PutMsg SC_MSG_STD')
const posString = putIn(`${HANDLERS}/pos_handlers.c`, 'StrSetup set')

/** A status starts: the line GetConditionAddMessage picks by condition, bad poison apart. */
const added = (label: string) => setLine(label, conditionPicked('GetConditionAddMessage'))

/** A status that a Pokémon has already is refused, where the server says so. */
const refused = (label: string) => setLine(label, flowSet('AddConditionCheckFailStandard'))

/** A status ends by a handler's cure: the line Condition_SetCureMessage takes from the table. */
const cured = (label: string) => setLine(label, conditionRow('sConditionCureMessages'))

/** A status ends by an item: the line Condition_SetCureMessage takes from the table for one. */
const curedByItem = (label: string) => setLine(label, conditionItemRow('sConditionCureMessages'))

/** The lines of a status: its start, Toxic Orb's, Flame Orb's and Poison Touch's, its refusal to
 * Synchronize (#224), its damage, its cure, and the turn it stops a move
 * (ServerDisplay_MoveFailMessage by cause). A team's cure opens with Heal Bell's or Aromatherapy's
 * line, and says a wake-up and a thaw as any cure does (#159). */
const STATUS_LINES = {
  burned: added('Burned'),
  paralyzed: added('ParalyzedMayUnableMove'),
  frozen: added('FrozenSolid'),
  fellAsleep: added('FellAsleep'),
  poisoned: added('Poisoned'),
  badlyPoisoned: added('BadlyPoisoned'),
  toxicOrb: setLine('BadlyPoisonedBy', itemString('HandlerToxicOrb')),
  flameOrb: setLine('BurnedBy', itemString('HandlerFlameOrb')),
  poisonedIt: setLine('Poisoned_2', abilityString('HandlerPoisonTouch')),
  alreadyPoisoned: refused('AlreadyPoisoned'),
  alreadyBurned: refused('AlreadyHasBurn'),
  alreadyParalyzed: refused('AlreadyParalyzed'),
  hurtByPoison: setLine('HurtByPoison', conditionPicked('GetConditionDamageMessage')),
  hurtByBurn: setLine('HurtByItsBurn', conditionPicked('GetConditionDamageMessage')),
  wokeUp: setLine('WokeUp', flowSet('ServerControl_CureStatus')),
  thawed: setLine('ThawedOut', flowSet('ServerControl_CureStatus')),
  statusCured: setLine('SStatusReturnedNormal', flowSet('ServerControl_CureStatus')),
  bellChimed: standardLine('BellChimed', movePicked('HandlerHealBell')),
  soothingAroma: standardLine('SoothingAromaWaftedThrough', movePicked('HandlerAromatherapy')),
  poisonCured: cured('CuredItsPoisoning'),
  burnHealed: cured('SBurnHealed'),
  paralysisCured: cured('CuredParalysis'),
  fastAsleep: setLine('FastAsleep', flowSet('ServerDisplay_MoveFailMessage')),
  fullyParalyzed: setLine('ParalyzedCantMove', flowSet('ServerDisplay_MoveFailMessage')),
  frozenSolid: setLine('FrozenSolid_2', flowSet('ServerDisplay_MoveFailMessage')),
  flinched: setLine('FlinchedCouldntMove', flowSet('ServerDisplay_MoveFailMessage')),
} as const satisfies Record<string, Gen5Line>

/** Rest's sleep (HandlerRest), confusion's start, the line before each move of a confused Pokémon
 * and the line of its hit on itself, a status cured by a berry (#162), and confusion's end by its
 * turns and by a berry (#225). */
const REST_AND_CONFUSION_LINES = {
  restSlept: setLine('SleptBecameHealthy', moveString('HandlerRest')),
  becameConfused: added('BecameConfused'),
  fatigueConfused: setLine('BecameConfusedDueFatigue', moveString('HandlerThrashEnd')),
  confused: setLine('Confused', flowSet('ServerDisplay_Confused')),
  hurtItself: standardLine('HurtItselfItsConfusion', flowStandard('ServerDisplay_ConfusionDamage')),
  itemCuredPoison: curedByItem('SCuredItsPoison'),
  itemCuredBurn: curedByItem('SHealedItsBurn'),
  itemCuredParalysis: curedByItem('SCuredItsParalysis'),
  itemWokeUp: curedByItem('SWokeUp'),
  itemThawed: curedByItem('SDefrosted'),
  confusionOver: setLine('SnappedOutItsConfusion', flowSet('ServerControl_CheckConfusion')),
  itemEndedConfusion: curedByItem('SSnappedOutIts'),
} as const satisfies Record<string, Gen5Line>

/** Perish Song's line as all hear it (HandlerPerishSongStart) and each count at a turn's end
 * (PerishSongMessage), Mean Look's (HandlerSpiderWeb), and Destiny Bond's as its user readies it
 * (HandlerDestinyBondReady) and as it takes the attacker down (HandlerDestinyBondDamage, #162). */
const CONDITION_LINES = {
  perishSong: standardLine('AllPokemonHearingSong', movePicked('HandlerPerishSongStart')),
  perishCount: setLine('SPerishCountFell', conditionString('PerishSongMessage')),
  trapped: setLine('CanNoLongerEscape', moveString('HandlerSpiderWeb')),
  destinyBond: setLine('TryingTakeItsFoe', moveString('HandlerDestinyBondReady')),
  destinyBondTook: setLine('TookItsAttackerDown', moveString('HandlerDestinyBondDamage')),
} as const satisfies Record<string, Gen5Line>

/** The conditions that last across turns (#162): Leech Seed as it is sown and as it saps
 * (ConditionEndTurnLeechSeed), Wish as it comes true (HandlerPosWish), Wrap as it binds
 * (HandlerBindTextSet, a line for each of the seven binding moves), hurts (ConditionEndTurnBind)
 * and lets go, Encore as it starts (HandlerEncore) and ends, Taunt as it starts, wears off and
 * stops a move (ServerDisplay_MoveFailMessage), and Yawn as it starts (#225). */
const LASTING_LINES = {
  seeded: added('Seeded'),
  sapped: setLine('SHealthSappedBy', conditionPicked('ConditionEndTurnLeechSeed')),
  wishCameTrue: setLine('SWishCameTrue', posString('HandlerPosWish')),
  wrapped: setLine('WrappedBy', movePicked('HandlerBindTextSet')),
  squeezed: setLine('SqueezedBy', movePicked('HandlerBindTextSet')),
  clamped: setLine('Clamped', movePicked('HandlerBindTextSet')),
  trappedInFire: setLine('BecameTrappedFieryVortex', movePicked('HandlerBindTextSet')),
  trappedBySand: setLine('BecameTrappedBySand', movePicked('HandlerBindTextSet')),
  trappedBySwirling: setLine('BecameTrappedBySwirling', movePicked('HandlerBindTextSet')),
  trappedInVortex: setLine('BecameTrappedVortex', movePicked('HandlerBindTextSet')),
  hurtByBind: setLine('HurtBy', conditionString('ConditionEndTurnBind')),
  freedFromBind: cured('FreedFrom'),
  encored: setLine('ReceivedEncore', moveString('HandlerEncore')),
  encoreEnded: cured('SEncoreEnded'),
  taunted: added('FellTaunt'),
  tauntWoreOff: cured('STauntWoreOff'),
  tauntBlocked: setLine('CantUseAfterTaunt', flowSet('ServerDisplay_MoveFailMessage')),
  drowsy: added('GrewDrowsy'),
} as const satisfies Record<string, Gen5Line>

/** A stat stage up or down, and at its limit: the game picks the stat, the degree and the row
 * from the arguments (FormatStatChange, FormatStatLimit in btl_string.c). A raise by an item names
 * the item, and Belly Drum's raise has the line of HandlerBellyDrum (#162). */
const STAT_LINES = {
  statRose: setLine('SAttackRose', flowSet('ServerDisplay_StatChange')),
  statFell: setLine('SAttackFell', flowSet('ServerDisplay_StatChange')),
  statWontRise: setLine('SAttackWontGo', flowSet('ServerDisplay_StatChangeLimit')),
  statWontFall: setLine('SAttackWontGo_2', flowSet('ServerDisplay_StatChangeLimit')),
  itemRaisedStat: setLine('RaisedSAttack', flowSet('ServerDisplay_StatChange')),
  bellyDrum: setLine('CutItsOwnHp', moveString('HandlerBellyDrum')),
} as const satisfies Record<string, Gen5Line>

/** Sand's and hail's damage, and Stealth Rock's and Spikes' set, hit and end; the game picks the
 * foe's row of a side's line by the side argument. Each hazard's move passes its set line to
 * CommonCreateSideEffect, which sets it up again for each layer, and Rapid Spin's clearing shows
 * ServerDisplay_SideEffectEnd's line, through BattleHandler_RemoveSideEffectCore. Reflect and
 * Safeguard start and end the same way, and Safeguard has a line for a status it keeps off
 * (#162). Light Screen, Tailwind and Wide Guard create their side effect alike (#202), and
 * Follow Me's and Rage Powder's one line names the Pokémon. */
const FIELD_LINES = {
  sandHurts: setLine('BuffetedBySandstorm', flowString('ServerControl_WeatherDamage')),
  hailHurts: setLine('BuffetedByHail', flowString('ServerControl_WeatherDamage')),
  stealthRockSet: standardLine('PointedStonesFloatAir', movePicked('HandlerStealthRock')),
  stealthRockHit: setLine('PointedStonesDugInto', sideString('HandlerSideStealthRock')),
  stealthRockEnd: standardLine(
    'PointedStonesDisappearedFrom',
    flowPicked('ServerDisplay_SideEffectEnd'),
  ),
  spikesSet: standardLine('SpikesWereScatteredAll', movePicked('HandlerSpikes')),
  spikesHit: setLine('HurtBySpikes', sideString('HandlerSideSpikes')),
  spikesEnd: standardLine('SpikesDisappearedFromAround', flowPicked('ServerDisplay_SideEffectEnd')),
  reflectSet: standardLine('ReflectRaisedTeamsDefense', movePicked('HandlerReflect')),
  reflectEnd: standardLine('TeamsReflectWoreOff', flowPicked('ServerDisplay_SideEffectEnd')),
  safeguardSet: standardLine('TeamBecameCloakedMystical', movePicked('HandlerSafeguard')),
  safeguardEnd: standardLine('TeamNoLongerProtected', flowPicked('ServerDisplay_SideEffectEnd')),
  safeguardBlocked: setLine('ProtectedBySafeguard', sideString('HandlerSideSafeguardFixFail')),
  lightScreenSet: standardLine('LightScreenRaisedTeams', movePicked('HandlerLightScreen')),
  lightScreenEnd: standardLine('TeamsLightScreenWore', flowPicked('ServerDisplay_SideEffectEnd')),
  tailwindSet: standardLine('TailwindBlewFromBehind', movePicked('HandlerTailwind')),
  tailwindEnd: standardLine('TeamsTailwindPeteredOut', flowPicked('ServerDisplay_SideEffectEnd')),
  wideGuardSet: standardLine('WideGuardProtectedTeam', movePicked('HandlerWideGuard')),
  followMe: setLine('BecameCenterAttention', moveString('HandlerFollowMeTextSet')),
} as const satisfies Record<string, Gen5Line>

/** The field effects that last turns, each with the line of its start (the handler's) and of its
 * end (ServerControl_FieldEffectEnd's): the rooms and Gravity (#202). Trick Room's start is a set
 * line with its user; the others are standard lines. */
const ROOM_LINES = {
  trickRoomSet: setLine('TwistedDimensions', moveString('HandlerTrickRoom')),
  trickRoomEnd: standardLine(
    'TwistedDimensionsReturnedNormal',
    flowPicked('ServerControl_FieldEffectEnd'),
  ),
  gravitySet: standardLine('GravityIntensified', movePicked('HandlerGravity')),
  gravityEnd: standardLine('GravityReturnedNormal', flowPicked('ServerControl_FieldEffectEnd')),
  wonderRoomSet: standardLine('CreatedBizarreAreaWhich', movePicked('HandlerWonderRoom')),
  wonderRoomEnd: standardLine('WonderRoomWoreOff', flowPicked('ServerControl_FieldEffectEnd')),
  magicRoomSet: standardLine('CreatedBizarreAreaWhich_2', movePicked('HandlerMagicRoom')),
  magicRoomEnd: standardLine('MagicRoomWoreOff', flowPicked('ServerControl_FieldEffectEnd')),
} as const satisfies Record<string, Gen5Line>

/** The lines of an ability that takes a move in (#142): an absorbing ability's heal, and its line
 * at full HP or at the stat's limit (CommonTypeRecoverHP; CommonTypeNoEffectRankUp sets up the
 * same at its limit), Flash Fire's (HandlerFlashFireCheckNoEffect), and Sticky Hold's after Knock
 * Off's hit (HandlerStickyHoldReaction). */
const NO_EFFECT_LINES = {
  absorbHeal: setLine('SHpRestored', abilityString('CommonTypeRecoverHP')),
  noEffect: setLine('DoesntAffect', abilityString('CommonTypeRecoverHP')),
  flashFire: setLine('PowerSFireType', abilityString('HandlerFlashFireCheckNoEffect')),
  itemCannotBeStolen: setLine('SItemCannotStolen', abilityString('HandlerStickyHoldReaction')),
} as const satisfies Record<string, Gen5Line>

/** A held item's lines, Knock Off's, Trick's swap (HandlerTrick sets up the switch and one obtained
 * line for each item that moves), Iron Barbs' and Rough Skin's (HandlerRoughSkin), and the lines of
 * the abilities that announce themselves as their Pokémon comes in: Mold Breaker's, Teravolt's and
 * Turboblaze's, which HandlerMoldBreakerMemberIn picks by the ability, and Pressure's
 * (HandlerPressureMemberIn). Black Sludge's heal sets up Leftovers' line. Thief's item, Trace's
 * ability and the stats that Clear Body keeps have a line each (#162), as has the berry that
 * Bug Bite or Pluck takes (HandlerPluck, #225), and so has the end of
 * Illusion's disguise (#199). */
const ITEM_AND_ABILITY_LINES = {
  sitrusBerry: setLine('RestoredItsHealthUsing', itemString('HandlerSitrusBerryUse')),
  oranBerry: setLine('RestoredItsHealthUsing', itemString('HandlerOranBerryUse')),
  pinchBerry: setLine('RestoredItsHealthUsing', itemString('CommonPinchBerry')),
  custapBerry: setLine('SLetMoveFirst', itemString('HandlerCustapBerryUse')),
  lifeOrb: setLine('LostSomeItsHp', itemString('HandlerLifeOrbReaction')),
  redCard: setLine('HeldUpItsRed', itemString('HandlerRedCard')),
  ejectButton: setLine('SwitchedOutEjectButton', itemString('HandlerEjectButtonUse')),
  rockyHelmet: setLine('HurtByRockyHelmet', itemString('HandlerRockyHelmet')),
  blackSludge: setLine('RestoredLittleHpUsing', itemString('HandlerBlackSludge')),
  airBalloon: setLine('FloatsAirItsAir', itemString('HandlerAirBalloonMemberIn')),
  airBalloonPopped: setLine('SAirBalloonPopped', itemString('HandlerAirBalloonDamageReaction')),
  knockedOff: setLine('KnockedOffS', moveString('HandlerKnockOff')),
  trickSwitched: setLine('SwitchedItemsItsTarget', moveString('HandlerTrick')),
  itemObtained: setLine('ObtainedOne', moveString('HandlerTrick')),
  stolen: setLine('StoleS_2', moveString('HandlerThief')),
  stoleBerry: setLine('StoleAteItsTargets', moveString('HandlerPluck')),
  ironBarbs: setLine('Hurt_2', abilityString('HandlerRoughSkin')),
  moldBreaker: setLine('BreaksMold', abilityPicked('HandlerMoldBreakerMemberIn')),
  teravolt: setLine('RadiatingBurstingAura', abilityPicked('HandlerMoldBreakerMemberIn')),
  turboblaze: setLine('RadiatingBlazingAura', abilityPicked('HandlerMoldBreakerMemberIn')),
  pressure: setLine('ExertingItsPressure', abilityString('HandlerPressureMemberIn')),
  traced: setLine('TracedS', abilityString('HandlerTrace')),
  illusionOver: setLine('SIllusionWoreOff', abilityString('CommonIllusionBreak')),
  statsKept: setLine('SStatsWereNot', abilityPicked('HandlerClearBodyGuard')),
} as const satisfies Record<string, Gen5Line>

/** The lines beside a move's hit (#202, hit-items.ts): a Gem's standard line with the item and the
 * move, a weakening berry's, a Focus Sash's and a Focus Band's, which share one, and the line of a
 * hit endured by Sturdy or Endure, with Endure's line as its user braces itself. */
const HIT_ITEM_LINES = {
  gemStrengthened: standardLine('StrengthenedSPower', itemPicked('CommonGemDecide')),
  berryWeakened: setLine('WeakenedDamage', itemString('HandlerCommonResistBerryDamageAfter')),
  focusSash: setLine('HungUsingIts', itemString('HandlerFocusSashUse')),
  focusBand: setLine('HungUsingIts', itemString('HandlerFocusBandUse')),
  sturdyEndured: setLine('EnduredHit', abilityString('HandlerSturdySurvive')),
  enduredHit: setLine('EnduredHit', flowSet('ServerControl_Endure')),
  braced: setLine('BracedItself', moveString('HandlerEndure')),
} as const satisfies Record<string, Gen5Line>

/** The moves' own effects: Protect and its block, Focus Punch, a drain, a recoil, a status move's
 * heal of its user (ServerControl_SimpleRecover), Substitute's
 * start, hit and end (the hit and the end pass their line to ServerDisplay_SkyDropTargetAppear),
 * Solar Beam's charge, which its handler puts as the charge starts (#110), a multi-hit's count
 * (ServerControl_DamageMultiHit, #162), and Transform's line, which HandlerImposter puts too
 * (#262). */
const MOVE_LINES = {
  protected: setLine('ProtectedItself', moveString('HandlerProtect')),
  protectBlocked: setLine('ProtectedItself_2', flowSet('ServerControl_RemoveNoEffectTargets')),
  focusing: setLine('TighteningItsFocus', moveString('HandlerFocuspunch')),
  drained: setLine('HadItsEnergyDrained', flowPicked('ServerControl_DamageDrain')),
  recoil: setLine('DamagedByRecoil', flowString('ServerControl_CalcRecoil')),
  hpRestored: setLine('SHpRestored', flowSet('ServerControl_SimpleRecover')),
  substitute: setLine('PutSubstitute', flowSet('ServerControl_Substitute')),
  substituteHit: setLine('SubstituteTookDamage', flowPicked('ServerControl_DamageSubstitute')),
  substituteFaded: setLine('SSubstituteFaded', flowPicked('ServerControl_BreakSubstitute')),
  absorbedLight: setLine('AbsorbedLight', moveString('HandlerSolarBeamCharge')),
  hitCount: standardLine('HitTimeS', flowStandard('ServerControl_DamageMultiHit')),
  transformed: setLine('TransformedInto', moveString('HandlerTransform')),
} as const satisfies Record<string, Gen5Line>

/** Every line of the effects, by our name. */
export const GEN5_EFFECT_LINES = {
  ...STATUS_LINES,
  ...REST_AND_CONFUSION_LINES,
  ...CONDITION_LINES,
  ...LASTING_LINES,
  ...STAT_LINES,
  ...FIELD_LINES,
  ...ROOM_LINES,
  ...ITEM_AND_ABILITY_LINES,
  ...HIT_ITEM_LINES,
  ...MOVE_LINES,
  ...NO_EFFECT_LINES,
} as const satisfies Record<string, Gen5Line>
