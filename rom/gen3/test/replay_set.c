#include "global.h"
#include "battle.h"
#include "pokemon.h"
#include "test/replay_test.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/species.h"

// SET (#258): the stats, the moves and the PP of a party slot, which the summary of the battle's party
// list shows. The game keeps no max PP: the summary works it out from the PP Ups of the slot
// (CalculatePPWithBonus).

#define NEAR REPLAY_POSITION_NEAR
#define NEAR_RIGHT REPLAY_POSITION_NEAR_RIGHT
#define SLOT(slot) (&gParties[B_TRAINER_PLAYER][slot])

// Tackle has 35 PP and Ember 25; each PP Up adds a fifth.
static const struct ReplayStreamSet sTwoMoves =
{
    .stats = { 301, 202, 403, 104, 505 },
    .moves = { { MOVE_TACKLE, 12, 56 }, { MOVE_EMBER, 25, 25 } },
};

static const struct ReplayStreamSet sFourMoves =
{
    .stats = { 11, 12, 13, 14, 15 },
    .moves = { { MOVE_EMBER, 0, 40 }, { MOVE_SURF, 15, 15 }, { MOVE_TACKLE, 1, 42 }, { MOVE_THUNDERBOLT, 24, 24 } },
};

static void ExpectSet(u32 slot, const struct ReplayStreamSet *set)
{
    struct Pokemon *mon = SLOT(slot);
    u32 i, bonuses = GetMonData(mon, MON_DATA_PP_BONUSES);

    EXPECT_EQ(GetMonData(mon, MON_DATA_ATK), set->stats[0]);
    EXPECT_EQ(GetMonData(mon, MON_DATA_DEF), set->stats[1]);
    EXPECT_EQ(GetMonData(mon, MON_DATA_SPEED), set->stats[2]);
    EXPECT_EQ(GetMonData(mon, MON_DATA_SPATK), set->stats[3]);
    EXPECT_EQ(GetMonData(mon, MON_DATA_SPDEF), set->stats[4]);
    for (i = 0; i < MAX_MON_MOVES; i++)
    {
        EXPECT_EQ(GetMonData(mon, MON_DATA_MOVE1 + i), set->moves[i].move);
        EXPECT_EQ(GetMonData(mon, MON_DATA_PP1 + i), set->moves[i].pp);
        if (set->moves[i].move != MOVE_NONE)
            EXPECT_EQ(CalculatePPWithBonus(set->moves[i].move, bonuses, i), set->moves[i].maxPp);
    }
}

static void StartBattle(void)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_LATIOS, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

REPLAY_TEST("SET gives a benched slot and the one on the field their stats, moves and PP")
{
    STREAM
    {
        StartBattle();
        ReplayStream_Set(REPLAY_SIDE_NEAR, 0, &sTwoMoves);
        ReplayStream_Set(REPLAY_SIDE_NEAR, 1, &sFourMoves);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectSet(0, &sTwoMoves);
        ExpectSet(1, &sFourMoves);
        EXPECT_EQ(GetMonData(SLOT(0), MON_DATA_HP), 100);
        EXPECT_EQ(GetMonData(SLOT(0), MON_DATA_MAX_HP), 100);
        EXPECT_EQ(ReplayTest_FrameAtOpStart(4) - ReplayTest_FrameAtOpStart(3), 1); // it draws nothing
    }
}

