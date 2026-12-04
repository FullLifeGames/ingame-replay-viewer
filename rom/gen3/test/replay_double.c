#include "global.h"
#include "battle.h"
#include "battle_gfx_sfx_util.h"
#include "sprite.h"
#include "test/replay_test.h"
#include "constants/abilities.h"
#include "constants/battle_anim.h"
#include "constants/moves.h"
#include "constants/species.h"

// A double (#160): a battler at each of four positions, whose numbers are the battlers' own. One
// throw brings both mons of a side out, so its right SEND_OUT comes before its left one. Headless
// tests draw no ability pop-up, so a test sees whose it is and not where it stands.

static const u16 sLeads[] =
{
    [REPLAY_POSITION_NEAR]       = SPECIES_WOBBUFFET,
    [REPLAY_POSITION_FAR]        = SPECIES_WYNAUT,
    [REPLAY_POSITION_NEAR_RIGHT] = SPECIES_DUGTRIO,
    [REPLAY_POSITION_FAR_RIGHT]  = SPECIES_MAGNETON,
};

// Slot 0 at the left, slot 1 at the right and slot 2 on the bench of both sides. The send-outs'
// ball effects run on for a few frames after the last one, so each test goes on past them.
static void StartDouble(void)
{
    u32 position;

    ReplayStream_Double();
    for (position = 0; position < ARRAY_COUNT(sLeads); position++)
        ReplayStream_Mon(position & BIT_SIDE, position >> 1, sLeads[position], 100);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 2, SPECIES_PIKACHU, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 2, SPECIES_EEVEE, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 90, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 80, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 70, REPLAY_STATUS_NONE);
    ReplayStream_Pause(REPLAY_WAIT_LONG);
}

static bool32 IsShown(u32 battler)
{
    return IsBattlerSpritePresent(battler)
        && !gSprites[gBattlerSpriteIds[battler]].invisible
        && !gSprites[gHealthboxSpriteIds[battler]].invisible;
}

REPLAY_TEST("Double: SEND_OUT puts a mon at each of the four positions")
{
    u32 battler;

    STREAM { StartDouble(); ReplayStream_End(REPLAY_OUTCOME_NEAR_WON); }
    THEN
    {
        EXPECT_EQ(gBattlersCount, MAX_BATTLERS_COUNT);
        for (battler = 0; battler < MAX_BATTLERS_COUNT; battler++)
        {
            EXPECT_EQ(GetBattlerPosition(battler), battler);
            EXPECT_EQ(gBattleMons[battler].species, sLeads[battler]);
            EXPECT_EQ(gBattlerPartyIndexes[battler], battler >> 1);
            EXPECT(IsShown(battler));
        }
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].hp, 70);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR].hp, 100);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].hp, 80);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR_RIGHT].hp, 90);
    }
}

REPLAY_TEST("Double: a replacement comes in beside a mon that stays")
{
    u32 battler;

    STREAM
    {
        StartDouble();
        ReplayStream_Faint(REPLAY_POSITION_FAR_RIGHT);
        ReplayStream_Print(COMPOUND_STRING("The opposing Magneton fainted!"));
        ReplayStream_SwitchIn(REPLAY_POSITION_FAR_RIGHT, 2, 60, REPLAY_STATUS_NONE);
        ReplayStream_Withdraw(REPLAY_POSITION_NEAR);
        ReplayStream_SwitchIn(REPLAY_POSITION_NEAR, 2, 50, REPLAY_STATUS_NONE);
        ReplayStream_Pause(REPLAY_WAIT_LONG);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].species, SPECIES_PIKACHU);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].hp, 50);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR].species, SPECIES_WYNAUT);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].species, SPECIES_DUGTRIO);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR_RIGHT].species, SPECIES_EEVEE);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_FAR_RIGHT].hp, 60);
        for (battler = 0; battler < MAX_BATTLERS_COUNT; battler++)
            EXPECT(IsShown(battler));
    }
}

REPLAY_TEST("Double: each of the four mons has an ability pop-up of its own")
{
    u32 position;

    STREAM
    {
        StartDouble();
        for (position = 0; position < ARRAY_COUNT(sLeads); position++)
            ReplayStream_Ability(position, ABILITY_PRESSURE, TRUE);
        for (position = 0; position < ARRAY_COUNT(sLeads); position++)
            ReplayStream_Ability(position, ABILITY_PRESSURE, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ABILITY_POPUP(&gBattleMons[REPLAY_POSITION_NEAR], ABILITY_PRESSURE);
        ABILITY_POPUP(&gBattleMons[REPLAY_POSITION_FAR], ABILITY_PRESSURE);
        ABILITY_POPUP(&gBattleMons[REPLAY_POSITION_NEAR_RIGHT], ABILITY_PRESSURE);
        ABILITY_POPUP(&gBattleMons[REPLAY_POSITION_FAR_RIGHT], ABILITY_PRESSURE);
    }
}

// The game runs one battle animation at a time: a second mon sent back beside the first would cut
// the first one's return short.
REPLAY_TEST("Double: the outro returns both mons of each side one by one, the loser's first")
{
    u32 position;

    STREAM
    {
        ReplayTest_PlayOutro();
        StartDouble();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SWITCH_OUT_OPPONENT_MON, &gBattleMons[REPLAY_POSITION_FAR]);
        ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SWITCH_OUT_OPPONENT_MON, &gBattleMons[REPLAY_POSITION_FAR_RIGHT]);
        ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SWITCH_OUT_PLAYER_MON, &gBattleMons[REPLAY_POSITION_NEAR]);
        ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SWITCH_OUT_PLAYER_MON, &gBattleMons[REPLAY_POSITION_NEAR_RIGHT]);
    }
    THEN
    {
        for (position = 0; position < ARRAY_COUNT(sLeads); position++)
        {
            EXPECT(ReplayTest_VisibleAtReturn(position));
            EXPECT(ReplayTest_AloneAtReturn(position));
            EXPECT(gSprites[gHealthboxSpriteIds[position]].invisible);
        }
    }
}

REPLAY_TEST("Double: the outro shows a hidden right mon and leaves a fainted one out")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        ReplayTest_PlayOutro();
        StartDouble();
        ReplayStream_Faint(REPLAY_POSITION_FAR_RIGHT);
        ReplayStream_Print(COMPOUND_STRING("The opposing Magneton fainted!"));
        ReplayStream_Move(REPLAY_POSITION_NEAR_RIGHT, REPLAY_POSITION_FAR, MOVE_DIG);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_MOVE, MOVE_DIG, &gBattleMons[REPLAY_POSITION_NEAR_RIGHT]); }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(ReplayTest_VisibleAtReturn(REPLAY_POSITION_NEAR));
        EXPECT(ReplayTest_VisibleAtReturn(REPLAY_POSITION_NEAR_RIGHT));
        EXPECT(ReplayTest_VisibleAtReturn(REPLAY_POSITION_FAR));
        EXPECT(!ReplayTest_VisibleAtReturn(REPLAY_POSITION_FAR_RIGHT));
    }
}
