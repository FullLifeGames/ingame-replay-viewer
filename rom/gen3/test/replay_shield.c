#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "test/battle.h"
#include "test/replay_test.h"
#include "constants/battle_anim.h"
#include "constants/battle_script_commands.h"
#include "constants/moves.h"
#include "constants/species.h"

// The shield of a block by Protect's family (#203). BattleScript_TargetProtected pauses
// B_WAIT_TIME_SHORT, plays B_ANIM_PROTECTED_ITSELF on the mon that protects itself and says its
// line. The backend writes the three as PAUSE short, ANIM and PRINT.

// Protect itself: the shield as the move is stopped, none as Protect is set.
SINGLE_BATTLE_TEST("Replay: engine: a move into Protect plays the shield before the line, and Protect itself plays none")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET);
        OPPONENT(SPECIES_WYNAUT);
    }
    WHEN
    {
        TURN { MOVE(opponent, MOVE_PROTECT); MOVE(player, MOVE_TACKLE); }
    }
    SCENE
    {
        NOT ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_PROTECTED_ITSELF, opponent);
        ANIMATION(ANIM_TYPE_MOVE, MOVE_PROTECT, opponent);
        MESSAGE("The opposing Wynaut protected itself!");
        MESSAGE("Wobbuffet used Tackle!");
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_PROTECTED_ITSELF, opponent);
        MESSAGE("The opposing Wynaut protected itself!");
        NOT ANIMATION(ANIM_TYPE_MOVE, MOVE_TACKLE, player);
    }
}

// The protections of a side, each set by the right foe and met by the left one.
DOUBLE_BATTLE_TEST("Replay: engine: each protection of a side plays the shield on the foe it guards, before the line")
{
    enum Move guard, move;
    PARAMETRIZE { guard = MOVE_WIDE_GUARD;    move = MOVE_ROCK_SLIDE; }
    PARAMETRIZE { guard = MOVE_QUICK_GUARD;   move = MOVE_QUICK_ATTACK; }
    PARAMETRIZE { guard = MOVE_MAT_BLOCK;     move = MOVE_TACKLE; }
    PARAMETRIZE { guard = MOVE_CRAFTY_SHIELD; move = MOVE_THUNDER_WAVE; }
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET) { Speed(1); }
        PLAYER(SPECIES_WOBBUFFET) { Speed(2); }
        OPPONENT(SPECIES_WYNAUT) { Speed(3); }
        OPPONENT(SPECIES_TANGELA) { Speed(4); }
    }
    WHEN
    {
        TURN { MOVE(opponentRight, guard); MOVE(playerLeft, move, target: opponentLeft); }
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, guard, opponentRight);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_PROTECTED_ITSELF, opponentLeft);
        MESSAGE("The opposing Wynaut protected itself!");
        NOT ANIMATION(ANIM_TYPE_MOVE, move, playerLeft);
    }
}

static void StartSingle(void)
{
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

static void Block(u32 position, const u8 *line)
{
    ReplayStream_Pause(REPLAY_WAIT_SHORT, 0);
    ReplayStream_Anim(position, REPLAY_ANIM_PROTECTED_ITSELF);
    ReplayStream_Print(line);
}

// The PAUSE of the far block is op 3 and its ANIM op 4.
REPLAY_TEST("ANIM protected itself plays the shield on the mon of either side, before its line")
{
    STREAM
    {
        StartSingle();
        Block(REPLAY_SIDE_FAR, COMPOUND_STRING("The opposing Wynaut protected itself!"));
        Block(REPLAY_SIDE_NEAR, COMPOUND_STRING("Wobbuffet protected itself!"));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_PROTECTED_ITSELF, farMon);
        MESSAGE("The opposing Wynaut protected itself!");
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_PROTECTED_ITSELF, nearMon);
        MESSAGE("Wobbuffet protected itself!");
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_FrameAtOpStart(4) - ReplayTest_FrameAtOpStart(3), B_WAIT_TIME_SHORT + 1);
    }
}

