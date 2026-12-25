#include "global.h"
#include "battle.h"
#include "battle_controllers.h"
#include "party_menu.h"
#include "pokemon.h"
#include "replay_ops.h"
#include "test/replay_test.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/species.h"

// Revival Blessing's list in live play (#231): a CHOOSE of REPLAY_CHOOSE_MENU_REVIVE opens the
// game's own list for reviving, PARTY_ACTION_CHOOSE_FAINTED_MON. A on a fainted mon picks it with
// no small menu, A on an able one only beeps, and B is refused. The key script and the live block
// are those of replay_live.c.

#define LIVE gReplayLive

// Two gaps with no key. The battle screen that comes back after a list builds with no fade for longer
// than a gap, so the script would press the next key into it.
#define LIST_CLOSES REPLAY_TEST_KEY_WAIT, REPLAY_TEST_KEY_WAIT

static const u16 sSpecies[4] = { SPECIES_SKARMORY, SPECIES_STARMIE, SPECIES_GENGAR, SPECIES_BLISSEY };

// The rows as the switches of StartWithTwoFainted leave them: Starmie leads, Gengar and Skarmory
// fainted, Blissey was never out. No row but the last ones shows the slot of its own number.
static const u8 sOrder[REPLAY_STREAM_PARTY_SIZE] = { 1, 2, 0, 3, 4, 5 };

// Skarmory faints, then Gengar, and Starmie comes in.
static void StartWithTwoFainted(void)
{
    u32 slot;

    for (slot = 0; slot < ARRAY_COUNT(sSpecies); slot++)
        ReplayStream_Mon(REPLAY_SIDE_NEAR, slot, sSpecies[slot], 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_NEAR);
    ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 2, 100, REPLAY_STATUS_NONE);
    ReplayStream_Faint(REPLAY_SIDE_NEAR);
    ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 100, REPLAY_STATUS_NONE);
}

static void EndBattle(void)
{
    ReplayStream_Print(COMPOUND_STRING("The menus are done."));
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
}

static void Choose(u32 menu)
{
    struct ReplayStreamChoose choose = {0};

    choose.menu = menu;
    if (menu == REPLAY_CHOOSE_MENU_TURN)
    {
        choose.moves[0].move = MOVE_REVIVAL_BLESSING;
        choose.moves[0].pp = choose.moves[0].maxPp = 1;
    }
    memcpy(choose.order, sOrder, sizeof(sOrder));
    choose.taken = REPLAY_CHOOSE_TAKEN_NONE;
    ReplayStream_Choose(REPLAY_POSITION_NEAR, &choose);
}

static void ExpectEnded(u32 end, u32 slot, u32 menu)
{
    u32 i;

    EXPECT_EQ(LIVE.state, REPLAY_LIVE_STATE_ENDED);
    EXPECT_EQ(LIVE.end, end);
    EXPECT_EQ(LIVE.slot, slot);
    EXPECT_EQ(LIVE.gimmick, 0);
    EXPECT_EQ(LIVE.menu, menu);
    EXPECT_EQ(gBattlerBattleController[Replay_GetBattler(REPLAY_SIDE_NEAR)], BATTLE_CONTROLLER_RECORDED_PLAYER);
    for (i = 0; i < ARRAY_COUNT(sSpecies); i++)
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_PLAYER][i], MON_DATA_SPECIES), sSpecies[i]);
}

REPLAY_TEST("Revival: A on a fainted mon picks the party slot the order shows there")
{
    static const u16 keys[] = { REPLAY_TEST_KEY_LOOK(0), DPAD_DOWN, A_BUTTON };

    STREAM
    {
        StartWithTwoFainted();
        Choose(REPLAY_CHOOSE_MENU_REVIVE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(0)->taken);
        EXPECT_EQ(ReplayTest_Look(0)->partySpecies[0], SPECIES_STARMIE);
        EXPECT_EQ(ReplayTest_Look(0)->partySpecies[1], SPECIES_GENGAR);
        EXPECT_EQ(ReplayTest_Look(0)->partySpecies[2], SPECIES_SKARMORY);
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 2, 1);
        EXPECT(ReplayTest_Callback2AtEnded() == BattleMainCB2);
        // The pick is taken: no later list finds it.
        EXPECT_EQ(gSelectedMonPartyId, PARTY_SIZE);
    }
}

