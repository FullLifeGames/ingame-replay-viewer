#include "global.h"
#include "battle.h"
#include "battle_anim.h"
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
        EXPECT(ReplayTest_ShowsIndicator(battler, TAG_MISC_INDICATOR_PAL));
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
        EXPECT(ReplayTest_ShowsIndicator(battler, TAG_MISC_INDICATOR_PAL));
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
        EXPECT(ReplayTest_ShowsIndicator(battler, TAG_MISC_INDICATOR_PAL));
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

// #198: the redraw of the healthbox clears its name row and prints it again, so a redraw on a frame
// that shows the box can show half a name (D10 of #146, replay_forms.c). DYNAMAX's switch-in draws
// the whole box, mark included, before it slides in; DYNAMAX_END hides the box for one frame and
// redraws it then.
static void PlayDynamaxOnBothSides(void)
{
    ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
    ReplayStream_Dynamax(REPLAY_SIDE_FAR);
}

REPLAY_TEST("DYNAMAX redraws the healthbox only while it is hidden")
{
    STREAM
    {
        ReplayTest_WatchHealthboxes();
        StartBattle();
        PlayDynamaxOnBothSides();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(DYNAMAX_OP, REPLAY_SIDE_NEAR));
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(DYNAMAX_OP + 1, REPLAY_SIDE_FAR));
        EXPECT(ReplayTest_HealthboxDrawnWhileHidden(DYNAMAX_OP, REPLAY_SIDE_NEAR));
        EXPECT(ReplayTest_HealthboxDrawnWhileHidden(DYNAMAX_OP + 1, REPLAY_SIDE_FAR));
    }
}

REPLAY_TEST("DYNAMAX_END redraws the healthbox on a frame that hides it")
{
    STREAM
    {
        ReplayTest_WatchHealthboxes();
        StartBattle();
        PlayDynamaxOnBothSides();
        ReplayStream_DynamaxEnd(REPLAY_SIDE_NEAR);
        ReplayStream_DynamaxEnd(REPLAY_SIDE_FAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(DYNAMAX_OP + 2, REPLAY_SIDE_NEAR));
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(DYNAMAX_OP + 3, REPLAY_SIDE_FAR));
        EXPECT(ReplayTest_HealthboxDrawnWhileHidden(DYNAMAX_OP + 2, REPLAY_SIDE_NEAR));
        EXPECT(ReplayTest_HealthboxDrawnWhileHidden(DYNAMAX_OP + 3, REPLAY_SIDE_FAR));
        EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(DYNAMAX_OP + 2, REPLAY_SIDE_NEAR), 1);
        EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(DYNAMAX_OP + 3, REPLAY_SIDE_FAR), 1);
    }
}

REPLAY_TEST("The healthboxes show the Dynamax after DYNAMAX")
{
    STREAM
    {
        StartBattle();
        PlayDynamaxOnBothSides();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        u32 side;

        for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
        {
            EXPECT(!gSprites[gHealthboxSpriteIds[GetBattlerAtPosition(side)]].invisible);
            EXPECT(ReplayTest_ShowsIndicator(GetBattlerAtPosition(side), TAG_MISC_INDICATOR_PAL));
            EXPECT(ReplayTest_IsHealthboxCurrent(side));
        }
    }
}

