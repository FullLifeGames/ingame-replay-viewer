#include "global.h"
#include "battle.h"
#include "battle_controllers.h"
#include "pokemon.h"
#include "sprite.h"
#include "replay_ops.h"
#include "test/replay_test.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/species.h"

// Live play's menus in a double (#251): CHOOSE names the near battler whose menu it opens, and the
// expansion's own target pick comes behind the move menu. The key script and the live block are those
// of replay_live.c.

#define LIVE gReplayLive
#define NEAR REPLAY_POSITION_NEAR
#define FAR REPLAY_POSITION_FAR
#define NEAR_RIGHT REPLAY_POSITION_NEAR_RIGHT
#define FAR_RIGHT REPLAY_POSITION_FAR_RIGHT
#define AT(position) (1u << (position))

#define FIGHT A_BUTTON
#define POKEMON_THEN DPAD_DOWN, A_BUTTON
#define LOOK REPLAY_TEST_KEY_LOOK
// The battle screen that comes back after a list builds with no fade for longer than a gap, so the
// script would press the next key into it.
#define LIST_CLOSES REPLAY_TEST_KEY_WAIT, REPLAY_TEST_KEY_WAIT
// The list's refusal prints a letter each nine frames, the tests' text speed, and then stays until a
// key: the party menu scrolls no text by itself.
#define REFUSAL_PRINTS LIST_CLOSES, LIST_CLOSES, LIST_CLOSES, LIST_CLOSES, LIST_CLOSES, LIST_CLOSES
#define REFUSAL_GOES REFUSAL_PRINTS, REFUSAL_PRINTS, A_BUTTON

static const u16 sNearSpecies[] = { SPECIES_WOBBUFFET, SPECIES_DUGTRIO, SPECIES_STARMIE, SPECIES_BLISSEY };
static const u8 sIdentity[REPLAY_STREAM_PARTY_SIZE] = { 0, 1, 2, 3, 4, 5 };

// Slot 0 at the left and slot 1 at the right of each side, two more near mons and one far mon on the
// bench.
static void StartDouble(void)
{
    u32 slot;

    ReplayStream_Double();
    ReplayStream_HpNumbers();
    for (slot = 0; slot < ARRAY_COUNT(sNearSpecies); slot++)
        ReplayStream_Mon(REPLAY_SIDE_NEAR, slot, sNearSpecies[slot], 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_WYNAUT, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_MAGNETON, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 2, SPECIES_EEVEE, 100);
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

// A turn's menu for the battler at position with these moves, each with 5 PP of 5.
static struct ReplayStreamChoose TurnOf(const u16 *moves, u32 count)
{
    struct ReplayStreamChoose choose = {0};
    u32 i;

    choose.menu = REPLAY_CHOOSE_MENU_TURN;
    for (i = 0; i < count; i++)
    {
        choose.moves[i].move = moves[i];
        choose.moves[i].pp = choose.moves[i].maxPp = 5;
    }
    choose.taken = REPLAY_CHOOSE_TAKEN_NONE;
    memcpy(choose.order, sIdentity, sizeof(sIdentity));
    return choose;
}

#define CHOOSE_TURN(position, ...) \
    do \
    { \
        struct ReplayStreamChoose choose = TurnOf((const u16[]) { __VA_ARGS__ }, sizeof((const u16[]) { __VA_ARGS__ }) / sizeof(u16)); \
        choose.back = ((position) == NEAR_RIGHT); \
        ReplayStream_Choose(position, &choose); \
    } while (0)

static void ChooseSwitch(u32 position, u32 taken, bool32 back)
{
    struct ReplayStreamChoose choose = TurnOf(NULL, 0);

    choose.menu = REPLAY_CHOOSE_MENU_SWITCH;
    choose.taken = taken;
    choose.back = back;
    ReplayStream_Choose(position, &choose);
}

// Nobody blinks as a target or bounces any more, everyone who stands is shown, and the asked battler's
// controller is the recorded one again.
static void ExpectStill(void)
{
    u32 battler;

    EXPECT_EQ(ReplayTest_BlinkingTargets(), 0);
    EXPECT_EQ(ReplayTest_BouncingBattlers(), 0);
    for (battler = 0; battler < gBattlersCount; battler++)
    {
        if (gBattleMons[battler].hp != 0)
            EXPECT(!gSprites[gBattlerSpriteIds[battler]].invisible);
    }
    EXPECT_EQ(gBattlerBattleController[Replay_GetBattler(NEAR)], BATTLE_CONTROLLER_RECORDED_PLAYER);
    EXPECT_EQ(gBattlerBattleController[Replay_GetBattler(NEAR_RIGHT)], BATTLE_CONTROLLER_RECORDED_PLAYER);
}

static void ExpectEnded(u32 end, u32 slot, u32 menu)
{
    u32 i;

    EXPECT_EQ(LIVE.state, REPLAY_LIVE_STATE_ENDED);
    EXPECT_EQ(LIVE.end, end);
    EXPECT_EQ(LIVE.slot, slot);
    EXPECT_EQ(LIVE.menu, menu);
    for (i = 0; i < ARRAY_COUNT(sNearSpecies); i++)
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_PLAYER][i], MON_DATA_SPECIES), sNearSpecies[i]);
    ExpectStill();
}

