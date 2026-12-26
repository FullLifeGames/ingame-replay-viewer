#include "global.h"
#include "battle.h"
#include "move.h"
#include "pokemon.h"
#include "replay_interpreter.h"
#include "replay_ops.h"
#include "replay_stream.h"
#include "constants/moves.h"
#include "constants/pokemon.h"

// The ops that write a party slot and draw nothing (#258): MON and SET. The page sends them while a
// live battle plays: a foe's record with the part that brings it in, and what the player's own
// Pokémon know as Showdown tells it. Their side is a REPLAY_SIDE_*, which is its left position too.

static struct Pokemon *GetPartyMon(u32 side, u32 slot)
{
    return &GetBattlerParty(Replay_GetBattler(side))[slot];
}

// MON: the slot's mon is built as the start builds the table's (replay_setup.c), and each entry reads
// the record in place of the table's (Replay_PutMonOnField). No op has named the slot as a mon on the
// field (order rule 10), so nothing of the old mon is left in the battle.
bool32 Replay_OpMon(const volatile u8 *operands, u32 step)
{
    u32 side = operands[REPLAY_MON_OP_OFFSET_SIDE];
    u32 slot = operands[REPLAY_MON_OP_OFFSET_SLOT];
    const volatile u8 *record = operands + REPLAY_MON_OP_OFFSET_MON;

    Replay_CreateMonOfSlot(GetPartyMon(side, slot), record, side, slot);
    Replay_KeepRecord(side, slot, record);
    return TRUE;
}

// The PP Ups of a move whose max PP the stream gives: the fewest that reach it, or three when the
// game's own table falls short of it, as for a Gen 8 battle's Roost (#259). The summary shows the
// stream's own number (Replay_KeepMaxPp).
static u32 GetPpUps(u32 move, u32 maxPp)
{
    u32 ups;

    for (ups = 0; ups < 3; ups++)
    {
        // The first move's two bits of the bonuses hold its PP Ups.
        if (CalculatePPWithBonus(move, ups, 0) >= maxPp)
            break;
    }
    return ups;
}

// The stats in the stream's order, REPLAY_STAT_ATK to REPLAY_STAT_SPD.
static const u8 sStatFields[] = { MON_DATA_ATK, MON_DATA_DEF, MON_DATA_SPEED, MON_DATA_SPATK, MON_DATA_SPDEF };

STATIC_ASSERT(REPLAY_SET_OFFSET_STATS + 2 * ARRAY_COUNT(sStatFields) == REPLAY_SET_OFFSET_MOVES, ReplaySetHoldsEachStat);

// SET: the stats, the moves and the PP that the summary of the party list shows. The party slot
// alone gets them, and a mon that enters later copies them; the battle plays by the stream.
bool32 Replay_OpSet(const volatile u8 *operands, u32 step)
{
    struct Pokemon *mon = GetPartyMon(operands[REPLAY_SET_OFFSET_SIDE], operands[REPLAY_SET_OFFSET_SLOT]);
    const volatile u8 *place = operands + REPLAY_SET_OFFSET_MOVES;
    u32 i, value;
    u8 pp, ppBonuses = 0;

    for (i = 0; i < ARRAY_COUNT(sStatFields); i++)
    {
        value = Replay_ReadU16(operands + REPLAY_SET_OFFSET_STATS + 2 * i);
        SetMonData(mon, sStatFields[i], &value);
    }
    for (i = 0; i < MAX_MON_MOVES; i++, place += REPLAY_CHOOSE_MOVE_SIZE)
    {
        value = Replay_ReadU16(place + REPLAY_CHOOSE_MOVE_OFFSET_MOVE);
        pp = place[REPLAY_CHOOSE_MOVE_OFFSET_PP];
        SetMonData(mon, MON_DATA_MOVE1 + i, &value);
        SetMonData(mon, MON_DATA_PP1 + i, &pp);
        Replay_KeepMaxPp(operands[REPLAY_SET_OFFSET_SIDE], operands[REPLAY_SET_OFFSET_SLOT], i, place[REPLAY_CHOOSE_MOVE_OFFSET_MAX_PP]);
        if (value != MOVE_NONE)
            ppBonuses |= GetPpUps(value, place[REPLAY_CHOOSE_MOVE_OFFSET_MAX_PP]) << (2 * i);
    }
    SetMonData(mon, MON_DATA_PP_BONUSES, &ppBonuses);
    return TRUE;
}
