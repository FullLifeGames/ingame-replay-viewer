#include "global.h"
#include "replay_ops.h"

// Live play in Emerald (#191): CHOOSE opens the near left battler's own menus for the player and
// reports the pick. The validator checks the operands and the order (replay_stream_check.c). For
// now the op opens no menu and ends at once; the menus, the pick and the close come next.

bool32 Replay_OpChoose(const volatile u8 *operands, u32 step)
{
    return TRUE;
}