static void ExpectMovePick(u32 place, u32 target, u32 menu)
{
    ExpectEnded(REPLAY_LIVE_END_MOVE, place, menu);
    EXPECT_EQ(LIVE.target, target);
}

REPLAY_TEST("Live double: the right battler's CHOOSE opens its own menu, and the left one stands still")
{
    static const u16 keys[] = { LOOK(0), FIGHT, LOOK(1), DPAD_RIGHT, A_BUTTON };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR_RIGHT, MOVE_TACKLE, MOVE_SWORDS_DANCE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->position, NEAR_RIGHT);
        EXPECT_EQ(ReplayTest_Look(0)->bouncing, AT(NEAR_RIGHT));
        EXPECT_EQ(ReplayTest_Look(1)->info.moves[1], MOVE_SWORDS_DANCE);
        ExpectMovePick(1, NEAR_RIGHT, 1);
        EXPECT_EQ(LIVE.gimmick, FALSE);
    }
}

// The far left mon stands on the right of the screen, so LEFT leads from it to the far right one, then
// to the ally, and RIGHT the other way round. The cursor passes over the user.
REPLAY_TEST("Live double: a move for one target asks for it, and LEFT leads to the far right mon")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, LOOK(0), DPAD_LEFT, LOOK(1), A_BUTTON };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, MOVE_TACKLE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(0)->picksTarget);
        EXPECT_EQ(ReplayTest_Look(0)->target, FAR);
        EXPECT_EQ(ReplayTest_Look(0)->blinking, AT(FAR));
        EXPECT_EQ(ReplayTest_Look(1)->target, FAR_RIGHT);
        EXPECT_EQ(ReplayTest_Look(1)->blinking, AT(FAR_RIGHT));
        ExpectMovePick(0, FAR_RIGHT, 1);
    }
}

REPLAY_TEST("Live double: the target cursor of the right battler reaches the ally and never the user")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, DPAD_LEFT, LOOK(0), DPAD_LEFT, LOOK(1), DPAD_LEFT, LOOK(2), DPAD_RIGHT, A_BUTTON };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR_RIGHT, MOVE_TACKLE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->target, FAR_RIGHT);
        EXPECT_EQ(ReplayTest_Look(1)->target, NEAR);
        EXPECT_EQ(ReplayTest_Look(2)->target, FAR);
        ExpectMovePick(0, NEAR, 1);
    }
}

REPLAY_TEST("Live double: B in the target pick goes back to the moves, which pick again")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, B_BUTTON, LOOK(0), DPAD_RIGHT, A_BUTTON, A_BUTTON };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, MOVE_TACKLE, MOVE_EMBER);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(!ReplayTest_Look(0)->picksTarget);
        EXPECT_EQ(ReplayTest_Look(0)->blinking, 0);
        ExpectMovePick(1, FAR, 1);
    }
}

// The controller reads the rule of the target pick from the party mon's move under the cursor.
REPLAY_TEST("Live double: Acupressure's cursor holds the user and the ally alone")
{
    static const u16 keys[] = { FIGHT, DPAD_RIGHT, A_BUTTON, LOOK(0), DPAD_LEFT, LOOK(1), DPAD_LEFT, LOOK(2), DPAD_RIGHT, A_BUTTON };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, MOVE_TACKLE, MOVE_ACUPRESSURE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->target, NEAR);
        EXPECT_EQ(ReplayTest_Look(1)->target, NEAR_RIGHT);
        EXPECT_EQ(ReplayTest_Look(2)->target, NEAR);
        ExpectMovePick(1, NEAR_RIGHT, 1);
    }
}

