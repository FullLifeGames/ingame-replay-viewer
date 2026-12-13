#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "pokemon.h"
#include "test/replay_test.h"
#include "constants/abilities.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/items.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/species.h"

// A mon's state (#6): STATUS sets the party's status and the icon of a mon on the field, STAT
// changes the stages and plays the stat arrows, ANIM plays a general, a status or a volatile
// animation, ITEM sets the held item.

// Gyarados near and Skarmory far on the field, Blissey behind Skarmory.
static void StartGyaradosVsSkarmory(void)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_GYARADOS, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_SKARMORY, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_BLISSEY, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

static u32 LastBattleAnimArg(void)
{
    return gBattleSpritesDataPtr->animationData->animArg;
}

REPLAY_TEST("Toxic: the poison animation, then the bad poison icon")
{
    STREAM
    {
        StartGyaradosVsSkarmory();
        ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_TOXIC);
        ReplayStream_Anim(REPLAY_SIDE_FAR, REPLAY_ANIM_STATUS_PSN);
        ReplayStream_Status(REPLAY_SIDE_FAR, 0, REPLAY_STATUS_TOX);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, MOVE_TOXIC, nearMon, target: farMon);
        ANIMATION(ANIM_TYPE_STATUS, B_ANIM_STATUS_PSN, farMon);
        STATUS_ICON(farMon, badPoison: TRUE);
    }
    THEN
    {
        EXPECT_EQ(farMon->status1, STATUS1_TOXIC_POISON);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_STATUS), STATUS1_TOXIC_POISON);
    }
}

REPLAY_TEST("Status on a benched mon sets its party status and shows no icon")
{
    STREAM
    {
        StartGyaradosVsSkarmory();
        ReplayStream_Status(REPLAY_SIDE_FAR, 1, REPLAY_STATUS_PAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        NONE_OF
        {
            STATUS_ICON(farMon, none: TRUE);
            STATUS_ICON(farMon, paralysis: TRUE);
        }
    }
    THEN
    {
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][1], MON_DATA_STATUS), STATUS1_PARALYSIS);
        EXPECT_EQ(farMon->status1, 0);
    }
}

REPLAY_TEST("Dragon Dance: one stat arrow animation for two stages up")
{
    STREAM
    {
        StartGyaradosVsSkarmory();
        ReplayStream_Stat(REPLAY_SIDE_NEAR, REPLAY_STAT_ATK, 1, REPLAY_ARROWS_SEVERAL);
        ReplayStream_Stat(REPLAY_SIDE_NEAR, REPLAY_STAT_SPE, 1, REPLAY_ARROWS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_STATS_CHANGE, nearMon);
        NOT ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_STATS_CHANGE);
    }
    THEN
    {
        EXPECT_EQ(nearMon->statStages[STAT_ATK], DEFAULT_STAT_STAGE + 1);
        EXPECT_EQ(nearMon->statStages[STAT_SPEED], DEFAULT_STAT_STAGE + 1);
        EXPECT_EQ(LastBattleAnimArg(), STAT_ANIM_MULTIPLE_PLUS1);
    }
}

REPLAY_TEST("Intimidate: Attack falls one stage with the arrows of one stat")
{
    STREAM
    {
        StartGyaradosVsSkarmory();
        ReplayStream_Stat(REPLAY_SIDE_FAR, REPLAY_STAT_ATK, -1, REPLAY_ARROWS_ONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_STATS_CHANGE, farMon);
    }
    THEN
    {
        EXPECT_EQ(farMon->statStages[STAT_ATK], DEFAULT_STAT_STAGE - 1);
        EXPECT_EQ(LastBattleAnimArg(), STAT_ATK + STAT_ANIM_MINUS1);
    }
}

REPLAY_TEST("Stages of two or more pick the sharp arrows and keep to 0 to 12")
{
    STREAM
    {
        StartGyaradosVsSkarmory();
        ReplayStream_Stat(REPLAY_SIDE_FAR, REPLAY_STAT_EVASION, -12, REPLAY_ARROWS_NONE);
        ReplayStream_Stat(REPLAY_SIDE_NEAR, REPLAY_STAT_SPE, 12, REPLAY_ARROWS_NONE);
        ReplayStream_Stat(REPLAY_SIDE_NEAR, REPLAY_STAT_DEF, 2, REPLAY_ARROWS_ONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_STATS_CHANGE, nearMon);
    }
    THEN
    {
        EXPECT_EQ(farMon->statStages[STAT_EVASION], MIN_STAT_STAGE);
        EXPECT_EQ(nearMon->statStages[STAT_SPEED], MAX_STAT_STAGE);
        EXPECT_EQ(nearMon->statStages[STAT_DEF], DEFAULT_STAT_STAGE + 2);
        EXPECT_EQ(LastBattleAnimArg(), STAT_DEF + STAT_ANIM_PLUS2);
    }
}

