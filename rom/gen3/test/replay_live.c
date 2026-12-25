#include "global.h"
#include "battle.h"
#include "battle_controllers.h"
#include "pokemon.h"
#include "replay_ops.h"
#include "test/replay_test.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/species.h"

// Live play's menus (#191): CHOOSE opens the near left battler's own menus, and the game's own
// controller takes the keys of the test's key script (ReplayTest_PressKeys). The block gReplayLive
// reports the pick. Each test plays the stream to END and reads the block there.

#define LIVE gReplayLive

static const u16 sSpecies[4] = { SPECIES_SKARMORY, SPECIES_STARMIE, SPECIES_GENGAR, SPECIES_BLISSEY };

static void StartBattle(void)
{
    u32 slot;

    for (slot = 0; slot < ARRAY_COUNT(sSpecies); slot++)
        ReplayStream_Mon(REPLAY_SIDE_NEAR, slot, sSpecies[slot], 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Turn(1);
}

static void EndBattle(void)
{
    ReplayStream_Print(COMPOUND_STRING("The menus are done."));
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
}

// Tackle 35/35, Ember 3/25, Surf 15/15, Tera Blast 8/10: moves the party mons do not know.
static void FillMoves(struct ReplayStreamChoose *choose, u32 count)
{
    static const u16 moves[REPLAY_CHOOSE_MOVE_COUNT] = { MOVE_TACKLE, MOVE_EMBER, MOVE_SURF, MOVE_TERA_BLAST };
    static const u8 pp[REPLAY_CHOOSE_MOVE_COUNT] = { 35, 3, 15, 8 };
    static const u8 maxPp[REPLAY_CHOOSE_MOVE_COUNT] = { 35, 25, 15, 10 };
    u32 i;

    for (i = 0; i < count; i++)
    {
        choose->moves[i].move = moves[i];
        choose->moves[i].pp = pp[i];
        choose->moves[i].maxPp = maxPp[i];
    }
}

static void Choose(u32 menu, u32 moveCount, u32 teraType, bool32 trapped, const u8 *order)
{
    struct ReplayStreamChoose choose = {0};

    choose.menu = menu;
    FillMoves(&choose, moveCount);
    choose.gimmick = (teraType == TYPE_NONE) ? REPLAY_GIMMICK_NONE : REPLAY_GIMMICK_TERA;
    choose.gimmickValue = teraType;
    choose.trapped = trapped;
    memcpy(choose.order, order, REPLAY_STREAM_PARTY_SIZE);
    choose.taken = REPLAY_CHOOSE_TAKEN_NONE;
    ReplayStream_Choose(REPLAY_POSITION_NEAR, &choose);
}

static const u8 sIdentity[REPLAY_STREAM_PARTY_SIZE] = { 0, 1, 2, 3, 4, 5 };
// Row 1 shows party slot 2, row 2 slot 1.
static const u8 sSwapped[REPLAY_STREAM_PARTY_SIZE] = { 0, 2, 1, 3, 4, 5 };
static const u8 sRotated[REPLAY_STREAM_PARTY_SIZE] = { 0, 3, 2, 1, 4, 5 };

#define FIGHT A_BUTTON
#define W REPLAY_TEST_KEY_WAIT
#define POKEMON_THEN DPAD_DOWN, A_BUTTON

static void ExpectPartyKept(void)
{
    u32 slot;

    for (slot = 0; slot < ARRAY_COUNT(sSpecies); slot++)
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_PLAYER][slot], MON_DATA_SPECIES), sSpecies[slot]);
}

static void ExpectRecordedController(void)
{
    EXPECT_EQ(gBattlerBattleController[Replay_GetBattler(REPLAY_SIDE_NEAR)], BATTLE_CONTROLLER_RECORDED_PLAYER);
}

static void ExpectEnded(u32 end, u32 slot, u32 gimmick, u32 menu)
{
    EXPECT_EQ(LIVE.state, REPLAY_LIVE_STATE_ENDED);
    EXPECT_EQ(LIVE.end, end);
    EXPECT_EQ(LIVE.slot, slot);
    EXPECT_EQ(LIVE.gimmick, gimmick);
    EXPECT_EQ(LIVE.menu, menu);
    ExpectRecordedController();
}

