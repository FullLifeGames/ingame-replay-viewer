#include "global.h"
#include "test/test.h"
#include "test/replay_test.h"
#include "constants/characters.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/species.h"

// The interpreter refuses a MON, a DISGUISE or a SET (#258) with operands outside the format or
// against rules 10 and 11 (replay_stream.h). src/gen3/stream/party-ops.test.ts holds the same rules
// for the encoder and the decoder. Rules over parts are in test/replay_live_parts.c.

static enum ReplayError Validate(void)
{
    ReplayStream_End(REPLAY_OUTCOME_TIE);
    return Replay_Validate(ReplayStream_Data(), ReplayStream_Length());
}

// Both sides' slot 0 are out, and slot 1 of each holds a mon.
static void BeginLive(void)
{
    ReplayStream_Begin();
    ReplayStream_Live();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_LATIOS, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_LATIOS, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
}

// A MON for the far slot 3 whose record holds value at offset.
static enum ReplayError ValidateRecord(u32 offset, u32 value)
{
    BeginLive();
    ReplayStream_SetU8(ReplayStream_MonOp(REPLAY_SIDE_FAR, 3, SPECIES_SKARMORY, 100) + offset, value);
    return Validate();
}

static enum ReplayError ValidateMon(u32 side, u32 slot)
{
    BeginLive();
    ReplayStream_MonOp(side, slot, SPECIES_SKARMORY, 100);
    return Validate();
}

TEST("Replay: party ops: a MON of a side or a slot outside the format is refused")
{
    EXPECT_EQ(ValidateMon(REPLAY_SIDE_FAR + 1, 3), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateMon(REPLAY_SIDE_FAR, PARTY_SIZE), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateMon(REPLAY_SIDE_FAR, PARTY_SIZE - 1), REPLAY_ERROR_NONE);
    EXPECT_EQ(ValidateMon(REPLAY_SIDE_NEAR, 1), REPLAY_ERROR_NONE);
}

TEST("Replay: party ops: a MON whose record is no mon is refused")
{
    u32 at;

    EXPECT_EQ(ValidateRecord(REPLAY_MON_OFFSET_LEVEL, 0), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateRecord(REPLAY_MON_OFFSET_LEVEL, MAX_LEVEL + 1), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateRecord(REPLAY_MON_OFFSET_GENDER, REPLAY_GENDER_NONE + 1), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateRecord(REPLAY_MON_OFFSET_SHINY, 2), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateRecord(REPLAY_MON_OFFSET_GIGANTAMAX, 2), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateRecord(REPLAY_MON_OFFSET_GIGANTAMAX, TRUE), REPLAY_ERROR_NONE);
    EXPECT_EQ(ValidateRecord(REPLAY_MON_OFFSET_NICKNAME, CHAR_NEWLINE), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateRecord(REPLAY_MON_OFFSET_SPECIES + 1, 0xFF), REPLAY_ERROR_OPERAND);
    BeginLive();
    at = ReplayStream_MonOp(REPLAY_SIDE_FAR, 3, SPECIES_SKARMORY, 100);
    ReplayStream_SetU16(at + REPLAY_MON_OFFSET_SPECIES, SPECIES_NONE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_OPERAND);
    BeginLive();
    ReplayStream_MonOp(REPLAY_SIDE_FAR, 3, SPECIES_SKARMORY, 0);
    EXPECT_EQ(Validate(), REPLAY_ERROR_OPERAND);
}

TEST("Replay: party ops: a MON, a DISGUISE or a SET of another size is refused")
{
    static const u8 operands[REPLAY_OP_SET_SIZE] = {0};

    BeginLive();
    ReplayStream_Op(REPLAY_OP_MON, REPLAY_OP_MON_SIZE - 1, operands);
    EXPECT_EQ(Validate(), REPLAY_ERROR_SIZE);
    BeginLive();
    ReplayStream_Op(REPLAY_OP_DISGUISE, REPLAY_OP_DISGUISE_SIZE + 1, operands);
    EXPECT_EQ(Validate(), REPLAY_ERROR_SIZE);
    BeginLive();
    ReplayStream_Op(REPLAY_OP_SET, REPLAY_OP_SET_SIZE - 1, operands);
    EXPECT_EQ(Validate(), REPLAY_ERROR_SIZE);
}

