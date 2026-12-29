#include "global.h"
#include "test/test.h"
#include "test/replay_test.h"
#include "constants/characters.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/species.h"
#include "constants/trainers.h"

// The interpreter refuses a stream it cannot play before any battle starts (#6, AGENTS.md: the
// ROM interpreter refuses a version it does not know).

static enum ReplayError Validate(void)
{
    return Replay_Validate(ReplayStream_Data(), ReplayStream_Length());
}

// A stream of this version is refused, and no battle starts.
static void ExpectVersionRefused(u32 version)
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU16(REPLAY_STREAM_OFFSET_VERSION, version);
    EXPECT_EQ(Replay_Start(ReplayStream_Data(), ReplayStream_Length(), REPLAY_EXIT_AT_END, CB2_TestRunner), REPLAY_ERROR_VERSION);
    EXPECT_EQ(gReplayProgress.error, REPLAY_ERROR_VERSION);
    EXPECT(gMain.callback2 == CB2_TestRunner);
    EXPECT(!Replay_IsLoaded());
}

// Version 1 is the format before ITEM_POP_UP and TRAP_TURN, version 2 the one before MOVE's
// animation turn, version 3 the one before snow, TERA and MOVE_TYPE, version 4 the one before
// MEGA_EVOLVE, version 5 the one before Z_POWER, version 6 the one before PAUSE and the hang-on
// animation, version 7 the one before DYNAMAX and DYNAMAX_END, version 8 the one
// before the four positions, version 9 the one before PAUSE's 5 frames, version 10 the one before
// CHOOSE, version 11 the one before the flags byte, version 12 the one before the confusion
// animation (#198), version 13 the one before Protect's shield and the looks of the Primal
// Reversion, Ultra Burst and Power Construct (#203), version 14 the one before MAX_HP, the HP
// numbers' flag and the background (#218, #219), version 15 the one before the primal weathers and
// ITEM_POP_UP's flush flag (#227, #228), version 16 the one before CHOOSE's revival (#231),
// version 17 the one before CHOOSE's position in a double (#251), version 18 the one before
// CHOOSE's gimmick (#252), version 19 the one before MON, DISGUISE and SET (#258), version 20 the one
// before PART_END (#265), version 21 the one before the FORM_CHANGE of a fainted mon (#271), as an
// older backend writes them.
TEST("Replay: a stream of version 1 to 21 or 23 is refused before a battle starts")
{
    ExpectVersionRefused(1);
    ExpectVersionRefused(2);
    ExpectVersionRefused(3);
    ExpectVersionRefused(4);
    ExpectVersionRefused(5);
    ExpectVersionRefused(6);
    ExpectVersionRefused(7);
    ExpectVersionRefused(8);
    ExpectVersionRefused(9);
    ExpectVersionRefused(10);
    ExpectVersionRefused(11);
    ExpectVersionRefused(12);
    ExpectVersionRefused(13);
    ExpectVersionRefused(14);
    ExpectVersionRefused(15);
    ExpectVersionRefused(16);
    ExpectVersionRefused(17);
    ExpectVersionRefused(18);
    ExpectVersionRefused(19);
    ExpectVersionRefused(20);
    ExpectVersionRefused(21);
    ExpectVersionRefused(23);
}

TEST("Replay: a stream of no bytes is refused as empty")
{
    ReplayStream_Begin();
    EXPECT_EQ(Replay_Validate(ReplayStream_Data(), 0), REPLAY_ERROR_EMPTY);
}

TEST("Replay: a header size of 15 is refused")
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU16(REPLAY_STREAM_OFFSET_HEADER_SIZE, 15);
    EXPECT_EQ(Validate(), REPLAY_ERROR_HEADER);
}