// The script takes its next key one gap after a press that changed nothing. A list that ended and
// opened again would fade first.
REPLAY_TEST("Revival: A on the able mon in battle picks nothing, and the list takes the next pick")
{
    static const u16 keys[] = { A_BUTTON, DPAD_DOWN, DPAD_DOWN, A_BUTTON };

    STREAM
    {
        StartWithTwoFainted();
        Choose(REPLAY_CHOOSE_MENU_REVIVE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 0, 1);
        EXPECT_EQ(ReplayTest_KeyFrame(1), ReplayTest_KeyFrame(0) + REPLAY_TEST_KEY_GAP);
        EXPECT(ReplayTest_EndedFrame() > ReplayTest_KeyFrame(3));
    }
}

REPLAY_TEST("Revival: A on an able mon on the bench picks nothing")
{
    static const u16 keys[] = { DPAD_DOWN, DPAD_DOWN, DPAD_DOWN, A_BUTTON, DPAD_UP, A_BUTTON };

    STREAM
    {
        StartWithTwoFainted();
        Choose(REPLAY_CHOOSE_MENU_REVIVE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 0, 1);
        EXPECT_EQ(ReplayTest_KeyFrame(4), ReplayTest_KeyFrame(3) + REPLAY_TEST_KEY_GAP);
    }
}

REPLAY_TEST("Revival: the list refuses B")
{
    static const u16 keys[] = { B_BUTTON, DPAD_DOWN, A_BUTTON };

    STREAM
    {
        StartWithTwoFainted();
        Choose(REPLAY_CHOOSE_MENU_REVIVE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 2, 1);
        EXPECT_EQ(ReplayTest_KeyFrame(1), ReplayTest_KeyFrame(0) + REPLAY_TEST_KEY_GAP);
    }
}

REPLAY_TEST("Revival: the close word ends the list, and the next one picks")
{
    static const u16 keys[] = { REPLAY_TEST_KEY_CLOSE(1), LIST_CLOSES, DPAD_DOWN, A_BUTTON };

    STREAM
    {
        StartWithTwoFainted();
        Choose(REPLAY_CHOOSE_MENU_REVIVE);
        Choose(REPLAY_CHOOSE_MENU_REVIVE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_SWITCH, 2, 2); }
}

REPLAY_TEST("Revival: a list that the close word ended picks nothing")
{
    static const u16 keys[] = { REPLAY_TEST_KEY_CLOSE(1) };

    STREAM
    {
        StartWithTwoFainted();
        Choose(REPLAY_CHOOSE_MENU_REVIVE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_CLOSED, 0, 1); }
}

// The list for reviving never sets gPartyMenuUseExitCallback, by which the player's controller
// answers with the pick or with PARTY_SIZE. The two tests leave it TRUE and FALSE before the list:
// a CHOOSE that read the controller's answer would miss the pick of the second.
REPLAY_TEST("Revival: the list after a list that sent a mon in gives its own pick")
{
    static const u16 keys[] = { DPAD_DOWN, DPAD_DOWN, DPAD_DOWN, A_BUTTON, A_BUTTON, LIST_CLOSES, DPAD_DOWN, A_BUTTON };

    STREAM
    {
        StartWithTwoFainted();
        Choose(REPLAY_CHOOSE_MENU_SWITCH);
        Choose(REPLAY_CHOOSE_MENU_REVIVE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_SWITCH, 2, 2); }
}

REPLAY_TEST("Revival: the list after a list that B left gives its own pick")
{
    static const u16 keys[] = { DPAD_DOWN, A_BUTTON, B_BUTTON, LIST_CLOSES, DPAD_UP, A_BUTTON, A_BUTTON, DPAD_DOWN, A_BUTTON };

    STREAM
    {
        StartWithTwoFainted();
        Choose(REPLAY_CHOOSE_MENU_TURN);
        Choose(REPLAY_CHOOSE_MENU_REVIVE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_SWITCH, 2, 2); }
}

// MAX_HP on the bench is the revival's half of the maximum. A turn's list refuses a mon with no HP,
// so its pick shows that the revived mon can come in.
REPLAY_TEST("Revival: after MAX_HP on the bench a turn's list picks the revived mon")
{
    static const u16 keys[] = { DPAD_DOWN, A_BUTTON, LIST_CLOSES, DPAD_DOWN, A_BUTTON, DPAD_DOWN, A_BUTTON, A_BUTTON };

    STREAM
    {
        StartWithTwoFainted();
        Choose(REPLAY_CHOOSE_MENU_REVIVE);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 2, 100, 50);
        Choose(REPLAY_CHOOSE_MENU_TURN);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 2, 2);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_PLAYER][2], MON_DATA_HP), 50);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_PLAYER][0], MON_DATA_HP), 0);
        EXPECT_EQ(nearMon->species, SPECIES_STARMIE);
    }
}