REPLAY_TEST("The healthboxes show Lv again after DYNAMAX_END")
{
    STREAM
    {
        StartBattle();
        PlayDynamaxOnBothSides();
        ReplayStream_DynamaxEnd(REPLAY_SIDE_NEAR);
        ReplayStream_DynamaxEnd(REPLAY_SIDE_FAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        u32 side;

        for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
        {
            EXPECT(!gSprites[gHealthboxSpriteIds[GetBattlerAtPosition(side)]].invisible);
            EXPECT(GetIndicator(GetBattlerAtPosition(side))->invisible);
            EXPECT(ReplayTest_IsHealthboxCurrent(side));
        }
    }
}

// The switch-in draws the box alone in these two as well: at a right position, and for a mon behind
// a substitute.
REPLAY_TEST("The healthboxes show the Dynamax in a double and behind a substitute")
{
    STREAM
    {
        ReplayStream_Double();
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
        ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_Volatile(REPLAY_POSITION_NEAR_RIGHT, REPLAY_VOLATILE_SUBSTITUTE, TRUE);
        ReplayStream_Dynamax(REPLAY_POSITION_NEAR_RIGHT);
        ReplayStream_Dynamax(REPLAY_POSITION_FAR_RIGHT);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT(ReplayTest_ShowsIndicator(GetBattlerAtPosition(REPLAY_POSITION_NEAR_RIGHT), TAG_MISC_INDICATOR_PAL));
        EXPECT(ReplayTest_ShowsIndicator(GetBattlerAtPosition(REPLAY_POSITION_FAR_RIGHT), TAG_MISC_INDICATOR_PAL));
        EXPECT(ReplayTest_IsHealthboxCurrent(REPLAY_POSITION_NEAR_RIGHT));
        EXPECT(ReplayTest_IsHealthboxCurrent(REPLAY_POSITION_FAR_RIGHT));
    }
}

// A Gigantamax (#259): the backend writes the form as a FORM_CHANGE without a look right before
// DYNAMAX, whose switch-in loads the sprite, and the usual form the same way right before
// DYNAMAX_END, whose animation loads it again. The sprite's height comes from the species of the last
// animation (gAnimBattlerSpecies), so these tests play the animations.
static void StartGigantamax(u32 species, u32 form)
{
    FORCE_MOVE_ANIM(TRUE);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, species, 100);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, species, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_FormChangeAs(REPLAY_SIDE_NEAR, form, REPLAY_FORM_LOOK_NONE, FALSE);
    ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
    ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, form, REPLAY_FORM_LOOK_NONE, FALSE);
    ReplayStream_Dynamax(REPLAY_SIDE_FAR);
}

static void EndGigantamax(u32 side, u32 species)
{
    ReplayStream_FlushTextBox();
    ReplayStream_FormChangeAs(side, species, REPLAY_FORM_LOOK_NONE, FALSE);
    ReplayStream_DynamaxEnd(side);
}

// The pause lets the sprites settle: a shadow hides while an animation runs.
static void SettleAndEnd(void)
{
    ReplayStream_Pause(REPLAY_WAIT_LONG, 0);
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
}

// Both mons have the species, its picture and palette, stand at its height and have their usual size.
static void ExpectBothShown(u32 species, u32 tintCoeff)
{
    u32 battler;

    FORCE_MOVE_ANIM(FALSE);
    for (battler = 0; battler < gBattlersCount; battler++)
    {
        const struct Sprite *sprite = &gSprites[gBattlerSpriteIds[battler]];

        EXPECT_EQ(gBattleMons[battler].species, species);
        EXPECT_EQ(GetMonData(GetBattlerMon(battler), MON_DATA_SPECIES), species);
        EXPECT(!sprite->invisible);
        EXPECT(ReplayTest_ShowsPictureOf(battler, species));
        EXPECT(ReplayTest_IsPaletteBlended(battler, tintCoeff, DYNAMAX_TINT));
        EXPECT_EQ(sprite->y, GetBattlerSpriteFinal_Y(battler, species, FALSE));
        EXPECT_EQ(gOamMatrices[sprite->oam.matrixNum].d, 0x100);
    }
}

// The far mon's shadow: two sprites of four tiles in a row, whose sheet holds each size's eight tiles
// (SpriteCB_EnemyShadow).
static void ExpectFarShadowOf(u32 species)
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);
    const struct BattleHealthboxInfo *info = &gBattleSpritesDataPtr->healthBoxesData[battler];
    const struct Sprite *left = &gSprites[info->shadowSpriteIdPrimary];
    const struct Sprite *right = &gSprites[info->shadowSpriteIdSecondary];
    const struct Sprite *mon = &gSprites[gBattlerSpriteIds[battler]];
    s32 x = mon->x + gSpeciesInfo[species].enemyShadowXOffset;
    s32 y = mon->y + gSpeciesInfo[species].enemyShadowYOffset + 16;
    u32 tile = GetSpriteTileStartByTag(TAG_SHADOW_TILE) + 8 * gSpeciesInfo[species].enemyShadowSize;

    FORCE_MOVE_ANIM(FALSE);
    EXPECT(!left->invisible);
    EXPECT(!right->invisible);
    EXPECT_EQ(left->x, x - 16);
    EXPECT_EQ(right->x, x + 16);
    EXPECT_EQ(left->y, y);
    EXPECT_EQ(right->y, y);
    EXPECT_EQ(left->oam.tileNum + 0, tile);
    EXPECT_EQ(right->oam.tileNum + 0, tile + 4);
}

