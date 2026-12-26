#include "global.h"
#include "battle.h"
#include "battle_gimmick.h"
#include "item.h"
#include "pokemon.h"
#include "replay_ops.h"
#include "window.h"
#include "test/replay_test.h"
#include "constants/items.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/species.h"

// The gimmick of live play's move menu (#252): CHOOSE names it, START switches it on, and the live
// block's mark says that the pick carries it. A Z-Move has a view of its own in the menu. The key
// script is replay_live.c's.
//
// In a test build IsGimmickSelected does not read the player's START, so no test here sees what
// START does to a Dynamax's names and targets. A Pokémon that is Dynamaxed already shows them.

#define LIVE gReplayLive
#define NEAR REPLAY_POSITION_NEAR
#define FAR REPLAY_POSITION_FAR
#define NEAR_RIGHT REPLAY_POSITION_NEAR_RIGHT
#define FAR_RIGHT REPLAY_POSITION_FAR_RIGHT
#define AT(position) (1u << (position))

#define FIGHT A_BUTTON
#define LOOK REPLAY_TEST_KEY_LOOK
#define CLOSE REPLAY_TEST_KEY_CLOSE

static const u8 sIdentity[REPLAY_STREAM_PARTY_SIZE] = { 0, 1, 2, 3, 4, 5 };

static void StartSingle(u32 species)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, species, 100);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_BLISSEY, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Turn(1);
}

static void StartDouble(void)
{
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_DUGTRIO, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_MAGNETON, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Turn(1);
}

static void EndBattle(void)
{
    ReplayStream_Print(COMPOUND_STRING("The menus are done."));
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
}

// A turn's menu with these moves, each with 5 PP of 5, and a gimmick.
static struct ReplayStreamChoose TurnOf(u32 gimmick, u32 value, const u16 *moves, u32 count)
{
    struct ReplayStreamChoose choose = {0};
    u32 i;

    choose.menu = REPLAY_CHOOSE_MENU_TURN;
    for (i = 0; i < count; i++)
    {
        choose.moves[i].move = moves[i];
        choose.moves[i].pp = choose.moves[i].maxPp = 5;
    }
    choose.gimmick = gimmick;
    choose.gimmickValue = value;
    choose.taken = REPLAY_CHOOSE_TAKEN_NONE;
    memcpy(choose.order, sIdentity, sizeof(sIdentity));
    return choose;
}

#define OFFER(gimmick, value, ...) TurnOf(gimmick, value, (const u16[]) { __VA_ARGS__ }, sizeof((const u16[]) { __VA_ARGS__ }) / sizeof(u16))

#define CHOOSE_TURN(position, gimmick, value, ...) \
    do \
    { \
        struct ReplayStreamChoose choose = OFFER(gimmick, value, __VA_ARGS__); \
        choose.back = ((position) == NEAR_RIGHT); \
        ReplayStream_Choose(position, &choose); \
    } while (0)

// The menu ended, and nothing of its gimmick is left in the battle.
static void ExpectEnded(u32 end, u32 slot, u32 gimmick, u32 menu)
{
    u32 battler;

    EXPECT_EQ(LIVE.state, REPLAY_LIVE_STATE_ENDED);
    EXPECT_EQ(LIVE.end, end);
    EXPECT_EQ(LIVE.slot, slot);
    EXPECT_EQ(LIVE.gimmick, gimmick);
    EXPECT_EQ(LIVE.menu, menu);
    for (battler = 0; battler < gBattlersCount; battler++)
        EXPECT_EQ(gBattleStruct->gimmick.usableGimmick[battler], GIMMICK_NONE);
    EXPECT(!gBattleStruct->gimmick.playerSelect);
    EXPECT(!gBattleStruct->zmove.viewing);
    EXPECT(!CheckBagHasItem(ITEM_Z_POWER_RING, 1));
}

static void ExpectPick(u32 slot, u32 gimmick, u32 menu)
{
    ExpectEnded(REPLAY_LIVE_END_MOVE, slot, gimmick, menu);
}

