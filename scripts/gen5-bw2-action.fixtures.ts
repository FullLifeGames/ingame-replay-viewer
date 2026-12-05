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