static const u16 sLeads[] =
{
    [REPLAY_POSITION_NEAR]       = SPECIES_WOBBUFFET,
    [REPLAY_POSITION_FAR]        = SPECIES_WYNAUT,
    [REPLAY_POSITION_NEAR_RIGHT] = SPECIES_DUGTRIO,
    [REPLAY_POSITION_FAR_RIGHT]  = SPECIES_MAGNETON,
};

REPLAY_TEST("ANIM protected itself plays the shield at each of a double's four positions")
{
    u32 position;

    STREAM
    {
        ReplayStream_Double();
        for (position = 0; position < ARRAY_COUNT(sLeads); position++)
            ReplayStream_Mon(position & BIT_SIDE, position >> 1, sLeads[position], 100);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
        for (position = 0; position < ARRAY_COUNT(sLeads); position++)
            Block(position, COMPOUND_STRING("It protected itself!"));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        for (position = 0; position < ARRAY_COUNT(sLeads); position++)
        {
            ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_PROTECTED_ITSELF, &gBattleMons[position]);
            MESSAGE("It protected itself!");
        }
    }
}

// The animation played: the shield's sprite shows, and its boxes stay up (LaunchBattleAnimation
// hides them for a few animations alone).
REPLAY_TEST("The shield draws its own sprite and leaves the healthboxes shown")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        ReplayTest_WatchHealthboxes();
        ReplayTest_WatchSpriteTag(0, ANIM_TAG_PROTECT);
        StartSingle();
        Block(REPLAY_SIDE_FAR, COMPOUND_STRING("The opposing Wynaut protected itself!"));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(ReplayTest_SpriteTagSeen(0));
        EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(4, REPLAY_SIDE_NEAR), 0);
        EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(4, REPLAY_SIDE_FAR), 0);
    }
}

// King's Shield is in Protect's family, and Max Guard is EFFECT_PROTECT (#228).
SINGLE_BATTLE_TEST("Replay: engine: a move into King's Shield or Max Guard plays the shield before the line")
{
    enum Move guard;
    bool32 dynamax;
    PARAMETRIZE { guard = MOVE_KINGS_SHIELD; dynamax = FALSE; }
    PARAMETRIZE { guard = MOVE_CELEBRATE;    dynamax = TRUE; }
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET) { Speed(1); }
        OPPONENT(SPECIES_WYNAUT) { Speed(2); }
    }
    WHEN
    {
        TURN { MOVE(opponent, guard, gimmick: dynamax ? GIMMICK_DYNAMAX : GIMMICK_NONE); MOVE(player, MOVE_TACKLE); }
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, dynamax ? MOVE_MAX_GUARD : MOVE_KINGS_SHIELD, opponent);
        MESSAGE("The opposing Wynaut protected itself!");
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_PROTECTED_ITSELF, opponent);
        MESSAGE("The opposing Wynaut protected itself!");
        NOT ANIMATION(ANIM_TYPE_MOVE, MOVE_TACKLE, player);
    }
}

REPLAY_TEST("King's Shield and Max Guard: the shield plays on the user before its line")
{
    u32 dynamax;

    PARAMETRIZE { dynamax = FALSE; }
    PARAMETRIZE { dynamax = TRUE; }
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        ReplayTest_WatchSpriteTag(0, ANIM_TAG_PROTECT);
        StartSingle();
        if (dynamax)
            ReplayStream_Dynamax(REPLAY_SIDE_FAR);
        ReplayStream_Move(REPLAY_SIDE_FAR, REPLAY_SIDE_FAR, dynamax ? MOVE_MAX_GUARD : MOVE_KINGS_SHIELD);
        Block(REPLAY_SIDE_FAR, COMPOUND_STRING("The opposing Wynaut protected itself!"));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_PROTECTED_ITSELF, farMon);
        MESSAGE("The opposing Wynaut protected itself!");
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(ReplayTest_SpriteTagSeen(0));
    }
}
