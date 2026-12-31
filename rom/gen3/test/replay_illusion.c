#include "global.h"
#include "battle.h"
#include "battle_gimmick.h"
#include "battle_interface.h"
#include "battle_terastal.h"
#include "battle_util.h"
#include "graphics.h"
#include "palette.h"
#include "pokemon.h"
#include "sprite.h"
#include "test/battle.h"
#include "test/replay_test.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/rgb.h"
#include "constants/species.h"

// Illusion (#98, #146): the stream plays the battle log's disguise by its party slot, and the
// battle log's end of it as ILLUSION_OFF, which puts the real mon's party slot at the position and
// morphs the sprite in place, as BattleScript_IllusionOff does. The game's own Illusion would pick
// a disguise of its own, the last alive party member (GetIllusionMonPartyId), so the mon a
// SEND_OUT or a SWITCH_IN puts on the field has it off. Zoroark's one ability is Illusion, and the
// mon behind it in the party would be its disguise.

// The game's own end of a disguise. TryHandleLaunchBattleTableAnimation turns the Illusion state
// off before B_ANIM_ILLUSION_OFF starts, and its AnimTask_TransformMon draws the species of the
// battler's party mon (HandleSpeciesGfxDataChange), so the morph reads no Illusion state: it plays
// the same from the ROM's, which stays off. updatenick then names the party mon, as
// GetIllusionMonPtr gives no disguise. Headless tests skip the animation unless FORCE_MOVE_ANIM is
// set.
SINGLE_BATTLE_TEST("Replay: engine: Illusion's end morphs the sprite into the party mon with the state off")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_PLAYER_LEFT);

    FORCE_MOVE_ANIM(TRUE);
    GIVEN
    {
        PLAYER(SPECIES_ZOROARK);
        PLAYER(SPECIES_WYNAUT);
        OPPONENT(SPECIES_WOBBUFFET);
    }
    WHEN
    {
        TURN { MOVE(opponent, MOVE_SCRATCH); }
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, MOVE_SCRATCH, opponent);
        HP_BAR(player);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_ILLUSION_OFF, player);
        MESSAGE("Zoroark's illusion wore off!");
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT_EQ(gBattleStruct->illusion[battler].state, ILLUSION_OFF);
        EXPECT(GetIllusionMonPtr(battler) == NULL);
        EXPECT_EQ(gBattleSpritesDataPtr->battlerData[battler].transformSpecies, SPECIES_ZOROARK);
    }
}

// Latios near in slot 0, the disguise, with Zoroark behind it in slot 1; Wobbuffet far.
static void StartZoroarkAsLatios(void)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_LATIOS, 100);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_ZOROARK, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

// The morph draws the party mon's species in a headless test once FORCE_MOVE_ANIM plays it.
REPLAY_TEST("ILLUSION_OFF puts the real mon in place with B_ANIM_ILLUSION_OFF and its name")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_PLAYER_LEFT);

    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartZoroarkAsLatios();
        ReplayStream_Hp(REPLAY_SIDE_NEAR, 40);
        ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 1);
        ReplayStream_Print(COMPOUND_STRING("Zoroark's illusion wore off!"));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_ILLUSION_OFF, nearMon);
        MESSAGE("Zoroark's illusion wore off!");
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT_EQ(gBattlerPartyIndexes[battler], 1);
        EXPECT_EQ(nearMon->species, SPECIES_ZOROARK);
        EXPECT_EQ(nearMon->hp, 40);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_PLAYER][1], MON_DATA_HP), 40);
        EXPECT_EQ(gBattleSpritesDataPtr->battlerData[battler].transformSpecies, SPECIES_ZOROARK);
        EXPECT_EQ(gBattleStruct->illusion[battler].state, ILLUSION_OFF);
        EXPECT(GetIllusionMonPtr(battler) == NULL);
    }
}

// One mon in the game: the real mon keeps what the disguise had on the field.
REPLAY_TEST("ILLUSION_OFF keeps the status, the stat stages and the substitute of the disguise")
{
    u32 battler = GetBattlerAtPosition(B_POSITION_PLAYER_LEFT);

    STREAM
    {
        StartZoroarkAsLatios();
        ReplayStream_Status(REPLAY_SIDE_NEAR, 0, REPLAY_STATUS_PAR);
        ReplayStream_Stat(REPLAY_SIDE_NEAR, REPLAY_STAT_ATK, 2, REPLAY_ARROWS_ONE);
        ReplayStream_Volatile(REPLAY_SIDE_NEAR, REPLAY_VOLATILE_SUBSTITUTE, TRUE);
        ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 1);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(nearMon->species, SPECIES_ZOROARK);
        EXPECT_EQ(nearMon->status1, STATUS1_PARALYSIS);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_PLAYER][1], MON_DATA_STATUS), STATUS1_PARALYSIS);
        EXPECT_EQ(nearMon->statStages[STAT_ATK], DEFAULT_STAT_STAGE + 2);
        EXPECT(nearMon->volatiles.substitute);
        EXPECT_EQ(gBattlerPartyIndexes[battler], 1);
    }
}