REPLAY_TEST("Live: FIGHT, RIGHT, DOWN, A picks the move at place 3")
{
    static const u16 keys[] = { FIGHT, DPAD_RIGHT, DPAD_DOWN, A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_MOVE, 3, 0, 1); }
}

REPLAY_TEST("Live: POKéMON, the second row, SHIFT picks the party slot the order shows there")
{
    static const u16 keys[] = { POKEMON_THEN, DPAD_DOWN, A_BUTTON, A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sSwapped);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 2, 0, 1);
        ExpectPartyKept();
    }
}

REPLAY_TEST("Live: another order gives its own party slot for the second row")
{
    static const u16 keys[] = { POKEMON_THEN, DPAD_DOWN, A_BUTTON, A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sRotated);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 3, 0, 1);
        ExpectPartyKept();
    }
}

REPLAY_TEST("Live: a switch after a faint opens the list at once, refuses B, and picks")
{
    static const u16 keys[] = { B_BUTTON, DPAD_DOWN, A_BUTTON, A_BUTTON };

    STREAM
    {
        StartBattle();
        ReplayStream_Faint(REPLAY_SIDE_NEAR);
        Choose(REPLAY_CHOOSE_MENU_SWITCH, 0, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 1, 0, 1);
        ExpectPartyKept();
    }
}

REPLAY_TEST("Live: START before the move selects Tera")
{
    static const u16 keys[] = { FIGHT, START_BUTTON, A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_FIRE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_MOVE, 0, 1, 1); }
}

REPLAY_TEST("Live: the move menu shows the command's moves and PP, and offers no more places than it has")
{
    static const u16 keys[] = { FIGHT, REPLAY_TEST_KEY_LOOK(0), DPAD_RIGHT, DPAD_DOWN, A_BUTTON };
    const struct ReplayTestLook *look;

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 2, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        look = ReplayTest_Look(0);
        EXPECT(look->taken);
        EXPECT_EQ(look->movesToChoose, 2);
        EXPECT_EQ(look->info.moves[0], MOVE_TACKLE);
        EXPECT_EQ(look->info.currentPP[0], 35);
        EXPECT_EQ(look->info.maxPP[0], 35);
        EXPECT_EQ(look->info.moves[1], MOVE_EMBER);
        EXPECT_EQ(look->info.currentPP[1], 3);
        EXPECT_EQ(look->info.maxPP[1], 25);
        EXPECT_EQ(look->info.moves[2], MOVE_NONE);
        EXPECT_NE(look->ownMoves[0], MOVE_TACKLE);
        ExpectEnded(REPLAY_LIVE_END_MOVE, 1, 0, 1);
    }
}

REPLAY_TEST("Live: Tera's trigger shows while the move menu waits for a mon that can Terastallize")
{
    static const u16 keys[] = { FIGHT, REPLAY_TEST_KEY_LOOK(0), A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_WATER, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(0)->taken);
        EXPECT_NE(ReplayTest_Look(0)->triggerSpriteId, 0xFF);
        EXPECT(ReplayTest_Look(0)->triggerVisible);
        ExpectEnded(REPLAY_LIVE_END_MOVE, 0, 0, 1);
    }
}

REPLAY_TEST("Live: without a Tera type there is no trigger, and START then the move picks no Tera")
{
    static const u16 keys[] = { FIGHT, REPLAY_TEST_KEY_LOOK(0), START_BUTTON, A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(0)->taken);
        EXPECT_EQ(ReplayTest_Look(0)->triggerSpriteId, 0xFF);
        EXPECT(!ReplayTest_Look(0)->triggerVisible);
        ExpectEnded(REPLAY_LIVE_END_MOVE, 0, 0, 1);
    }
}

REPLAY_TEST("Live: Bag ends the menu with BAG and picks nothing")
{
    static const u16 keys[] = { DPAD_RIGHT, A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_BAG, 0, 0, 1); }
}

REPLAY_TEST("Live: Run ends the menu with RUN and picks nothing")
{
    static const u16 keys[] = { DPAD_RIGHT, DPAD_DOWN, A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_RUN, 0, 0, 1); }
}