REPLAY_TEST("A later SET takes the place of the first, its PP Ups and its last moves included")
{
    STREAM
    {
        StartBattle();
        ReplayStream_Set(REPLAY_SIDE_NEAR, 1, &sFourMoves);
        ReplayStream_Set(REPLAY_SIDE_NEAR, 1, &sTwoMoves);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { ExpectSet(1, &sTwoMoves); }
}

REPLAY_TEST("SET's stats and moves stay with the slot over a SWITCH_IN")
{
    STREAM
    {
        StartBattle();
        ReplayStream_Set(REPLAY_SIDE_NEAR, 1, &sTwoMoves);
        ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 60, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectSet(1, &sTwoMoves);
        EXPECT_EQ(nearMon->hp, 60);
    }
}

// The target pick of a double reads the move from the party mon (HandleInputChooseTarget), so CHOOSE
// lends its own moves to the slot while the move menu is up, and the slot's come back after it.
static void StartDouble(void)
{
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_LATIOS, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Set(REPLAY_SIDE_NEAR, 0, &sTwoMoves);
}

static void ChooseScratch(void)
{
    struct ReplayStreamChoose choose = { .menu = REPLAY_CHOOSE_MENU_TURN, .moves = { { MOVE_SCRATCH, 5, 5 } }, .order = { 0, 1, 2, 3, 4, 5 }, .taken = REPLAY_CHOOSE_TAKEN_NONE };

    ReplayStream_Choose(NEAR, &choose);
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
}

REPLAY_TEST("Double: SET's moves stand again after the pick of a CHOOSE with other moves")
{
    static const u16 keys[] = { A_BUTTON, A_BUTTON, A_BUTTON };

    STREAM
    {
        StartDouble();
        ChooseScratch();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(gReplayLive.end, REPLAY_LIVE_END_MOVE);
        ExpectSet(0, &sTwoMoves);
    }
}

// B leaves the move list for the action menu, and Fight opens it again: the second lend must not take
// the lent moves for the slot's own.
REPLAY_TEST("Double: SET's moves stand again after a move menu that B left and Fight opened again")
{
    static const u16 keys[] = { A_BUTTON, B_BUTTON, A_BUTTON, A_BUTTON, A_BUTTON };

    STREAM
    {
        StartDouble();
        ChooseScratch();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(gReplayLive.end, REPLAY_LIVE_END_MOVE);
        ExpectSet(0, &sTwoMoves);
    }
}

REPLAY_TEST("Double: SET's moves stand again after the page closes the target pick of a CHOOSE")
{
    static const u16 keys[] = { A_BUTTON, A_BUTTON, REPLAY_TEST_KEY_CLOSE(1) };

    STREAM
    {
        StartDouble();
        ChooseScratch();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(gReplayLive.end, REPLAY_LIVE_END_CLOSED);
        ExpectSet(0, &sTwoMoves);
    }
}

// The summary itself (#259). Showdown's Gen 8 gives Roost 16 PP, and the expansion's Roost has a base
// of 5, so no count of PP Ups reaches it. The move page prints its last move last.
static const struct ReplayStreamSet sGen8Roost =
{
    .stats = { 1, 2, 3, 4, 5 },
    .moves = { { MOVE_TACKLE, 56, 56 }, { MOVE_EMBER, 40, 40 }, { MOVE_ROOST, 13, 16 } },
};

static const struct ReplayStreamSet sGen9Roost =
{
    .stats = { 1, 2, 3, 4, 5 },
    .moves = { { MOVE_TACKLE, 56, 56 }, { MOVE_EMBER, 40, 40 }, { MOVE_ROOST, 6, 8 } },
};

// POKéMON, the second row, SUMMARY, and two pages on to the moves. DOWN there shows the third row.
#define SETTLE REPLAY_TEST_KEY_WAIT, REPLAY_TEST_KEY_WAIT, REPLAY_TEST_KEY_WAIT
static const u16 sSummaryKeys[] = {
    DPAD_DOWN, A_BUTTON, DPAD_DOWN, A_BUTTON, DPAD_DOWN, A_BUTTON, SETTLE,
    DPAD_RIGHT, SETTLE, DPAD_RIGHT, SETTLE, REPLAY_TEST_KEY_LOOK(0),
    DPAD_DOWN, SETTLE, REPLAY_TEST_KEY_LOOK(1),
    B_BUTTON, SETTLE, REPLAY_TEST_KEY_CLOSE(1),
};

// Three near mons. The list's second row is party slot 2 and its third row slot 1.
static void StartThree(void)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 2, SPECIES_STARMIE, 100);
    StartBattle();
}

static void OpenSummary(void)
{
    struct ReplayStreamChoose choose = { .menu = REPLAY_CHOOSE_MENU_TURN, .moves = { { MOVE_SCRATCH, 5, 5 } }, .order = { 0, 2, 1, 3, 4, 5 }, .taken = REPLAY_CHOOSE_TAKEN_NONE };

    ReplayStream_Choose(NEAR, &choose);
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayTest_PressKeys(sSummaryKeys, ARRAY_COUNT(sSummaryKeys));
}

static void ExpectSummary(u32 n, u32 pp, u32 maxPp)
{
    EXPECT(ReplayTest_Look(n)->taken);
    EXPECT_EQ(ReplayTest_Look(n)->summaryPp, pp);
    EXPECT_EQ(ReplayTest_Look(n)->summaryMaxPp, maxPp);
}

REPLAY_TEST("The summary shows SET's max PP for each row of the party list")
{
    STREAM
    {
        StartThree();
        ReplayStream_Set(REPLAY_SIDE_NEAR, 2, &sGen8Roost);
        ReplayStream_Set(REPLAY_SIDE_NEAR, 1, &sGen9Roost);
        OpenSummary();
    }
    THEN
    {
        EXPECT_EQ(gReplayLive.end, REPLAY_LIVE_END_CLOSED);
        ExpectSummary(0, 13, 16);
        ExpectSummary(1, 6, 8);
    }
}

REPLAY_TEST("The summary shows the max PP of the last SET")
{
    STREAM
    {
        StartThree();
        ReplayStream_Set(REPLAY_SIDE_NEAR, 2, &sGen8Roost);
        ReplayStream_Set(REPLAY_SIDE_NEAR, 1, &sGen9Roost);
        ReplayStream_Set(REPLAY_SIDE_NEAR, 2, &sGen9Roost);
        ReplayStream_Set(REPLAY_SIDE_NEAR, 1, &sGen8Roost);
        OpenSummary();
    }
    THEN
    {
        ExpectSummary(0, 6, 8);
        ExpectSummary(1, 13, 16);
    }
}

// A slot without a SET, as one that a MON gave a new mon after it, shows the game's own number.
REPLAY_TEST("The summary shows the game's own max PP for a mon that no SET names")
{
    u32 slot, place, maxPp[PARTY_SIZE] = {0};

    STREAM
    {
        ReplayStream_Live();
        StartThree();
        ReplayStream_Set(REPLAY_SIDE_NEAR, 2, &sGen8Roost);
        ReplayStream_MonOp(REPLAY_SIDE_NEAR, 2, SPECIES_STARMIE, 100);
        OpenSummary();
    }
    THEN
    {
        for (slot = 1; slot <= 2; slot++)
        {
            for (place = 0; place < MAX_MON_MOVES; place++)
            {
                u32 move = GetMonData(SLOT(slot), MON_DATA_MOVE1 + place);

                if (move != MOVE_NONE)
                    maxPp[slot] = CalculatePPWithBonus(move, 0, place);
            }
            EXPECT_NE(maxPp[slot], 0);
        }
        ExpectSummary(0, maxPp[2], maxPp[2]);
        ExpectSummary(1, maxPp[1], maxPp[1]);
    }
}
