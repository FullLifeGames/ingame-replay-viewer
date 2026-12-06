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
// BattleScript_WeatherAbilityActivates, B_WAIT_TIME_SHORTEST in BattleScript_ProteanActivates and
// 5 frames (`pause 5`) in BattleScript_BattlerFormChange (#172).
//
// The game runs one battle script command a frame (RunBattleScriptCommands), so its pop-up opens
// the pause's frames and one frame per command in between after the pause starts: two commands
// for a plain `call BattleScript_AbilityPopUp`, four through BattleScript_AbilityPopUpScripting
// (scripts/gen3-pop-up-waits.test.ts counts them). The headless test runner cuts every Cmd_pause
// to one frame, so these tests time the stream alone: the ABILITY show after a PAUSE starts the
// wait's frames and the lead's after it, and one frame more, since each op starts on a frame of its
// own. Wait plus lead plus one is the game's wait plus its commands.

// nearSpecies near and farSpecies far, both on the field. StartBattleOf writes ops 0 to 2.
static void StartBattleOf(u32 nearSpecies, u32 farSpecies)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, nearSpecies, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, farSpecies, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

static void StartBattle(u32 nearSpecies)
{
    StartBattleOf(nearSpecies, SPECIES_TYRANITAR);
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

// The PAUSE at op 3, the ABILITY show at op 4.
REPLAY_TEST("The pop-up opens B_WAIT_TIME_SHORT + 2 frames after a weather ability's PAUSE")
{
    STREAM
    {
        StartBattle(SPECIES_EXCADRILL);
        ReplayStream_Pause(REPLAY_WAIT_SHORT, 1);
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
        EXPECT_EQ(ReplayTest_FrameAtOpStart(4) - ReplayTest_FrameAtOpStart(3), B_WAIT_TIME_SHORT + 2);
    }
}

REPLAY_TEST("The pop-up opens B_WAIT_TIME_SHORTEST + 2 frames after Libero's PAUSE")
{
    STREAM
    {
        StartBattle(SPECIES_CINDERACE);
        ReplayStream_Pause(REPLAY_WAIT_SHORTEST, 1);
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
        EXPECT_EQ(ReplayTest_FrameAtOpStart(4) - ReplayTest_FrameAtOpStart(3), B_WAIT_TIME_SHORTEST + 2);
    }
}

// BattleScript_TraceActivates calls BattleScript_AbilityPopUpScripting, as the form changes do.
REPLAY_TEST("The pop-up opens B_WAIT_TIME_SHORT + 4 frames after Trace's PAUSE")
{
    STREAM
    {
        StartBattleOf(SPECIES_EXCADRILL, SPECIES_PORYGON2);
        ReplayStream_Pause(REPLAY_WAIT_SHORT, 3);
        ReplayStream_Ability(REPLAY_SIDE_FAR, ABILITY_TRACE, TRUE);
        ReplayStream_Print(COMPOUND_STRING("It traced Excadrill's Mold Breaker!"));
        ReplayStream_Ability(REPLAY_SIDE_FAR, ABILITY_TRACE, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ABILITY_POPUP(farMon, ABILITY_TRACE);
        MESSAGE("It traced Excadrill's Mold Breaker!");
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_FrameAtOpStart(4) - ReplayTest_FrameAtOpStart(3), B_WAIT_TIME_SHORT + 4);
    }
}

// REPLAY_WAIT_FIVE has no B_WAIT_TIME_* of its own: the form change scripts write `pause 5`.
REPLAY_TEST("The pop-up opens 5 + 4 frames after a form change's PAUSE")
{
    STREAM
    {
        StartBattle(SPECIES_AEGISLASH_SHIELD);
        ReplayStream_Pause(REPLAY_WAIT_FIVE, 3);
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_STANCE_CHANGE, TRUE);
        ReplayStream_FormChange(REPLAY_SIDE_NEAR, SPECIES_AEGISLASH_BLADE);
        ReplayStream_Print(COMPOUND_STRING("Aegislash transformed!"));
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_STANCE_CHANGE, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ABILITY_POPUP(nearMon, ABILITY_STANCE_CHANGE);
        MESSAGE("Aegislash transformed!");
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_FrameAtOpStart(4) - ReplayTest_FrameAtOpStart(3), 5 + 4);
        EXPECT_EQ(nearMon->species, SPECIES_AEGISLASH_BLADE);
    }
}

// A pin (#134 D1): an ability pop-up leaves by its own timer. BattleScript_SwitchInAbilityMsg
// shows the pop-up, prints its line and waits, and never sets fixedPopup, so the pop-up rests
// ABILITY_POP_UP_WAIT_FRAMES once it has slid in and then slides out by itself. The flag must be
// clear at every op from the one after the show to the hide.
static void ExpectNoPopUpHeld(u32 firstOp, u32 lastOp)
{
    u32 op;

    for (op = firstOp; op <= lastOp; op++)
        EXPECT_EQ(ReplayTest_PopUpHeldAtOpStart(op), FALSE);
}

REPLAY_TEST("An ability pop-up leaves by its own timer")
{
    STREAM
    {
        StartBattle(SPECIES_EXCADRILL);
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_MOLD_BREAKER, TRUE);
        ReplayStream_Print(COMPOUND_STRING("Excadrill breaks the mold!"));
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_MOLD_BREAKER, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ABILITY_POPUP(nearMon, ABILITY_MOLD_BREAKER);
        MESSAGE("Excadrill breaks the mold!");
    }
    THEN
    {
        ExpectNoPopUpHeld(4, 5);
    }
}

// Intimidate's show and hide stand around Clear Body's, as the backend writes them: ops 3 to 8.
REPLAY_TEST("An ability pop-up leaves by its own timer over another side's pop-up")
{
    STREAM
    {
        StartBattleOf(SPECIES_GYARADOS, SPECIES_METAGROSS);
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_INTIMIDATE, TRUE);
        ReplayStream_Pause(REPLAY_WAIT_SHORT, 1);
        ReplayStream_Ability(REPLAY_SIDE_FAR, ABILITY_CLEAR_BODY, TRUE);
        ReplayStream_Print(COMPOUND_STRING("The opposing Metagross's stats were not lowered!"));
        ReplayStream_Ability(REPLAY_SIDE_FAR, ABILITY_CLEAR_BODY, FALSE);
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_INTIMIDATE, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        ABILITY_POPUP(nearMon, ABILITY_INTIMIDATE);
        ABILITY_POPUP(farMon, ABILITY_CLEAR_BODY);
        MESSAGE("The opposing Metagross's stats were not lowered!");
    }
    THEN
    {
        ExpectNoPopUpHeld(4, 8);
    }
}
