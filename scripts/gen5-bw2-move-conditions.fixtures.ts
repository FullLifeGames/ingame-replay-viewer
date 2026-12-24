// The invented sources of the conditions that Perish Song, Mean Look, Leech Seed, Wrap, Encore and
// Taunt add (#162) and those of the moves that Black 2's menu bars (#226), which the reader of gen5-bw2-move-conditions.ts takes by shape: a condition
// header whose types count on from 1 and whose `common` holds 2 bits of padding, the turns in 8
// bits and the type in 4 above them, with `timed`'s param above those and `mon`'s mon ID higher
// still; Perish Song's and Wrap's move data with turns of our own; the makers beside a decoy; the
// handlers, the Choice lock's two among them (#241); and the effects of Leech Seed's and a binding move's damage. scripts/gen5-fixtures-real.test.ts compares what the reader computes from
// them with the generated file.
import type { MoveConditionInput } from './gen5-bw2-move-conditions.ts'

/** Wrap's move data with `duration`, the type of its condition, as given. */
export const wrapData = (duration: number, condition = 'CONDITION_BIND'): string =>
  JSON.stringify({
    name: 'Wrap',
    inflicts: { condition, chance: 100, duration, min_turns: 3, max_turns: 9 },
  })

/** Perish Song's move data with `duration`, the type of its condition, as given. */
export const perishSongData = (duration: number, condition = 'CONDITION_PERISH_SONG'): string =>
  JSON.stringify({
    name: 'Perish Song',
    inflicts: { condition, chance: 0, duration, min_turns: 5, max_turns: 7 },
  })

/** Heal Block's move data with `duration`, the type of its condition, as given. */
export const healBlockData = (duration: number, condition = 'CONDITION_HEAL_BLOCK'): string =>
  JSON.stringify({
    name: 'Heal Block',
    inflicts: { condition, chance: 0, duration, min_turns: 8, max_turns: 8 },
  })

