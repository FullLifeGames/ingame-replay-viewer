#include "global.h"
#include "battle.h"
#include "main.h"
#include "pokemon.h"
#include "replay_progress.h"
#include "test/replay_test.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/rgb.h"
#include "constants/species.h"

// A live stream grows while the battle plays (#192). Each part ends with CHOOSE or with the
// stream's END (order rule 9). The interpreter waits at the end of what the stream holds, and checks
// each part the page appends with what the parts before it left: the positions out, the count.
// A part it refuses stops the battle on the refusal screen.

#define LIVE gReplayLive
#define FIGHT A_BUTTON

static const u8 sIdentity[REPLAY_STREAM_PARTY_SIZE] = { 0, 1, 2, 3, 4, 5 };

// The first part's five instructions up to its TURN; a second near mon for the switch's list.
#define FIRST_PART_OPS 5

static void StartBattle(void)
{
    ReplayStream_Live();
    ReplayStream_HpNumbers();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_STARMIE, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Turn(1);
}

static void Choose(u32 menu)
{
    struct ReplayStreamChoose choose = {0};

    choose.menu = menu;
    choose.moves[0].move = MOVE_TACKLE;
    choose.moves[0].pp = 35;
    choose.moves[0].maxPp = 35;
    choose.teraType = TYPE_NONE;
    memcpy(choose.order, sIdentity, REPLAY_STREAM_PARTY_SIZE);
    choose.taken = REPLAY_CHOOSE_TAKEN_NONE;
    ReplayStream_Choose(REPLAY_POSITION_NEAR, &choose);
}

// The first part: the intro, both send-outs, turn 1 and its menu.
static void FirstPart(void)
{
    StartBattle();
    Choose(REPLAY_CHOOSE_MENU_TURN);
    ReplayStream_Part();
}

static const u16 sMoveKeys[] = { FIGHT, A_BUTTON };

// The battle stopped on the refusal screen after the first part: its instructions done, and none
// of the refused part's counted.
static void ExpectRefused(u32 error)
{
    EXPECT_EQ(gReplayProgress.error, error);
    EXPECT_EQ(gReplayProgress.done, FIRST_PART_OPS);
    EXPECT_EQ(gReplayProgress.total, FIRST_PART_OPS);
    EXPECT_EQ(LIVE.menu, 1);
    EXPECT_EQ(*(vu16 *)PLTT, RGB(REPLAY_REFUSED_RED, 0, 0));
    EXPECT(gMain.callback1 == NULL);
}

REPLAY_TEST("Live parts: a stream of three parts plays each part the page appends")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, FIGHT, A_BUTTON };

    STREAM
    {
        FirstPart();
        ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_TACKLE);
        ReplayStream_Hit(REPLAY_SIDE_FAR, REPLAY_EFFECTIVENESS_NORMAL);
        ReplayStream_Hp(REPLAY_SIDE_FAR, 60);
        ReplayStream_Turn(2);
        Choose(REPLAY_CHOOSE_MENU_TURN);
        ReplayStream_Part();
        ReplayStream_Print(COMPOUND_STRING("The parts are done."));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
        ReplayStream_Part();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(gReplayProgress.done, 12);
        EXPECT_EQ(gReplayProgress.total, 12);
        EXPECT_EQ(gReplayProgress.turn, 2);
        EXPECT_EQ(ReplayTest_HeldEnds(), 2);
        EXPECT_EQ(LIVE.menu, 2);
        EXPECT_EQ(LIVE.end, REPLAY_LIVE_END_MOVE);
        EXPECT_EQ(farMon->hp, 60);
        EXPECT_EQ(gBattleOutcome, B_OUTCOME_WON);
    }
}

REPLAY_TEST("Live parts: a part that sends a mon in where one is out stops on the refusal screen")
{
    STREAM
    {
        FirstPart();
        ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 100, REPLAY_STATUS_NONE);
        Choose(REPLAY_CHOOSE_MENU_TURN);
        ReplayStream_Part();
        ReplayTest_PressKeys(sMoveKeys, ARRAY_COUNT(sMoveKeys));
    }
    THEN { ExpectRefused(REPLAY_ERROR_ORDER); }
}

