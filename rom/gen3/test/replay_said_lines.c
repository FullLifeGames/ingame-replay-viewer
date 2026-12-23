#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "test/battle.h"
#include "test/replay_test.h"
#include "constants/abilities.h"
#include "constants/battle_anim.h"
#include "constants/items.h"
#include "constants/moves.h"
#include "constants/species.h"

// Lines that no tracked battle log plays (#228): Quark Drive's, G-Max Cuddle's, Stockpile's,
// Gravity's and Destiny Knot's. Each has two tests: the pinned game plays the move and prints the
// line, and the interpreter plays the ops the backend writes for it, with the line as
// src/gen3/text words it. The shields of Max Guard and King's Shield are in replay_shield.c.

static void StartBattleOf(u32 nearSpecies, u32 farSpecies)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, nearSpecies, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, farSpecies, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

SINGLE_BATTLE_TEST("Replay: engine: Quark Drive says the terrain's line and the stat's, inside its pop-up")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET) { Speed(2); }
        OPPONENT(SPECIES_IRON_VALIANT) { Ability(ABILITY_QUARK_DRIVE); Speed(1); }
    }
    WHEN
    {
        TURN { MOVE(player, MOVE_ELECTRIC_TERRAIN); }
    }
    SCENE
    {
        ABILITY_POPUP(opponent, ABILITY_QUARK_DRIVE);
        MESSAGE("The Electric Terrain activated the opposing Iron Valiant's Quark Drive!");
        MESSAGE("The opposing Iron Valiant's Attack was heightened!");
    }
}

// The ABILITY show is op 3, the PRINTs ops 5 and 7.
REPLAY_TEST("Quark Drive's two lines each wait a medium wait inside the pop-up")
{
    STREAM
    {
        StartBattleOf(SPECIES_WOBBUFFET, SPECIES_IRON_VALIANT);
        ReplayStream_Ability(REPLAY_SIDE_FAR, ABILITY_QUARK_DRIVE, TRUE);
        ReplayStream_PrintWait(REPLAY_WAIT_MED);
        ReplayStream_Print(COMPOUND_STRING("The Electric Terrain activated the opposing Iron Valiant's Quark Drive!"));
        ReplayStream_PrintWait(REPLAY_WAIT_MED);
        ReplayStream_Print(COMPOUND_STRING("The opposing Iron Valiant's Attack was heightened!"));
        ReplayStream_Ability(REPLAY_SIDE_FAR, ABILITY_QUARK_DRIVE, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ABILITY_POPUP(farMon, ABILITY_QUARK_DRIVE);
        MESSAGE("The Electric Terrain activated the opposing Iron Valiant's Quark Drive!");
        MESSAGE("The opposing Iron Valiant's Attack was heightened!");
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_PrintWait(5), B_WAIT_TIME_MED);
        EXPECT_EQ(ReplayTest_PrintWait(7), B_WAIT_TIME_MED);
    }
}

DOUBLE_BATTLE_TEST("Replay: engine: G-Max Cuddle plays the hearts before the line of the foe in love")
{
    GIVEN
    {
        PLAYER(SPECIES_EEVEE) { Gender(MON_MALE); GigantamaxFactor(TRUE); }
        PLAYER(SPECIES_EEVEE);
        OPPONENT(SPECIES_WOBBUFFET) { Gender(MON_FEMALE); }
        OPPONENT(SPECIES_WOBBUFFET) { Gender(MON_MALE); }
    }
    WHEN
    {
        TURN { MOVE(playerLeft, MOVE_SCRATCH, target: opponentLeft, gimmick: GIMMICK_DYNAMAX); }
    }
    SCENE
    {
        MESSAGE("Eevee used G-Max Cuddle!");
        ANIMATION(ANIM_TYPE_STATUS, B_ANIM_STATUS_INFATUATION, opponentLeft);
        MESSAGE("The opposing Wobbuffet fell in love!");
    }
}

REPLAY_TEST("G-Max Cuddle's hearts play on the foe before its line")
{
    STREAM
    {
        StartBattleOf(SPECIES_EEVEE, SPECIES_WOBBUFFET);
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_G_MAX_CUDDLE);
        ReplayStream_Hp(REPLAY_SIDE_FAR, 60);
        ReplayStream_Anim(REPLAY_SIDE_FAR, REPLAY_ANIM_INFATUATION);
        ReplayStream_Print(COMPOUND_STRING("The opposing Wobbuffet fell in love!"));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        HP_BAR(farMon, hp: 60);
        ANIMATION(ANIM_TYPE_STATUS, B_ANIM_STATUS_INFATUATION, farMon);
        MESSAGE("The opposing Wobbuffet fell in love!");
    }
}

