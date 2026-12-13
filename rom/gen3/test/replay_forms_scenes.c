#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "battle_gimmick.h"
#include "battle_interface.h"
#include "pokemon.h"
#include "sprite.h"
#include "test/replay_test.h"
#include "constants/abilities.h"
#include "constants/battle_anim.h"
#include "constants/items.h"
#include "constants/moves.h"
#include "constants/species.h"

// The lasting form changes with a scene of their own (#203): FORM_CHANGE's looks primal, ultra
// burst and power construct play what BattleScript_PrimalReversion, BattleScript_UltraBurst and
// BattleScript_PowerConstruct play between the two halves of the change. The three animations hide
// every healthbox (LaunchBattleAnimation), as the Mega Evolution's does, so the box is redrawn
// before them. The Primal Reversion's picture follows the orb the battle mon holds
// (AnimTask_PrimalReversion), and the box of a Primal shows Omega or Alpha for its species alone.

// battle_gimmick.c's own, which no header declares.
const u32 *GetIndicatorSpriteSrc(enum BattlerId battler);

// The first op after the start of a single: StartSingle writes ops 0 to 2.
#define AFTER_LEADS 3

struct Scene
{
    u16 before;
    u16 after;
    u16 item;
    u8 look;
    u8 anim;
};

static const struct Scene sScenes[] =
{
    { SPECIES_GROUDON, SPECIES_GROUDON_PRIMAL, ITEM_RED_ORB, REPLAY_FORM_LOOK_PRIMAL, B_ANIM_PRIMAL_REVERSION },
    { SPECIES_KYOGRE, SPECIES_KYOGRE_PRIMAL, ITEM_BLUE_ORB, REPLAY_FORM_LOOK_PRIMAL, B_ANIM_PRIMAL_REVERSION },
    { SPECIES_NECROZMA_DUSK_MANE, SPECIES_NECROZMA_ULTRA, ITEM_ULTRANECROZIUM_Z, REPLAY_FORM_LOOK_ULTRA_BURST, B_ANIM_ULTRA_BURST },
    { SPECIES_ZYGARDE_50_POWER_CONSTRUCT, SPECIES_ZYGARDE_COMPLETE, ITEM_NONE, REPLAY_FORM_LOOK_POWER_CONSTRUCT, B_ANIM_POWER_CONSTRUCT },
};

enum { GROUDON, KYOGRE, NECROZMA, ZYGARDE };

// The two mons on the field, with Wobbuffet behind each.
static void StartSingle(u32 nearSpecies, u32 farSpecies)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, nearSpecies, 100);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, farSpecies, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

// Wobbuffet at the left of each side, the two mons at the right, whose party slot is 1.
static void StartDouble(u32 nearSpecies, u32 farSpecies)
{
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_WOBBUFFET, 100);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, nearSpecies, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_WOBBUFFET, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, farSpecies, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

// Two ops: the item first, which the Primal's picture reads, then the change.
static void ChangeForm(u32 position, u32 scene)
{
    ReplayStream_Item(position, position >> 1, sScenes[scene].item);
    ReplayStream_FormChangeAs(position, sScenes[scene].after, sScenes[scene].look, TRUE);
}

static void SwitchOutAndBack(u32 side)
{
    ReplayStream_Withdraw(side);
    ReplayStream_SwitchIn(side, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(side);
    ReplayStream_SwitchIn(side, 0, 100, REPLAY_STATUS_NONE);
}

// Whether the box shows the mark of the battler's own Primal: Omega and Alpha share a palette, so
// the tiles tell them apart.
static bool32 ShowsPrimalMark(u32 battler)
{
    const struct Sprite *mark = &gSprites[gBattleStruct->gimmick.indicatorSpriteId[battler]];
    const u32 *own = GetIndicatorSpriteSrc(battler);

    return ReplayTest_ShowsIndicator(battler, TAG_MISC_INDICATOR_PAL)
        && own != NULL
        && memcmp((const void *)(OBJ_VRAM0 + mark->oam.tileNum * TILE_SIZE_4BPP), own, 2 * TILE_SIZE_4BPP) == 0;
}

static void WatchStones(void)
{
    ReplayTest_WatchSpriteTag(0, ANIM_TAG_OMEGA_STONE);
    ReplayTest_WatchSpriteTag(1, ANIM_TAG_ALPHA_STONE);
    ReplayTest_WatchSpriteTag(2, ANIM_TAG_MEGA_STONE);
}

REPLAY_TEST("Each scene's look plays its own animation between the line before it and the line after it")
{
    u32 scene;

    STREAM
    {
        StartSingle(SPECIES_WOBBUFFET, SPECIES_GROUDON);
        for (scene = 0; scene < ARRAY_COUNT(sScenes); scene++)
        {
            ReplayStream_Print(COMPOUND_STRING("Before."));
            ChangeForm(REPLAY_SIDE_FAR, scene);
            ReplayStream_Print(COMPOUND_STRING("After."));
        }
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        for (scene = 0; scene < ARRAY_COUNT(sScenes); scene++)
        {
            MESSAGE("Before.");
            NONE_OF
            {
                ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, farMon);
                ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, farMon);
            }
            ANIMATION(ANIM_TYPE_GENERAL, sScenes[scene].anim, farMon);
            MESSAGE("After.");
        }
    }
    THEN
    {
        u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

        EXPECT_EQ(farMon->species, SPECIES_ZYGARDE_COMPLETE);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_ZYGARDE_COMPLETE);
        EXPECT_EQ(gBattleSpritesDataPtr->battlerData[battler].transformSpecies, SPECIES_ZYGARDE_COMPLETE);
    }
}