REPLAY_TEST("Live parts: a part with an op past the format is refused as OP")
{
    STREAM
    {
        FirstPart();
        ReplayStream_Op(REPLAY_OP_MAX_HP + 1, 0, NULL);
        Choose(REPLAY_CHOOSE_MENU_TURN);
        ReplayStream_Part();
        ReplayTest_PressKeys(sMoveKeys, ARRAY_COUNT(sMoveKeys));
    }
    THEN { ExpectRefused(REPLAY_ERROR_OP); }
}

REPLAY_TEST("Live parts: a part that ends with a PRINT is refused as NO_END")
{
    STREAM
    {
        FirstPart();
        ReplayStream_Print(COMPOUND_STRING("This part has no end."));
        ReplayStream_Part();
        ReplayTest_PressKeys(sMoveKeys, ARRAY_COUNT(sMoveKeys));
    }
    THEN { ExpectRefused(REPLAY_ERROR_NO_END); }
}

REPLAY_TEST("Live parts: a length past the room is refused as HEADER")
{
    STREAM
    {
        FirstPart();
        ReplayStream_PartPastRoom();
        ReplayTest_PressKeys(sMoveKeys, ARRAY_COUNT(sMoveKeys));
    }
    THEN { ExpectRefused(REPLAY_ERROR_HEADER); }
}

REPLAY_TEST("Live parts: a length below the held one is refused as HEADER")
{
    STREAM
    {
        FirstPart();
        ReplayStream_PartOfLength(ReplayStream_PartLength(0) - 1);
        ReplayTest_PressKeys(sMoveKeys, ARRAY_COUNT(sMoveKeys));
    }
    THEN { ExpectRefused(REPLAY_ERROR_HEADER); }
}

REPLAY_TEST("Live parts: a TOGETHER that runs into the part's CHOOSE is refused as ORDER")
{
    STREAM
    {
        FirstPart();
        ReplayStream_Together(2);
        ReplayStream_Hp(REPLAY_SIDE_FAR, 60);
        Choose(REPLAY_CHOOSE_MENU_TURN);
        ReplayStream_Part();
        ReplayTest_PressKeys(sMoveKeys, ARRAY_COUNT(sMoveKeys));
    }
    THEN { ExpectRefused(REPLAY_ERROR_ORDER); }
}

// The player of a live battle sees the HP numbers of the mons, as in the game: the backend gives a
// live stream the flag of the HP numbers. A replay without it hides them (test/replay_field.c).
REPLAY_TEST("Live parts: a live stream shows the near HP numbers")
{
    STREAM
    {
        StartBattle();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { EXPECT(!Replay_HidesHpNumbers()); }
}

// The near mon faints in the second part, and the third sends the next one in: the positions out
// carry from part to part, so the outro returns both mons.
REPLAY_TEST("Live parts: a mon sent in after a faint in an earlier part goes back in the outro")
{
    // The keys of the list after a faint in test/replay_live.c, whose B the list refuses.
    static const u16 keys[] = { FIGHT, A_BUTTON, B_BUTTON, DPAD_DOWN, A_BUTTON, A_BUTTON };

    STREAM
    {
        ReplayTest_PlayOutro();
        FirstPart();
        ReplayStream_Move(REPLAY_SIDE_FAR, REPLAY_SIDE_NEAR, MOVE_TACKLE);
        ReplayStream_Hit(REPLAY_SIDE_NEAR, REPLAY_EFFECTIVENESS_NORMAL);
        ReplayStream_Hp(REPLAY_SIDE_NEAR, 0);
        ReplayStream_Faint(REPLAY_SIDE_NEAR);
        Choose(REPLAY_CHOOSE_MENU_SWITCH);
        ReplayStream_Part();
        ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_Print(COMPOUND_STRING("The parts are done."));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
        ReplayStream_Part();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(LIVE.end, REPLAY_LIVE_END_SWITCH);
        EXPECT_EQ(LIVE.slot, 1);
        EXPECT(ReplayTest_VisibleAtReturn(REPLAY_SIDE_NEAR));
        EXPECT(ReplayTest_VisibleAtReturn(REPLAY_SIDE_FAR));
    }
}

// A page whose next part comes late: the battle waits at the held end for many frames, plays
// nothing there, and takes each part once its length goes up.
REPLAY_TEST("Live parts: a part that comes many frames late is taken after the wait")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, FIGHT, A_BUTTON };

    STREAM
    {
        FirstPart();
        ReplayStream_Turn(2);
        Choose(REPLAY_CHOOSE_MENU_TURN);
        ReplayStream_Part();
        ReplayStream_Print(COMPOUND_STRING("The late parts came."));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
        ReplayStream_Part();
        ReplayTest_DelayParts(30);
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_HeldEnds(), 2);
        EXPECT(ReplayTest_HeldFrames() >= 2 * 31);
        EXPECT(ReplayTest_HeldStill());
        EXPECT_EQ(gReplayProgress.done, gReplayProgress.total);
        EXPECT_EQ(gReplayProgress.error, REPLAY_ERROR_NONE);
        EXPECT_EQ(LIVE.menu, 2);
        EXPECT_EQ(gBattleOutcome, B_OUTCOME_WON);
    }
}