static const u16 sStartKeys[] = { FIGHT, LOOK(0), START_BUTTON, LOOK(1), A_BUTTON };

// A gimmick without a view of its own: its trigger waits, and START presses it.
static void OfferPlain(u32 gimmick)
{
    StartSingle(SPECIES_CHARIZARD);
    CHOOSE_TURN(NEAR, gimmick, 0, MOVE_TACKLE, MOVE_EMBER);
    EndBattle();
    ReplayTest_PressKeys(sStartKeys, ARRAY_COUNT(sStartKeys));
}

static void ExpectPlainPicked(void)
{
    EXPECT(ReplayTest_Look(0)->triggerVisible);
    EXPECT(!ReplayTest_Look(0)->triggerPressed);
    EXPECT(ReplayTest_Look(1)->triggerPressed);
    EXPECT(!ReplayTest_Look(1)->zMoveViewed);
    ExpectPick(0, TRUE, 1);
}

REPLAY_TEST("Live gimmick: a Z-Move's trigger comes at the move the crystal fits, and START before does nothing")
{
    static const u16 keys[] = { FIGHT, LOOK(0), START_BUTTON, LOOK(1), DPAD_RIGHT, LOOK(2), A_BUTTON };

    STREAM
    {
        StartSingle(SPECIES_CHARIZARD);
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_FIRIUM_Z, MOVE_TACKLE, MOVE_EMBER);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(!ReplayTest_Look(0)->zMoveViable);
        EXPECT(!ReplayTest_Look(0)->triggerVisible);
        EXPECT(!ReplayTest_Look(1)->zMoveViewed);
        EXPECT(!ReplayTest_Look(1)->gimmickOn);
        EXPECT(ReplayTest_Look(2)->zMoveViable);
        EXPECT(ReplayTest_Look(2)->triggerVisible);
        EXPECT(!ReplayTest_Look(2)->triggerPressed);
        ExpectPick(1, FALSE, 1);
    }
}

REPLAY_TEST("Live gimmick: START shows the Z-Move, and A picks it")
{
    static const u16 keys[] = { FIGHT, DPAD_RIGHT, LOOK(0), START_BUTTON, LOOK(1), A_BUTTON };

    STREAM
    {
        StartSingle(SPECIES_CHARIZARD);
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_FIRIUM_Z, MOVE_TACKLE, MOVE_EMBER);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(1)->zMoveViewed);
        EXPECT(ReplayTest_Look(1)->triggerPressed);
        EXPECT_NE(ReplayTest_Look(1)->nameSums[0], ReplayTest_Look(0)->nameSums[0]);
        ExpectPick(1, TRUE, 1);
    }
}

REPLAY_TEST("Live gimmick: B leaves the Z-Move for the four moves, and A picks without it")
{
    static const u16 keys[] = { FIGHT, DPAD_RIGHT, LOOK(0), START_BUTTON, B_BUTTON, LOOK(1), A_BUTTON };
    u32 place;

    STREAM
    {
        StartSingle(SPECIES_CHARIZARD);
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_FIRIUM_Z, MOVE_TACKLE, MOVE_EMBER);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(!ReplayTest_Look(1)->zMoveViewed);
        EXPECT(ReplayTest_Look(1)->triggerVisible);
        EXPECT(!ReplayTest_Look(1)->triggerPressed);
        for (place = 0; place < MAX_MON_MOVES; place++)
            EXPECT_EQ(ReplayTest_Look(1)->nameSums[place], ReplayTest_Look(0)->nameSums[place]);
        ExpectPick(1, FALSE, 1);
    }
}

REPLAY_TEST("Live gimmick: a status move has a Z-Move")
{
    static const u16 keys[] = { FIGHT, START_BUTTON, LOOK(0), A_BUTTON };

    STREAM
    {
        StartSingle(SPECIES_CHARIZARD);
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_FIRIUM_Z, MOVE_WILL_O_WISP);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(0)->zMoveViewed);
        ExpectPick(0, TRUE, 1);
    }
}