REPLAY_TEST("Live: the close word ends an open action menu")
{
    static const u16 keys[] = { REPLAY_TEST_KEY_CLOSE(1) };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_CLOSED, 0, 0, 1); }
}

REPLAY_TEST("Live: the close word ends an open move menu")
{
    static const u16 keys[] = { FIGHT, REPLAY_TEST_KEY_CLOSE(1) };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_FIRE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_CLOSED, 0, 0, 1); }
}

REPLAY_TEST("Live: the close word ends the open party list, and the party keeps its slots")
{
    static const u16 keys[] = { POKEMON_THEN, REPLAY_TEST_KEY_CLOSE(1) };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sSwapped);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_CLOSED, 0, 0, 1);
        ExpectPartyKept();
    }
}

REPLAY_TEST("Live: the close word ends a list that refuses B")
{
    static const u16 keys[] = { REPLAY_TEST_KEY_CLOSE(1) };

    STREAM
    {
        StartBattle();
        ReplayStream_Faint(REPLAY_SIDE_NEAR);
        Choose(REPLAY_CHOOSE_MENU_SWITCH, 0, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_CLOSED, 0, 0, 1);
        ExpectPartyKept();
    }
}

REPLAY_TEST("Live: the close word of a menu that ended leaves the next menu open")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, REPLAY_TEST_KEY_CLOSE(1), FIGHT, DPAD_RIGHT, A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_MOVE, 1, 0, 2); }
}

REPLAY_TEST("Live: B in the move menu goes back to the action menu, which picks again")
{
    static const u16 keys[] = { FIGHT, B_BUTTON, FIGHT, DPAD_DOWN, A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_MOVE, 2, 0, 1); }
}

// The game prints its refusal in the list, and the list takes no key while the text prints (the
// text takes B and A, the keys the test would press), so the test leaves by the close word.
REPLAY_TEST("Live: a trapped mon's SHIFT picks nothing, and the close word leaves the list")
{
    static const u16 keys[] = { POKEMON_THEN, DPAD_DOWN, A_BUTTON, A_BUTTON, W, W, REPLAY_TEST_KEY_CLOSE(1) };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, TRUE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_CLOSED, 0, 0, 1);
        ExpectPartyKept();
    }
}

// The age of the move menu starts when its command goes out, not when the action menu's did: a close
// word in the first frames after FIGHT waits CLOSE_MIN_AGE frames (#191's review).
REPLAY_TEST("Live: a close word right after FIGHT waits for the move menu to open")
{
    static const u16 keys[] = { FIGHT, REPLAY_TEST_KEY_AT_ONCE(1) };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_CLOSED, 0, 0, 1);
        EXPECT(ReplayTest_KeyFrame(0) != 0);
        EXPECT(ReplayTest_EndedFrame() >= ReplayTest_KeyFrame(0) + REPLAY_LIVE_CLOSE_MIN_AGE);
    }
}

// The list draws gPlayerParty in row order, and a pick returns to the battle's main function.
REPLAY_TEST("Live: the list draws the order's rows, and its pick returns to the battle")
{
    static const u16 keys[] = { REPLAY_TEST_KEY_LOOK(0), DPAD_DOWN, A_BUTTON, A_BUTTON };
    const struct ReplayTestLook *look;

    STREAM
    {
        StartBattle();
        ReplayStream_Faint(REPLAY_SIDE_NEAR);
        Choose(REPLAY_CHOOSE_MENU_SWITCH, 0, TYPE_NONE, FALSE, sSwapped);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        look = ReplayTest_Look(0);
        EXPECT(look->taken);
        EXPECT_EQ(look->partySpecies[0], SPECIES_SKARMORY);
        EXPECT_EQ(look->partySpecies[1], SPECIES_GENGAR);
        EXPECT_EQ(look->partySpecies[2], SPECIES_STARMIE);
        EXPECT_EQ(look->partySpecies[3], SPECIES_BLISSEY);
        EXPECT_EQ(look->partySpecies[4], SPECIES_NONE);
        EXPECT_EQ(look->partySpecies[5], SPECIES_NONE);
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 2, 0, 1);
        EXPECT(ReplayTest_Callback2AtEnded() == BattleMainCB2);
    }
}