// The played animation hides every box and shows them again at its end: no box and no mark stays
// hidden, and each box shows the new form.
static void ExpectPrimal(u32 position, u32 species)
{
    u32 battler = GetBattlerAtPosition(position);

    EXPECT_EQ(gBattleMons[battler].species, species);
    EXPECT(!gSprites[gHealthboxSpriteIds[battler]].invisible);
    EXPECT(ShowsPrimalMark(battler));
    EXPECT(ReplayTest_IsHealthboxCurrent(position));
}

REPLAY_TEST("Primal Groudon shows the Omega picture with the Red Orb and the Omega mark, on the near side")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        WatchStones();
        StartSingle(SPECIES_GROUDON, SPECIES_WOBBUFFET);
        ChangeForm(REPLAY_SIDE_NEAR, GROUDON);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(ReplayTest_SpriteTagSeen(0));
        EXPECT(!ReplayTest_SpriteTagSeen(1));
        EXPECT(!ReplayTest_SpriteTagSeen(2));
        ExpectPrimal(REPLAY_POSITION_NEAR, SPECIES_GROUDON_PRIMAL);
        EXPECT(!gSprites[gHealthboxSpriteIds[GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT)]].invisible);
    }
}

REPLAY_TEST("Primal Kyogre shows the Alpha picture with the Blue Orb and the Alpha mark, on the far side")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        WatchStones();
        StartSingle(SPECIES_WOBBUFFET, SPECIES_KYOGRE);
        ChangeForm(REPLAY_SIDE_FAR, KYOGRE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(!ReplayTest_SpriteTagSeen(0));
        EXPECT(ReplayTest_SpriteTagSeen(1));
        EXPECT(!ReplayTest_SpriteTagSeen(2));
        ExpectPrimal(REPLAY_POSITION_FAR, SPECIES_KYOGRE_PRIMAL);
        EXPECT(!gSprites[gHealthboxSpriteIds[GetBattlerAtPosition(B_POSITION_PLAYER_LEFT)]].invisible);
    }
}

REPLAY_TEST("Both Primals change at the right of a double, each with its own picture and mark")
{
    u32 battler;

    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        WatchStones();
        StartDouble(SPECIES_KYOGRE, SPECIES_GROUDON);
        ChangeForm(REPLAY_POSITION_NEAR_RIGHT, KYOGRE);
        ChangeForm(REPLAY_POSITION_FAR_RIGHT, GROUDON);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(ReplayTest_SpriteTagSeen(0));
        EXPECT(ReplayTest_SpriteTagSeen(1));
        EXPECT(!ReplayTest_SpriteTagSeen(2));
        ExpectPrimal(REPLAY_POSITION_NEAR_RIGHT, SPECIES_KYOGRE_PRIMAL);
        ExpectPrimal(REPLAY_POSITION_FAR_RIGHT, SPECIES_GROUDON_PRIMAL);
        for (battler = 0; battler < gBattlersCount; battler++)
            EXPECT(!gSprites[gHealthboxSpriteIds[battler]].invisible);
    }
}