TEST("Replay: a battle type other than single and double is refused")
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU8(REPLAY_STREAM_OFFSET_BATTLE_TYPE, REPLAY_BATTLE_TYPE_DOUBLE + 1);
    EXPECT_EQ(Validate(), REPLAY_ERROR_HEADER);
    ReplayStream_SetU8(REPLAY_STREAM_OFFSET_BATTLE_TYPE, REPLAY_BATTLE_TYPE_DOUBLE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: a flags byte with a bit the format lacks is refused (#192)")
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU8(REPLAY_STREAM_OFFSET_FLAGS, 4);
    EXPECT_EQ(Validate(), REPLAY_ERROR_HEADER);
    ReplayStream_SetU8(REPLAY_STREAM_OFFSET_FLAGS, 0x80 | REPLAY_STREAM_FLAG_LIVE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_HEADER);
    ReplayStream_SetU8(REPLAY_STREAM_OFFSET_FLAGS, REPLAY_STREAM_FLAG_LIVE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: the flag of the HP numbers passes, alone and in a live stream (#218)")
{
    ReplayStream_Begin();
    ReplayStream_HpNumbers();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
    ReplayStream_Live();
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: a background past REPLAY_BACKGROUND_RAYQUAZA is refused (#219)")
{
    ReplayStream_Begin();
    ReplayStream_Background(REPLAY_BACKGROUND_RAYQUAZA);
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
    ReplayStream_Background(REPLAY_BACKGROUND_RAYQUAZA + 1);
    EXPECT_EQ(Validate(), REPLAY_ERROR_HEADER);
}

TEST("Replay: a reserved byte of the header other than 0 is refused")
{
    u32 at;

    for (at = REPLAY_STREAM_OFFSET_RESERVED; at < REPLAY_STREAM_HEADER_SIZE; at++)
    {
        ReplayStream_Begin();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
        ReplayStream_SetU8(at, 1);
        EXPECT_EQ(Validate(), REPLAY_ERROR_HEADER);
    }
}

TEST("Replay: a live double passes (#251)")
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU8(REPLAY_STREAM_OFFSET_FLAGS, REPLAY_STREAM_FLAG_LIVE);
    ReplayStream_SetU8(REPLAY_STREAM_OFFSET_BATTLE_TYPE, REPLAY_BATTLE_TYPE_DOUBLE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: instructions that lie outside the stream are refused")
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU32(REPLAY_STREAM_OFFSET_INSTRUCTIONS_LENGTH, REPLAY_INSTRUCTION_HEADER_SIZE + REPLAY_OP_END_SIZE + 1);
    EXPECT_EQ(Validate(), REPLAY_ERROR_HEADER);
}

// PART_END is the last op, from version 21 on (#265).
TEST("Replay: op 0x28, the one after the last op, is refused")
{
    ReplayStream_Begin();
    ReplayStream_Op(REPLAY_OP_PART_END + 1, 0, NULL);
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    EXPECT_EQ(Validate(), REPLAY_ERROR_OP);
}

TEST("Replay: op 0x7F is refused")
{
    ReplayStream_Begin();
    ReplayStream_Op(0x7F, 0, NULL);
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    EXPECT_EQ(Validate(), REPLAY_ERROR_OP);
}

TEST("Replay: TURN with size 3 is refused")
{
    const u8 operands[3] = { 1, 0, 0 };

    ReplayStream_Begin();
    ReplayStream_Op(REPLAY_OP_TURN, 3, operands);
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    EXPECT_EQ(Validate(), REPLAY_ERROR_SIZE);
}

TEST("Replay: FLUSH_TEXT_BOX with size 1 is refused, with size 0 it passes")
{
    const u8 operand = 0;

    ReplayStream_Begin();
    ReplayStream_Op(REPLAY_OP_FLUSH_TEXT_BOX, 1, &operand);
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    EXPECT_EQ(Validate(), REPLAY_ERROR_SIZE);

    ReplayStream_Begin();
    ReplayStream_FlushTextBox();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: an op that runs past the instructions is refused")
{
    ReplayStream_Begin();
    ReplayStream_Turn(1);
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU32(REPLAY_STREAM_OFFSET_INSTRUCTIONS_LENGTH, ReplayStream_Length() - REPLAY_STREAM_TABLES_END - 1);
    EXPECT_EQ(Validate(), REPLAY_ERROR_OVERRUN);
}

TEST("Replay: a stream without END is refused")
{
    ReplayStream_Begin();
    ReplayStream_Turn(1);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NO_END);
}

// Up to a turn's CHOOSE, which order rule 9 lets end a live stream alone.
static void StreamToChoose(void)
{
    struct ReplayStreamChoose choose = {0};
    u32 i;

    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Turn(1);
    choose.menu = REPLAY_CHOOSE_MENU_TURN;
    choose.moves[0].move = MOVE_TACKLE;
    choose.moves[0].pp = 35;
    choose.moves[0].maxPp = 35;
    for (i = 0; i < REPLAY_STREAM_PARTY_SIZE; i++)
        choose.order[i] = i;
    choose.taken = REPLAY_CHOOSE_TAKEN_NONE;
    ReplayStream_Choose(REPLAY_POSITION_NEAR, &choose);
}

TEST("Replay: a replay that ends with CHOOSE is refused, and a live stream passes")
{
    ReplayStream_Begin();
    StreamToChoose();
    EXPECT_EQ(Validate(), REPLAY_ERROR_NO_END);
    ReplayStream_Begin();
    ReplayStream_Live();
    StreamToChoose();
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: an op after END is refused")
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_Turn(1);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NO_END);
}

TEST("Replay: a stream of TURN and END passes")
{
    ReplayStream_Begin();
    ReplayStream_Turn(1);
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

// The team tables: every filled slot holds a mon the game can make, every name ends with EOS, and
// each side has a mon.

static enum ReplayError ValidateFarMon(u32 offset, u32 value)
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU8(ReplayStream_MonOffset(REPLAY_SIDE_FAR, 0) + offset, value);
    return Validate();
}

TEST("Replay: a species past the expansion's own is refused")
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU16(ReplayStream_MonOffset(REPLAY_SIDE_NEAR, 0) + REPLAY_MON_OFFSET_SPECIES, NUM_SPECIES);
    EXPECT_EQ(Validate(), REPLAY_ERROR_TEAM);
}

TEST("Replay: a level of 0 or above 100 is refused")
{
    EXPECT_EQ(ValidateFarMon(REPLAY_MON_OFFSET_LEVEL, 0), REPLAY_ERROR_TEAM);
    EXPECT_EQ(ValidateFarMon(REPLAY_MON_OFFSET_LEVEL, MAX_LEVEL + 1), REPLAY_ERROR_TEAM);
    EXPECT_EQ(ValidateFarMon(REPLAY_MON_OFFSET_LEVEL, 1), REPLAY_ERROR_NONE);
}

TEST("Replay: a mon of 0 max HP is refused")
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU16(ReplayStream_MonOffset(REPLAY_SIDE_FAR, 0) + REPLAY_MON_OFFSET_MAX_HP, 0);
    EXPECT_EQ(Validate(), REPLAY_ERROR_TEAM);
}

// The HP bar takes the change as an s16 and reads INSTANT_HP_BAR_DROP (0x7FFF) as "empty at once".
TEST("Replay: a max HP of REPLAY_MON_MAX_HP_LIMIT or more is refused")
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU16(ReplayStream_MonOffset(REPLAY_SIDE_FAR, 0) + REPLAY_MON_OFFSET_MAX_HP, REPLAY_MON_MAX_HP_LIMIT);
    EXPECT_EQ(Validate(), REPLAY_ERROR_TEAM);
    ReplayStream_SetU16(ReplayStream_MonOffset(REPLAY_SIDE_FAR, 0) + REPLAY_MON_OFFSET_MAX_HP, 0xFFFF);
    EXPECT_EQ(Validate(), REPLAY_ERROR_TEAM);
    ReplayStream_SetU16(ReplayStream_MonOffset(REPLAY_SIDE_FAR, 0) + REPLAY_MON_OFFSET_MAX_HP, REPLAY_MON_MAX_HP_LIMIT - 1);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

TEST("Replay: a gender outside REPLAY_GENDER_* is refused")
{
    EXPECT_EQ(ValidateFarMon(REPLAY_MON_OFFSET_GENDER, REPLAY_GENDER_NONE + 1), REPLAY_ERROR_TEAM);
    EXPECT_EQ(ValidateFarMon(REPLAY_MON_OFFSET_GENDER, REPLAY_GENDER_NONE), REPLAY_ERROR_NONE);
}

TEST("Replay: a shiny flag other than 0 and 1 is refused")
{
    EXPECT_EQ(ValidateFarMon(REPLAY_MON_OFFSET_SHINY, 2), REPLAY_ERROR_TEAM);
    EXPECT_EQ(ValidateFarMon(REPLAY_MON_OFFSET_SHINY, TRUE), REPLAY_ERROR_NONE);
}

TEST("Replay: a Gigantamax flag other than 0 and 1 is refused (#258)")
{
    EXPECT_EQ(ValidateFarMon(REPLAY_MON_OFFSET_GIGANTAMAX, 2), REPLAY_ERROR_TEAM);
    EXPECT_EQ(ValidateFarMon(REPLAY_MON_OFFSET_GIGANTAMAX, TRUE), REPLAY_ERROR_NONE);
}

TEST("Replay: a nickname without EOS or with a control code is refused")
{
    u32 i;

    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    for (i = 0; i < REPLAY_MON_NICKNAME_LENGTH; i++)
        ReplayStream_SetU8(ReplayStream_MonOffset(REPLAY_SIDE_NEAR, 0) + REPLAY_MON_OFFSET_NICKNAME + i, CHAR_A);
    EXPECT_EQ(Validate(), REPLAY_ERROR_TEAM);
    EXPECT_EQ(ValidateFarMon(REPLAY_MON_OFFSET_NICKNAME, CHAR_NEWLINE), REPLAY_ERROR_TEAM);
}

TEST("Replay: a trainer name without EOS is refused")
{
    u32 i;

    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    for (i = 0; i < REPLAY_TRAINER_NAME_LENGTH; i++)
        ReplayStream_SetU8(ReplayStream_TrainerOffset(REPLAY_SIDE_FAR) + REPLAY_TRAINER_OFFSET_NAME + i, CHAR_A);
    EXPECT_EQ(Validate(), REPLAY_ERROR_TEAM);
}

TEST("Replay: a side without a mon is refused")
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU16(ReplayStream_MonOffset(REPLAY_SIDE_FAR, 0) + REPLAY_MON_OFFSET_SPECIES, SPECIES_NONE);
    EXPECT_EQ(Validate(), REPLAY_ERROR_TEAM);
}

// gTrainerPicInfo has TRAINER_PIC_COUNT entries (data.h); a pic past them reads past the table.
TEST("Replay: a trainer pic at or above TRAINER_PIC_COUNT is refused")
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU16(ReplayStream_TrainerOffset(REPLAY_SIDE_FAR) + REPLAY_TRAINER_OFFSET_TRAINER_PIC, TRAINER_PIC_COUNT);
    EXPECT_EQ(Validate(), REPLAY_ERROR_TEAM);
    ReplayStream_SetU16(ReplayStream_TrainerOffset(REPLAY_SIDE_FAR) + REPLAY_TRAINER_OFFSET_TRAINER_PIC, 0xFFFF);
    EXPECT_EQ(Validate(), REPLAY_ERROR_TEAM);
    ReplayStream_SetU16(ReplayStream_TrainerOffset(REPLAY_SIDE_FAR) + REPLAY_TRAINER_OFFSET_TRAINER_PIC, TRAINER_PIC_COUNT - 1);
    EXPECT_EQ(Validate(), REPLAY_ERROR_NONE);
}

// The near side draws a back pic and the far side a front pic (#20, S3-2); gTrainerPicInfo holds
// a back pic for 11 pics only, and no front pic for POKEDUDE and OLD_MAN.
static enum ReplayError ValidateTrainerPics(u32 nearPic, u32 farPic)
{
    ReplayStream_Begin();
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_SetU16(ReplayStream_TrainerOffset(REPLAY_SIDE_NEAR) + REPLAY_TRAINER_OFFSET_TRAINER_PIC, nearPic);
    ReplayStream_SetU16(ReplayStream_TrainerOffset(REPLAY_SIDE_FAR) + REPLAY_TRAINER_OFFSET_TRAINER_PIC, farPic);
    return Validate();
}

TEST("Replay: a near trainer pic without a back pic is refused")
{
    EXPECT_EQ(ValidateTrainerPics(TRAINER_PIC_LEADER_NORMAN, TRAINER_PIC_MAY), REPLAY_ERROR_TEAM);
    EXPECT_EQ(ValidateTrainerPics(TRAINER_PIC_COUNT - 1, TRAINER_PIC_MAY), REPLAY_ERROR_TEAM);
    EXPECT_EQ(ValidateTrainerPics(TRAINER_PIC_STEVEN, TRAINER_PIC_MAY), REPLAY_ERROR_NONE);
    EXPECT_EQ(ValidateTrainerPics(TRAINER_PIC_POKEDUDE, TRAINER_PIC_MAY), REPLAY_ERROR_NONE);
}

TEST("Replay: a far trainer pic without a front pic is refused")
{
    EXPECT_EQ(ValidateTrainerPics(TRAINER_PIC_BRENDAN, TRAINER_PIC_POKEDUDE), REPLAY_ERROR_TEAM);
    EXPECT_EQ(ValidateTrainerPics(TRAINER_PIC_BRENDAN, TRAINER_PIC_OLD_MAN), REPLAY_ERROR_TEAM);
    EXPECT_EQ(ValidateTrainerPics(TRAINER_PIC_BRENDAN, TRAINER_PIC_LEADER_NORMAN), REPLAY_ERROR_NONE);
    EXPECT_EQ(ValidateTrainerPics(TRAINER_PIC_BRENDAN, TRAINER_PIC_STEVEN), REPLAY_ERROR_NONE);
}
