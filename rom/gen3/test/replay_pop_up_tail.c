#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "battle_main.h"
#include "battle_scripts.h"
#include "battle_util.h"
#include "test/battle.h"
#include "test/replay_test.h"
#include "constants/abilities.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/battle_script_commands.h"
#include "constants/items.h"
#include "constants/species.h"

// What a battle script runs between a pop-up and the next thing it shows (#228).
// BattleScript_AbilityPopUp ends with a pause of B_WAIT_TIME_SHORT, recordability, sethword (two
// setbyte commands) and return, one command a frame, so a line after its call prints
// B_WAIT_TIME_SHORT + 5 frames after showabilitypopup. ABILITY's op ends B_WAIT_TIME_SHORT + 2
// frames after its show, and a PAUSE with REPLAY_WAIT_NONE and a lead adds lead + 1. The engine
// tests here step the game's own scripts and count the frames; the headless runner cuts each pause
// to one, so they add the pause's own frames (Cmd_pause). The Replay tests hold the ops to the
// same numbers.

void BS_ShowAbilityPopup(void);
void BS_ShowItemPopup(void);

#define FRAMES_LIMIT 1000

static bool32 IsNative(const u8 *instr, void (*func)(void))
{
    return instr[0] == B_SCR_OP_CALLNATIVE && T1_READ_PTR(instr + 1) == (const void *)func;
}

// The frames from the command show of script to its first command with the opcode ends, and the
// frames from the script's start to that show in *before. RunBattleScriptCommands runs one command
// a frame while no controller is busy.
static u32 CountFrames(const u8 *script, void (*show)(void), u32 ends, u32 *before)
{
    const u8 *savedInstr = gBattlescriptCurrInstr;
    u32 savedExecFlags = gBattleControllerExecFlags;
    u32 savedStackSize = gBattleResources->battleScriptsStack->size;
    bool32 shown = FALSE;
    u32 frames = 0;

    gBattleControllerExecFlags = 0;
    gBattlescriptCurrInstr = script;
    while (frames < FRAMES_LIMIT && !(shown && gBattlescriptCurrInstr[0] == ends))
    {
        const u8 *instr = gBattlescriptCurrInstr;

        if (IsNative(instr, show))
        {
            *before = frames;
            frames = 0;
            shown = TRUE;
        }
        frames += (instr[0] == B_SCR_OP_PAUSE) ? T1_READ_16(instr + 1) : 1;
        RunBattleScriptCommands();
    }
    gBattlescriptCurrInstr = savedInstr;
    gBattleControllerExecFlags = savedExecFlags;
    gBattleResources->battleScriptsStack->size = savedStackSize;
    return frames;
}

SINGLE_BATTLE_TEST("Replay: engine: the frames from a pop-up to what its script shows next")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET);
        OPPONENT(SPECIES_WOBBUFFET);
    }
    WHEN { TURN { } }
    THEN
    {
        u32 before = 0;

        gBattlerAbility = gBattlerAttacker = gBattleScripting.battler = B_BATTLER_0;
        gLastUsedItem = ITEM_WATER_GEM;
        // A plain line, such as Pressure's.
        EXPECT_EQ(CountFrames(BattleScript_SwitchInAbilityMsg, BS_ShowAbilityPopup, B_SCR_OP_PRINTFROMTABLE, &before), B_WAIT_TIME_SHORT + 5);
        // A weather's line comes one command later, after jumpifability.
        EXPECT_EQ(CountFrames(BattleScript_WeatherAbilityActivates, BS_ShowAbilityPopup, B_SCR_OP_PRINTFROMTABLE, &before), B_WAIT_TIME_SHORT + 6);
        // A Gem's pop-up opens after the script's one call, and its animation follows the pause,
        // destroyitempopup and return.
        EXPECT_EQ(CountFrames(BattleScript_GemActivates, BS_ShowItemPopup, B_SCR_OP_PLAYANIMATION, &before), B_WAIT_TIME_LONG + 3);
        EXPECT_EQ(before, 1);
    }
}

// Wobbuffet on both sides. StartBattle writes ops 0 to 2, so the ABILITY show is op 3.
static void StartBattle(void)
{
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

REPLAY_TEST("A line starts B_WAIT_TIME_SHORT + 2 frames after its pop-up, and + 5 with PAUSE none and lead 2")
{
    STREAM
    {
        StartBattle();
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_PRESSURE, TRUE);
        ReplayStream_Print(COMPOUND_STRING("Wobbuffet is exerting its pressure!"));
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_PRESSURE, FALSE);
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_PRESSURE, TRUE);
        ReplayStream_Pause(REPLAY_WAIT_NONE, 2);
        ReplayStream_Print(COMPOUND_STRING("Wobbuffet is exerting its pressure!"));
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_PRESSURE, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_FrameAtOpStart(4) - ReplayTest_FrameAtOpStart(3), B_WAIT_TIME_SHORT + 2);
        EXPECT_EQ(ReplayTest_FrameAtOpStart(8) - ReplayTest_FrameAtOpStart(6), B_WAIT_TIME_SHORT + 5);
    }
}

// WEATHER and PRINT_WAIT take a frame each, so two more are left: PAUSE none with lead 1.
REPLAY_TEST("A weather's line starts B_WAIT_TIME_SHORT + 6 frames after its pop-up with PAUSE none and lead 1")
{
    STREAM
    {
        StartBattle();
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_DRIZZLE, TRUE);
        ReplayStream_Pause(REPLAY_WAIT_NONE, 1);
        ReplayStream_Weather(REPLAY_WEATHER_RAIN);
        ReplayStream_PrintWait(REPLAY_WAIT_NONE);
        ReplayStream_Print(COMPOUND_STRING("It started to rain!"));
        ReplayStream_Ability(REPLAY_SIDE_NEAR, ABILITY_DRIZZLE, FALSE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_FrameAtOpStart(7) - ReplayTest_FrameAtOpStart(3), B_WAIT_TIME_SHORT + 6);
    }
}

// ITEM_POP_UP ends one frame before the game's next command (the count above): PAUSE none, lead 0.
REPLAY_TEST("What follows a Gem's pop-up starts B_WAIT_TIME_LONG + 3 frames after it with PAUSE none and lead 0")
{
    STREAM
    {
        StartBattle();
        ReplayStream_ItemPopUpNoFlush(REPLAY_SIDE_NEAR, ITEM_WATER_GEM);
        ReplayStream_Pause(REPLAY_WAIT_NONE, 0);
        ReplayStream_Anim(REPLAY_SIDE_NEAR, REPLAY_ANIM_HELD_ITEM_EFFECT);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_FrameAtOpStart(5) - ReplayTest_FrameAtOpStart(3), B_WAIT_TIME_LONG + 3);
    }
}
