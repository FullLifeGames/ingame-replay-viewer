#ifndef GUARD_IRV_WASM_READ_H
#define GUARD_IRV_WASM_READ_H

// The WebAssembly build (#35): what the host reads of the battle through a call (#194), where the
// slot, the progress and the live block are memory it reads itself. A party's Pokémon lies
// encrypted, so its values come from the game's own GetMonData. The host calls them all
// between two frames, while the game waits for the next one. The numbers below are read by
// src/web/wasm/reads.ts from this text. Keep each value a plain number.

// `what` of IrvWasm_PartyValue. STATUS is the game's status word (STATUS1_*), 0 for none. An empty
// place has the species 0.
#define IRV_WASM_READ_SPECIES 0
#define IRV_WASM_READ_HP      1
#define IRV_WASM_READ_MAX_HP  2
#define IRV_WASM_READ_STATUS  3
#define IRV_WASM_READ_LEVEL   4

// The answer to a side, a slot, a `what` or a position there is none of, and to a position whose
// Pokémon has fainted.
#define IRV_WASM_READ_REFUSED 0xFFFFFFFF

// IrvWasm_Outcome: NONE until END sets the outcome. TIE is also END's unknown outcome.
#define IRV_WASM_OUTCOME_NONE     0
#define IRV_WASM_OUTCOME_NEAR_WON 1
#define IRV_WASM_OUTCOME_FAR_WON  2
#define IRV_WASM_OUTCOME_TIE      3

// One value of the Pokémon at `slot` (0 to 5) of the party of `side` (REPLAY_SIDE_*).
u32 IrvWasm_PartyValue(u32 side, u32 slot, u32 what);
// The party slot of the Pokémon at `position` (REPLAY_POSITION_*), by the game's own positions, which
// Ally Switch changes. A position that a WITHDRAW emptied still names its last Pokémon.
u32 IrvWasm_SlotAt(u32 position);
u32 IrvWasm_Outcome(void);

#endif // GUARD_IRV_WASM_READ_H
