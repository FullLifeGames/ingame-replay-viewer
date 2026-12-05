// The invented C of a client's action that the action reader's spec hands to it (#175). It carries
// pokebw2's names with members in an order and widths of their own and invented enum values.
// scripts/gen5-fixtures-real.test.ts compares what the reader computes from it with the generated
// numbers.

/** The union of two words: each struct starts with a word of its own. */
export const ACTION_H = `// An action's kinds
enum {
    BATTLE_ACTION_SKIP = 4,
    BATTLE_ACTION_CHANGE,
    BATTLE_ACTION_NULL,
    BATTLE_ACTION_FIGHT = 11,
};

union BattleAction {
    u32 raw[2];
    struct {
        u32 spare;
        u32 move : 10; // the move
        u32 action : 5;
        u32 target : 4;
    } bits;
    struct {
        u32 spare;
        u32 slot : 6;
        u32 deplete : 4;
        u32 action : 5;
        u32 pos : 2;
    } change;
};

static inline u16 BattleAction_GetMove(const BattleAction *action);
`

/** A client whose members between its answer's pointer and its actions take widths of their own,
 * with one member before the pointer that the distance must not count. */
export const CLIENT_C = `struct BtlClient {
    u8 clientId;
    const void *returnData;
    u32 cmdLimitTime; // the menu's time
    u8 hintShown[3];
    MATHRandContext32 aiRand;
    BattleAction actions[2];
    u8 after;
};
`

/** A random context of one 64-bit word, which the game's compiler sets at a word. */
export const MATH_H = `typedef struct MATHRandContext32 {
    u64 x;
} MATHRandContext32;
`

/** The files of the action reader by role. */
export const ACTION_INPUT = { actionH: ACTION_H, clientC: CLIENT_C, mathH: MATH_H }
