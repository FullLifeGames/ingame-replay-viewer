#include "global.h"
#include "battle.h"
#include "pokemon.h"
#include "test/replay_test.h"
#include "constants/pokemon.h"
#include "constants/species.h"

// The row of balls at the start (#252): in a live battle as many as the trainer's team size says. One
// that brings part of the team holds all six of Team Preview in the far table, as nobody knows yet
// which of them come. INTRO draws both rows, and the send-out of a side takes its row away.

#define FIRST_SEND_OUT 1 // the op at whose start both rows stand

static void SetTeamSize(u32 side, u32 teamSize)
{
    ReplayStream_SetU8(ReplayStream_TrainerOffset(side) + REPLAY_TRAINER_OFFSET_TEAM_SIZE, teamSize);
}

static void WriteMons(u32 side, u32 count)
{
    u32 slot;

    for (slot = 0; slot < count; slot++)
        ReplayStream_Mon(side, slot, (slot % 2 == 0) ? SPECIES_MAGNETON : SPECIES_DUGTRIO, 100);
}

REPLAY_TEST("Ball-row: a foe that brings four of the six of Team Preview shows four balls")
{
    u32 slot;

    STREAM
    {
        ReplayStream_Live();
        WriteMons(REPLAY_SIDE_FAR, 6);
        SetTeamSize(REPLAY_SIDE_FAR, 4);
        WriteMons(REPLAY_SIDE_NEAR, 4);
        SetTeamSize(REPLAY_SIDE_NEAR, 4);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_SIDE_FAR, 5, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_BallsAtOpStart(FIRST_SEND_OUT, REPLAY_SIDE_FAR), 4);
        EXPECT_EQ(ReplayTest_BallsAtOpStart(FIRST_SEND_OUT, REPLAY_SIDE_NEAR), 4);
        EXPECT_EQ(farMon->species, SPECIES_DUGTRIO);
        for (slot = 0; slot < PARTY_SIZE; slot++)
            EXPECT_NE(GetMonData(&gParties[B_TRAINER_OPPONENT_A][slot], MON_DATA_SPECIES), SPECIES_NONE);
    }
}

REPLAY_TEST("Ball-row: a foe that brings one of six shows one ball")
{
    STREAM
    {
        ReplayStream_Live();
        WriteMons(REPLAY_SIDE_FAR, 6);
        SetTeamSize(REPLAY_SIDE_FAR, 1);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_SIDE_FAR, 4, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { EXPECT_EQ(ReplayTest_BallsAtOpStart(FIRST_SEND_OUT, REPLAY_SIDE_FAR), 1); }
}

REPLAY_TEST("Ball-row: a double's foe that brings four of six shows four balls")
{
    STREAM
    {
        ReplayStream_Live();
        ReplayStream_Double();
        WriteMons(REPLAY_SIDE_FAR, 6);
        SetTeamSize(REPLAY_SIDE_FAR, 4);
        WriteMons(REPLAY_SIDE_NEAR, 2);
        SetTeamSize(REPLAY_SIDE_NEAR, 4);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 5, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_FAR, 4, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
        // The line gives the balls' colour fade on the mons the time to end before the battle does.
        ReplayStream_Print(COMPOUND_STRING("The leads are in."));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_BallsAtOpStart(FIRST_SEND_OUT, REPLAY_SIDE_FAR), 4);
        EXPECT_EQ(ReplayTest_BallsAtOpStart(FIRST_SEND_OUT, REPLAY_SIDE_NEAR), 4);
    }
}

REPLAY_TEST("Ball-row: a live foe's row shows the members that nobody has seen")
{
    STREAM
    {
        ReplayStream_Live();
        WriteMons(REPLAY_SIDE_FAR, 3);
        SetTeamSize(REPLAY_SIDE_FAR, 6);
        WriteMons(REPLAY_SIDE_NEAR, 3);
        SetTeamSize(REPLAY_SIDE_NEAR, 3);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_BallsAtOpStart(FIRST_SEND_OUT, REPLAY_SIDE_FAR), 6);
        EXPECT_EQ(ReplayTest_BallsAtOpStart(FIRST_SEND_OUT, REPLAY_SIDE_NEAR), 3);
    }
}

// A replay of a battle that brought four of six holds six mons a side too. Its row shows them all, as
// before.
REPLAY_TEST("Ball-row: a replay's row shows every mon of its table")
{
    STREAM
    {
        WriteMons(REPLAY_SIDE_FAR, 6);
        SetTeamSize(REPLAY_SIDE_FAR, 4);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { EXPECT_EQ(ReplayTest_BallsAtOpStart(FIRST_SEND_OUT, REPLAY_SIDE_FAR), 6); }
}

// The row belongs to the start: the switches of a stream play no battle script, which would draw it.
REPLAY_TEST("Ball-row: no row comes back for a switch, also from the last slot")
{
    u32 op;

    STREAM
    {
        ReplayStream_Live();
        WriteMons(REPLAY_SIDE_FAR, 6);
        SetTeamSize(REPLAY_SIDE_FAR, 4);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 5, 100, REPLAY_STATUS_NONE);
        ReplayStream_Print(COMPOUND_STRING("The foe is in."));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        for (op = 3; op < 7; op++)
            EXPECT_EQ(ReplayTest_BallsAtOpStart(op, REPLAY_SIDE_FAR), 0);
        EXPECT_EQ(farMon->species, SPECIES_DUGTRIO);
    }
}