SINGLE_BATTLE_TEST("Replay: engine: Stockpile says its count, and Spit Up the end of its effect")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET) { Speed(1); }
        OPPONENT(SPECIES_WOBBUFFET) { Speed(2); }
    }
    WHEN
    {
        TURN { MOVE(opponent, MOVE_STOCKPILE); }
        TURN { MOVE(opponent, MOVE_SPIT_UP); }
    }
    SCENE
    {
        MESSAGE("The opposing Wobbuffet stockpiled 1!");
        MESSAGE("The opposing Wobbuffet used Spit Up!");
        MESSAGE("The opposing Wobbuffet's stockpiled effect wore off!");
    }
}

REPLAY_TEST("Stockpile's count and the end of its effect print as their lines")
{
    STREAM
    {
        StartBattleOf(SPECIES_WOBBUFFET, SPECIES_WOBBUFFET);
        ReplayStream_Print(COMPOUND_STRING("The opposing Wobbuffet stockpiled 1!"));
        ReplayStream_Print(COMPOUND_STRING("The opposing Wobbuffet's stockpiled effect wore off!"));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        MESSAGE("The opposing Wobbuffet stockpiled 1!");
        MESSAGE("The opposing Wobbuffet's stockpiled effect wore off!");
    }
}

SINGLE_BATTLE_TEST("Replay: engine: Gravity brings down a Fly user with its line, and ends with another")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET) { Speed(2); }
        OPPONENT(SPECIES_WOBBUFFET) { Speed(1); }
    }
    WHEN
    {
        TURN { MOVE(opponent, MOVE_FLY); }
        TURN { MOVE(player, MOVE_GRAVITY); SKIP_TURN(opponent); }
        TURN { }
        TURN { }
        TURN { }
        TURN { }
    }
    SCENE
    {
        MESSAGE("Gravity intensified!");
        MESSAGE("The opposing Wobbuffet fell from the sky due to the gravity!");
        MESSAGE("Gravity returned to normal!");
    }
}

REPLAY_TEST("Gravity's lines print around the Fly user it brings down")
{
    STREAM
    {
        StartBattleOf(SPECIES_WOBBUFFET, SPECIES_WOBBUFFET);
        ReplayStream_Print(COMPOUND_STRING("Gravity intensified!"));
        ReplayStream_Print(COMPOUND_STRING("The opposing Wobbuffet fell from the sky due to the gravity!"));
        ReplayStream_ShowMon(REPLAY_SIDE_FAR);
        ReplayStream_Print(COMPOUND_STRING("Gravity returned to normal!"));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        MESSAGE("Gravity intensified!");
        MESSAGE("The opposing Wobbuffet fell from the sky due to the gravity!");
        MESSAGE("Gravity returned to normal!");
    }
}

SINGLE_BATTLE_TEST("Replay: engine: a Destiny Knot plays its holder's item animation before the line")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET) { Gender(MON_MALE); }
        OPPONENT(SPECIES_WOBBUFFET) { Gender(MON_FEMALE); Item(ITEM_DESTINY_KNOT); }
    }
    WHEN
    {
        TURN { MOVE(player, MOVE_ATTRACT); }
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_HELD_ITEM_EFFECT, opponent);
        MESSAGE("Wobbuffet fell in love because of the Destiny Knot!");
        ANIMATION(ANIM_TYPE_STATUS, B_ANIM_STATUS_INFATUATION, player);
    }
}

REPLAY_TEST("Destiny Knot's pop-up, item animation, line and hearts play in order")
{
    STREAM
    {
        StartBattleOf(SPECIES_WOBBUFFET, SPECIES_WOBBUFFET);
        ReplayStream_ItemPopUp(REPLAY_SIDE_NEAR, ITEM_DESTINY_KNOT);
        ReplayStream_Anim(REPLAY_SIDE_FAR, REPLAY_ANIM_HELD_ITEM_EFFECT);
        ReplayStream_Print(COMPOUND_STRING("Wobbuffet fell in love because of the Destiny Knot!"));
        ReplayStream_Anim(REPLAY_SIDE_NEAR, REPLAY_ANIM_INFATUATION);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_HELD_ITEM_EFFECT, farMon);
        MESSAGE("Wobbuffet fell in love because of the Destiny Knot!");
        ANIMATION(ANIM_TYPE_STATUS, B_ANIM_STATUS_INFATUATION, nearMon);
    }
}
