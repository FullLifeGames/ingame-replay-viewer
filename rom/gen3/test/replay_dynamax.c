#include "global.h"
#include "battle.h"
#include "battle_gimmick.h"
#include "battle_interface.h"
#include "pokemon.h"
#include "sprite.h"
#include "test/replay_test.h"
#include "constants/battle_anim.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/rgb.h"
#include "constants/species.h"

// Dynamax (#136): DYNAMAX plays what BattleScript_DynamaxBegins plays after "Time to Dynamax!",
// which comes as PRINT: returnatktoball, pause, returntoball, switchinanim, updatedynamax and
// B_ANIM_DYNAMAX_GROWTH. The state is the gimmick of the mon's party slot, as ActivateDynamax sets
// it: the switch-in's sprite load reads it and tints the sprite red (BattleLoadMonSpriteGfx), and
// the healthbox redraw shows the Dynamax mark in place of "Lv". DYNAMAX_END plays what
// BattleScript_DynamaxEnds plays after its flushtextbox: no gimmick, the redraw and
// B_ANIM_FORM_CHANGE. Neither op touches HP or stats. Headless tests skip the animations
// (LaunchBattleAnimation) and record them, so SCENE reads the order and THEN the state, and the
// sprite keeps its tint after DYNAMAX_END until the next sprite load.

// Wobbuffet near and far on the field, a second Wobbuffet behind the near one. StartBattle writes
// ops 0 to 2, so the op after it is op 3.
#define DYNAMAX_OP 3

// The tint of BattleLoadMonSpriteGfx for a Dynamaxed mon other than Calyrex.
#define DYNAMAX_TINT_COEFF 4
#define DYNAMAX_TINT       RGB(31, 0, 12)

static void StartBattle(void)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

static const struct Sprite *GetIndicator(u32 battler)
{
    return &gSprites[gBattleStruct->gimmick.indicatorSpriteId[battler]];
}

// The healthbox shows the Dynamax mark in place of "Lv", drawn with the palette that the Alpha,
// Omega and Dynamax marks share.
static bool32 ShowsDynamaxMark(u32 battler)
{
    const struct Sprite *indicator = GetIndicator(battler);

    return !indicator->invisible && indicator->oam.paletteNum == IndexOfSpritePaletteTag(TAG_MISC_INDICATOR_PAL);
}

REPLAY_TEST("DYNAMAX plays the return, the switch-in and the growth after the line")
{
    STREAM
    {
        StartBattle();
        ReplayStream_FlushTextBox();
        ReplayStream_Print(COMPOUND_STRING("Time to Dynamax!"));
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        MESSAGE("Time to Dynamax!");
        ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SWITCH_OUT_PLAYER_MON, nearMon);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_DYNAMAX_GROWTH, nearMon);
    }
}

REPLAY_TEST("DYNAMAX gives the mon's party slot Dynamax as its gimmick and tints its sprite")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_PLAYER_LEFT);
    struct Pokemon *mon = GetBattlerMon(battler);

    STREAM
    {
        StartBattle();
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_DYNAMAX_GROWTH, nearMon); }
    THEN
    {
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_DYNAMAX);
        EXPECT_EQ(gBattleStruct->gimmick.activeGimmick[B_TRAINER_PLAYER][0], GIMMICK_DYNAMAX);
        EXPECT_EQ(gBattleStruct->gimmick.activeGimmick[B_TRAINER_PLAYER][1], GIMMICK_NONE);
        EXPECT(ReplayTest_IsPaletteBlended(battler, DYNAMAX_TINT_COEFF, DYNAMAX_TINT));
        EXPECT_EQ(GetMonData(mon, MON_DATA_HP), 100);
        EXPECT_EQ(GetMonData(mon, MON_DATA_MAX_HP), 100);
        EXPECT_EQ(gBattleMons[battler].hp, 100);
        EXPECT_EQ(gBattleMons[battler].maxHP, 100);
    }
}

// The far sprite loads through StartSendOutAnim, the near one in BtlController_HandleSwitchInAnim.
REPLAY_TEST("A far mon Dynamaxes")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_Dynamax(REPLAY_SIDE_FAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SWITCH_OUT_OPPONENT_MON, farMon);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_DYNAMAX_GROWTH, farMon);
    }
    THEN
    {
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_DYNAMAX);
        EXPECT(ReplayTest_IsPaletteBlended(battler, DYNAMAX_TINT_COEFF, DYNAMAX_TINT));
        EXPECT(ShowsDynamaxMark(battler));
    }
}