// AnimTask_PrimalReversion falls back to the Mega Evolution without an orb, so the backend writes
// the ITEM before the change.
REPLAY_TEST("A Primal that holds no orb shows the Mega Evolution's picture")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        WatchStones();
        StartSingle(SPECIES_WOBBUFFET, SPECIES_GROUDON);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_GROUDON_PRIMAL, REPLAY_FORM_LOOK_PRIMAL, TRUE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(!ReplayTest_SpriteTagSeen(0));
        EXPECT(!ReplayTest_SpriteTagSeen(1));
        EXPECT(ReplayTest_SpriteTagSeen(2));
    }
}

REPLAY_TEST("Ultra Burst shows its symbol, and both healthboxes come back with the new form")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        ReplayTest_WatchSpriteTag(0, ANIM_TAG_ULTRA_BURST_SYMBOL);
        StartSingle(SPECIES_NECROZMA_DUSK_MANE, SPECIES_NECROZMA_DUSK_MANE);
        ChangeForm(REPLAY_SIDE_NEAR, NECROZMA);
        ChangeForm(REPLAY_SIDE_FAR, NECROZMA);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        u32 side;

        FORCE_MOVE_ANIM(FALSE);
        EXPECT(ReplayTest_SpriteTagSeen(0));
        EXPECT_EQ(nearMon->species, SPECIES_NECROZMA_ULTRA);
        EXPECT_EQ(farMon->species, SPECIES_NECROZMA_ULTRA);
        for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
        {
            EXPECT(!gSprites[gHealthboxSpriteIds[GetBattlerAtPosition(side)]].invisible);
            EXPECT(ReplayTest_IsHealthboxCurrent(side));
        }
    }
}

// The orb that gathers the light is drawn at gBattlerAttacker (AnimSuperpowerOrb), which the last MOVE
// left at its user.
REPLAY_TEST("Ultra Burst gathers its light on the mon that bursts, not on the last move's user")
{
    STREAM
    {
        StartSingle(SPECIES_WOBBUFFET, SPECIES_NECROZMA_DUSK_MANE);
        ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_TACKLE);
        ChangeForm(REPLAY_SIDE_FAR, NECROZMA);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(gBattlerAttacker, GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT));
    }
}

// BattleScript_PowerConstruct shows the ability pop-up before the change and prints its second
// line after it, without taking the pop-up down itself.
REPLAY_TEST("Power Construct changes Zygarde inside its ability pop-up, and the healthboxes come back")
{
    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartSingle(SPECIES_WOBBUFFET, SPECIES_ZYGARDE_50_POWER_CONSTRUCT);
        ReplayStream_FlushTextBox();
        ReplayStream_PrintWait(REPLAY_WAIT_SHORT);
        ReplayStream_Print(COMPOUND_STRING("You sense the presence of many!"));
        ReplayStream_Ability(REPLAY_SIDE_FAR, ABILITY_POWER_CONSTRUCT, TRUE);
        ChangeForm(REPLAY_SIDE_FAR, ZYGARDE);
        ReplayStream_Ability(REPLAY_SIDE_FAR, ABILITY_POWER_CONSTRUCT, FALSE);
        ReplayStream_Print(COMPOUND_STRING("The opposing Zygarde transformed into its Complete Forme!"));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        MESSAGE("You sense the presence of many!");
        ABILITY_POPUP(farMon, ABILITY_POWER_CONSTRUCT);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_POWER_CONSTRUCT, farMon);
        MESSAGE("The opposing Zygarde transformed into its Complete Forme!");
    }
    THEN
    {
        u32 side;

        FORCE_MOVE_ANIM(FALSE);
        EXPECT_EQ(farMon->species, SPECIES_ZYGARDE_COMPLETE);
        for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
        {
            EXPECT(!gSprites[gHealthboxSpriteIds[GetBattlerAtPosition(side)]].invisible);
            EXPECT(ReplayTest_IsHealthboxCurrent(side));
        }
    }
}

// As MEGA_EVOLVE (replay_mega.c, #198): the box is redrawn on the one frame that hides it, before
// the animation. Each ChangeForm is an ITEM and the change, so the changes are every second op.
REPLAY_TEST("Each scene's look redraws the healthbox on a frame that hides it, on either side")
{
    u32 scene;

    STREAM
    {
        ReplayTest_WatchHealthboxes();
        StartSingle(SPECIES_WOBBUFFET, SPECIES_WOBBUFFET);
        for (scene = 0; scene < ARRAY_COUNT(sScenes); scene++)
        {
            ChangeForm(REPLAY_SIDE_NEAR, scene);
            ChangeForm(REPLAY_SIDE_FAR, scene);
        }
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        u32 change;

        for (change = 0; change < 2 * ARRAY_COUNT(sScenes); change++)
        {
            u32 op = AFTER_LEADS + 2 * change + 1;
            u32 side = change % 2;

            EXPECT(!ReplayTest_HealthboxDrawnWhileShown(op, side));
            EXPECT(ReplayTest_HealthboxDrawnWhileHidden(op, side));
            EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(op, side), 1);
        }
    }
}

