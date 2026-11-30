#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "test/replay_test.h"
#include "constants/abilities.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/items.h"
#include "constants/moves.h"
#include "constants/species.h"

// Pop-ups as the game times them (#134). BattleScript_HangedOnMsg shows the Focus Sash's pop-up
// (BattleScript_ItemPopUp_Target), plays B_ANIM_HANGED_ON, prints its line and removes the item;
// BattleScript_QuickClawActivation shows the Quick Claw's pop-up, plays B_ANIM_HELD_ITEM_EFFECT and
// prints its line before the move. PAUSE is a battle script's pause (Cmd_pause): the scripts of
// some ability pop-ups wait before showabilitypopup, B_WAIT_TIME_SHORT in
// BattleScript_WeatherAbilityActivates and B_WAIT_TIME_SHORTEST in BattleScript_ProteanActivates.

// nearSpecies near and Tyranitar far, both on the field. StartBattle writes ops 0 to 2.
static void StartBattle(u32 nearSpecies)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, nearSpecies, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, SPECIES_TYRANITAR, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

REPLAY_TEST("Focus Sash: the item pop-up, the hang-on animation, then its line")
{
    STREAM
    {
        StartBattle(SPECIES_EXCADRILL);
        ReplayStream_Item(REPLAY_SIDE_FAR, 0, ITEM_FOCUS_SASH);
        ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_EARTHQUAKE);
        ReplayStream_Hit(REPLAY_SIDE_FAR, REPLAY_EFFECTIVENESS_SUPER);
        ReplayStream_Hp(REPLAY_SIDE_FAR, 1);
        ReplayStream_ItemPopUp(REPLAY_SIDE_FAR, ITEM_FOCUS_SASH);
        ReplayStream_Anim(REPLAY_SIDE_FAR, REPLAY_ANIM_HANGED_ON);
        ReplayStream_Print(COMPOUND_STRING("The opposing Tyranitar hung on using its Focus Sash!"));
        ReplayStream_Item(REPLAY_SIDE_FAR, 0, ITEM_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        HP_BAR(farMon, hp: 1);
        ITEM_POPUP(farMon, ITEM_FOCUS_SASH);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_HANGED_ON, farMon);
        MESSAGE("The opposing Tyranitar hung on using its Focus Sash!");
    }
    THEN
    {
        EXPECT_EQ(farMon->hp, 1);
        EXPECT_EQ(farMon->item, ITEM_NONE);
    }
}

// A pin (#134 D6): the ops of #16 already play the game's Quick Claw.
REPLAY_TEST("Quick Claw: the item pop-up and the held item animation before its line")
{
    STREAM
    {
        StartBattle(SPECIES_EXCADRILL);
        ReplayStream_ItemPopUp(REPLAY_SIDE_FAR, ITEM_QUICK_CLAW);
        ReplayStream_Anim(REPLAY_SIDE_FAR, REPLAY_ANIM_HELD_ITEM_EFFECT);
        ReplayStream_Print(COMPOUND_STRING("The opposing Tyranitar can act faster than normal, thanks to its Quick Claw!"));
        ReplayStream_Move(REPLAY_SIDE_FAR, REPLAY_SIDE_NEAR, MOVE_CRUNCH);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ITEM_POPUP(farMon, ITEM_QUICK_CLAW);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_HELD_ITEM_EFFECT, farMon);
        MESSAGE("The opposing Tyranitar can act faster than normal, thanks to its Quick Claw!");
        ANIMATION(ANIM_TYPE_MOVE, MOVE_CRUNCH, farMon, target: nearMon);
    }
}

// The PAUSE at op 3: the next op starts the wait's frames after it, and one frame more, since each
// op starts on a frame of its own.
REPLAY_TEST("PAUSE waits B_WAIT_TIME_SHORT before a weather ability's pop-up")
{
    STREAM
    {
        StartBattle(SPECIES_EXCADRILL);
        ReplayStream_Pause(REPLAY_WAIT_SHORT);
        ReplayStream_Ability(REPLAY_SIDE_FAR, ABILITY_SAND_STREAM, TRUE);
        ReplayStream_Weather(REPLAY_WEATHER_SAND);
        ReplayStream_Print(COMPOUND_STRING("A sandstorm kicked up!"));
        ReplayStream_Ability(REPLAY_SIDE_FAR, ABILITY_SAND_STREAM, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ABILITY_POPUP(farMon, ABILITY_SAND_STREAM);
        MESSAGE("A sandstorm kicked up!");
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_FrameAtOpStart(4) - ReplayTest_FrameAtOpStart(3), B_WAIT_TIME_SHORT + 1);
    }
}

REPLAY_TEST("PAUSE waits B_WAIT_TIME_SHORTEST before Libero's pop-up")
{
    STREAM
    {
        StartBattle(SPECIES_CINDERACE);
        ReplayStream_Pause(REPLAY_WAIT_SHORTEST);
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_LIBERO, TRUE);
        ReplayStream_Print(COMPOUND_STRING("Cinderace transformed into the Fire type!"));
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_LIBERO, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ABILITY_POPUP(nearMon, ABILITY_LIBERO);
        MESSAGE("Cinderace transformed into the Fire type!");
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_FrameAtOpStart(4) - ReplayTest_FrameAtOpStart(3), B_WAIT_TIME_SHORTEST + 1);
    }
}
