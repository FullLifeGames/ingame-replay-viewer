// The invented sources of the condition turn check (#202), which the reader of
// gen5-bw2-turn-check.ts takes by shape: the server's function with an array of four slots at
// starts of our own, the pack of seven bits a mon ID, a table of five conditions, the client's
// tick, and BattleCondition's `common` from gen5-bw2-move-conditions.fixtures.ts.
// scripts/gen5-fixtures-real.test.ts compares what the reader computes from them with the
// generated file.
import { MOVE_CONDITIONS_INPUT } from './gen5-bw2-move-conditions.fixtures.ts'
import type { TurnCheckInput } from './gen5-bw2-turn-check.ts'

export const TURN_CHECK_INPUT: TurnCheckInput = {
  pokeparamH: MOVE_CONDITIONS_INPUT.pokeparamH,
  flowC: `// Invented
BOOL ServerControl_TurnCheckConditions(BtlServerFlow *flow, BtlMonSet *monSet) {
    u8 monIds[4] = { 21, 5, 60, 12 };
    u32 index;

    count = BtlMonSet_GetCount(monSet);
    index = 0;
    while (TRUE) {
        u32 condition = GetConditionByIndex(index++);
        if (condition == 0) {
            break;
        }
        for (i = 0; i < count; i++) {
            BattleMon_TickCondition(mon, condition, &prev, &cured);
        }
    }
    BtlServerCmdQueue_Put(flow->queue, SC_OP_CONDITION_TURN_CHECK, (u8)count, (u8)index, BtlCalc_PackMonIDs(monIds));
    return ServerControl_CheckExpGain(flow);
}
`,
  calcC: `// Invented
u32 BtlCalc_PackMonIDs(const u8 *values) {
    u32 packed = 0;
    u32 i;

    for (i = 0; i < 4; i++) {
        packed |= (values[i] & 0x7f) << (i * 7);
    }
    return packed;
}
`,
  tablesC: `// Invented
static const u32 sConditionsAll[] = { CONDITION_TAUNT, CONDITION_BIND, CONDITION_ENCORE,
                                      CONDITION_CURSE, CONDITION_SLEEP };

u32 GetConditionByIndex(u32 index) {
    if (index < 5) {
        return sConditionsAll[index];
    }
    return 0;
}
`,
  pokeparamC: `// Invented
BOOL BattleMon_TickCondition(BattleMon *mon, u32 index, BattleCondition *prev, BOOL *cured) {
    if (index == CONDITION_SLEEP || index == CONDITION_CONFUSION) {
        return FALSE;
    }
    if (turns != 0) {
        mon->core.conditionCounters[index]++;
        if (mon->core.conditionCounters[index] >= turns) {
            mon->core.conditionCounters[index] = 0;
        }
    }
    return TRUE;
}
`,
}
