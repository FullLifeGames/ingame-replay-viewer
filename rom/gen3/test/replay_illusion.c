#include "global.h"
#include "battle.h"
#include "battle_util.h"
#include "pokemon.h"
#include "sprite.h"
#include "test/battle.h"
#include "test/replay_test.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/moves.h"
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