// BattleScript_IllusionOff swaps a substitute away before the morph and back after it.
REPLAY_TEST("ILLUSION_OFF behind a substitute swaps it away for the morph and back")
{
    STREAM
    {
        StartZoroarkAsLatios();
        ReplayStream_Volatile(REPLAY_SIDE_NEAR, REPLAY_VOLATILE_SUBSTITUTE, TRUE);
        ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 1);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_SWAP_FROM_SUBSTITUTE, nearMon);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_ILLUSION_OFF, nearMon);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_SWAP_TO_SUBSTITUTE, nearMon);
    }
}

// A double where Zoroark came in on the far left as the Zapdos on the far right: both positions
// hold Zapdos's party slot until ILLUSION_OFF moves the left one to Zoroark's.
REPLAY_TEST("ILLUSION_OFF moves a disguise of the ally beside it to its own party slot")
{
    u32 left = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);
    u32 right = GetBattlerAtPosition(B_POSITION_OPPONENT_RIGHT);

    STREAM
    {
        ReplayStream_Double();
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_WOBBUFFET, 100);
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
        ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_SKARMORY, 100);
        ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_ZAPDOS, 100);
        ReplayStream_Mon(REPLAY_SIDE_FAR, 2, SPECIES_ZOROARK, 100);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_Withdraw(REPLAY_POSITION_FAR);
        ReplayStream_SwitchIn(REPLAY_POSITION_FAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_Hp(REPLAY_POSITION_FAR, 50);
        ReplayStream_IllusionOff(REPLAY_POSITION_FAR, 2);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(gBattlerPartyIndexes[left], 2);
        EXPECT_EQ(gBattleMons[left].species, SPECIES_ZOROARK);
        EXPECT_EQ(gBattleMons[left].hp, 50);
        EXPECT_EQ(gBattlerPartyIndexes[right], 1);
        EXPECT_EQ(gBattleMons[right].species, SPECIES_ZAPDOS);
        EXPECT_EQ(gBattleMons[right].hp, 100);
    }
}

REPLAY_TEST("A lead with Illusion that a SEND_OUT puts on the field shows no disguise")
{
    u32 nearBattler = GetBattlerAtPosition(B_POSITION_PLAYER_LEFT);

    STREAM
    {
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_ZOROARK, 100);
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_STARMIE, 100);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(nearMon->species, SPECIES_ZOROARK);
        EXPECT_EQ(gBattleStruct->illusion[nearBattler].state, ILLUSION_OFF);
        EXPECT(GetIllusionMonPtr(nearBattler) == NULL);
    }
}

REPLAY_TEST("A mon with Illusion that a SWITCH_IN puts on the field shows no disguise")
{
    u32 farBattler = GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT);

    STREAM
    {
        ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_SKARMORY, 100);
        ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_ZOROARK, 100);
        ReplayStream_Mon(REPLAY_SIDE_FAR, 2, SPECIES_BLISSEY, 100);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_ZOROARK);
        EXPECT_EQ(gBattleStruct->illusion[farBattler].state, ILLUSION_OFF);
        EXPECT(GetIllusionMonPtr(farBattler) == NULL);
    }
}

// #198: the redraw of the healthbox clears its name row and prints it again, so a redraw on a frame
// that shows the box can show half a name (D10 of #146, replay_forms.c). ILLUSION_OFF hides the box
// for one frame after its last animation and redraws it then. Zoroark behind a Latios on either
// side: ops 0 to 2 send out, then the near end is op 3, the far SUBSTITUTE op 4 and its end op 5.
#define NEAR_OFF_OP 3
#define FAR_OFF_OP  5

static void PlayBothIllusionsOff(void)
{
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_LATIOS, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_ZOROARK, 100);
    StartZoroarkAsLatios();
    ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 1);
    ReplayStream_Volatile(REPLAY_SIDE_FAR, REPLAY_VOLATILE_SUBSTITUTE, TRUE);
    ReplayStream_IllusionOff(REPLAY_SIDE_FAR, 1);
}