// The engine prints "won't go any higher" and plays no arrows for a stat that cannot change.
REPLAY_TEST("A STAT of 0 stages plays no arrows")
{
    STREAM
    {
        StartGyaradosVsSkarmory();
        ReplayStream_Stat(REPLAY_SIDE_NEAR, REPLAY_STAT_ATK, 0, REPLAY_ARROWS_ONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        NOT ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_STATS_CHANGE);
    }
    THEN
    {
        EXPECT_EQ(nearMon->statStages[STAT_ATK], DEFAULT_STAT_STAGE);
    }
}

REPLAY_TEST("ANIM HELD_ITEM_EFFECT plays the held item animation")
{
    STREAM
    {
        StartGyaradosVsSkarmory();
        ReplayStream_Anim(REPLAY_SIDE_NEAR, REPLAY_ANIM_HELD_ITEM_EFFECT);
        ReplayStream_Anim(REPLAY_SIDE_FAR, REPLAY_ANIM_SANDSTORM_CONTINUES);
        ReplayStream_Anim(REPLAY_SIDE_NEAR, REPLAY_ANIM_STATUS_SLP);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_HELD_ITEM_EFFECT, nearMon);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_SANDSTORM_CONTINUES, farMon);
        ANIMATION(ANIM_TYPE_STATUS, B_ANIM_STATUS_SLP, nearMon);
    }
}

// BattleScript_MoveUsedIsInLove (#146): the line, then volatileanimation BS_ATTACKER,
// VOLATILE_INFATUATION, the hearts of B_ANIM_STATUS_INFATUATION on the one in love. The move
// Attract's own "fell in love!" plays none.
SINGLE_BATTLE_TEST("Replay: engine: Attract's line each turn comes before the hearts")
{
    GIVEN
    {
        PLAYER(SPECIES_NIDOQUEEN) { Speed(2); Moves(MOVE_ATTRACT); }
        OPPONENT(SPECIES_NIDOKING) { Speed(1); Moves(MOVE_CELEBRATE); }
    }
    WHEN
    {
        TURN { MOVE(player, MOVE_ATTRACT); MOVE(opponent, MOVE_CELEBRATE); }
    }
    SCENE
    {
        MESSAGE("The opposing Nidoking fell in love!");
        NONE_OF { ANIMATION(ANIM_TYPE_STATUS, B_ANIM_STATUS_INFATUATION, opponent); }
        MESSAGE("The opposing Nidoking is in love with Nidoqueen!");
        ANIMATION(ANIM_TYPE_STATUS, B_ANIM_STATUS_INFATUATION, opponent);
    }
}

REPLAY_TEST("ANIM infatuation plays the hearts, the volatile status animation")
{
    STREAM
    {
        StartGyaradosVsSkarmory();
        ReplayStream_Print(COMPOUND_STRING("The opposing Skarmory is in love with Gyarados!"));
        ReplayStream_Anim(REPLAY_SIDE_FAR, REPLAY_ANIM_INFATUATION);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        MESSAGE("The opposing Skarmory is in love with Gyarados!");
        ANIMATION(ANIM_TYPE_STATUS, B_ANIM_STATUS_INFATUATION, farMon);
    }
}

// BattleScript_MoveUsedIsConfused (#198): the line, then volatileanimation BS_ATTACKER,
// VOLATILE_CONFUSION, B_ANIM_STATUS_CONFUSION on the confused mon.
SINGLE_BATTLE_TEST("Replay: engine: the confusion's line each turn comes before its animation")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET) { Speed(2); }
        OPPONENT(SPECIES_WOBBUFFET) { Speed(1); }
    }
    WHEN
    {
        TURN { MOVE(player, MOVE_TEETER_DANCE); MOVE(opponent, MOVE_CELEBRATE); }
        TURN { MOVE(player, MOVE_CELEBRATE); MOVE(opponent, MOVE_CELEBRATE); }
    }
    SCENE
    {
        MESSAGE("The opposing Wobbuffet became confused!");
        MESSAGE("The opposing Wobbuffet is confused!");
        ANIMATION(ANIM_TYPE_STATUS, B_ANIM_STATUS_CONFUSION, opponent);
    }
}

