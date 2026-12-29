#include "global.h"
#include "battle.h"
#include "battle_gimmick.h"
#include "battle_interface.h"
#include "pokemon.h"
#include "sprite.h"
#include "test/replay_test.h"
#include "constants/battle_anim.h"
#include "constants/species.h"

// Mega Evolution (#126): MEGA_EVOLVE plays what BattleScript_MegaEvolution plays between its two
// lines, which come as PRINT: the species change, B_ANIM_MEGA_EVOLUTION, then the healthbox
// redrawn for the new species. The state is the party mon's species and the gimmick of its party
// slot, which a healthbox update reads to show the Mega mark in place of "Lv". Headless tests skip
// the animation (LaunchBattleAnimation), so they read the state and the sprites in THEN.

// Venusaur far and Wobbuffet near on the field, a second far mon behind Venusaur. StartBattle
// writes ops 0 to 2, so the op after it is op 3.
#define MEGA_OP 3

static void StartBattle(void)
{
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_VENUSAUR, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

static const struct Sprite *GetIndicator(u32 battler)
{
    return &gSprites[gBattleStruct->gimmick.indicatorSpriteId[battler]];
}

REPLAY_TEST("MEGA_EVOLVE plays the Mega Evolution animation between the two lines")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_FlushTextBox();
        ReplayStream_Print(COMPOUND_STRING("Venusaurite is reacting!"));
        ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_Print(COMPOUND_STRING("Venusaur has Mega Evolved!"));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        MESSAGE("Venusaurite is reacting!");
        NOT ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, farMon);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, farMon);
        NOT ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, farMon);
        MESSAGE("Venusaur has Mega Evolved!");
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_VENUSAUR_MEGA);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_VENUSAUR_MEGA);
        EXPECT_EQ(gBattleSpritesDataPtr->battlerData[battler].transformSpecies, SPECIES_VENUSAUR_MEGA);
    }
}

REPLAY_TEST("MEGA_EVOLVE sets Mega Evolution as the gimmick of the mon's party slot")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, farMon); }
    THEN
    {
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_MEGA);
        EXPECT_EQ(gBattleStruct->gimmick.activeGimmick[B_TRAINER_OPPONENT_A][0], GIMMICK_MEGA);
        EXPECT_EQ(gBattleStruct->gimmick.activeGimmick[B_TRAINER_OPPONENT_A][1], GIMMICK_NONE);
    }
}

REPLAY_TEST("The far healthbox shows the Mega mark in place of Lv")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, farMon); }
    THEN
    {
        EXPECT_NE(IndexOfSpritePaletteTag(TAG_MEGA_INDICATOR_PAL), 0xFF);
        EXPECT(ReplayTest_ShowsIndicator(battler, TAG_MEGA_INDICATOR_PAL));
    }
}

REPLAY_TEST("The near healthbox shows the Mega mark in place of Lv")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_PLAYER_LEFT);

    STREAM
    {
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_VENUSAUR, 100);
        StartBattle();
        ReplayStream_MegaEvolve(REPLAY_SIDE_NEAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, nearMon); }
    THEN
    {
        EXPECT_EQ(nearMon->species, SPECIES_VENUSAUR_MEGA);
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_MEGA);
        EXPECT(ReplayTest_ShowsIndicator(battler, TAG_MEGA_INDICATOR_PAL));
    }
}

// The mark shows when the FAINT starts, two ops after the MEGA_EVOLVE, and the faint hides it.
REPLAY_TEST("A Mega that faints hides its mark")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_Hp(REPLAY_SIDE_FAR, 0);
        ReplayStream_Faint(REPLAY_SIDE_FAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, farMon); }
    THEN
    {
        EXPECT(ReplayTest_IndicatorShownAtOpStart(MEGA_OP + 2, REPLAY_SIDE_FAR));
        EXPECT(gSprites[gHealthboxSpriteIds[battler]].invisible);
        EXPECT(GetIndicator(battler)->invisible);
    }
}

REPLAY_TEST("The outro returns a Mega and hides its mark")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        ReplayTest_PlayOutro();
        StartBattle();
        ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, farMon);
        ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SWITCH_OUT_OPPONENT_MON, farMon);
    }
    THEN
    {
        EXPECT(gSprites[gHealthboxSpriteIds[battler]].invisible);
        EXPECT(GetIndicator(battler)->invisible);
    }
}

// The game reverts a Mega only when it faints or the battle ends (CanBattlerFormChange), so a Mega
// that comes back keeps its party species, and the switch-in draws the Mega with its mark.
REPLAY_TEST("A Mega switched out and back keeps its Mega species and its mark")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, farMon);
        NONE_OF
        {
            ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, farMon);
            ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, farMon);
        }
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_VENUSAUR_MEGA);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_VENUSAUR_MEGA);
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_MEGA);
        EXPECT(ReplayTest_ShowsIndicator(battler, TAG_MEGA_INDICATOR_PAL));
    }
}

// The gimmick stays with the party slot that left (slot 0), so the slot that comes in has none.
REPLAY_TEST("The mon that comes in for a Mega has neither its form nor its mark")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, farMon); }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_WOBBUFFET);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_VENUSAUR_MEGA);
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_NONE);
        EXPECT(GetIndicator(battler)->invisible);
    }
}

