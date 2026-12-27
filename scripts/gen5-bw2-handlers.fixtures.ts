// The invented C of pokebw2's handler files that the line check's specs hand to it (#109, #141,
// #142): the handlers that put or pick the backend's lines, in an order of their own, each reduced
// to the shape the reader accepts, with numbers of our own and each callee's parameters in an order
// of their own. The message IDs match the lines of TEXT_INPUT (gen5-bw2-text.fixtures.ts), and some
// handlers also put a message of the other kind as a decoy. FLOW_INPUT (gen5-bw2-flow.fixtures.ts)
// joins them to the flow's own C, and scripts/gen5-fixtures-real.test.ts compares the message IDs
// the line check reads from them with the generated ones. The move handlers also hold what the
// switch reader (gen5-bw2-switch.ts) reads: the move table, the adders and their handler tables of
// U-turn, Circle Throw and Baton Pass, in an order of their own beside a decoy, Protect's; the
// guard compares what it reads from them as well. The conditions' C lives in
// gen5-bw2-condition-effects.fixtures.ts, the items' in gen5-bw2-item-handlers.fixtures.ts, and the
// handlers of a charge in gen5-bw2-charge-handlers.fixtures.ts.
import { CHARGE_HANDLERS_C } from './gen5-bw2-charge-handlers.fixtures.ts'
import { CONDITION_EFFECTS_C } from './gen5-bw2-condition-effects.fixtures.ts'
import type { FlowInput } from './gen5-bw2-flow.ts'
import { ITEM_HANDLERS_C } from './gen5-bw2-item-handlers.fixtures.ts'

