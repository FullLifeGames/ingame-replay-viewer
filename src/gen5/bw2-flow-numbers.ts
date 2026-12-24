// The numbers of Black 2's battle server that its flow and handlers put, read from pokebw2 by
// scripts/gen5-bw2-flow.ts, scripts/gen5-bw2-switch.ts and scripts/gen5-bw2-effects.ts into the
// keys `flow` and `effects` of build/gen5/bw2.json (#107 to #110, #142). Bw2Numbers in
// bw2-numbers.ts holds both.

/** The numbers of a switch that a move makes, which its handler puts as literals
 * (scripts/gen5-bw2-switch.ts, #142), each record by the moves' constants. */
export interface SwitchNumbers {
  /** The effect at the user's position after U-turn's or Volt Switch's switch (HandlerUturn). */
  selfSwitchEffects: Record<string, number>
  /** The effect SC_RECALL shows as Dragon Tail or Circle Throw drags (HandlerCircleThrow). */
  dragEffects: Record<string, number>
  /** The condition flag Baton Pass sets on its user before the switch (HandlerBatonPass). */
  batonPassFlag: number
}

/** The numbers the server's flow puts as literals (scripts/gen5-bw2-flow.ts), which pokebw2 has
 * no name for (#107, #108, #110), and a move's switch (#142). */
export interface FlowNumbers extends SwitchNumbers {
  /** The effectiveness category of the hit flash's SC_DAMAGE_PLURAL, which picks the hit sound. */
  damageKinds: { plain: number; super: number; resisted: number }
  /** The effect SC_EFFECT_BY_POS shows at a Pokémon that heals. */
  recoverEffect: number
  /** The effects SC_RECALL shows as a Pokémon leaves: by a switch, or by a drag (#108). */
  switchEffects: { switchOut: number; drag: number }
  /** The flag of SC_FAINT_HP_GAUGE for a Pokémon that faints with HP left (#108). */
  faintGaugeFlag: number
  /** The index SC_MOVE_ANIM shows as a charged move fires (ServerControl_CheckChargeTurn, #110). */
  chargeRelease: number
}

/** The conditions moves add (#162), each value as `base` plus a step per number it names:
 * - Perish Song's at its most turns;
 * - Mean Look's by the trapper's mon ID (BtlCalc_MakePokeCondition in HandlerSpiderWeb);
 * - Leech Seed's by the seeder's position (MakeConditionParamPermanent in HandlerLeechSeed);
 * - Wrap's at its most turns by the binder's mon ID and the move (MakeConditionDependPokeTurns,
 *   HandlerBind's Condition_SetParam);
 * - Encore's by the move it holds (AddTurnCondition) and Taunt's (BtlCalc_MakeTurnCondition), each
 *   a turn longer, `acted`, for a target that used its move this turn;
 * - Torment's for good (MakeConditionPermanent);
 * - Disable's by the move it holds (AddTurnCondition), a turn longer for a target that used its
 *   move this turn, as HandlerCursedBody's too;
 * - Heal Block's at its most turns;
 * - the Choice lock's for good, by the move it locks into (HandlerChoiceItemCommonMoveLock, #241);
 * - Imprison's field effect, by its user's mon ID (MakeConditionDependPoke in HandlerImprison).
 * `leechSeedEffect` goes out between the seeder's and the seeded Pokémon's positions
 * (ConditionEndTurnLeechSeed), and `bindEffects`, by the binding move's constant, at the held
 * Pokémon (ConditionEndTurnBind). */
export interface MoveConditionNumbers {
  perishSong: number
  trapper: { base: number; perMon: number }
  seeder: { base: number; perPos: number }
  binder: { base: number; perMon: number; perMove: number }
  encore: { base: number; acted: number; perMove: number }
  taunt: { base: number; acted: number }
  torment: number
  disable: { base: number; acted: number; perMove: number }
  healBlock: number
  choiceLock: { base: number; perMove: number }
  imprison: { effect: number; base: number; perMon: number }
  leechSeedEffect: number
  bindEffects: Record<string, number>
}

/** The effect and value SC_OP_ADD_FIELD_EFFECT carries for a field effect that lasts turns, by the
 * move that sets it (scripts/gen5-bw2-field-effects.ts, #202). */