REPLAY_TEST("Live gimmick: a crystal of one species offers its Z-Move at its own move alone")
{
    static const u16 keys[] = { FIGHT, LOOK(0), DPAD_RIGHT, START_BUTTON, LOOK(1), A_BUTTON };

    STREAM
    {
        StartSingle(SPECIES_MEW);
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_MEWNIUM_Z, MOVE_PSYBEAM, MOVE_PSYCHIC);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(!ReplayTest_Look(0)->triggerVisible);
        EXPECT(ReplayTest_Look(1)->zMoveViewed);
        ExpectPick(1, TRUE, 1);
    }
}

// The expansion's START reaches for a trigger there that is not on the screen.
REPLAY_TEST("Live gimmick: a move without PP has no Z-Move, and START there does nothing")
{
    static const u16 keys[] = { FIGHT, DPAD_RIGHT, LOOK(0), START_BUTTON, LOOK(1), DPAD_LEFT, A_BUTTON };
    struct ReplayStreamChoose choose;

    STREAM
    {
        StartSingle(SPECIES_CHARIZARD);
        choose = OFFER(REPLAY_GIMMICK_Z_MOVE, ITEM_FIRIUM_Z, MOVE_TACKLE, MOVE_EMBER);
        choose.moves[1].pp = 0;
        ReplayStream_Choose(NEAR, &choose);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(!ReplayTest_Look(0)->zMoveViable);
        EXPECT(!ReplayTest_Look(0)->triggerVisible);
        EXPECT(!ReplayTest_Look(1)->gimmickOn);
        EXPECT(!ReplayTest_Look(1)->zMoveViewed);
        ExpectPick(0, FALSE, 1);
    }
}

// Earthquake alone shows the three it hits; its Z-Move aims at one.
REPLAY_TEST("Live gimmick: in a double a Z-Move asks for its target, and B there goes back to the four moves")
{
    static const u16 keys[] = {
        FIGHT, START_BUTTON, A_BUTTON, LOOK(0), B_BUTTON, LOOK(1),
        START_BUTTON, LOOK(2), A_BUTTON, DPAD_LEFT, A_BUTTON,
    };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_GROUNDIUM_Z, MOVE_EARTHQUAKE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(0)->picksTarget);
        EXPECT_EQ(ReplayTest_Look(0)->blinking, AT(FAR));
        EXPECT(!ReplayTest_Look(1)->zMoveViewed);
        EXPECT(!ReplayTest_Look(1)->gimmickOn);
        EXPECT(ReplayTest_Look(1)->triggerVisible);
        EXPECT(!ReplayTest_Look(1)->triggerPressed);
        EXPECT(ReplayTest_Look(2)->zMoveViewed);
        ExpectPick(0, TRUE, 1);
        EXPECT_EQ(LIVE.target, FAR_RIGHT);
    }
}

// Growl keeps its two targets as a Z-Move. The expansion's B from their show leaves the Z-Move on
// the screen without its view.
REPLAY_TEST("Live gimmick: B from the targets of a status Z-Move shows the Z-Move again, and B the four moves")
{
    static const u16 keys[] = {
        FIGHT, LOOK(0), START_BUTTON, A_BUTTON, LOOK(1), B_BUTTON, LOOK(2), B_BUTTON, LOOK(3), A_BUTTON, A_BUTTON,
    };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_NORMALIUM_Z, MOVE_GROWL);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(1)->blinking, AT(FAR) | AT(FAR_RIGHT));
        EXPECT(ReplayTest_Look(2)->zMoveViewed);
        EXPECT(ReplayTest_Look(2)->triggerPressed);
        EXPECT(!ReplayTest_Look(3)->zMoveViewed);
        EXPECT(!ReplayTest_Look(3)->triggerPressed);
        EXPECT_EQ(ReplayTest_Look(3)->nameSums[0], ReplayTest_Look(0)->nameSums[0]);
        ExpectPick(0, FALSE, 1);
    }
}

REPLAY_TEST("Live gimmick: a status Z-Move that B brought back still picks its targets")
{
    static const u16 keys[] = { FIGHT, START_BUTTON, A_BUTTON, B_BUTTON, A_BUTTON, LOOK(0), A_BUTTON };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_NORMALIUM_Z, MOVE_GROWL);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->blinking, AT(FAR) | AT(FAR_RIGHT));
        ExpectPick(0, TRUE, 1);
    }
}