REPLAY_TEST("Live double: Me First's cursor stays with the foes")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, DPAD_LEFT, LOOK(0), DPAD_LEFT, LOOK(1), A_BUTTON };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, MOVE_ME_FIRST);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->target, FAR_RIGHT);
        EXPECT_EQ(ReplayTest_Look(1)->target, FAR);
        ExpectMovePick(0, FAR, 1);
    }
}

REPLAY_TEST("Live double: Helping Hand asks for no target and names the ally")
{
    static const u16 keys[] = { FIGHT, A_BUTTON };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR_RIGHT, MOVE_HELPING_HAND);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectMovePick(0, NEAR, 1); }
}

REPLAY_TEST("Live double: with the far left mon fainted the cursor starts at the other foe")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, LOOK(0), A_BUTTON };

    STREAM
    {
        StartDouble();
        ReplayStream_Faint(FAR);
        CHOOSE_TURN(NEAR, MOVE_TACKLE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->blinking, AT(FAR_RIGHT));
        ExpectMovePick(0, FAR_RIGHT, 1);
    }
}

REPLAY_TEST("Live double: Earthquake shows the three it hits, B goes back, and one more A picks it")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, LOOK(0), B_BUTTON, LOOK(1), A_BUTTON, A_BUTTON };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, MOVE_EARTHQUAKE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(!ReplayTest_Look(0)->picksTarget);
        EXPECT_EQ(ReplayTest_Look(0)->blinking, AT(FAR) | AT(FAR_RIGHT) | AT(NEAR_RIGHT));
        EXPECT_EQ(ReplayTest_Look(1)->blinking, 0);
        ExpectEnded(REPLAY_LIVE_END_MOVE, 0, 1);
    }
}

REPLAY_TEST("Live double: Rain Dance shows the whole field, and one more A picks it")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, LOOK(0), A_BUTTON };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR_RIGHT, MOVE_RAIN_DANCE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->blinking, AT(NEAR) | AT(FAR) | AT(NEAR_RIGHT) | AT(FAR_RIGHT));
        ExpectEnded(REPLAY_LIVE_END_MOVE, 0, 1);
    }
}

REPLAY_TEST("Live double: B in the right battler's action menu ends it as BACK")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, A_BUTTON, B_BUTTON };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, MOVE_TACKLE);
        CHOOSE_TURN(NEAR_RIGHT, MOVE_TACKLE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_BACK, 0, 2); }
}

REPLAY_TEST("Live double: after BACK both battlers are asked anew")
{
    static const u16 keys[] = {
        FIGHT, A_BUTTON, A_BUTTON, B_BUTTON,
        LOOK(0), FIGHT, DPAD_RIGHT, A_BUTTON, A_BUTTON,
        LOOK(1), FIGHT, A_BUTTON, DPAD_LEFT, A_BUTTON,
    };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, MOVE_TACKLE, MOVE_EMBER);
        CHOOSE_TURN(NEAR_RIGHT, MOVE_TACKLE);
        CHOOSE_TURN(NEAR, MOVE_TACKLE, MOVE_EMBER);
        CHOOSE_TURN(NEAR_RIGHT, MOVE_TACKLE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->position, NEAR);
        EXPECT_EQ(ReplayTest_Look(1)->position, NEAR_RIGHT);
        ExpectMovePick(0, FAR_RIGHT, 4);
    }
}

// The left mon takes no pick, as a Tatsugiri in Dondozo's mouth: the action menu opens again.
REPLAY_TEST("Live double: without a way back, B in the right battler's action menu picks nothing")
{
    static const u16 keys[] = { B_BUTTON, LOOK(0), FIGHT, DPAD_RIGHT, A_BUTTON };
    struct ReplayStreamChoose choose;

    STREAM
    {
        StartDouble();
        choose = TurnOf((const u16[]) { MOVE_TACKLE, MOVE_SWORDS_DANCE }, 2);
        ReplayStream_Choose(NEAR_RIGHT, &choose);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->position, NEAR_RIGHT);
        ExpectMovePick(1, NEAR_RIGHT, 1);
    }
}