// The action menu sets the near mon bouncing, and a FAINT after the turn's menu waits for its
// slide, which the bounce would hold forever.
REPLAY_TEST("Live: a faint after a turn's menu plays, and the next menu picks")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, B_BUTTON, DPAD_DOWN, A_BUTTON, A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        ReplayStream_Faint(REPLAY_SIDE_NEAR);
        Choose(REPLAY_CHOOSE_MENU_SWITCH, 0, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_SWITCH, 1, 0, 2); }
}

// The action menu's age starts again when B leaves the move menu for it: a close word in the first
// frames after B waits CLOSE_MIN_AGE frames from B (#192's review).
REPLAY_TEST("Live: a close word right after B out of the move menu waits for the action menu")
{
    static const u16 keys[] = { FIGHT, B_BUTTON, REPLAY_TEST_KEY_AT_ONCE(1) };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_CLOSED, 0, 0, 1);
        EXPECT(ReplayTest_KeyFrame(2) != 0);
        EXPECT(ReplayTest_EndedFrame() >= ReplayTest_KeyFrame(1) + REPLAY_LIVE_CLOSE_MIN_AGE);
    }
}

// The list's age starts when POKéMON sends its command out (#192's review).
REPLAY_TEST("Live: a close word right after POKéMON waits for the list")
{
    static const u16 keys[] = { POKEMON_THEN, REPLAY_TEST_KEY_AT_ONCE(1) };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_CLOSED, 0, 0, 1);
        ExpectPartyKept();
        EXPECT(ReplayTest_KeyFrame(2) != 0);
        EXPECT(ReplayTest_EndedFrame() >= ReplayTest_KeyFrame(1) + REPLAY_LIVE_CLOSE_MIN_AGE);
    }
}

// The bounce ends with every end of a menu, not only a move's: a turn's menu that the close word
// took down, then the near mon's faint and its forced list.
REPLAY_TEST("Live: a faint after a turn's menu that the close word ended plays, and the next menu picks")
{
    static const u16 keys[] = { REPLAY_TEST_KEY_CLOSE(1), B_BUTTON, DPAD_DOWN, A_BUTTON, A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        ReplayStream_Faint(REPLAY_SIDE_NEAR);
        Choose(REPLAY_CHOOSE_MENU_SWITCH, 0, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_SWITCH, 1, 0, 2); }
}

// L in the move menu opens the move's description, and while it is open A only closes it. The close
// word takes the description down with the menu, so one A picks in the next move menu (#194). A
// description left open would take the first A, and the last two keys would pick place 1.
REPLAY_TEST("Live: the close word takes an open move description down, and the next menu picks with one A")
{
    static const u16 keys[] = {
        FIGHT, L_BUTTON, REPLAY_TEST_KEY_LOOK(0), REPLAY_TEST_KEY_CLOSE(1),
        FIGHT, REPLAY_TEST_KEY_LOOK(1), A_BUTTON, DPAD_RIGHT, A_BUTTON,
    };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(0)->descriptionOpen);
        EXPECT_NE(ReplayTest_Look(0)->categoryIconSpriteId, 0xFF);
        ExpectEnded(REPLAY_LIVE_END_MOVE, 0, 0, 2);
        EXPECT(!ReplayTest_Look(1)->descriptionOpen);
        EXPECT_EQ(ReplayTest_Look(1)->categoryIconSpriteId, 0xFF);
    }
}

// A mon that a move locked has one move in its menu, and the cursor stands where the last menu left it
// (#251): at an empty place A would answer a move that the menu does not show.
REPLAY_TEST("Live: the menu of a locked mon opens at its one move")
{
    static const u16 keys[] = { FIGHT, DPAD_RIGHT, DPAD_DOWN, A_BUTTON, FIGHT, REPLAY_TEST_KEY_LOOK(0), A_BUTTON };

    STREAM
    {
        StartBattle();
        Choose(REPLAY_CHOOSE_MENU_TURN, 4, TYPE_NONE, FALSE, sIdentity);
        Choose(REPLAY_CHOOSE_MENU_TURN, 1, TYPE_NONE, FALSE, sIdentity);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->moveCursor, 0);
        ExpectEnded(REPLAY_LIVE_END_MOVE, 0, 0, 2);
    }
}