REPLAY_TEST("Live gimmick: the close word in a Z-Move's view leaves the next menu its four moves")
{
    static const u16 keys[] = {
        FIGHT, LOOK(0), START_BUTTON, LOOK(1), CLOSE(1), FIGHT, LOOK(2), DPAD_RIGHT, A_BUTTON,
    };
    u32 place;

    STREAM
    {
        StartSingle(SPECIES_CHARIZARD);
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_FIRIUM_Z, MOVE_EMBER, MOVE_TACKLE);
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_NONE, 0, MOVE_EMBER, MOVE_TACKLE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(1)->zMoveViewed);
        EXPECT(!ReplayTest_Look(2)->zMoveViewed);
        EXPECT(!ReplayTest_Look(2)->triggerVisible);
        for (place = 0; place < MAX_MON_MOVES; place++)
            EXPECT_EQ(ReplayTest_Look(2)->nameSums[place], ReplayTest_Look(0)->nameSums[place]);
        ExpectPick(1, FALSE, 2);
    }
}

REPLAY_TEST("Live gimmick: the close word in a Z-Move's target pick leaves the next menu its four moves")
{
    static const u16 keys[] = {
        FIGHT, START_BUTTON, A_BUTTON, LOOK(0), CLOSE(1), FIGHT, LOOK(1), DPAD_RIGHT, A_BUTTON, A_BUTTON,
    };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_GROUNDIUM_Z, MOVE_EARTHQUAKE, MOVE_TACKLE);
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_GROUNDIUM_Z, MOVE_EARTHQUAKE, MOVE_TACKLE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(0)->picksTarget);
        EXPECT(!ReplayTest_Look(1)->zMoveViewed);
        EXPECT(ReplayTest_Look(1)->triggerVisible);
        EXPECT(!ReplayTest_Look(1)->triggerPressed);
        ExpectPick(1, FALSE, 2);
        EXPECT_EQ(ReplayTest_BlinkingTargets(), 0);
    }
}

// The battler has its Leftovers again and none of the menu's moves and PP: a battle mon of a stream
// holds no moves, and the menu lends each move with 5 PP.
static void ExpectOwnAgain(u32 battler)
{
    u32 i;

    EXPECT_EQ(gBattleMons[battler].item, ITEM_LEFTOVERS);
    for (i = 0; i < MAX_MON_MOVES; i++)
    {
        EXPECT_EQ(gBattleMons[battler].moves[i], MOVE_NONE);
        EXPECT_EQ(gBattleMons[battler].pp[i], 0);
    }
}

// The near mon holds Leftovers. A menu without a Z-Move shows what the battle holds, the Z-Move's
// menu between the two holds the crystal, and it ends by a pick or by the close word.
static void LendTwice(const u16 *keys, u32 count)
{
    StartSingle(SPECIES_CHARIZARD);
    ReplayStream_Item(NEAR, 0, ITEM_LEFTOVERS);
    CHOOSE_TURN(NEAR, REPLAY_GIMMICK_NONE, 0, MOVE_EMBER);
    CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_FIRIUM_Z, MOVE_EMBER);
    CHOOSE_TURN(NEAR, REPLAY_GIMMICK_NONE, 0, MOVE_EMBER);
    EndBattle();
    ReplayTest_PressKeys(keys, count);
}

// One menu with a Z-Move for a near mon that holds Leftovers.
static void LendOnce(const u16 *keys, u32 count)
{
    StartSingle(SPECIES_CHARIZARD);
    ReplayStream_Item(NEAR, 0, ITEM_LEFTOVERS);
    CHOOSE_TURN(NEAR, REPLAY_GIMMICK_Z_MOVE, ITEM_FIRIUM_Z, MOVE_EMBER);
    EndBattle();
    ReplayTest_PressKeys(keys, count);
}

