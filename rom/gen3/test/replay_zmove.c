#include "global.h"
#include "battle.h"
#include "battle_gimmick.h"
#include "battle_interface.h"
#include "sprite.h"
#include "test/replay_test.h"
#include "constants/battle_anim.h"
#include "constants/moves.h"
#include "constants/species.h"

// Z-Moves (#132): Z_POWER plays what the game plays between the Z-Power line and the next line.
// ActivateZMove (battle_z_move.c) gives the mon's party slot Z-Move as its gimmick, and
// CancelerZMoves (battle_move_resolution.c) runs BattleScript_ZMoveActivateDamaging or
// BattleScript_ZMoveActivateStatus, whose playanimation plays B_ANIM_ZMOVE_ACTIVATE after the
// line "surrounded itself with its Z-Power!". The full-force line, or a status Z-Move's Z effect,
// comes after it. The Z-Move's own MOVE ends the gimmick, as the move's end does, or TURN when
// no MOVE played. Z-Move's
// GimmickInfo has no indicator, so the healthbox keeps "Lv". Headless tests skip the animations
// (LaunchBattleAnimation) and record them, so SCENE reads the order and THEN the state.

// Kyurem far and Wobbuffet near on the field, a second far mon behind Kyurem. StartBattle writes
// ops 0 to 2.
static void StartBattle(void)
{
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_KYUREM, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

REPLAY_TEST("Z_POWER plays the Z-Move activation between the Z-Power line and the full-force line")
{
    STREAM
    {
        StartBattle();
        ReplayStream_FlushTextBox();
        ReplayStream_Print(COMPOUND_STRING("Kyurem surrounded itself with its Z-Power!"));
        ReplayStream_ZPower(REPLAY_SIDE_FAR);
        ReplayStream_Print(COMPOUND_STRING("Kyurem unleashes its full-force Z-Move!"));
        ReplayStream_Move(REPLAY_SIDE_FAR, REPLAY_SIDE_NEAR, MOVE_SUBZERO_SLAMMER);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    SCENE
    {
        MESSAGE("Kyurem surrounded itself with its Z-Power!");
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_ZMOVE_ACTIVATE, farMon);
        MESSAGE("Kyurem unleashes its full-force Z-Move!");
        ANIMATION(ANIM_TYPE_MOVE, MOVE_SUBZERO_SLAMMER, farMon);
    }
}

// BattleScript_ZMoveActivateStatus plays the activation, then setzeffect raises the stats.
REPLAY_TEST("A status Z-Move's activation comes before its Z effect")
{
    STREAM
    {
        StartBattle();
        ReplayStream_FlushTextBox();
        ReplayStream_Print(COMPOUND_STRING("Kyurem surrounded itself with its Z-Power!"));
        ReplayStream_ZPower(REPLAY_SIDE_FAR);
        ReplayStream_Print(COMPOUND_STRING("Kyurem raised all its stats!"));
        ReplayStream_Stat(REPLAY_SIDE_FAR, REPLAY_STAT_ATK, 1, REPLAY_ARROWS_SEVERAL);
        ReplayStream_Print(COMPOUND_STRING("Kyurem used Celebrate!"));
        ReplayStream_Move(REPLAY_SIDE_FAR, REPLAY_SIDE_FAR, MOVE_CELEBRATE);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_ZMOVE_ACTIVATE, farMon);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_STATS_CHANGE, farMon);
        ANIMATION(ANIM_TYPE_MOVE, MOVE_CELEBRATE, farMon);
    }
}

REPLAY_TEST("Z_POWER sets Z-Move as the gimmick of the mon's party slot")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_ZPower(REPLAY_SIDE_FAR);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_ZMOVE_ACTIVATE, farMon); }
    THEN
    {
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_Z_MOVE);
        EXPECT_EQ(gBattleStruct->gimmick.activeGimmick[B_TRAINER_OPPONENT_A][0], GIMMICK_Z_MOVE);
        EXPECT_EQ(gBattleStruct->gimmick.activeGimmick[B_TRAINER_OPPONENT_A][1], GIMMICK_NONE);
    }
}

REPLAY_TEST("The Z-Move's MOVE ends the gimmick, as the move's end does")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_ZPower(REPLAY_SIDE_FAR);
        ReplayStream_Move(REPLAY_SIDE_FAR, REPLAY_SIDE_NEAR, MOVE_SUBZERO_SLAMMER);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_ZMOVE_ACTIVATE, farMon);
        ANIMATION(ANIM_TYPE_MOVE, MOVE_SUBZERO_SLAMMER, farMon);
    }
    THEN
    {
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_NONE);
        EXPECT_EQ(gBattleStruct->gimmick.activeGimmick[B_TRAINER_OPPONENT_A][0], GIMMICK_NONE);
    }
}

// Z-Move's GimmickInfo (gimmicks.h) names no indicator, so the healthbox keeps "Lv".
REPLAY_TEST("Z_POWER draws no gimmick mark")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_ZPower(REPLAY_SIDE_FAR);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_ZMOVE_ACTIVATE, farMon); }
    THEN
    {
        EXPECT_EQ(GetIndicatorPalTag(battler), TAG_NONE);
        EXPECT(gSprites[gBattleStruct->gimmick.indicatorSpriteId[battler]].invisible);
    }
}

// Each Z-Move has an animation script of its own (gMovesInfo's battleAnimScript), which MOVE
// plays by the move's number since #131.
REPLAY_TEST("A Z-Move plays its own animation")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_Move(REPLAY_SIDE_FAR, REPLAY_SIDE_NEAR, MOVE_BREAKNECK_BLITZ);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    SCENE
    {
        NOT ANIMATION(ANIM_TYPE_MOVE, MOVE_TACKLE, farMon);
        ANIMATION(ANIM_TYPE_MOVE, MOVE_BREAKNECK_BLITZ, farMon);
    }
    THEN { EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_NONE); }
}

// A Z-Move can play no MOVE: after its Z-Power line the move misses, fails, finds no target, meets
// an immunity or is blocked. In the game the move's end ends the gimmick all the same
// (MoveEndClearBits); here TURN ends what no MOVE ended, as it ends a MOVE_TYPE that no MOVE took.
REPLAY_TEST("TURN ends the gimmick of a Z-Move that played no MOVE")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_ZPower(REPLAY_SIDE_FAR);
        ReplayStream_Print(COMPOUND_STRING("But it failed!"));
        ReplayStream_Turn(2);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_ZMOVE_ACTIVATE, farMon); }
    THEN
    {
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_NONE);
        EXPECT_EQ(gBattleStruct->gimmick.activeGimmick[B_TRAINER_OPPONENT_A][0], GIMMICK_NONE);
    }
}

// The gimmick stays with the party slot, so a mon that goes back before TURN would keep it there.
REPLAY_TEST("TURN clears the slot of a Z-Move user that went back before it")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_ZPower(REPLAY_SIDE_FAR);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_Turn(2);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_ZMOVE_ACTIVATE, farMon); }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_WOBBUFFET);
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_NONE);
        EXPECT_EQ(gBattleStruct->gimmick.activeGimmick[B_TRAINER_OPPONENT_A][0], GIMMICK_NONE);
    }
}

// A Mega keeps its gimmick for the rest of the battle: TURN ends a Z-Move's alone.
REPLAY_TEST("TURN leaves the gimmick of a Mega")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_VENUSAUR, 100);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_Turn(2);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, farMon); }
    THEN
    {
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_MEGA);
        EXPECT_EQ(gBattleStruct->gimmick.activeGimmick[B_TRAINER_OPPONENT_A][0], GIMMICK_MEGA);
    }
}