// After a faint the next mon comes in through SWITCH_IN (SEND_OUT puts out only a side's first
// battler), which reads the gimmick of the slot that comes in. Castform's Sunny form shows whether
// its species was written from the team table.
REPLAY_TEST("The mon that comes in after a Mega faints has its species and no mark")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_VENUSAUR, 100);
        ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_CASTFORM, 100);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_FormChange(REPLAY_SIDE_FAR, SPECIES_CASTFORM_SUNNY);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_Hp(REPLAY_SIDE_FAR, 0);
        ReplayStream_Faint(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, farMon); }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_CASTFORM);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][1], MON_DATA_SPECIES), SPECIES_CASTFORM);
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_NONE);
        EXPECT(GetIndicator(battler)->invisible);
    }
}

// #198: the redraw of the healthbox clears its name row and prints it again, so a redraw on a frame
// that shows the box can show half a name (D10 of #146, replay_forms.c). MEGA_EVOLVE hides the box
// for one frame and redraws it then, before its animation, which hides every box and shows them
// again at its end. Headless tests skip the animation, so the one frame is all the op hides.
static void StartBattleOfTwoMegas(void)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_VENUSAUR, 100);
    StartBattle();
    ReplayStream_MegaEvolve(REPLAY_SIDE_NEAR, SPECIES_VENUSAUR_MEGA);
    ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
}

REPLAY_TEST("MEGA_EVOLVE redraws the healthbox on a frame that hides it")
{
    STREAM
    {
        ReplayTest_WatchHealthboxes();
        StartBattleOfTwoMegas();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(MEGA_OP, REPLAY_SIDE_NEAR));
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(MEGA_OP + 1, REPLAY_SIDE_FAR));
        EXPECT(ReplayTest_HealthboxDrawnWhileHidden(MEGA_OP, REPLAY_SIDE_NEAR));
        EXPECT(ReplayTest_HealthboxDrawnWhileHidden(MEGA_OP + 1, REPLAY_SIDE_FAR));
        EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(MEGA_OP, REPLAY_SIDE_NEAR), 1);
        EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(MEGA_OP + 1, REPLAY_SIDE_FAR), 1);
    }
}

// The played animation hides the boxes and shows them again: neither the box nor the mark stays
// hidden, and the box shows the Mega.
REPLAY_TEST("MEGA_EVOLVE's healthbox shows the Mega once its animation has played")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartBattleOfTwoMegas();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        u32 side;

        FORCE_MOVE_ANIM(FALSE);
        for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
        {
            u32 battler = GetBattlerAtPosition(side);

            EXPECT(!gSprites[gHealthboxSpriteIds[battler]].invisible);
            EXPECT(ReplayTest_ShowsIndicator(battler, TAG_MEGA_INDICATOR_PAL));
            EXPECT(ReplayTest_IsHealthboxCurrent(side));
        }
    }
}

// Behind a substitute no animation plays, so nothing but the op shows the box again.
REPLAY_TEST("MEGA_EVOLVE behind a substitute shows the healthbox again after one frame")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        ReplayTest_WatchHealthboxes();
        StartBattle();
        ReplayStream_Volatile(REPLAY_SIDE_FAR, REPLAY_VOLATILE_SUBSTITUTE, TRUE);
        ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(MEGA_OP + 1, REPLAY_SIDE_FAR));
        EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(MEGA_OP + 1, REPLAY_SIDE_FAR), 1);
        EXPECT(!gSprites[gHealthboxSpriteIds[battler]].invisible);
        EXPECT(ReplayTest_ShowsIndicator(battler, TAG_MEGA_INDICATOR_PAL));
    }
}

// A box that is hidden already stays hidden through a redraw, and so does its Mega mark: the redraw
// shows the mark (UpdateLvlInHealthbox), so Replay_RedrawHealthbox hides the box again. The test
// hides the far box as the FORM_CHANGE after the Mega Evolution starts, op 4.
REPLAY_TEST("A redraw of a healthbox that is hidden already hides its Mega mark again")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        ReplayTest_HideHealthboxAtOp(MEGA_OP + 1, REPLAY_SIDE_FAR);
        StartBattle();
        ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA, REPLAY_FORM_LOOK_CHANGE, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT(gSprites[gHealthboxSpriteIds[battler]].invisible);
        EXPECT(GetIndicator(battler)->invisible);
    }
}

// Showdown ends a Mega Evolution at the faint, so the mon that Revival Blessing brings back is the
// species of its record with no mark (#271). MAX_HP is the revival.
REPLAY_TEST("A Mega that fainted comes back from a revival in its own species with no mark")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_MegaEvolve(REPLAY_SIDE_FAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_Hp(REPLAY_SIDE_FAR, 0);
        ReplayStream_Faint(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_MaxHp(REPLAY_SIDE_FAR, 0, 100, 50);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 0, 50, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_VENUSAUR);
        EXPECT_EQ(farMon->hp, 50);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_VENUSAUR);
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_NONE);
        EXPECT(GetIndicator(battler)->invisible);
    }
}
