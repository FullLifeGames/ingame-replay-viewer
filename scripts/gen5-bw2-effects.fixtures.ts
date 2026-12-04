// The invented C that the effect reader's specs hand to it (#109): the functions, tables and
// structs it reads, each reduced to the shape the reader accepts, in an order of their own, with
// numbers of our own and each callee's parameters in an order of their own. BattleCondition's
// `common` struct holds its members in an order and widths of its own, and its condition types
// count from a value of their own. A decoy case, a decoy handler table and a decoy literal stand
// beside the read ones. The handlers that name moves come from gen5-bw2-handler-moves.fixtures.ts.
// scripts/gen5-fixtures-real.test.ts compares what the reader computes from them, the poison
// constant and ITEM_NONE, with the generated numbers.
import type { EffectInput } from './gen5-bw2-effects.ts'
import { HANDLER_MOVES_INPUT } from './gen5-bw2-handler-moves.fixtures.ts'

/** The battle's constants the reader adds to and `checkEffectLiterals` holds the cure icons to,
 * by pokebw2's names. */
export const EFFECTS_CONSTANTS = { CONDITION_POISON: 0x41, CONDITION_NONE: 0x40 }

/** The generated items that `checkEffectLiterals` holds two literals to: ITEM_NONE alone. */
export const EFFECTS_ITEMS = { ITEM_NONE: 0x2f }