export const MOVE_CONDITIONS_INPUT: MoveConditionInput = {
  pokeparamH: `// Invented
enum {
    BTL_CONDITION_TYPE_NONE = 1,
    BTL_CONDITION_TYPE_DEPEND_MON,
    BTL_CONDITION_TYPE_PERMANENT,
    BTL_CONDITION_TYPE_TURNS,
    BTL_CONDITION_TYPE_DEPEND_MON_TURNS,
};

struct BattleCondition {
    union {
        u32 raw;
        struct {
            u32 padding : 2;
            u32 turns : 8;
            u32 type : 4;
            u32 rest : 18;
        } common;
        struct {
            u32 padding : 2;
            u32 turns : 8;
            u32 type : 4;
            u32 param : 12;
            u32 rest : 6;
        } timed;
        struct {
            u32 padding : 20;
            u32 monId : 5;
            u32 rest : 7;
        } mon;
    };
};
`,
  perishSongData: perishSongData(4),
  wrapData: wrapData(5),
  healBlockData: healBlockData(4),
  battleH: `// Invented
#define FIELD_CONDITION_IMPRISON 19
`,
  abilitiesC: `// Invented
void HandlerCursedBody(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    turns = 7;
    if (GetTurnFlag(attacker, 2)) {
        turns++;
    }
    param->value = AddTurnCondition(turns, move);
}
`,
  posH: '#define BTL_POS_NONE 11\n',
  itemsC: `// Invented
static void HandlerChoiceItemCommonMoveLock(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    if (move != MOVE_STRUGGLE) {
        param->condition = CONDITION_CHOICE_LOCK;
        param->value = MakeConditionParamPermanent(move);
    }
}

static void HandlerChoiceItemCommonItemChange(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    param = BattleHandler_PushWork(flow, BTL_HANDLER_CURE_CONDITION, monId);
    param->condition = CONDITION_CHOICE_LOCK;
}
`,
  calcC: `// Invented
void BtlCalc_MakeMoveCondition(MoveConditionParam param, BattleMon *mon, BattleCondition *out) {
    switch (param.type) {
    case BTL_CONDITION_TYPE_TURNS:
        *out = SetConditionTurns(BtlCalc_RandomRange(param.min, param.max));
        break;
    case BTL_CONDITION_TYPE_DEPEND_MON_TURNS: {
        u8 monId = GetMonID(mon);
        u8 turns = BtlCalc_RandomRange(param.min, param.max);
        *out = MakeConditionDependPokeTurns(monId, turns);
        break;
    }
    }
}

BattleCondition BtlCalc_MakeTurnCondition(u32 turns) {
    BattleCondition condition;

    condition.raw = 0;
    condition.common.type = BTL_CONDITION_TYPE_TURNS;
    condition.common.turns = turns;
    return condition;
}

BattleCondition BtlCalc_MakePokeCondition(u32 monId) {
    BattleCondition condition;

    condition.raw = 0;
    condition.common.type = BTL_CONDITION_TYPE_DEPEND_MON;
    condition.common.turns = monId;
    return condition;
}
`,
  movesC: `// Invented
static void HandlerSpiderWeb(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    param->condition = CONDITION_MEAN_LOOK;
    param->value = BtlCalc_MakePokeCondition(monId);
}

static void HandlerLeechSeed(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    BattleEventVar_RewriteValue(BTL_EVAR_CONDITION_PARAM,
                                MakeConditionParamPermanent(BtlServerFlow_GetMonBattlePos(flow, monId)).raw);
}

static void HandlerBind(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    move = BattleEventItem_GetSubID(item);
    condition.raw = BattleEventVar_GetValue(BTL_EVAR_CONDITION_PARAM);
    Condition_SetParam(&condition, move);
}

static void HandlerEncore(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    u8 turns = 6;
    move = GetPreviousMoveUsed(target);
    if (GetTurnFlag(target, 2)) {
        turns++;
    }
    param->value = AddTurnCondition(turns, move);
}

static void HandlerTaunt(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    u8 turns = 5;
    if (GetTurnFlag(target, 2)) {
        turns++;
    }
    param->value = BtlCalc_MakeTurnCondition(turns);
}

static void HandlerTorment(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    param->value = MakeConditionPermanent();
}

static void HandlerDisable(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    move = GetPreviousMoveUsed(target);
    turns = 7;
    if (GetTurnFlag(target, 2)) {
        turns++;
    }
    param->value = AddTurnCondition(turns, move);
}

static void HandlerImprison(BattleEventItem *item, BtlServerFlow *flow, u8 monId, s32 *work) {
    param->effect = 19;
    param->value = MakeConditionDependPoke(monId);
    param->string.message = 7;
}
`,
  conditionC: `// Invented
BattleCondition MakeConditionDependPoke(u32 monId) {
    condition.raw = 0;
    condition.common.type = BTL_CONDITION_TYPE_DEPEND_MON;
    condition.common.turns = monId;
    return condition;
}

BattleCondition MakeConditionPermanent(void) {
    condition.raw = 0;
    condition.common.type = BTL_CONDITION_TYPE_PERMANENT;
    return condition;
}

BattleCondition MakeConditionParamPermanent(u16 param) {
    condition.raw = 0;
    condition.common.type = BTL_CONDITION_TYPE_PERMANENT;
    condition.timed.param = param;
    return condition;
}

BattleCondition AddTurnCondition(u32 turns, u16 param) {
    condition.raw = 0;
    condition.common.type = BTL_CONDITION_TYPE_TURNS;
    condition.common.turns = turns;
    condition.timed.param = param;
    return condition;
}

BattleCondition MakeConditionDependPokeTurns(u32 monId, u8 turns) {
    condition.raw = 0;
    condition.common.type = BTL_CONDITION_TYPE_DEPEND_MON_TURNS;
    condition.common.turns = turns;
    condition.mon.monId = monId;
    return condition;
}

void Condition_SetParam(BattleCondition *condition, u16 value) {
    if (condition->common.type == BTL_CONDITION_TYPE_TURNS) {
        condition->timed.param = value;
        return;
    }
    if (condition->common.type == BTL_CONDITION_TYPE_DEPEND_MON_TURNS) {
        condition->raw = (condition->raw & 0xc000ffff) | (((u32)value << 20) >> 2);
        return;
    }
}
`,
  conditionsC: `// Invented
static void ConditionEndTurnLeechSeed(BtlServerFlow *flow, BattleMon *mon, u8 monId) {
    message = 0x51a;
    BattleHandler_StrSetup(&damage->string, 2, message);
    damage->showViewEffect = TRUE;
    message += 0x2c;
    damage->effect = message;
    damage->effectArg1 = pos;
    damage->effectArg2 = BtlServerFlow_MonIDToPos(flow, monId);
}

static void ConditionEndTurnBind(BtlServerFlow *flow, BattleMon *mon, u8 monId) {
    switch (move) {
    case MOVE_WRAP:
        effect = 0x3d1;
        break;
    case MOVE_BIND:
        effect = 0x3d4;
        break;
    }
    if (effect != -1) {
        damage->showViewEffect = TRUE;
        damage->effect = effect;
        damage->effectArg1 = BtlServerFlow_MonIDToPos(flow, monId);
        damage->effectArg2 = 11;
    }
}
`,
}