// With the animation played, the box goes once and comes back with the new form. A box redrawn after
// the animation would come back in the old form and go again for the redraw.
REPLAY_TEST("Each scene's look hides the healthbox once, through its redraw and its animation")
{
    u32 scene;

    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        ReplayTest_WatchHealthboxes();
        StartSingle(SPECIES_WOBBUFFET, SPECIES_WOBBUFFET);
        for (scene = 0; scene < ARRAY_COUNT(sScenes); scene++)
            ChangeForm(scene % 2, scene);
        ReplayStream_MegaEvolve(REPLAY_SIDE_NEAR, SPECIES_VENUSAUR_MEGA);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        for (scene = 0; scene < ARRAY_COUNT(sScenes); scene++)
            EXPECT_EQ(ReplayTest_HealthboxHides(AFTER_LEADS + 2 * scene + 1, scene % 2), 1);
        EXPECT_EQ(ReplayTest_HealthboxHides(AFTER_LEADS + 2 * ARRAY_COUNT(sScenes), REPLAY_SIDE_NEAR), 1);
    }
}

// Behind a substitute no animation plays, so nothing but the op shows the box again.
REPLAY_TEST("A Primal Reversion behind a substitute shows the healthbox and its mark after one frame")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        ReplayTest_WatchHealthboxes();
        StartSingle(SPECIES_WOBBUFFET, SPECIES_GROUDON);
        ReplayStream_Volatile(REPLAY_SIDE_FAR, REPLAY_VOLATILE_SUBSTITUTE, TRUE);
        ChangeForm(REPLAY_SIDE_FAR, GROUDON);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(AFTER_LEADS + 2, REPLAY_SIDE_FAR), 1);
        EXPECT(!gSprites[gHealthboxSpriteIds[battler]].invisible);
        EXPECT(ShowsPrimalMark(battler));
    }
}

REPLAY_TEST("Both Primals keep their form and their mark when they switch out and back")
{
    STREAM
    {
        StartSingle(SPECIES_GROUDON, SPECIES_KYOGRE);
        ChangeForm(REPLAY_SIDE_NEAR, GROUDON);
        ChangeForm(REPLAY_SIDE_FAR, KYOGRE);
        SwitchOutAndBack(REPLAY_SIDE_NEAR);
        SwitchOutAndBack(REPLAY_SIDE_FAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectPrimal(REPLAY_POSITION_NEAR, SPECIES_GROUDON_PRIMAL);
        ExpectPrimal(REPLAY_POSITION_FAR, SPECIES_KYOGRE_PRIMAL);
    }
}

REPLAY_TEST("Ultra Necrozma and Complete Zygarde keep their form when they switch out and back, with no mark")
{
    STREAM
    {
        StartSingle(SPECIES_NECROZMA_DUSK_MANE, SPECIES_ZYGARDE_50_POWER_CONSTRUCT);
        ChangeForm(REPLAY_SIDE_NEAR, NECROZMA);
        ChangeForm(REPLAY_SIDE_FAR, ZYGARDE);
        SwitchOutAndBack(REPLAY_SIDE_NEAR);
        SwitchOutAndBack(REPLAY_SIDE_FAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        u32 side;

        EXPECT_EQ(nearMon->species, SPECIES_NECROZMA_ULTRA);
        EXPECT_EQ(farMon->species, SPECIES_ZYGARDE_COMPLETE);
        for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
            EXPECT(gSprites[gBattleStruct->gimmick.indicatorSpriteId[GetBattlerAtPosition(side)]].invisible);
    }
}

// The game never changes a Primal back, in the field or on the bench; the mark goes with the mon.
REPLAY_TEST("The mon that comes in for a Primal has neither its form nor its mark")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        StartSingle(SPECIES_WOBBUFFET, SPECIES_KYOGRE);
        ChangeForm(REPLAY_SIDE_FAR, KYOGRE);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_WOBBUFFET);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_KYOGRE_PRIMAL);
        EXPECT(gSprites[gBattleStruct->gimmick.indicatorSpriteId[battler]].invisible);
    }
}