TEST("Replay: party ops: a MON in a replay is refused")
{
    BeginLive();
    ReplayStream_MonOp(REPLAY_SIDE_FAR, 3, SPECIES_SKARMORY, 100);
    ReplayStream_SetU8(REPLAY_STREAM_OFFSET_FLAGS, 0);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: party ops: a MON for a slot that was on the field is refused")
{
    EXPECT_EQ(ValidateMon(REPLAY_SIDE_FAR, 0), REPLAY_ERROR_ORDER);
    // By SWITCH_IN, and still after the mon has left.
    BeginLive();
    ReplayStream_Withdraw(REPLAY_SIDE_FAR);
    ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(REPLAY_SIDE_FAR);
    ReplayStream_MonOp(REPLAY_SIDE_FAR, 1, SPECIES_SKARMORY, 100);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
    // By ILLUSION_OFF.
    BeginLive();
    ReplayStream_IllusionOff(REPLAY_SIDE_FAR, 1);
    ReplayStream_MonOp(REPLAY_SIDE_FAR, 1, SPECIES_SKARMORY, 100);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
    // The other side's slot of that number is another one, and a second MON before the entry passes.
    BeginLive();
    ReplayStream_IllusionOff(REPLAY_SIDE_FAR, 1);
    ReplayStream_MonOp(REPLAY_SIDE_NEAR, 1, SPECIES_SKARMORY, 100);
    ReplayStream_MonOp(REPLAY_SIDE_NEAR, 1, SPECIES_LATIOS, 100);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: party ops: a slot holds a mon from its MON on")
{
    BeginLive();
    ReplayStream_Item(REPLAY_SIDE_FAR, 3, 0);
    ReplayStream_MonOp(REPLAY_SIDE_FAR, 3, SPECIES_SKARMORY, 100);
    EXPECT_EQ(Validate(), REPLAY_ERROR_OPERAND);
    BeginLive();
    ReplayStream_MonOp(REPLAY_SIDE_FAR, 3, SPECIES_SKARMORY, 100);
    ReplayStream_Item(REPLAY_SIDE_FAR, 3, 0);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
    BeginLive();
    ReplayStream_MonOp(REPLAY_SIDE_FAR, 3, SPECIES_SKARMORY, 100);
    ReplayStream_Item(REPLAY_SIDE_NEAR, 3, 0);
    EXPECT_EQ(Validate(), REPLAY_ERROR_OPERAND);
}

// The near mon has left; a DISGUISE of these operands, then the SWITCH_IN of slot 0.
static enum ReplayError ValidateDisguise(u32 position, u32 slot)
{
    BeginLive();
    ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
    ReplayStream_Disguise(position, slot);
    ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    return Validate();
}

TEST("Replay: party ops: a DISGUISE of a slot without a mon or a position that a single lacks is refused")
{
    EXPECT_EQ(ValidateDisguise(REPLAY_SIDE_NEAR, 4), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateDisguise(REPLAY_POSITION_NEAR_RIGHT, 1), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateDisguise(REPLAY_SIDE_NEAR, 1), REPLAY_ERROR_NONE);
}

TEST("Replay: party ops: a DISGUISE as the mon that comes in is refused")
{
    EXPECT_EQ(ValidateDisguise(REPLAY_SIDE_NEAR, 0), REPLAY_ERROR_ORDER);
}

TEST("Replay: party ops: a DISGUISE with no entry of its position right after it is refused")
{
    BeginLive();
    ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
    ReplayStream_Disguise(REPLAY_SIDE_NEAR, 1);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
    BeginLive();
    ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
    ReplayStream_Disguise(REPLAY_SIDE_NEAR, 1);
    ReplayStream_Turn(1);
    ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
    BeginLive();
    ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
    ReplayStream_Withdraw(REPLAY_SIDE_FAR);
    ReplayStream_Disguise(REPLAY_SIDE_NEAR, 1);
    ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: party ops: a DISGUISE on the far side is refused")
{
    BeginLive();
    ReplayStream_Withdraw(REPLAY_SIDE_FAR);
    ReplayStream_Disguise(REPLAY_SIDE_FAR, 1);
    ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_ORDER);
}

TEST("Replay: party ops: a DISGUISE before the right mon's SEND_OUT of a replay passes")
{
    ReplayStream_Begin();
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_ZOROARK, 100);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 2, SPECIES_LATIOS, 100);
    ReplayStream_Intro();
    ReplayStream_Disguise(REPLAY_POSITION_NEAR_RIGHT, 2);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

static enum ReplayError ValidateSet(u32 side, u32 slot, const struct ReplayStreamSet *set)
{
    BeginLive();
    ReplayStream_Set(side, slot, set);
    return Validate();
}

TEST("Replay: party ops: a SET of a side outside the format or a slot without a mon is refused")
{
    static const struct ReplayStreamSet none = { .stats = { 0xFFFF, 0, 1, 2, 3 } };

    EXPECT_EQ(ValidateSet(REPLAY_SIDE_FAR + 1, 0, &none), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateSet(REPLAY_SIDE_NEAR, PARTY_SIZE, &none), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateSet(REPLAY_SIDE_NEAR, 4, &none), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateSet(REPLAY_SIDE_NEAR, 1, &none), REPLAY_ERROR_NONE);
    EXPECT_EQ(ValidateSet(REPLAY_SIDE_FAR, 1, &none), REPLAY_ERROR_NONE);
}

TEST("Replay: party ops: a SET of move places that CHOOSE would not have is refused")
{
    static const struct ReplayStreamSet past = { .moves = { { MOVES_COUNT_ALL, 5, 5 } } };
    static const struct ReplayStreamSet over = { .moves = { { MOVE_TACKLE, 57, 56 } } };
    static const struct ReplayStreamSet empty = { .moves = { { MOVE_TACKLE, 5, 5 }, { MOVE_NONE, 0, 5 } } };
    static const struct ReplayStreamSet gap = { .moves = { { MOVE_NONE, 0, 0 }, { MOVE_TACKLE, 5, 5 } } };
    static const struct ReplayStreamSet two = { .moves = { { MOVE_TACKLE, 0, 56 }, { MOVE_EMBER, 40, 40 } } };

    EXPECT_EQ(ValidateSet(REPLAY_SIDE_NEAR, 0, &past), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateSet(REPLAY_SIDE_NEAR, 0, &over), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateSet(REPLAY_SIDE_NEAR, 0, &empty), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateSet(REPLAY_SIDE_NEAR, 0, &gap), REPLAY_ERROR_OPERAND);
    EXPECT_EQ(ValidateSet(REPLAY_SIDE_NEAR, 0, &two), REPLAY_ERROR_NONE);
}