REPLAY_TEST("Live double: the right battler's list refuses the mon the left one picked, and takes the next")
{
    static const u16 keys[] = { POKEMON_THEN, DPAD_DOWN, DPAD_DOWN, A_BUTTON, A_BUTTON, REFUSAL_GOES, DPAD_DOWN, A_BUTTON, A_BUTTON };
    struct ReplayStreamChoose choose;

    STREAM
    {
        StartDouble();
        choose = TurnOf((const u16[]) { MOVE_TACKLE }, 1);
        choose.taken = 2;
        choose.back = TRUE;
        ReplayStream_Choose(NEAR_RIGHT, &choose);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN { ExpectEnded(REPLAY_LIVE_END_SWITCH, 3, 1); }
}

static void BothFaint(void)
{
    ReplayStream_Faint(NEAR);
    ReplayStream_Faint(NEAR_RIGHT);
}

REPLAY_TEST("Live double: after two faints B leaves the second list as BACK")
{
    static const u16 keys[] = { DPAD_DOWN, DPAD_DOWN, A_BUTTON, A_BUTTON, LIST_CLOSES, LOOK(0), B_BUTTON };

    STREAM
    {
        StartDouble();
        BothFaint();
        ChooseSwitch(NEAR, REPLAY_CHOOSE_TAKEN_NONE, FALSE);
        ChooseSwitch(NEAR_RIGHT, 2, TRUE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->position, NEAR_RIGHT);
        ExpectEnded(REPLAY_LIVE_END_BACK, 0, 2);
    }
}

REPLAY_TEST("Live double: the second list with a way back still picks a mon")
{
    static const u16 keys[] = { DPAD_DOWN, DPAD_DOWN, A_BUTTON, A_BUTTON, LIST_CLOSES, DPAD_DOWN, DPAD_DOWN, DPAD_DOWN, A_BUTTON, A_BUTTON };

    STREAM
    {
        StartDouble();
        BothFaint();
        ChooseSwitch(NEAR, REPLAY_CHOOSE_TAKEN_NONE, FALSE);
        ChooseSwitch(NEAR_RIGHT, 2, TRUE);
        ReplayStream_SwitchIn(NEAR, 2, 100, REPLAY_STATUS_NONE);
        ReplayStream_SwitchIn(NEAR_RIGHT, 3, 100, REPLAY_STATUS_NONE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 3, 2);
        EXPECT_EQ(gBattleMons[NEAR].species, sNearSpecies[2]);
        EXPECT_EQ(gBattleMons[NEAR_RIGHT].species, sNearSpecies[3]);
    }
}

// One mon is left for two empty places (#261): Blissey has no HP, so Starmie alone can come in. The left
// place is asked first, and B leaves it empty.
static void OneIsLeft(void)
{
    ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 3, 100, 0);
    BothFaint();
    ChooseSwitch(NEAR, REPLAY_CHOOSE_TAKEN_NONE, TRUE);
}

REPLAY_TEST("Live double: with one mon left for two places B ends the left list as BACK")
{
    static const u16 keys[] = { LOOK(0), B_BUTTON };

    STREAM
    {
        StartDouble();
        OneIsLeft();
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->position, NEAR);
        ExpectEnded(REPLAY_LIVE_END_BACK, 0, 1);
    }
}

REPLAY_TEST("Live double: after BACK in the left list the right one sends the last mon in")
{
    static const u16 keys[] = { B_BUTTON, LIST_CLOSES, LOOK(0), DPAD_DOWN, DPAD_DOWN, A_BUTTON, A_BUTTON };

    STREAM
    {
        StartDouble();
        OneIsLeft();
        ChooseSwitch(NEAR_RIGHT, REPLAY_CHOOSE_TAKEN_NONE, TRUE);
        ReplayStream_SwitchIn(NEAR_RIGHT, 2, 100, REPLAY_STATUS_NONE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->position, NEAR_RIGHT);
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 2, 2);
        EXPECT_EQ(gBattleMons[NEAR_RIGHT].species, sNearSpecies[2]);
        EXPECT_EQ(gBattleMons[NEAR].hp, 0);
    }
}

REPLAY_TEST("Live double: the right battler's forced list without a way back refuses B and the taken mon")
{
    static const u16 keys[] = { B_BUTTON, LOOK(0), DPAD_DOWN, DPAD_DOWN, A_BUTTON, A_BUTTON, REFUSAL_GOES, DPAD_DOWN, A_BUTTON, A_BUTTON };

    STREAM
    {
        StartDouble();
        BothFaint();
        ChooseSwitch(NEAR_RIGHT, 2, FALSE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->position, NEAR_RIGHT);
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 3, 1);
    }
}