REPLAY_TEST("ILLUSION_OFF redraws the healthbox on a frame that hides it")
{
    STREAM
    {
        ReplayTest_WatchHealthboxes();
        PlayBothIllusionsOff();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(NEAR_OFF_OP, REPLAY_SIDE_NEAR));
        EXPECT(!ReplayTest_HealthboxDrawnWhileShown(FAR_OFF_OP, REPLAY_SIDE_FAR));
        EXPECT(ReplayTest_HealthboxDrawnWhileHidden(NEAR_OFF_OP, REPLAY_SIDE_NEAR));
        EXPECT(ReplayTest_HealthboxDrawnWhileHidden(FAR_OFF_OP, REPLAY_SIDE_FAR));
        EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(NEAR_OFF_OP, REPLAY_SIDE_NEAR), 1);
        EXPECT_EQ(ReplayTest_HealthboxHiddenFrames(FAR_OFF_OP, REPLAY_SIDE_FAR), 1);
    }
}

REPLAY_TEST("The healthboxes show the real mons after ILLUSION_OFF")
{
    STREAM
    {
        PlayBothIllusionsOff();
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        u32 side;

        EXPECT_EQ(nearMon->species, SPECIES_ZOROARK);
        EXPECT_EQ(farMon->species, SPECIES_ZOROARK);
        for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
        {
            EXPECT(!gSprites[gHealthboxSpriteIds[GetBattlerAtPosition(side)]].invisible);
            EXPECT(ReplayTest_IsHealthboxCurrent(side));
        }
    }
}

// A Dynamax or a Tera that Zoroark takes in its disguise (#240). Showdown ends a disguise at neither.
// The game keeps the gimmick with the party slot, and the disguise plays by the copied mon's, so
// ILLUSION_OFF moves it to Zoroark's: Latios in slot 0 is left with none and Zoroark in slot 1 has it.
static u32 SlotGimmick(u32 side, u32 slot)
{
    return gBattleStruct->gimmick.activeGimmick[GetBattlerTrainer(GetBattlerAtPosition(side))][slot];
}

REPLAY_TEST("ILLUSION_OFF moves the Dynamax of the disguise to the real mon's party slot")
{
    STREAM
    {
        StartZoroarkAsLatios();
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 1);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_NEAR, 0), GIMMICK_NONE);
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_NEAR, 1), GIMMICK_DYNAMAX);
        EXPECT(ReplayTest_ShowsIndicator(GetBattlerAtPosition(REPLAY_SIDE_NEAR), TAG_MISC_INDICATOR_PAL));
    }
}

REPLAY_TEST("The copied mon enters with no Dynamax after the one its disguise took has ended")
{
    u32 battler = GetBattlerAtPosition(REPLAY_SIDE_NEAR);

    STREAM
    {
        StartZoroarkAsLatios();
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 1);
        ReplayStream_DynamaxEnd(REPLAY_SIDE_NEAR);
        ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_NEAR, 0), GIMMICK_NONE);
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_NEAR, 1), GIMMICK_NONE);
        EXPECT_EQ(nearMon->species, SPECIES_LATIOS);
        EXPECT(ReplayTest_IsPaletteBlended(battler, 0, RGB_BLACK));
        EXPECT(!ReplayTest_ShowsIndicator(battler, TAG_MISC_INDICATOR_PAL));
    }
}

REPLAY_TEST("ILLUSION_OFF after the disguise's Dynamax has ended gives the real mon none")
{
    STREAM
    {
        StartZoroarkAsLatios();
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_DynamaxEnd(REPLAY_SIDE_NEAR);
        ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 1);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_NEAR, 0), GIMMICK_NONE);
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_NEAR, 1), GIMMICK_NONE);
    }
}

REPLAY_TEST("ILLUSION_OFF moves the Tera of the disguise and its type to the real mon")
{
    u32 battler = GetBattlerAtPosition(REPLAY_SIDE_NEAR);

    STREAM
    {
        FORCE_MOVE_ANIM(TRUE); // the morph loads the real mon's palette
        StartZoroarkAsLatios();
        ReplayStream_Tera(REPLAY_SIDE_NEAR, TYPE_FAIRY);
        ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 1);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        EXPECT(ReplayTest_IsPaletteBlended(battler, 8, GetTeraTypeRGB(TYPE_FAIRY)));
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_NEAR, 0), GIMMICK_NONE);
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_NEAR, 1), GIMMICK_TERA);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_PLAYER][1], MON_DATA_TERA_TYPE), TYPE_FAIRY);
        EXPECT(ReplayTest_ShowsIndicator(battler, TAG_TERA_INDICATOR_PAL));
    }
}

