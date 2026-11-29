// The invented C of pokebw2's handler files that the line check's specs hand to it (#109, #141):
// the handlers that put or pick the backend's lines, in an order of their own, each reduced to the
// shape the reader accepts, with numbers of our own and each callee's parameters in an order of
// their own. The message IDs match the lines of TEXT_INPUT (gen5-bw2-text.fixtures.ts), and some
// handlers also put a message of the other kind as a decoy. FLOW_INPUT (gen5-bw2-flow.fixtures.ts)
// joins them to the flow's own C, and scripts/gen5-fixtures-real.test.ts compares the message IDs
// the line check reads from them with the generated ones.
import type { FlowInput } from './gen5-bw2-flow.ts'

export const HANDLER_INPUT: Omit<FlowInput, 'flowC'> = {
  itemsC: `// Invented
static void HandlerLeftoversUse(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work);

static void HandlerLifeOrbReaction(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 21);
}

static void HandlerLeftoversUse(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 5, 3);
    BattleHandler_StrSetup(&param->string, BTL_HANDLER_STRING_SET, 2);
}

static void HandlerAirBalloonDamageReaction(BattleEventItem *item, BtlServerFlow *flow, u8 monId) {
    BattleHandler_StrSetup(&param->string, 6, 12);
}

static void HandlerToxicOrb(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 25);
}

static void HandlerCustapBerryUse(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, BTL_HANDLER_STRING_SET, 30);
}

static void HandlerAirBalloonMemberIn(BattleEventItem *item, BtlServerFlow *flow, u8 monId) {
    BattleHandler_StrSetup(&param->string, 6, 50);
}

static void HandlerSitrusBerryUse(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 44);
}

static void HandlerRockyHelmet(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 58);
}

static void HandlerBlackSludge(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&recoverParam->string, 6, 2);
    BattleHandler_StrSetup(&damageParam->string, 6, 13);
}
`,
  movesC: `// Invented
static void HandlerFocuspunch(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    effect->effect = 11;
    BattleHandler_StrSetup(&message->string, 6, 35);
}

static void HandlerKnockOff(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 16);
}

static void HandlerStealthRock(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    CommonCreateSideEffect(item, flow, monId, work, side, 4, cont, 10);
}

static void HandlerSpikes(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    CommonCreateSideEffect(item, flow, monId, work, cont, side, 13, 3);
}

static void HandlerSolarBeamCharge(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msg->string, 5, 3);
    BattleHandler_StrSetup(&msg->string, 6, 56);
}

static void HandlerTrick(BattleEventItem *item, u8 monId, BtlServerFlow *flow, s32 *work) {
    if (userItem != 0) {
        BattleHandler_StrSetup(&param->secondString, 6, 70);
        BattleHandler_AddArg(&param->secondString, targetId);
    }
    BattleHandler_StrSetup(&param->firstString, BTL_HANDLER_STRING_SET, 72);
    BattleHandler_StrSetup(&param->noteString, 5, 71);
    if (targetItem != 0) {
        BattleHandler_StrSetup(&param->thirdString, 6, 70);
    }
}

static void HandlerProtect(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msgParam->string, 6, 47);
}
`,
  abilitiesC: `// Invented
static void HandlerRoughSkin(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 41);
}

void HandlerMoldBreakerMemberIn(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    message = subId == ABILITY_TERAVOLT ? 69 : subId == ABILITY_TURBOBLAZE ? 65 : 68;
    BattleHandler_StrSetup(&param->string, BTL_HANDLER_STRING_SET, message);
}

void HandlerPressureMemberIn(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 5, 64);
    BattleHandler_StrSetup(&param->string, 6, 63);
}
`,
  sideC: `// Invented
static void HandlerSideStealthRock(BattleEventItem *item, BtlServerFlow *flow, u8 side) {
    BattleHandler_StrSetup(&damage->string, 6, 20);
}

static void HandlerSideSpikes(u8 side, BattleEventItem *item, BtlServerFlow *flow) {
    BattleHandler_StrSetup(&damage->string, 6, 66);
}
`,
  conditionsC: `// Invented
static s32 GetConditionAddMessage(s32 condition, BattleCondition value);

static s32 GetConditionDamageMessage(u32 condition) {
    switch (condition) {
    case CONDITION_BURN:
        return 10;
    case CONDITION_CURSE:
        return 2;
    case CONDITION_POISON:
        return 49;
    }
    return -1;
}

static s32 GetConditionAddMessage(s32 condition, BattleCondition value) {
    s32 message = -1;
    switch (condition) {
    case CONDITION_SLEEP:
        message = 19;
        break;
    case CONDITION_POISON:
        message = Condition_IsBadlyPoisoned(value) ? 46 : 31;
        break;
    case CONDITION_PARALYSIS:
        message = 39;
        break;
    case CONDITION_CONFUSION:
        message = 13;
        break;
    case CONDITION_BURN:
        message = 11;
        break;
    case CONDITION_FREEZE:
        message = 27;
        break;
    }
    return message;
}
`,
}