// Look n saw the Z-Move's view, with the crystal and the move on loan.
static void ExpectLent(u32 n, u32 crystal, u32 move)
{
    EXPECT(ReplayTest_Look(n)->zMoveViewed);
    EXPECT_EQ(ReplayTest_Look(n)->heldItem, crystal);
    EXPECT_EQ(ReplayTest_Look(n)->ownMoves[0], move);
}

static void ExpectGivenBack(void)
{
    u32 i;

    EXPECT_EQ(ReplayTest_Look(0)->heldItem, ITEM_LEFTOVERS);
    EXPECT_EQ(ReplayTest_Look(1)->heldItem, ITEM_FIRIUM_Z);
    EXPECT_EQ(ReplayTest_Look(1)->ownMoves[0], MOVE_EMBER);
    EXPECT_EQ(ReplayTest_Look(2)->heldItem, ITEM_LEFTOVERS);
    for (i = 0; i < MAX_MON_MOVES; i++)
        EXPECT_EQ(ReplayTest_Look(2)->ownMoves[i], ReplayTest_Look(0)->ownMoves[i]);
    ExpectOwnAgain(NEAR);
    ExpectPick(0, FALSE, 3);
}

REPLAY_TEST("Live gimmick: after a Z-Move's pick the mon has its own item, moves and PP again")
{
    static const u16 keys[] = { FIGHT, LOOK(0), A_BUTTON, FIGHT, START_BUTTON, LOOK(1), A_BUTTON, FIGHT, LOOK(2), A_BUTTON };

    STREAM { LendTwice(keys, ARRAY_COUNT(keys)); }
    THEN { ExpectGivenBack(); }
}

REPLAY_TEST("Live gimmick: after the close word in a Z-Move's view the mon has its own item, moves and PP again")
{
    static const u16 keys[] = { FIGHT, LOOK(0), A_BUTTON, FIGHT, START_BUTTON, LOOK(1), CLOSE(2), FIGHT, LOOK(2), A_BUTTON };

    STREAM { LendTwice(keys, ARRAY_COUNT(keys)); }
    THEN { ExpectGivenBack(); }
}

REPLAY_TEST("Live gimmick: a Z-Move leaves the menu by B, the list and the action menu, and is on offer again")
{
    static const u16 keys[] = {
        FIGHT, START_BUTTON, B_BUTTON, B_BUTTON, DPAD_DOWN, A_BUTTON, B_BUTTON,
        REPLAY_TEST_KEY_WAIT, REPLAY_TEST_KEY_WAIT, DPAD_UP, FIGHT, LOOK(0), START_BUTTON, LOOK(1), A_BUTTON,
    };

    STREAM { LendOnce(keys, ARRAY_COUNT(keys)); }
    THEN
    {
        EXPECT(ReplayTest_Look(0)->triggerVisible);
        EXPECT(!ReplayTest_Look(0)->zMoveViewed);
        ExpectLent(1, ITEM_FIRIUM_Z, MOVE_EMBER);
        ExpectPick(0, TRUE, 1);
        ExpectOwnAgain(NEAR);
    }
}

REPLAY_TEST("Live gimmick: after the Bag behind a Z-Move's view the mon has its own item, moves and PP again")
{
    static const u16 keys[] = { FIGHT, START_BUTTON, LOOK(0), B_BUTTON, B_BUTTON, DPAD_RIGHT, A_BUTTON };

    STREAM { LendOnce(keys, ARRAY_COUNT(keys)); }
    THEN
    {
        ExpectLent(0, ITEM_FIRIUM_Z, MOVE_EMBER);
        ExpectEnded(REPLAY_LIVE_END_BAG, 0, FALSE, 1);
        ExpectOwnAgain(NEAR);
    }
}

REPLAY_TEST("Live gimmick: after Run behind a Z-Move's view the mon has its own item, moves and PP again")
{
    static const u16 keys[] = { FIGHT, START_BUTTON, LOOK(0), B_BUTTON, B_BUTTON, DPAD_RIGHT, DPAD_DOWN, A_BUTTON };

    STREAM { LendOnce(keys, ARRAY_COUNT(keys)); }
    THEN
    {
        ExpectLent(0, ITEM_FIRIUM_Z, MOVE_EMBER);
        ExpectEnded(REPLAY_LIVE_END_RUN, 0, FALSE, 1);
        ExpectOwnAgain(NEAR);
    }
}