// The game loads the indicator palettes at the first turn's events (LoadIndicatorSpritesGfx), a
// state the replay never reaches: DYNAMAX loads them itself.
REPLAY_TEST("DYNAMAX shows the Dynamax mark in place of Lv")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_PLAYER_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_DYNAMAX_GROWTH, nearMon); }
    THEN
    {
        EXPECT_NE(IndexOfSpritePaletteTag(TAG_MISC_INDICATOR_PAL), 0xFF);
        EXPECT_EQ(GetIndicatorPalTag(battler), TAG_MISC_INDICATOR_PAL);
        EXPECT(ShowsDynamaxMark(battler));
    }
}

REPLAY_TEST("A Dynamaxed mon's Max Move plays its own animation and keeps the Dynamax")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_PLAYER_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_Print(COMPOUND_STRING("Wobbuffet used Max Quake!"));
        ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_MAX_QUAKE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_DYNAMAX_GROWTH, nearMon);
        MESSAGE("Wobbuffet used Max Quake!");
        ANIMATION(ANIM_TYPE_MOVE, MOVE_MAX_QUAKE, nearMon);
    }
    THEN
    {
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_DYNAMAX);
        EXPECT(ShowsDynamaxMark(battler));
    }
}

// Each Max Move has an animation script of its own (gMovesInfo's battleAnimScript), which MOVE
// plays by the move's number since #135. Max Quake's script grows the user and then goes to
// Fissure's script.
REPLAY_TEST("A Max Move plays its own animation")
{
    STREAM
    {
        StartBattle();
        ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_MAX_QUAKE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        NOT ANIMATION(ANIM_TYPE_MOVE, MOVE_FISSURE, nearMon);
        ANIMATION(ANIM_TYPE_MOVE, MOVE_MAX_QUAKE, nearMon);
    }
}

REPLAY_TEST("DYNAMAX_END plays the form change animation and puts Lv back")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_PLAYER_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_FlushTextBox();
        ReplayStream_DynamaxEnd(REPLAY_SIDE_NEAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_DYNAMAX_GROWTH, nearMon);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, nearMon);
    }
    THEN
    {
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_NONE);
        EXPECT_EQ(gBattleStruct->gimmick.activeGimmick[B_TRAINER_PLAYER][0], GIMMICK_NONE);
        EXPECT(GetIndicator(battler)->invisible);
        EXPECT_EQ(gBattleMons[battler].hp, 100);
        EXPECT_EQ(gBattleMons[battler].maxHP, 100);
    }
}

// B_ANIM_FORM_CHANGE reloads the sprite with no tint in a real run (HandleSpeciesGfxDataChange).
// A headless test skips it, so the tint's end shows at the next sprite load.
REPLAY_TEST("A mon switched out and back after its Dynamax's end has no tint")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_PLAYER_LEFT);

    STREAM
    {
        StartBattle();
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_DynamaxEnd(REPLAY_SIDE_NEAR);
        ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, nearMon); }
    THEN
    {
        EXPECT_EQ(GetActiveGimmick(battler), GIMMICK_NONE);
        EXPECT(ReplayTest_IsPaletteBlended(battler, 0, RGB_BLACK));
        EXPECT(GetIndicator(battler)->invisible);
    }
}

// The mark shows when END starts, the op after the DYNAMAX, and the outro hides it.
REPLAY_TEST("The outro returns a Dynamaxed mon and hides its mark")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        ReplayTest_PlayOutro();
        StartBattle();
        ReplayStream_Dynamax(REPLAY_SIDE_FAR);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_DYNAMAX_GROWTH, farMon);
        ANIMATION(ANIM_TYPE_SPECIAL, B_ANIM_SWITCH_OUT_OPPONENT_MON, farMon);
    }
    THEN
    {
        EXPECT(ReplayTest_IndicatorShownAtOpStart(DYNAMAX_OP + 1, REPLAY_SIDE_FAR));
        EXPECT(gSprites[gHealthboxSpriteIds[battler]].invisible);
        EXPECT(GetIndicator(battler)->invisible);
    }
}