REPLAY_TEST("A Gigantamax shows its form's picture near and far")
{
    STREAM
    {
        StartGigantamax(SPECIES_SNORLAX, SPECIES_SNORLAX_GMAX);
        SettleAndEnd();
    }
    THEN
    {
        ExpectBothShown(SPECIES_SNORLAX_GMAX, DYNAMAX_TINT_COEFF);
        EXPECT(!ReplayTest_ShowsPictureOf(REPLAY_POSITION_NEAR, SPECIES_SNORLAX));
        EXPECT(!ReplayTest_ShowsPictureOf(REPLAY_POSITION_FAR, SPECIES_SNORLAX));
    }
}

REPLAY_TEST("A Gigantamax's end shows the usual form again near and far")
{
    STREAM
    {
        StartGigantamax(SPECIES_SNORLAX, SPECIES_SNORLAX_GMAX);
        EndGigantamax(REPLAY_SIDE_NEAR, SPECIES_SNORLAX);
        EndGigantamax(REPLAY_SIDE_FAR, SPECIES_SNORLAX);
        SettleAndEnd();
    }
    THEN { ExpectBothShown(SPECIES_SNORLAX, 0); }
}

// The battle's sprites load again when the party list closes (ReshowBattleScreenAfterMenu).
REPLAY_TEST("A Gigantamax keeps its form's picture when the party list closes over it")
{
    static const u16 keys[] = {
        DPAD_DOWN, A_BUTTON, REPLAY_TEST_KEY_LOOK(0), B_BUTTON, REPLAY_TEST_KEY_WAIT, REPLAY_TEST_KEY_WAIT, REPLAY_TEST_KEY_CLOSE(1),
    };
    struct ReplayStreamChoose choose = { .menu = REPLAY_CHOOSE_MENU_TURN, .moves = { { MOVE_TACKLE, 35, 35 } }, .order = { 0, 1, 2, 3, 4, 5 }, .taken = REPLAY_CHOOSE_TAKEN_NONE, .gigantamax = TRUE };

    STREAM
    {
        StartGigantamax(SPECIES_SNORLAX, SPECIES_SNORLAX_GMAX);
        ReplayStream_Choose(REPLAY_POSITION_NEAR, &choose);
        SettleAndEnd();
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->partySpecies[0], SPECIES_SNORLAX_GMAX);
        EXPECT_EQ(gReplayLive.end, REPLAY_LIVE_END_CLOSED);
        ExpectBothShown(SPECIES_SNORLAX_GMAX, DYNAMAX_TINT_COEFF);
        ExpectFarShadowOf(SPECIES_SNORLAX_GMAX);
    }
}

REPLAY_TEST("The far shadow follows a Gigantamax")
{
    STREAM
    {
        StartGigantamax(SPECIES_SNORLAX, SPECIES_SNORLAX_GMAX);
        SettleAndEnd();
    }
    THEN { ExpectFarShadowOf(SPECIES_SNORLAX_GMAX); }
}

REPLAY_TEST("The far shadow follows a Gigantamax's end")
{
    STREAM
    {
        StartGigantamax(SPECIES_SNORLAX, SPECIES_SNORLAX_GMAX);
        EndGigantamax(REPLAY_SIDE_FAR, SPECIES_SNORLAX);
        SettleAndEnd();
    }
    THEN { ExpectFarShadowOf(SPECIES_SNORLAX); }
}

// The game draws no shadow for the Gigantamax forms of Gengar and Garbodor (NO_SHADOW).
REPLAY_TEST("A far Gengar has no shadow as a Gigantamax")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartGigantamax(SPECIES_GENGAR, SPECIES_GENGAR_GMAX);
        SettleAndEnd();
    }
    THEN
    {
        ExpectBothShown(SPECIES_GENGAR_GMAX, DYNAMAX_TINT_COEFF);
        EXPECT(gSprites[gBattleSpritesDataPtr->healthBoxesData[battler].shadowSpriteIdPrimary].invisible);
        EXPECT(gSprites[gBattleSpritesDataPtr->healthBoxesData[battler].shadowSpriteIdSecondary].invisible);
    }
}

// The switch-in of a form without a shadow turns the shadow's callback off, and no part of the end's
// animation turns it on again.
REPLAY_TEST("The far shadow comes back when a far Gengar's Gigantamax ends")
{
    STREAM
    {
        StartGigantamax(SPECIES_GENGAR, SPECIES_GENGAR_GMAX);
        EndGigantamax(REPLAY_SIDE_FAR, SPECIES_GENGAR);
        SettleAndEnd();
    }
    THEN { ExpectFarShadowOf(SPECIES_GENGAR); }
}