// Team Preview writes `Urshifu-*` and marks no shiny Pokémon, so the far table starts without both, and
// the page writes them with the part that brings the mon in (#251, #252). The interpreter reads them
// from the table at each switch-in.
static void WriteFarMonAtPart(u32 part, u32 slot, u32 species, bool32 shiny)
{
    u32 at = ReplayStream_MonOffset(REPLAY_SIDE_FAR, slot);

    ReplayTest_WriteAtPart(part, at + REPLAY_MON_OFFSET_SPECIES, species & 0xFF);
    ReplayTest_WriteAtPart(part, at + REPLAY_MON_OFFSET_SPECIES + 1, species >> 8);
    ReplayTest_WriteAtPart(part, at + REPLAY_MON_OFFSET_SHINY, shiny);
}

static void ExpectFarLook(const struct BattlePokemon *farMon, u32 slot, u32 species, bool32 shiny)
{
    struct Pokemon *mon = &gParties[B_TRAINER_OPPONENT_A][slot];

    EXPECT_EQ(farMon->species, species);
    EXPECT_EQ((bool32)farMon->isShiny, shiny);
    EXPECT_EQ(GetMonData(mon, MON_DATA_SPECIES), species);
    EXPECT_EQ(GetMonData(mon, MON_DATA_IS_SHINY), shiny);
    // GetMonFrontSpritePal reads the party mon, whose shininess the line above checks.
    EXPECT(ReplayTest_IsPaletteBlended(REPLAY_POSITION_FAR, 0, 0));
}

static void EndParts(void)
{
    ReplayStream_Print(COMPOUND_STRING("The parts are done."));
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_Part();
    ReplayTest_PressKeys(sMoveKeys, ARRAY_COUNT(sMoveKeys));
}

REPLAY_TEST("Live parts: a foe comes in with the species and the shininess that its part writes into the table")
{
    STREAM
    {
        ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_URSHIFU, 100);
        FirstPart();
        WriteFarMonAtPart(1, 1, SPECIES_URSHIFU_RAPID_STRIKE, TRUE);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
        EndParts();
    }
    THEN { ExpectFarLook(farMon, 1, SPECIES_URSHIFU_RAPID_STRIKE, TRUE); }
}

REPLAY_TEST("Live parts: a foe on the field keeps its look when the table changes, until it comes in again")
{
    STREAM
    {
        FirstPart();
        WriteFarMonAtPart(1, 0, SPECIES_WOBBUFFET, TRUE);
        EndParts();
    }
    THEN { ExpectFarLook(farMon, 0, SPECIES_WOBBUFFET, FALSE); }
}
