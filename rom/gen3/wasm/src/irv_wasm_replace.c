#include "global.h"
#include "battle.h"
#include "main.h"
#include "pokemon.h"
#include "random.h"
#include "irv_wasm_read.h"
#include "replay_interpreter.h"
#include "replay_ops.h"
#include "replay_slot.h"
#include "replay_stream.h"
#include "constants/battle.h"

// The WebAssembly build (#35): what the GBA build takes from assembly or from its linker script,
// the addresses the host needs, and what it reads through a call.

// random.c's Random32 is Thumb assembly, which overlay patch 0009 leaves out. This one takes its
// place for random.c's own callers too. It steps gRngValue on stream 1, which is what _SFC32_Next
// does: its counter steps by one.
u32 Random32(void)
{
    return _SFC32_Next(&gRngValue);
}

// ld_script_modern.ld sets gInitialMainCB2 = CB2_ReplayBoot (patch 0003), and main.c takes its
// address as the first callback. Here it is a function that hands the callback over at once, so
// gMain.callback2 holds CB2_ReplayBoot from the first frame on, as in the ROM.
void gInitialMainCB2(void)
{
    SetMainCallback2(CB2_ReplayBoot);
    CB2_ReplayBoot();
}

// Linker-script symbols that only a crash screen (assertf.c) and the debug menu (debug.c) read.
// The stack does not lie in IWRAM here, so __iwram_end marks no real end.
char __iwram_end[1];
u8 __rom_end[1];

// The host writes the stream into the slot before it calls AgbMain, and reads the progress while
// the replay plays, and reads the live block (replay_live.h) and writes its close word. All three
// are plain data in linear memory; their addresses come from here, not from
// a link map.
const struct ReplaySlot *IrvWasm_Slot(void)
{
    return &gReplaySlot;
}

const struct ReplayProgress *IrvWasm_Progress(void)
{
    return &gReplayProgress;
}

struct ReplayLive *IrvWasm_Live(void)
{
    return &gReplayLive;
}

STATIC_ASSERT(IRV_WASM_OUTCOME_NEAR_WON == B_OUTCOME_WON, IrvOutcomeNearWonIsTheGames);
STATIC_ASSERT(IRV_WASM_OUTCOME_FAR_WON == B_OUTCOME_LOST, IrvOutcomeFarWonIsTheGames);
STATIC_ASSERT(IRV_WASM_OUTCOME_TIE == B_OUTCOME_DREW, IrvOutcomeTieIsTheGames);

// GetMonData decrypts the Pokémon in place and encrypts it again before it returns, so a call
// between two frames leaves the party as it was. These functions add no data of their own.
u32 IrvWasm_PartyValue(u32 side, u32 slot, u32 what)
{
    struct Pokemon *mon;

    if (side > REPLAY_SIDE_FAR || slot >= PARTY_SIZE)
        return IRV_WASM_READ_REFUSED;
    mon = &gParties[side == REPLAY_SIDE_FAR ? B_TRAINER_OPPONENT_A : B_TRAINER_PLAYER][slot];
    switch (what)
    {
    case IRV_WASM_READ_SPECIES:
        return GetMonData(mon, MON_DATA_SPECIES);
    case IRV_WASM_READ_HP:
        return GetMonData(mon, MON_DATA_HP);
    case IRV_WASM_READ_MAX_HP:
        return GetMonData(mon, MON_DATA_MAX_HP);
    case IRV_WASM_READ_STATUS:
        return GetMonData(mon, MON_DATA_STATUS);
    case IRV_WASM_READ_LEVEL:
        return GetMonData(mon, MON_DATA_LEVEL);
    default:
        return IRV_WASM_READ_REFUSED;
    }
}

u32 IrvWasm_SlotAt(u32 position)
{
    u32 battler;

    if (position >= gBattlersCount)
        return IRV_WASM_READ_REFUSED;
    battler = Replay_GetBattler(position);
    if (GetMonData(GetBattlerMon(battler), MON_DATA_HP) == 0)
        return IRV_WASM_READ_REFUSED;
    return gBattlerPartyIndexes[battler];
}

u32 IrvWasm_Outcome(void)
{
    return gBattleOutcome;
}