REPLAY_TEST("Live gimmick: after BACK behind a Z-Move's view the right mon has its own item, moves and PP again")
{
    static const u16 keys[] = {
        FIGHT, A_BUTTON, A_BUTTON, FIGHT, START_BUTTON, LOOK(0), B_BUTTON, B_BUTTON, B_BUTTON,
    };

    STREAM
    {
        StartDouble();
        ReplayStream_Item(NEAR_RIGHT, 1, ITEM_LEFTOVERS);
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_NONE, 0, MOVE_TACKLE);
        CHOOSE_TURN(NEAR_RIGHT, REPLAY_GIMMICK_Z_MOVE, ITEM_GROUNDIUM_Z, MOVE_EARTHQUAKE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->position, NEAR_RIGHT);
        ExpectLent(0, ITEM_GROUNDIUM_Z, MOVE_EARTHQUAKE);
        ExpectEnded(REPLAY_LIVE_END_BACK, 0, FALSE, 2);
        ExpectOwnAgain(GetBattlerAtPosition(NEAR_RIGHT));
    }
}

REPLAY_TEST("Live gimmick: START before the move picks a Mega Evolution")
{
    STREAM { OfferPlain(REPLAY_GIMMICK_MEGA); }
    THEN { ExpectPlainPicked(); }
}

REPLAY_TEST("Live gimmick: START before the move picks an Ultra Burst")
{
    STREAM { OfferPlain(REPLAY_GIMMICK_ULTRA_BURST); }
    THEN { ExpectPlainPicked(); }
}

REPLAY_TEST("Live gimmick: START before the move picks a Dynamax")
{
    STREAM { OfferPlain(REPLAY_GIMMICK_DYNAMAX); }
    THEN { ExpectPlainPicked(); }
}

REPLAY_TEST("Live gimmick: a second START switches the Mega Evolution off again")
{
    static const u16 keys[] = { FIGHT, START_BUTTON, START_BUTTON, LOOK(0), A_BUTTON };

    STREAM
    {
        StartSingle(SPECIES_CHARIZARD);
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_MEGA, 0, MOVE_TACKLE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(0)->triggerVisible);
        EXPECT(!ReplayTest_Look(0)->triggerPressed);
        ExpectPick(0, FALSE, 1);
    }
}

REPLAY_TEST("Live gimmick: in a double each battler has a trigger of its own")
{
    static const u16 keys[] = {
        FIGHT, LOOK(0), START_BUTTON, A_BUTTON, A_BUTTON,
        FIGHT, LOOK(1), START_BUTTON, LOOK(2), A_BUTTON, A_BUTTON,
    };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, REPLAY_GIMMICK_MEGA, 0, MOVE_TACKLE);
        CHOOSE_TURN(NEAR_RIGHT, REPLAY_GIMMICK_Z_MOVE, ITEM_GROUNDIUM_Z, MOVE_EARTHQUAKE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(0)->triggerVisible);
        EXPECT(!ReplayTest_Look(0)->zMoveViable);
        EXPECT_EQ(ReplayTest_Look(1)->position, NEAR_RIGHT);
        EXPECT(ReplayTest_Look(1)->triggerVisible);
        EXPECT(!ReplayTest_Look(1)->triggerPressed);
        EXPECT(ReplayTest_Look(1)->zMoveViable);
        EXPECT(ReplayTest_Look(2)->zMoveViewed);
        ExpectPick(0, TRUE, 2);
    }
}

// The menu of a Pokémon that is Dynamaxed, which has nothing on offer.
static void ChooseDynamaxed(bool32 gigantamax, const u16 *moves, u32 count)
{
    struct ReplayStreamChoose choose = TurnOf(REPLAY_GIMMICK_NONE, 0, moves, count);

    choose.gigantamax = gigantamax;
    ReplayStream_Choose(NEAR, &choose);
}

