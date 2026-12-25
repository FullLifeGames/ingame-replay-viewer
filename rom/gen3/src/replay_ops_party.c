#include "global.h"
#include "replay_ops.h"

// The ops that write a party slot and draw nothing (#258): MON and SET.

bool32 Replay_OpMon(const volatile u8 *operands, u32 step)
{
    return TRUE;
}

bool32 Replay_OpSet(const volatile u8 *operands, u32 step)
{
    return TRUE;
}
