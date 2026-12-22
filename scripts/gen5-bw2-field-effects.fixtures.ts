// The invented sources of the field effects that last turns (#202), which the reader of
// gen5-bw2-field-effects.ts takes by shape: a header that names each effect, the four handlers that
// add it with its effect and its turns of our own, the server's two places that put the effect's
// commands, and the maker of a condition of turns beside BattleCondition's union of
// gen5-bw2-move-conditions.fixtures.ts. scripts/gen5-fixtures-real.test.ts compares what the reader
// computes from them with the generated file.
import type { FieldEffectInput } from './gen5-bw2-field-effects.ts'
import { MOVE_CONDITIONS_INPUT } from './gen5-bw2-move-conditions.fixtures.ts'

export const FIELD_EFFECT_INPUT: FieldEffectInput = {
  pokeparamH: MOVE_CONDITIONS_INPUT.pokeparamH,
  battleH: `// Invented
#define FIELD_CONDITION_TRICK_ROOM 21
#define FIELD_CONDITION_GRAVITY 22
#define FIELD_CONDITION_WONDER_ROOM 23
#define FIELD_CONDITION_MAGIC_ROOM 24
`,
  conditionC: `// Invented
BattleCondition SetConditionTurns(u8 turns) {
    BattleCondition condition;

    condition.raw = 0;
    condition.common.type = BTL_CONDITION_TYPE_TURNS;
    condition.common.turns = turns;
    condition.timed.param = 0;
    return condition;
}
`,
  flowC: `// Invented
BOOL ServerControl_FieldEffectCore(BtlServerFlow *flow, u32 effect, BattleCondition value, u8 dependPoke) {
    if (FieldStatusAddEffect(effect, value)) {
        BtlServerCmdQueue_Put(flow->queue, SC_OP_ADD_FIELD_EFFECT, (u8)effect, value.raw);
        return TRUE;
    }
    if (dependPoke) {
        BtlServerCmdQueue_Put(flow->queue, SC_OP_ADD_FIELD_EFFECT_DEPEND_MON, (u8)effect, monId);
        return TRUE;
    }
    return FALSE;
}

void ServerControl_FieldEffectEnd(BtlServerFlow *flow, u32 effect) {
    BtlServerCmdQueue_Put(flow->queue, SC_OP_REMOVE_FIELD_EFFECT, (u8)effect);
}
`,
  movesC: `// Invented
static void HandlerTrickRoom(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (BattleEventVar_GetValue(BTL_EVAR_ATTACKER) == monId) {
        if (!IsFieldEffectActive(3)) {
            add = BattleHandler_PushWork(flow, BTL_HANDLER_ADD_FIELD_EFFECT, monId);
            add->effect = 21;
            add->value = SetConditionTurns(3);
        } else {
            remove = BattleHandler_PushWork(flow, BTL_HANDLER_REMOVE_FIELD_EFFECT, monId);
            remove->effect = 21;
        }
    }
}

static void HandlerGravity(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    param = BattleHandler_PushWork(flow, BTL_HANDLER_ADD_FIELD_EFFECT, monId);
    param->effect = 22;
    param->value = SetConditionTurns(4);
}

static void HandlerWonderRoom(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (!IsFieldEffectActive(23)) {
        param = BattleHandler_PushWork(flow, BTL_HANDLER_ADD_FIELD_EFFECT, monId);
        param->effect = 23;
        param->value = SetConditionTurns(6);
    } else {
        removeParam = BattleHandler_PushWork(flow, BTL_HANDLER_REMOVE_FIELD_EFFECT, monId);
        removeParam->effect = 23;
    }
}

static void HandlerMagicRoom(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (!IsFieldEffectActive(24)) {
        param = BattleHandler_PushWork(flow, BTL_HANDLER_ADD_FIELD_EFFECT, monId);
        param->effect = 24;
        param->value = SetConditionTurns(7);
    } else {
        removeParam = BattleHandler_PushWork(flow, BTL_HANDLER_REMOVE_FIELD_EFFECT, monId);
        removeParam->effect = 24;
    }
}
`,
}