export const EFFECTS_INPUT: EffectInput = {
  flowC: `// Invented
void ServerControl_ViewEffect(BtlServerFlow *flow, u8 pos2, u16 effect, u8 pos1, BOOL reserved) {
    BtlServerCmdQueue_Put(flow->queue, SC_EFFECT, effect);
}

BOOL ServerControl_ChangeWeather(BtlServerFlow *flow, u8 turns, u8 weather) {
    return TRUE;
}

void ServerControl_ConditionDamage(BtlServerFlow *flow, BattleMon *mon, u32 condition, u32 damage) {
    if (amount != 0) {
        switch (condition) {
        case CONDITION_BURN:
            ServerDisplay_AddEffectAtPosition(flow, mon, 0x7b3);
            break;
        case CONDITION_CURSE:
            ServerDisplay_AddEffectAtPosition(flow, mon, 0x7b9);
            break;
        case CONDITION_POISON:
            ServerDisplay_AddEffectAtPosition(flow, mon, 0x7b1);
            break;
        }
    }
}

BOOL ServerControl_TurnCheckWeather(BtlServerFlow *flow, BtlMonSet *monSet) {
    if (damaged) {
        ServerControl_ViewEffect(flow, BTL_POS_NONE, 0x7c5, 9, 0);
    }
    return FALSE;
}

void ServerControl_AddCondition(BtlServerFlow *flow, BattleMon *target, u32 condition) {
    ServerDisplay_AddCondition(flow, target, condition, value);
    switch (condition) {
    case CONDITION_SLEEP:
        ServerDisplay_AddEffectAtPosition(flow, target, 0x7a2);
        break;
    case CONDITION_FREEZE:
        ServerDisplay_AddEffectAtPosition(flow, target, 0x7a4);
        break;
    case CONDITION_CONFUSION:
        ServerDisplay_AddEffectAtPosition(flow, target, 0x7ac);
        break;
    case CONDITION_POISON:
        ServerDisplay_AddEffectAtPosition(flow, target, 0x7a6);
        break;
    case CONDITION_PARALYSIS:
        ServerDisplay_AddEffectAtPosition(flow, target, 0x7a8);
        break;
    case CONDITION_BURN:
        ServerDisplay_AddEffectAtPosition(flow, target, 0x7aa);
        break;
    }
}

BOOL ServerControl_TurnCheck(BtlServerFlow *flow) {
    switch (flow->turnCheckSeq) {
    case BTL_TURN_CHECK_SEQ_WEATHER:
        BtlServerCmdQueue_Put(flow->queue, SC_HIDE_MSG_WINDOW, 3);
        break;
    }
    return FALSE;
}

void ServerControl_WeatherDamage(BtlServerFlow *flow, BattleMon *mon, u32 weather, s32 damage) {
    if (damage > 0) {
        ServerControl_ViewEffect(flow, 9, 0x7c2, BtlServerFlow_MonIDToPos(flow, monId), 0);
        if (lethal) {
            ServerControl_ViewEffect(flow, 9, 0x7c5, 9, 0);
        }
    }
}

void ServerDisplay_AddCondition(BtlServerFlow *flow, BattleMon *mon, s32 condition, BattleCondition value) {
    if (condition < CONDITION_CONFUSION) {
        if (condition == CONDITION_POISON && Condition_IsBadlyPoisoned(value)) {
            condition = CONDITION_POISON + 3;
        }
        BtlServerCmdQueue_Put(flow->queue, SC_SET_GAUGE_STATUS, monId, condition);
    }
}

void ServerDisplay_Confused(BtlServerFlow *flow, BattleMon *mon) {
    ServerDisplay_AddEffectAtPosition(flow, mon, 0x7ac);
}

void ServerControl_ChangeHeldItem(BtlServerFlow *flow, BOOL consume, BattleMon *mon, u16 item) {
}

void ServerControl_MoveFail(BtlServerFlow *flow, BattleMon *mon, u16 move, s32 cause) {
    if (cause == 0x25) {
        ServerControl_ConfusionDamage(flow, mon);
    } else {
        ServerDisplay_MoveFailMessage(flow, mon, move, cause);
        switch (cause) {
        case 0x24:
            ServerDisplay_AddEffectAtPosition(flow, mon, 0x7a8);
            break;
        case 0x26: {
            ServerDisplay_AddEffectAtPosition(flow, mon, 0x7ac);
            break;
        }
        case 0x21:
            ServerDisplay_AddEffectAtPosition(flow, mon, 0x7a2);
            break;
        case 0x23:
            ServerDisplay_AddEffectAtPosition(flow, mon, 0x7a4);
            break;
        }
    }
}

void ServerControl_CureCondition(BtlServerFlow *flow, BattleMon *mon, s32 condition, BattleCondition *prev) {
    if (condition < 7) {
        BtlServerCmdQueue_Put(flow->queue, SC_OP_CURE_CONDITION, monId);
        if (GetBattlePos(&flow->posPoke, monId) != BTL_POS_NONE) {
            BtlServerCmdQueue_Put(flow->queue, SC_SET_GAUGE_STATUS, monId, 0x40);
        }
    }
}

BOOL ServerControl_CheckMoveFail(BtlServerFlow *flow, BattleMon *mon, u16 move, u8 flag) {
    do {
        if (status == CONDITION_FREEZE && !thawedByMove) {
            cause = 0x23;
            break;
        }
        if (status == CONDITION_SLEEP && !ServerEvent_CanUseMoveAsleep(flow, mon, move, CONDITION_SLEEP)) {
            cause = 0x21;
            break;
        }
        if (status == CONDITION_PARALYSIS && RollEffectChance(chance)) {
            cause = 0x24;
            break;
        }
    } while (0);
    if (status == CONDITION_SLEEP) {
        ServerDisplay_AddEffectAtPosition(flow, mon, 0x7a2);
    }
    return FALSE;
}

void ServerControl_CureStatus(BtlServerFlow *flow, BattleMon *mon, u32 status, BOOL flag) {
    BtlServerCmdQueue_Put(flow->queue, SC_OP_CURE_CONDITION, monId);
    BtlServerCmdQueue_Put(flow->queue, SC_SET_GAUGE_STATUS, monId, 0x40);
}

BOOL ServerControl_UseHeldItem(BtlServerFlow *flow, BattleMon *mon) {
    if (result) {
        ServerControl_ChangeHeldItem(flow, TRUE, mon, 0x2f);
    }
    return result;
}

u8 BattleHandler_EffectAtPos(BtlServerFlow *handler, const BattleHandlerEffectAtPosParam *param) {
    if (param->hideMessageWindow) {
        BtlServerCmdQueue_Put(handler->queue, SC_HIDE_MSG_WINDOW, 3);
    }
    return TRUE;
}

BOOL BtlServerFlow_StartBattle(BtlServerFlow *flow) {
    if (weather != 0 && ServerControl_ChangeWeather(flow, 0x3c, weather)) {
        flow->result = 2;
    }
    return TRUE;
}
`,
  mainC: `// Invented
u8 GetClientSide(BtlMainModule *mainModule, u8 clientId) {
    return clientId & 0x10;
}
`,
  calcC: `// Invented
u32 BtlCalc_RandomRange(u32 max, u32 min) {
    return min;
}

void BtlCalc_MakeDefaultCondition(s32 condition, BattleMon *mon, BattleCondition *out) {
    switch (condition) {
    case CONDITION_CONFUSION:
        *out = SetConditionTurns(BtlCalc_RandomRange(12, 4));
        break;
    }
}

BattleCondition BtlCalc_MakeStatusCondition(u32 status) {
    switch (status) {
    case CONDITION_SLEEP:
        condition.common.turns = BtlCalc_RandomRange(9, 3);
        break;
    }
    return condition;
}
`,
  pokeparamH: `// Invented
enum {
    BTL_CONDITION_TYPE_NONE = 2,
    BTL_CONDITION_TYPE_TURNS,
    BTL_CONDITION_TYPE_PERMANENT,
};

#define BTL_CONDITION_BADLY_POISONED_TURNS 21

struct BattleCondition {
    union {
        u32 raw;
        struct {
            u32 monId : 8;
            u32 padding : 24;
        } mon;
        struct {
            u32 padding : 4;
            u32 turns : 7;
            u32 type : 5;
            u32 rest : 16;
        } common;
    };
};
`,
  posH: `// Invented
#define BTL_POS_NONE 9
`,
  abilitiesC: `// Invented
static const AbilityEventAddEntry sAbilityEventAddTable[] = {
    { ABILITY_SPEED_BOOST, EventAddSpeedBoost },
    { ABILITY_STICKY_HOLD, EventAddStickyHold },
    { ABILITY_INTIMIDATE, EventAddIntimidate },
    { ABILITY_DROUGHT, EventAddDrizzle },
    { ABILITY_DRIZZLE, EventAddDrizzle },
    { ABILITY_WATER_ABSORB, EventAddWaterAbsorb },
};

const BattleEventHandlerEntry *EventAddWaterAbsorb(u32 *priority) {
    *priority = NELEMS(sHandlersWaterAbsorb);
    return sHandlersWaterAbsorb;
}

static const BattleEventHandlerEntry sHandlersStickyHold[] = {
    { BTL_EVENT_ITEM_SET_FAILED, HandlerStickyHoldReaction },
    { BTL_EVENT_CHECK_NO_EFFECT_3, HandlerStickyHoldNoEffect },
};

static const BattleEventHandlerEntry sHandlersWaterAbsorb[] = {
    { BTL_EVENT_CHECK_NO_EFFECT_3, HandlerWaterAbsorb },
};

const BattleEventHandlerEntry *EventAddStickyHold(u32 *priority) {
    *priority = NELEMS(sHandlersStickyHold);
    return sHandlersStickyHold;
}

static const BattleEventHandlerEntry sHandlersSpeedBoost[] = {
    { BTL_EVENT_TURN_CHECK_END, HandlerSpeedBoost },
};

const BattleEventHandlerEntry *EventAddSpeedBoost(u32 *priority) {
    *priority = NELEMS(sHandlersSpeedBoost);
    return sHandlersSpeedBoost;
}

const BattleEventHandlerEntry *EventAddDrizzle(u32 *priority) {
    *priority = NELEMS(sHandlersDrizzle);
    return sHandlersDrizzle;
}

static const BattleEventHandlerEntry sHandlersDrizzle[] = {
    { BTL_EVENT_CHANGE_ABILITY_AFTER, HandlerDrizzle },
    { BTL_EVENT_MEMBER_IN, HandlerDrizzle },
};

static const BattleEventHandlerEntry sHandlersIntimidate[] = {
    { BTL_EVENT_MEMBER_IN, HandlerIntimidateMemberIn },
};

const BattleEventHandlerEntry *EventAddIntimidate(u32 *priority) {
    *priority = NELEMS(sHandlersIntimidate);
    return sHandlersIntimidate;
}

void HandlerFlashFireCheckNoEffect(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (CommonDamageRecoverCheck(flow, monId, 3)) {
        BattleHandler_PushRun(flow, BTL_HANDLER_ABILITY_POPUP_ADD, monId);
        if (!GetAdditionalConditionFlag(GetBattleMon(flow, monId), 0x1c)) {
            param = BattleHandler_PushWork(flow, BTL_HANDLER_SET_CONTINUE_FLAG, monId);
            param->monIndex = monId;
            param->flag = 0x1c;
            BattleHandler_PopWork(flow, param);
        }
        BattleHandler_PushRun(flow, BTL_HANDLER_ABILITY_POPUP_REMOVE, monId);
    }
}

${HANDLER_MOVES_INPUT.abilitiesC}`,
  movesC: `// Invented
${HANDLER_MOVES_INPUT.movesC}
static void HandlerThief(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    effectParam = BattleHandler_PushWork(flow, BTL_HANDLER_SET_MOVE_EFFECT_INDEX, monId);
    effectParam->index = 0x15;
    BattleHandler_PopWork(flow, effectParam);
}

static void HandlerRest(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    condition = BattleHandler_PushWork(flow, BTL_HANDLER_ADD_CONDITION, monId);
    condition->value = BtlCalc_MakeTurnCondition(6);
    condition->condition = 0x21;
}

static void HandlerKnockOff(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (heldItem != 0x2f) {
        param = BattleHandler_PushWork(flow, BTL_HANDLER_SET_ITEM, monId);
        param->item = 0x2f;
        BattleHandler_PopWork(flow, param);
    }
}

static void HandlerFocuspunch(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work);

static void HandlerFocuspunch(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (BattleEventVar_GetValue(BTL_EVAR_MON) == monId) {
        effect = BattleHandler_PushWork(flow, BTL_HANDLER_EFFECT_AT_POS, monId);
        effect->pos2 = 9;
        effect->effect = 0x7d1;
        BattleHandler_PopWork(flow, effect);
    }
}
`,
}
