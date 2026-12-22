// The invented C of pokebw2's condition_effects.c that the line check's specs hand to it: the
// conditions' handlers and message tables that put the backend's lines, in an order of their own,
// each reduced to the shape the reader accepts, with message IDs that match the lines of
// TEXT_INPUT (gen5-bw2-text.fixtures.ts). HANDLER_INPUT (gen5-bw2-handlers.fixtures.ts) holds it
// as its `conditionsC`, and scripts/gen5-fixtures-real.test.ts compares the message IDs the line
// check reads from it with the generated ones. Moved out of gen5-bw2-handlers.fixtures.ts to keep
// that module under the file ceiling (#162, #167).
export const CONDITION_EFFECTS_C = `// Invented
static void ConditionEndTurnBind(BtlServerFlow *flow, BattleMon *mon, u8 monId) {
    BattleHandler_StrSetup(&damage->string, 6, 110);
}

static void ConditionEndTurnLeechSeed(BtlServerFlow *flow, BattleMon *mon, u8 monId) {
    message = 107;
}

static void PerishSongMessage(BtlServerFlow *flow, BattleMon *mon, u8 turns) {
    BattleHandler_StrSetup(&message->string, 6, 102);
}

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

// Invented
static const ConditionCureMessage sConditionCureMessages[] = {
    { CONDITION_PARALYSIS, 78, 100 }, { CONDITION_SLEEP, 36, 84 }, { CONDITION_TORMENT, 170, -1 },
    { CONDITION_POISON, 82, 92 },
    { CONDITION_FREEZE, 22, 98 }, { CONDITION_BURN, 80, 88 }, { CONDITION_TAUNT, 115, -1 },
    { CONDITION_ENCORE, 113, -1 }, { CONDITION_BIND, 111, 111 },
    { CONDITION_CONFUSION, 148, 149 }, { CONDITION_DISABLE, 172, -1 },
    { CONDITION_HEAL_BLOCK, 174, -1 },
};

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
        message = 85;
        break;
    case CONDITION_TAUNT:
        message = 114;
        break;
    case CONDITION_LEECH_SEED:
        message = 106;
        break;
    case CONDITION_BURN:
        message = 11;
        break;
    case CONDITION_FREEZE:
        message = 27;
        break;
    case CONDITION_YAWN:
        message = 147;
        break;
    case CONDITION_TORMENT:
        message = 169;
        break;
    case CONDITION_DISABLE:
        message = 171;
        break;
    case CONDITION_HEAL_BLOCK:
        message = 173;
        break;
    }
    return message;
}
`