// The fallen ally still has its place on the field, and Revival Blessing's list takes it.
REPLAY_TEST("Live double: a revival's list takes the fallen ally")
{
    static const u16 keys[] = { LOOK(0), DPAD_DOWN, A_BUTTON, B_BUTTON, DPAD_UP, A_BUTTON };
    struct ReplayStreamChoose choose;

    STREAM
    {
        StartDouble();
        ReplayStream_Faint(NEAR);
        choose = TurnOf(NULL, 0);
        choose.menu = REPLAY_CHOOSE_MENU_REVIVE;
        ReplayStream_Choose(NEAR_RIGHT, &choose);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->position, NEAR_RIGHT);
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 0, 1);
    }
}

// The close word in a target pick, then what a blink or a bounce left behind would hold: a hit, an HP
// bar and the faint slides of the target and the user. The next menu picks with its own keys.
static const u16 sCloseKeys[] = { FIGHT, A_BUTTON, LOOK(0), REPLAY_TEST_KEY_CLOSE(1), FIGHT, LOOK(1), A_BUTTON };

static void CloseThenPlay(void)
{
    ReplayStream_Hit(FAR, REPLAY_EFFECTIVENESS_NORMAL);
    ReplayStream_Hp(FAR, 0);
    ReplayStream_Faint(FAR);
    ReplayStream_Faint(NEAR);
    CHOOSE_TURN(NEAR_RIGHT, MOVE_SWORDS_DANCE);
    EndBattle();
    ReplayTest_PressKeys(sCloseKeys, ARRAY_COUNT(sCloseKeys));
}

static void ExpectClosedPick(u32 blinking)
{
    EXPECT_EQ(ReplayTest_Look(0)->blinking, blinking);
    EXPECT_EQ(ReplayTest_Look(1)->position, NEAR_RIGHT);
    EXPECT_EQ(ReplayTest_Look(1)->blinking, 0);
    EXPECT_EQ(ReplayTest_Look(1)->bouncing, AT(NEAR_RIGHT));
    ExpectMovePick(0, NEAR_RIGHT, 2);
}

REPLAY_TEST("Live double: the close word takes the target cursor down, and the next ops play")
{
    STREAM { StartDouble(); CHOOSE_TURN(NEAR, MOVE_TACKLE); CloseThenPlay(); }
    THEN { ExpectClosedPick(AT(FAR)); }
}

REPLAY_TEST("Live double: the close word takes the show of a spread move's targets down, and the next ops play")
{
    STREAM { StartDouble(); CHOOSE_TURN(NEAR, MOVE_EARTHQUAKE); CloseThenPlay(); }
    THEN { ExpectClosedPick(AT(FAR) | AT(FAR_RIGHT) | AT(NEAR_RIGHT)); }
}

REPLAY_TEST("Live double: the close word takes the show of the whole field down, and the next ops play")
{
    STREAM { StartDouble(); CHOOSE_TURN(NEAR, MOVE_RAIN_DANCE); CloseThenPlay(); }
    THEN { ExpectClosedPick(AT(NEAR) | AT(FAR) | AT(NEAR_RIGHT) | AT(FAR_RIGHT)); }
}

REPLAY_TEST("Live double: the close word ends a target pick as CLOSED")
{
    static const u16 keys[] = { FIGHT, A_BUTTON, LOOK(0), REPLAY_TEST_KEY_CLOSE(1) };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR_RIGHT, MOVE_TACKLE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(ReplayTest_Look(0)->picksTarget);
        ExpectEnded(REPLAY_LIVE_END_CLOSED, 0, 1);
    }
}

REPLAY_TEST("Live double: the close word ends the right battler's action menu and its list")
{
    static const u16 keys[] = { LOOK(0), REPLAY_TEST_KEY_CLOSE(1), POKEMON_THEN, LOOK(1), REPLAY_TEST_KEY_CLOSE(2) };

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR_RIGHT, MOVE_TACKLE);
        CHOOSE_TURN(NEAR_RIGHT, MOVE_TACKLE);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->position, NEAR_RIGHT);
        EXPECT_EQ(ReplayTest_Look(1)->position, NEAR_RIGHT);
        ExpectEnded(REPLAY_LIVE_END_CLOSED, 0, 2);
    }
}