#define CHOOSE_DYNAMAXED(gigantamax, ...) ChooseDynamaxed(gigantamax, (const u16[]) { __VA_ARGS__ }, sizeof((const u16[]) { __VA_ARGS__ }) / sizeof(u16))

REPLAY_TEST("Live gimmick: a Dynamaxed mon's menu shows its Max Moves and a Gigantamax's its G-Max Move")
{
    static const u16 keys[] = { FIGHT, LOOK(0), DPAD_RIGHT, LOOK(1), A_BUTTON, FIGHT, DPAD_LEFT, LOOK(2), B_BUTTON, LOOK(3), FIGHT, A_BUTTON };

    STREAM
    {
        StartSingle(SPECIES_SNORLAX);
        ReplayStream_Dynamax(NEAR);
        CHOOSE_DYNAMAXED(FALSE, MOVE_TACKLE, MOVE_GROWL);
        CHOOSE_DYNAMAXED(TRUE, MOVE_TACKLE, MOVE_GROWL);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->maxMove, MOVE_MAX_STRIKE);
        EXPECT_EQ(ReplayTest_Look(1)->maxMove, MOVE_MAX_GUARD);
        EXPECT_EQ(ReplayTest_Look(2)->maxMove, MOVE_G_MAX_REPLENISH);
        EXPECT_NE(ReplayTest_Look(2)->nameSums[0], ReplayTest_Look(0)->nameSums[0]);
        EXPECT_EQ(ReplayTest_Look(2)->nameSums[1], ReplayTest_Look(0)->nameSums[1]);
        EXPECT(ReplayTest_Look(2)->gigantamaxFactor);
        EXPECT(!ReplayTest_Look(3)->gigantamaxFactor);
        EXPECT(!GetMonData(&gParties[B_TRAINER_PLAYER][0], MON_DATA_GIGANTAMAX_FACTOR));
        ExpectPick(0, FALSE, 2);
    }
}

// Hidden Power's type names its own Max Move. The expansion leaves it to every later name in the
// list, and to the next move animation.
REPLAY_TEST("Live gimmick: the type of a Dynamaxed mon's Hidden Power stays with that move")
{
    static const u16 keys[] = { FIGHT, LOOK(0), A_BUTTON, FIGHT, LOOK(1), A_BUTTON };
    // The print is the op after StartSingle's four, DYNAMAX and the two menus.
    const u32 printOp = 7;

    STREAM
    {
        StartSingle(SPECIES_SNORLAX);
        ReplayStream_Dynamax(NEAR);
        CHOOSE_DYNAMAXED(FALSE, MOVE_TACKLE, MOVE_EMBER, MOVE_SURF);
        CHOOSE_DYNAMAXED(FALSE, MOVE_HIDDEN_POWER, MOVE_EMBER, MOVE_SURF);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_NE(ReplayTest_Look(1)->maxMove, MOVE_MAX_STRIKE);
        EXPECT_NE(ReplayTest_Look(1)->nameSums[0], ReplayTest_Look(0)->nameSums[0]);
        EXPECT_EQ(ReplayTest_Look(1)->nameSums[1], ReplayTest_Look(0)->nameSums[1]);
        EXPECT_EQ(ReplayTest_Look(1)->nameSums[2], ReplayTest_Look(0)->nameSums[2]);
        EXPECT_EQ(ReplayTest_Look(1)->dynamicMoveType, TYPE_NONE);
        EXPECT_EQ(ReplayTest_MoveTypeAtOpStart(printOp), TYPE_NONE);
        ExpectPick(0, FALSE, 2);
    }
}

// Where the cursor can stand, looks 0 and 1 of two menus show the same, and no tile of a name. The
// first window of a row is wider than its name, for a Z-Move's: it covers the cursor's place at the
// right-hand move, and a tile of it there shows the first tile of that move's name.
static void ExpectCursorPlacesKept(void)
{
    u32 place, row;
    u32 firstNameTile = GetWindowAttribute(B_WIN_MOVE_NAME_1, WINDOW_BASE_BLOCK);

    for (place = 0; place < MAX_MON_MOVES; place++)
    {
        for (row = 0; row < 2; row++)
        {
            EXPECT_LT(ReplayTest_Look(1)->cursorTiles[place][row] & 0x3FF, firstNameTile);
            EXPECT_EQ(ReplayTest_Look(1)->cursorTiles[place][row], ReplayTest_Look(0)->cursorTiles[place][row]);
        }
    }
}

