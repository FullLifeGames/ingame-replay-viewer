// The invented sources of the conditions that Perish Song and Mean Look add (#162), which the
// reader of gen5-bw2-move-conditions.ts takes by shape: a condition header whose types count on
// from 1 and whose `common` holds 2 bits of padding, the turns in 8 bits and the type in 4 above
// them; Perish Song's move data with turns of our own; BtlCalc_MakePokeCondition beside a decoy;
// and HandlerSpiderWeb. scripts/gen5-fixtures-real.test.ts compares what the reader computes from
// them with the generated file.
import type { MoveConditionInput } from './gen5-bw2-move-conditions.ts'

/** Perish Song's move data with `duration`, the type of its condition, as given. */
export const perishSongData = (duration: number, condition = 'CONDITION_PERISH_SONG'): string =>
  JSON.stringify({
    name: 'Perish Song',
    inflicts: { condition, chance: 0, duration, min_turns: 5, max_turns: 7 },
  })

export const MOVE_CONDITIONS_INPUT: MoveConditionInput = {
  pokeparamH: `// Invented
enum {
    BTL_CONDITION_TYPE_NONE = 1,
    BTL_CONDITION_TYPE_DEPEND_MON,
    BTL_CONDITION_TYPE_PERMANENT,
    BTL_CONDITION_TYPE_TURNS,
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
    };
};
`,
  perishSongData: perishSongData(4),
  calcC: `// Invented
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
`,
}