export interface FieldEffectNumbers {
  trickRoom: { effect: number; value: number }
  gravity: { effect: number; value: number }
  wonderRoom: { effect: number; value: number }
  magicRoom: { effect: number; value: number }
}

/** What SC_OP_CONDITION_TURN_CHECK carries and counts (scripts/gen5-bw2-turn-check.ts, #202). */
export interface TurnCheckNumbers {
  /** The conditions the server walks, the zero after the last one among them
   * (ServerControl_TurnCheckConditions). */
  walked: number
  /** The mon ID of each slot that no Pokémon in place fills, one for each slot of the array. */
  emptyMonIds: number[]
  /** The bits of a mon ID in the packed word, the first slot's lowest (BtlCalc_PackMonIDs). */
  monIdBits: number
  /** Where a condition's value holds its turns: `step` for one turn, and how many `values` the
   * field has. */
  turns: { step: number; values: number }
}

/** The numbers of the effects' sequences (scripts/gen5-bw2-effects.ts, #109), conditions,
 * abilities and moves by pokebw2's names. */
export interface EffectNumbers {
  /** The effect shown at a Pokémon as a condition starts (ServerControl_AddCondition). */
  addEffects: Record<string, number>
  /** The effect shown at a Pokémon that poison or a burn hurts (ServerControl_ConditionDamage). */
  damageEffects: Record<string, number>
  /** SC_OP_SET_CONDITION's values: a status for good, bad poison, sleep at its most turns, Rest's
   * sleep (HandlerRest) and confusion at its most turns (BtlCalc_MakeDefaultCondition, #162). */
  conditionValues: {
    permanent: number
    badlyPoisoned: number
    sleep: number
    rest: number
    confusion: number
  }
  /** SC_OP_SET_CONDITION's values of the conditions moves add (scripts/gen5-bw2-move-conditions.ts,
   * #162), and the effects of the damage some of them deal at a turn's end. */
  moveConditions: MoveConditionNumbers
  /** What the turn check of the conditions carries (#202). */
  turnCheck: TurnCheckNumbers
  /** The effect and value of each field effect that lasts turns (#202). */
  fieldEffects: FieldEffectNumbers
  /** The icon SC_SET_GAUGE_STATUS shows for bad poison (ServerDisplay_AddCondition). */
  badlyPoisonedGauge: number
  /** SC_WEATHER_START's turns for a weather that lasts (BtlServerFlow_StartBattle). */
  weatherTurns: number
  /** A client's side is `client & sideMask` (GetClientSide). */
  sideMask: number
  /** Sand's and hail's effects: at each Pokémon hit, and once over the field after the hits. */
  sandEffects: { hit: number; after: number }
  /** SC_HIDE_MSG_WINDOW's argument as the turn's end starts (ServerControl_TurnCheck). */
  hideWindow: number
  /** The effect at Focus Punch's user before its turn (HandlerFocuspunch). */
  focusEffect: number
  /** The abilities whose handlers run as their Pokémon comes in (BTL_EVENT_MEMBER_IN). */
  memberInAbilities: string[]
  /** The abilities whose handlers run as a move checks its targets for no effect
   * (BTL_EVENT_CHECK_NO_EFFECT_3, ServerControl_RemoveNoEffectTargets; #142). */
  noEffectAbilities: string[]
  /** The condition flag Flash Fire sets as it takes a Fire move in
   * (HandlerFlashFireCheckNoEffect's BTL_HANDLER_SET_CONTINUE_FLAG; #142). */
  flashFireFlag: number
  /** The index SC_MOVE_ANIM shows as Thief takes an item (HandlerThief, #162). */
  stealLook: number
  /** The moves whose type the server sets in battle: those of the handlers at
   * BTL_EVENT_GET_MOVE_PARAM that rewrite BTL_EVAR_MOVE_TYPE (#142). */
  typedInBattle: string[]
  /** The moves HandlerStickyHoldNoEffect takes out at the no-effect check (#142). */
  stickyHoldMoves: string[]
  /** The moves whose adder gives them HandlerSpiderWeb, the trap of Mean Look (#195). */
  trappingMoves: string[]
}