export const HANDLER_INPUT: Omit<FlowInput, 'flowC'> = {
  itemsC: ITEM_HANDLERS_C,
  movesC: `// Invented
static void HandlerDestinyBondDamage(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 105);
}

static void HandlerPerishSongStart(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&message->string, BTL_HANDLER_STRING_STANDARD, 25);
}

static void HandlerBindTextSet(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    case MOVE_WRAP: message = 109; break;
    case MOVE_BIND: message = 128; break;
    case MOVE_CLAMP: message = 129; break;
    case MOVE_FIRE_SPIN: message = 130; break;
    case MOVE_SAND_TOMB: message = 131; break;
    case MOVE_MAGMA_STORM: message = 132; break;
    case MOVE_WHIRLPOOL: message = 133; break;
}

static void HandlerEncore(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 112);
}

static void HandlerThrashEnd(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&confuse->string, 6, 126);
}

static void HandlerImprison(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    param->string.message = 175;
}

static void HandlerSpiderWeb(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 103);
}

static void HandlerDestinyBondReady(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 104);
}

static void HandlerBellyDrum(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msgParam->string, 6, 90);
}

static void HandlerLightScreen(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    CommonCreateSideEffect(item, flow, monId, work, cont, side, 3, 28);
}

static void HandlerTailwind(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    CommonCreateSideEffect(item, flow, monId, work, cont, side, 12, 30);
}

static void HandlerWideGuard(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    CommonCreateSideEffect(item, flow, monId, work, cont, side, 14, 32);
}

static void HandlerQuickGuard(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    CommonCreateSideEffect(item, flow, monId, work, cont, side, 15, 41);
}

static void HandlerTrickRoom(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&add->string, 6, 137);
}

static void HandlerGravity(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    param->string.enabled = 1;
    param->string.message = 34;
}

static void HandlerWonderRoom(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 1, 36);
}

static void HandlerMagicRoom(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 1, 38);
}

static void HandlerEndure(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 142);
}

static void HandlerFollowMeTextSet(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&message->string, 6, 136);
}

static void HandlerSafeguard(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    CommonCreateSideEffect(item, flow, monId, work, cont, side, 7, 22);
}

static void HandlerRest(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&condition->string, 6, 94);
}

static void HandlerPluck(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 150);
}

static void HandlerThief(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&swapParam->firstString, 6, 89);
}

static void HandlerReflect(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    CommonCreateSideEffect(item, flow, monId, work, cont, side, 9, 20);
}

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

static void HandlerAromatherapy(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    CommonCureAllyMonStatus(14, item, flow, monId, work);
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

static void HandlerHealBell(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    CommonCureAllyMonStatus(16, item, flow, monId, work);
}

static void HandlerHelpingHandReady(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    msg = BattleHandler_PushWork(flow, BTL_HANDLER_MESSAGE, monId);
    BattleHandler_StrSetup(&msg->string, 6, 119);
    BattleHandler_AddArg(&msg->string, monId);
    BattleHandler_AddArg(&msg->string, targetId);
}

static void HandlerAllySwitch(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    param = BattleHandler_PushWork(flow, BTL_HANDLER_SWAP_POKE, monId);
    BattleHandler_StrSetup(&param->string, 6, 135);
    BattleHandler_AddArg(&param->string, monId);
    BattleHandler_AddArg(&param->string, allyId);
}

static void HandlerTransform(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    param = BattleHandler_PushWork(flow, BTL_HANDLER_TRANSFORM, monId);
    BattleHandler_StrSetup(&param->string, 6, 180);
    BattleHandler_AddArg(&param->string, monId);
}

static void HandlerProtect(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&msgParam->string, 6, 47);
}

static const MoveEventAddEntry sMoveEventAddTable[] = {
    { MOVE_DRAGON_TAIL, EventAddCircleThrow },
    { MOVE_VOLT_SWITCH, EventAddUturn },
    { MOVE_PROTECT, EventAddProtect },
    { MOVE_BATON_PASS, EventAddBatonPass },
    { MOVE_U_TURN, EventAddUturn },
    { MOVE_CIRCLE_THROW, EventAddCircleThrow },
};

static void HandlerUturn(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work);

static const BattleEventHandlerEntry sHandlersProtect[] = {
    { BTL_EVENT_MOVE_EXECUTE_CHECK, HandlerProtect },
};

static const BattleEventHandlerEntry *EventAddUturn(u32 *priority) {
    *priority = NELEMS(sHandlersUturn);
    return sHandlersUturn;
}

static const BattleEventHandlerEntry sCircleThrowHandlers[] = {
    { BTL_EVENT_DAMAGE_PROCESS_END, HandlerCircleThrow },
};

static void HandlerCircleThrow(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (BattleEventVar_GetValue(BTL_EVAR_ATTACKER) == monId) {
        param = BattleHandler_PushWork(flow, BTL_HANDLER_FORCE_SWITCH, monId);
        param->effect = BattleEventItem_GetSubID(item) == MOVE_CIRCLE_THROW ? 0x2c2 : 0x2bd;
        BattleHandler_PopWork(flow, param);
    }
}

static const BattleEventHandlerEntry sHandlersUturn[] = {
    { BTL_EVENT_DAMAGE_PROCESS_END, HandlerUturn },
};

static const BattleEventHandlerEntry *EventAddProtect(u32 *priority) {
    *priority = 2;
    return sHandlersProtect;
}

static void HandlerBatonPass(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (BattleEventVar_GetValue(BTL_EVAR_ATTACKER) == monId) {
        param = BattleHandler_PushWork(flow, BTL_HANDLER_ADD_POS_EFFECT, monId);
        param->effect = 7;
        BattleHandler_PopWork(flow, param);
        flag = BattleHandler_PushWork(flow, BTL_HANDLER_SET_CONTINUE_FLAG, monId);
        flag->flag = 0x13;
        BattleHandler_PopWork(flow, flag);
        sw = BattleHandler_PushWork(flow, BTL_HANDLER_SWITCH, monId);
        sw->flag = 1;
        BattleHandler_PopWork(flow, sw);
    }
}

static const BattleEventHandlerEntry *EventAddCircleThrow(u32 *priority) {
    *priority = NELEMS(sCircleThrowHandlers);
    return sCircleThrowHandlers;
}

static void HandlerUturn(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (BattleEventVar_GetValue(BTL_EVAR_ATTACKER) == monId) {
        param = BattleHandler_PushWork(flow, BTL_HANDLER_SWITCH, monId);
        BattleHandler_StrSetup(&param->firstString, BTL_HANDLER_STRING_SET, 74);
        BattleHandler_AddArg(&param->firstString, monId);
        BattleHandler_PopWork(flow, param);
        effect = BattleHandler_PushWork(flow, BTL_HANDLER_EFFECT_AT_POS, monId);
        effect->pos1 = BtlServerFlow_MonIDToPos(flow, monId);
        effect->effect = BattleEventItem_GetSubID(item) == MOVE_U_TURN ? 0x2b1 : 0x2b6;
        effect->pos2 = 9;
        BattleHandler_PopWork(flow, effect);
    }
}

static const BattleEventHandlerEntry sHandlersBatonPass[] = {
    { BTL_EVENT_UNCATEGORIZED_MOVE, HandlerBatonPass },
};

static const BattleEventHandlerEntry *EventAddBatonPass(u32 *priority) {
    *priority = NELEMS(sHandlersBatonPass);
    return sHandlersBatonPass;
}
${CHARGE_HANDLERS_C}`,
  abilitiesC: `// Invented
static void HandlerSturdySurvive(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 141);
}

void HandlerPoisonTouch(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 143);
}

void HandlerTrace(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 86);
}

void CommonIllusionBreak(BattleEventItem *item, BtlServerFlow *flow, u8 monId) {
    BattleHandler_StrSetup(&param->string, 6, 127);
}

void HandlerLightningRodStart(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 19 << 3);
}

void HandlerTelepathy(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, 6, 154);
}

void HandlerClearBodyGuard(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    CommonStatDropGuardFixed(96, flow, monId, work);
}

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

void HandlerStickyHoldReaction(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleHandler_StrSetup(&param->string, BTL_HANDLER_STRING_SET, 76);
}

void CommonTypeRecoverHP(BtlServerFlow *flow, u32 divisor, u8 monId) {
    if (!IsMonFullHP(mon)) {
        BattleHandler_StrSetup(&work->string, 6, 62);
    } else {
        BattleHandler_StrSetup(&message->string, 5, 0);
        BattleHandler_StrSetup(&message->string, 6, 0);
    }
}

void HandlerFlashFireCheckNoEffect(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (!GetAdditionalConditionFlag(GetBattleMon(flow, monId), 3)) {
        BattleHandler_StrSetup(&message->string, 6, 73);
    } else {
        BattleHandler_StrSetup(&message->string, 6, 0);
    }
}
`,
  sideC: `// Invented
static void HandlerSideStealthRock(BattleEventItem *item, BtlServerFlow *flow, u8 side) {
    BattleHandler_StrSetup(&damage->string, 6, 20);
}

static void HandlerSideSafeguardFixFail(BattleEventItem *item, BtlServerFlow *flow, u8 side) {
    BattleHandler_StrSetup(&message->string, 6, 99);
}

static void HandlerSideWideGuard(BattleEventItem *item, BtlServerFlow *flow, u8 side) {
    BattleHandler_StrSetup(&string->string, 6, 151);
}

static void HandlerSideQuickGuard(BattleEventItem *item, BtlServerFlow *flow, u8 side) {
    BattleHandler_StrSetup(&string->string, 6, 153);
}

static void HandlerSideSpikes(u8 side, BattleEventItem *item, BtlServerFlow *flow) {
    BattleHandler_StrSetup(&damage->string, 6, 66);
}
`,
  posC: `// Invented
static void HandlerPosWish(BattleEventItem *item, BtlServerFlow *flow, u8 pos, s32 *work) {
    BattleHandler_StrSetup(&recover->string, 6, 108);
}
`,
  conditionsC: CONDITION_EFFECTS_C,
}