// BattleScript_ConfusionAfterRampage (#198): volatileanimation first, then the fatigue line.
SINGLE_BATTLE_TEST("Replay: engine: a rampage's fatigue animation comes before its line")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET);
        OPPONENT(SPECIES_WOBBUFFET);
    }
    WHEN
    {
        TURN { MOVE(opponent, MOVE_PETAL_DANCE); }
        TURN { MOVE(opponent, MOVE_PETAL_DANCE); }
        TURN { MOVE(opponent, MOVE_PETAL_DANCE); }
        TURN { MOVE(opponent, MOVE_PETAL_DANCE); }
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_STATUS, B_ANIM_STATUS_CONFUSION, opponent);
        MESSAGE("The opposing Wobbuffet became confused due to fatigue!");
    }
}

REPLAY_TEST("ANIM confusion plays the confusion animation, the volatile status animation")
{
    STREAM
    {
        StartGyaradosVsSkarmory();
        ReplayStream_Print(COMPOUND_STRING("The opposing Skarmory is confused!"));
        ReplayStream_Anim(REPLAY_SIDE_FAR, REPLAY_ANIM_CONFUSION);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        MESSAGE("The opposing Skarmory is confused!");
        ANIMATION(ANIM_TYPE_STATUS, B_ANIM_STATUS_CONFUSION, farMon);
    }
}

REPLAY_TEST("ITEM sets the held item of the party mon and of the mon on the field")
{
    STREAM
    {
        StartGyaradosVsSkarmory();
        ReplayStream_Item(REPLAY_SIDE_NEAR, 0, ITEM_LEFTOVERS);
        ReplayStream_Item(REPLAY_SIDE_FAR, 1, ITEM_CHOICE_BAND);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(nearMon->item, ITEM_LEFTOVERS);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_PLAYER][0], MON_DATA_HELD_ITEM), ITEM_LEFTOVERS);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][1], MON_DATA_HELD_ITEM), ITEM_CHOICE_BAND);
        EXPECT_EQ(farMon->item, ITEM_NONE);
    }
}

// Gyarados near and Castform far on the field, Blissey behind Castform.
static void StartGyaradosVsCastform(void)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_GYARADOS, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_CASTFORM, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_BLISSEY, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

static u32 GetFarTransformSpecies(void)
{
    return gBattleSpritesDataPtr->battlerData[GetBattlerAtPosition(B_POSITION_OPPONENT_LEFT)].transformSpecies;
}

// Forecast in sun, as BattleScript_BattlerFormChangeWithString plays it: the pop-up, flushtextbox,
// the change with B_ANIM_FORM_CHANGE, then STRINGID_PKMNTRANSFORMED.
REPLAY_TEST("FORM_CHANGE turns Castform into its Sunny form with the form change animation")
{
    STREAM
    {
        StartGyaradosVsCastform();
        ReplayStream_Ability(REPLAY_SIDE_FAR, ABILITY_FORECAST, TRUE);
        ReplayStream_FlushTextBox();
        ReplayStream_FormChange(REPLAY_SIDE_FAR, SPECIES_CASTFORM_SUNNY);
        ReplayStream_Print(COMPOUND_STRING("The opposing Castform transformed!"));
        ReplayStream_Ability(REPLAY_SIDE_FAR, ABILITY_FORECAST, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ABILITY_POPUP(farMon, ABILITY_FORECAST);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, farMon);
        MESSAGE("The opposing Castform transformed!");
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_CASTFORM_SUNNY);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_CASTFORM_SUNNY);
        EXPECT_EQ(GetFarTransformSpecies(), SPECIES_CASTFORM_SUNNY);
    }
}

// The weather ends: Forecast turns Castform back with the same op.
REPLAY_TEST("FORM_CHANGE turns Castform back into its base form")
{
    STREAM
    {
        StartGyaradosVsCastform();
        ReplayStream_FormChange(REPLAY_SIDE_FAR, SPECIES_CASTFORM_SUNNY);
        ReplayStream_FormChange(REPLAY_SIDE_FAR, SPECIES_CASTFORM);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, farMon);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, farMon);
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_CASTFORM);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_CASTFORM);
        EXPECT_EQ(GetFarTransformSpecies(), SPECIES_CASTFORM);
    }
}

// Showdown logs no change back when Castform leaves the field; the game's Castform enters in the
// form of its party mon, which SWITCH_IN takes from the stream's team table.
REPLAY_TEST("SWITCH_IN brings a mon back in the species of its team table after a FORM_CHANGE")
{
    STREAM
    {
        StartGyaradosVsCastform();
        ReplayStream_FormChange(REPLAY_SIDE_FAR, SPECIES_CASTFORM_SUNNY);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE);
        ReplayStream_Withdraw(REPLAY_SIDE_FAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(farMon->species, SPECIES_CASTFORM);
        EXPECT_EQ(GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES), SPECIES_CASTFORM);
        EXPECT_EQ(GetFarTransformSpecies(), SPECIES_NONE);
    }
}