// The tint goes on the mon before the doll swaps back, so the doll is drawn in its own colors, as
// BattleLoadSubstituteOrMonSpriteGfx draws it for any mon.
REPLAY_TEST("ILLUSION_OFF behind a substitute leaves the doll of a Terastallized mon untinted")
{
    u32 battler = GetBattlerAtPosition(REPLAY_SIDE_NEAR);

    STREAM
    {
        FORCE_MOVE_ANIM(TRUE);
        StartZoroarkAsLatios();
        ReplayStream_Volatile(REPLAY_SIDE_NEAR, REPLAY_VOLATILE_SUBSTITUTE, TRUE);
        ReplayStream_Tera(REPLAY_SIDE_NEAR, TYPE_FAIRY);
        ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 1);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        FORCE_MOVE_ANIM(FALSE);
        for (u32 i = 0; i < 16; i++)
            EXPECT_EQ(gPlttBufferUnfaded[OBJ_PLTT_ID(battler) + i], gBattleAnimSpritePal_Substitute[i]);
    }
}

// Latios Terastallized itself, and Zoroark comes in disguised as it later: the Tera stays Latios's.
REPLAY_TEST("ILLUSION_OFF leaves the copied mon the Tera it took on an earlier visit")
{
    STREAM
    {
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 2, SPECIES_STARMIE, 100);
        StartZoroarkAsLatios();
        ReplayStream_Tera(REPLAY_SIDE_NEAR, TYPE_FAIRY);
        ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 2, 100, REPLAY_STATUS_NONE);
        ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 1);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_NEAR, 0), GIMMICK_TERA);
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_NEAR, 1), GIMMICK_NONE);
    }
}

// Zapdos at the far right in slot 1 and Zoroark disguised as it at the far left; Zoroark's own slot is 2.
static void StartZoroarkBesideZapdos(void)
{
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_SKARMORY, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_ZAPDOS, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 2, SPECIES_ZOROARK, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(REPLAY_POSITION_FAR);
    ReplayStream_SwitchIn(REPLAY_POSITION_FAR, 1, 100, REPLAY_STATUS_NONE);
}

REPLAY_TEST("Double: ILLUSION_OFF leaves the mon beside it the Dynamax that mon took")
{
    STREAM
    {
        StartZoroarkBesideZapdos();
        ReplayStream_Dynamax(REPLAY_POSITION_FAR_RIGHT);
        ReplayStream_IllusionOff(REPLAY_POSITION_FAR, 2);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_FAR, 1), GIMMICK_DYNAMAX);
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_FAR, 2), GIMMICK_NONE);
    }
}

REPLAY_TEST("Double: ILLUSION_OFF takes the disguise's Dynamax from the mon beside it")
{
    STREAM
    {
        StartZoroarkBesideZapdos();
        ReplayStream_Dynamax(REPLAY_POSITION_FAR);
        ReplayStream_IllusionOff(REPLAY_POSITION_FAR, 2);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_FAR, 1), GIMMICK_NONE);
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_FAR, 2), GIMMICK_DYNAMAX);
    }
}

REPLAY_TEST("Double: the Tera of a disguise goes with it through Ally Switch to ILLUSION_OFF")
{
    STREAM
    {
        StartZoroarkBesideZapdos();
        ReplayStream_Tera(REPLAY_POSITION_FAR, TYPE_FAIRY);
        ReplayStream_Move(REPLAY_POSITION_FAR_RIGHT, REPLAY_POSITION_FAR_RIGHT, MOVE_ALLY_SWITCH);
        ReplayStream_IllusionOff(REPLAY_POSITION_FAR_RIGHT, 2);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(gBattlerPartyIndexes[REPLAY_POSITION_FAR], 1);
        EXPECT_EQ(gBattlerPartyIndexes[REPLAY_POSITION_FAR_RIGHT], 2);
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_FAR, 1), GIMMICK_NONE);
        EXPECT_EQ(SlotGimmick(REPLAY_SIDE_FAR, 2), GIMMICK_TERA);
    }
}

// A faint ends the gimmick of its mon (#271), and no other: the one that stays on the shared slot
// keeps what it took itself.
REPLAY_TEST("Double: the faint of a disguise leaves the mon beside it the Dynamax that mon took")
{
    STREAM
    {
        StartZoroarkBesideZapdos();
        ReplayStream_Dynamax(REPLAY_POSITION_FAR_RIGHT);
        ReplayStream_Hp(REPLAY_POSITION_FAR, 0);
        ReplayStream_Faint(REPLAY_POSITION_FAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { EXPECT_EQ(SlotGimmick(REPLAY_SIDE_FAR, 1), GIMMICK_DYNAMAX); }
}

REPLAY_TEST("Double: the faint of a Dynamaxed disguise takes its Dynamax from the mon beside it")
{
    STREAM
    {
        StartZoroarkBesideZapdos();
        ReplayStream_Dynamax(REPLAY_POSITION_FAR);
        ReplayStream_Hp(REPLAY_POSITION_FAR, 0);
        ReplayStream_Faint(REPLAY_POSITION_FAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { EXPECT_EQ(SlotGimmick(REPLAY_SIDE_FAR, 1), GIMMICK_NONE); }
}