REPLAY_TEST("Live gimmick: no tile of a name stands beside the Max Moves of a mon with Hidden Power")
{
    static const u16 keys[] = { FIGHT, LOOK(0), A_BUTTON, FIGHT, LOOK(1), A_BUTTON };

    STREAM
    {
        StartSingle(SPECIES_SNORLAX);
        ReplayStream_Dynamax(NEAR);
        CHOOSE_DYNAMAXED(FALSE, MOVE_TACKLE, MOVE_EMBER, MOVE_SURF, MOVE_THUNDERBOLT);
        CHOOSE_DYNAMAXED(FALSE, MOVE_HIDDEN_POWER, MOVE_EMBER, MOVE_SURF, MOVE_THUNDERBOLT);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectCursorPlacesKept();
        ExpectPick(0, FALSE, 2);
    }
}

// The menu opens with the cursor where the last one left it.
REPLAY_TEST("Live gimmick: the cursor stays at the second Max Move of a mon with Hidden Power")
{
    static const u16 keys[] = { FIGHT, DPAD_RIGHT, LOOK(0), A_BUTTON, FIGHT, LOOK(1), A_BUTTON };

    STREAM
    {
        StartSingle(SPECIES_SNORLAX);
        ReplayStream_Dynamax(NEAR);
        CHOOSE_DYNAMAXED(FALSE, MOVE_TACKLE, MOVE_EMBER);
        CHOOSE_DYNAMAXED(FALSE, MOVE_TACKLE, MOVE_HIDDEN_POWER);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->moveCursor, 1);
        EXPECT_EQ(ReplayTest_Look(1)->moveCursor, 1);
        EXPECT_NE(ReplayTest_Look(1)->cursorTiles[1][0], ReplayTest_Look(1)->cursorTiles[0][0]);
        ExpectCursorPlacesKept();
        ExpectPick(1, FALSE, 2);
    }
}

// The backend gives a Gigantamax its form right before DYNAMAX (#259), and the game names the G-Max
// Move of a mon in that form by its species, whatever the factor says.
REPLAY_TEST("Live gimmick: a mon in its Gigantamax form has its G-Max Move with and without the factor")
{
    static const u16 keys[] = { FIGHT, LOOK(0), DPAD_RIGHT, LOOK(1), A_BUTTON, FIGHT, DPAD_LEFT, LOOK(2), A_BUTTON };
    u32 place;

    STREAM
    {
        StartSingle(SPECIES_SNORLAX);
        ReplayStream_FormChangeAs(NEAR, SPECIES_SNORLAX_GMAX, REPLAY_FORM_LOOK_NONE, FALSE);
        ReplayStream_Dynamax(NEAR);
        CHOOSE_DYNAMAXED(FALSE, MOVE_TACKLE, MOVE_GROWL);
        CHOOSE_DYNAMAXED(TRUE, MOVE_TACKLE, MOVE_GROWL);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(!ReplayTest_Look(0)->gigantamaxFactor);
        EXPECT(ReplayTest_Look(2)->gigantamaxFactor);
        EXPECT_EQ(ReplayTest_Look(0)->maxMove, MOVE_G_MAX_REPLENISH);
        EXPECT_EQ(ReplayTest_Look(1)->maxMove, MOVE_MAX_GUARD);
        EXPECT_EQ(ReplayTest_Look(2)->maxMove, MOVE_G_MAX_REPLENISH);
        for (place = 0; place < MAX_MON_MOVES; place++)
            EXPECT_EQ(ReplayTest_Look(2)->nameSums[place], ReplayTest_Look(0)->nameSums[place]);
        ExpectPick(0, FALSE, 2);
    }
}