REPLAY_TEST("Live double: the right battler may Terastallize while the left one may not")
{
    static const u16 keys[] = { FIGHT, LOOK(0), START_BUTTON, A_BUTTON, A_BUTTON, FIGHT, LOOK(1), START_BUTTON, A_BUTTON, DPAD_LEFT, A_BUTTON };
    struct ReplayStreamChoose choose;

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR, MOVE_TACKLE);
        choose = TurnOf((const u16[]) { MOVE_TACKLE }, 1);
        choose.gimmick = REPLAY_GIMMICK_TERA;
        choose.gimmickValue = TYPE_FIRE;
        choose.back = TRUE;
        ReplayStream_Choose(NEAR_RIGHT, &choose);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT(!ReplayTest_Look(0)->triggerVisible);
        EXPECT(ReplayTest_Look(1)->triggerVisible);
        EXPECT_EQ(ReplayTest_Look(1)->position, NEAR_RIGHT);
        ExpectMovePick(0, FAR_RIGHT, 2);
        EXPECT_EQ(LIVE.gimmick, TRUE);
    }
}

// START in a double's action menu shows the near mons' HP as numbers in place of the bars. The box
// takes the next HP change either way.
REPLAY_TEST("Live double: an HP change plays after START turned the near bars into numbers")
{
    static const u16 keys[] = { START_BUTTON, FIGHT, A_BUTTON };
    u32 position;

    STREAM
    {
        StartDouble();
        CHOOSE_TURN(NEAR_RIGHT, MOVE_SWORDS_DANCE);
        ReplayStream_Hp(NEAR, 40);
        ReplayStream_Hp(NEAR_RIGHT, 30);
        ReplayStream_Hp(FAR, 20);
        EndBattle();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        for (position = 0; position < MAX_BATTLERS_COUNT; position++)
            EXPECT(gBattleSpritesDataPtr->battlerData[position].hpNumbersNoBars == !(position & BIT_SIDE));
        EXPECT_EQ(gBattleMons[NEAR].hp, 40);
        EXPECT_EQ(gBattleMons[NEAR_RIGHT].hp, 30);
        EXPECT_EQ(gBattleMons[FAR].hp, 20);
        ExpectMovePick(0, NEAR_RIGHT, 1);
    }
}

// A turn as the page plays it: the left battler's menu, the right one's, the moves with a spread hit
// and a faint, the forced list of the place that needs one, and the end.
REPLAY_TEST("Live double: a live double plays by its parts to END")
{
    static const u16 keys[] = {
        FIGHT, A_BUTTON, DPAD_LEFT, A_BUTTON,
        FIGHT, A_BUTTON, A_BUTTON,
        DPAD_DOWN, DPAD_DOWN, A_BUTTON, A_BUTTON,
    };

    STREAM
    {
        ReplayStream_Live();
        StartDouble();
        CHOOSE_TURN(NEAR, MOVE_TACKLE);
        ReplayStream_Part();
        CHOOSE_TURN(NEAR_RIGHT, MOVE_EARTHQUAKE);
        ReplayStream_Part();
        ReplayStream_Move(NEAR, FAR_RIGHT, MOVE_TACKLE);
        ReplayStream_Hit(FAR_RIGHT, REPLAY_EFFECTIVENESS_NORMAL);
        ReplayStream_Hp(FAR_RIGHT, 60);
        ReplayStream_Move(NEAR_RIGHT, FAR, MOVE_EARTHQUAKE);
        ReplayStream_Together(3);
        ReplayStream_Hit(FAR, REPLAY_EFFECTIVENESS_NORMAL);
        ReplayStream_Hit(FAR_RIGHT, REPLAY_EFFECTIVENESS_SUPER);
        ReplayStream_Hit(NEAR, REPLAY_EFFECTIVENESS_NORMAL);
        ReplayStream_Together(3);
        ReplayStream_Hp(FAR, 50);
        ReplayStream_Hp(FAR_RIGHT, 0);
        ReplayStream_Hp(NEAR, 0);
        ReplayStream_Faint(FAR_RIGHT);
        ReplayStream_Faint(NEAR);
        ChooseSwitch(NEAR, REPLAY_CHOOSE_TAKEN_NONE, FALSE);
        ReplayStream_Part();
        ReplayStream_SwitchIn(NEAR, 2, 100, REPLAY_STATUS_NONE);
        EndBattle();
        ReplayStream_Part();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        ExpectEnded(REPLAY_LIVE_END_SWITCH, 2, 3);
        EXPECT_EQ(ReplayTest_HeldEnds(), 3);
        EXPECT_EQ(gReplayProgress.done, gReplayProgress.total);
        EXPECT_EQ(gBattleMons[NEAR].species, sNearSpecies[2]);
        EXPECT_EQ(gBattleMons[FAR].hp, 50);
        EXPECT_EQ(gBattleOutcome, B_OUTCOME_WON);
    }
}
