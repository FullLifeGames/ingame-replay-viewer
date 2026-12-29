#include "global.h"
#include "battle.h"
#include "battle_controllers.h"
#include "battle_gimmick.h"
#include "battle_main.h"
#include "battle_message.h"
#include "battle_util.h"
#include "line_break.h"
#include "m4a.h"
#include "main.h"
#include "palette.h"
#include "party_menu.h"
#include "pokemon.h"
#include "recorded_battle.h"
#include "replay_interpreter.h"
#include "replay_ops.h"
#include "replay_refusal.h"
#include "replay_stream.h"
#include "scanline_effect.h"
#include "test_runner.h"
#include "text.h"
#include "window.h"
#include "constants/battle.h"
#include "constants/characters.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/rgb.h"

// The ROM interpreter (#6). Replay_Load checks the whole stream first (replay_stream_check.c), so a
// refusal never starts a battle and the step functions below can read their operands without
// checks.
//
// Replay_RunBattle stands in for the battle engine's gBattleMainFunc: once a frame, while no
// controller is busy, no text prints and no wait runs, it runs one step of the current op. An op that needs two
// controller commands for one battler emits one, returns FALSE, and emits the other on its next
// step. When an op returns TRUE, the next op starts on the next frame.
//
// A live stream (#192) grows while the battle plays. The instructions it holds end with CHOOSE or
// PART_END until its END (order rule 9), and the page appends the next part after the player's pick,
// or after the other side's where the player has none (#265): its bytes first, then the header's
// instructions length. At the end of what it holds the interpreter reads that length on each frame
// and takes a part once the length grows (Replay_TakePart).

struct ReplayState
{
    const volatile u8 *stream;
    const volatile u8 *instructions;
    u32 length; // the instructions the stream holds: the header's length when it was read last
    u32 room;   // the instructions the stream has room for: the rest of the slot for a live stream
    u32 at;
    void (*upstreamIntro)(void);
    u16 wait;
    u16 printWait; // the frames the next PRINT waits after its text: B_WAIT_TIME_LONG or a PRINT_WAIT's
    const volatile u8 *records[NUM_BATTLE_SIDES][PARTY_SIZE]; // the record of each party slot that a MON gave, or NULL for the table's
    u16 lastingForms[NUM_BATTLE_SIDES][PARTY_SIZE]; // the lasting form of each party slot, or SPECIES_NONE
    u8 maxPp[NUM_BATTLE_SIDES][PARTY_SIZE][MAX_MON_MOVES]; // the max PP a SET gave each move, or 0
    u8 takenGimmicks[MAX_BATTLERS_COUNT]; // the Dynamax or the Tera each battler took since it entered, or GIMMICK_NONE
    u8 step;
    u8 lastOp; // the op that ended last, REPLAY_OP_END (0) before the first
    u8 end; // enum ReplayEnd
    bool8 loaded;
    bool8 hpNumbers; // the near side's boxes show the HP numbers
    struct ReplayStreamFacts facts; // of the instructions the stream holds, for its next part and the outro
};

static bool32 Op_End(const volatile u8 *operands, u32 step);
static bool32 Op_Turn(const volatile u8 *operands, u32 step);
static bool32 Op_Print(const volatile u8 *operands, u32 step);
static bool32 Op_FlushTextBox(const volatile u8 *operands, u32 step);
static bool32 Op_Pause(const volatile u8 *operands, u32 step);
static bool32 Op_PrintWait(const volatile u8 *operands, u32 step);
static bool32 Op_Intro(const volatile u8 *operands, u32 step);
static bool32 Op_SendOut(const volatile u8 *operands, u32 step);
static bool32 Op_Together(const volatile u8 *operands, u32 step);
static bool32 Op_PartEnd(const volatile u8 *operands, u32 step);
static void Replay_RunBattle(void);
static void Replay_Hold(void);
static void Replay_Exit(void);

EWRAM_DATA struct ReplayProgress gReplayProgress = {0};
static EWRAM_DATA struct ReplayState sReplay = {0};

// The step function of each op of the format. Replay_Validate refuses any other op.
static const ReplayOpFunc sOps[] =
{
    [REPLAY_OP_END]            = Op_End,
    [REPLAY_OP_TURN]           = Op_Turn,
    [REPLAY_OP_PRINT]          = Op_Print,
    [REPLAY_OP_INTRO]          = Op_Intro,
    [REPLAY_OP_SEND_OUT]       = Op_SendOut,
    [REPLAY_OP_MOVE]           = Replay_OpMove,
    [REPLAY_OP_HIT]            = Replay_OpHit,
    [REPLAY_OP_HP]             = Replay_OpHp,
    [REPLAY_OP_FAINT]          = Replay_OpFaint,
    [REPLAY_OP_WITHDRAW]       = Replay_OpWithdraw,
    [REPLAY_OP_SWITCH_IN]      = Replay_OpSwitchIn,
    [REPLAY_OP_STATUS]         = Replay_OpStatus,
    [REPLAY_OP_STAT]           = Replay_OpStat,
    [REPLAY_OP_ANIM]           = Replay_OpAnim,
    [REPLAY_OP_WEATHER]        = Replay_OpWeather,
    [REPLAY_OP_VOLATILE]       = Replay_OpVolatile,
    [REPLAY_OP_ABILITY]        = Replay_OpAbility,
    [REPLAY_OP_ITEM]           = Replay_OpItem,
    [REPLAY_OP_ITEM_POP_UP]    = Replay_OpItemPopUp,
    [REPLAY_OP_TRAP_TURN]      = Replay_OpTrapTurn,
    [REPLAY_OP_FLUSH_TEXT_BOX] = Op_FlushTextBox,
    [REPLAY_OP_FORM_CHANGE]    = Replay_OpFormChange,
    [REPLAY_OP_SHOW_MON]       = Replay_OpShowMon,
    [REPLAY_OP_TERA]           = Replay_OpTera,
    [REPLAY_OP_MOVE_TYPE]      = Replay_OpMoveType,
    [REPLAY_OP_MEGA_EVOLVE]    = Replay_OpMegaEvolve,
    [REPLAY_OP_Z_POWER]        = Replay_OpZPower,
    [REPLAY_OP_PAUSE]          = Op_Pause,
    [REPLAY_OP_DYNAMAX]        = Replay_OpDynamax,
    [REPLAY_OP_DYNAMAX_END]    = Replay_OpDynamaxEnd,
    [REPLAY_OP_TOGETHER]       = Op_Together,
    [REPLAY_OP_ILLUSION_OFF]   = Replay_OpIllusionOff,
    [REPLAY_OP_PRINT_WAIT]     = Op_PrintWait,
    [REPLAY_OP_TERRAIN]        = Replay_OpTerrain,
    [REPLAY_OP_CHOOSE]         = Replay_OpChoose,
    [REPLAY_OP_MAX_HP]         = Replay_OpMaxHp,
    [REPLAY_OP_MON]            = Replay_OpMon,
    [REPLAY_OP_DISGUISE]       = Replay_OpDisguise,
    [REPLAY_OP_SET]            = Replay_OpSet,
    [REPLAY_OP_PART_END]       = Op_PartEnd,
};

STATIC_ASSERT(ARRAY_COUNT(sOps) == REPLAY_OP_PART_END + 1, ReplayOpsCoverTheFormat);

// The battle outcome of each REPLAY_OUTCOME_*. A tie and an unknown end are draws.
static const u8 sOutcomes[] =
{
    [REPLAY_OUTCOME_NEAR_WON] = B_OUTCOME_WON,
    [REPLAY_OUTCOME_FAR_WON]  = B_OUTCOME_LOST,
    [REPLAY_OUTCOME_TIE]      = B_OUTCOME_DREW,
    [REPLAY_OUTCOME_UNKNOWN]  = B_OUTCOME_DREW,
};

// The frames of each REPLAY_WAIT_*: the battle scripts' B_WAIT_TIME_*, so the expansion's
// B_WAIT_TIME_MULTIPLIER sets them. BattleScript_BattlerFormChange, its WithString twin and
// BattleScript_EmergencyExit write `pause 5`, a count of frames with no name of its own. A line
// whose script shows its next thing with no waitmessage waits none.
static const u16 sWaits[] =
{
    [REPLAY_WAIT_SHORTEST] = B_WAIT_TIME_SHORTEST,
    [REPLAY_WAIT_SHORT]    = B_WAIT_TIME_SHORT,
    [REPLAY_WAIT_MED]      = B_WAIT_TIME_MED,
    [REPLAY_WAIT_LONG]     = B_WAIT_TIME_LONG,
    [REPLAY_WAIT_FIVE]     = 5,
    [REPLAY_WAIT_NONE]     = 0,
};

STATIC_ASSERT(ARRAY_COUNT(sWaits) == REPLAY_WAIT_NONE + 1, ReplayWaitsCoverTheFormat);

// The stream numbers the positions as the game does, and a side as its left position.
STATIC_ASSERT(REPLAY_POSITION_NEAR == B_POSITION_PLAYER_LEFT, ReplayPositionNear);
STATIC_ASSERT(REPLAY_POSITION_FAR == B_POSITION_OPPONENT_LEFT, ReplayPositionFar);
STATIC_ASSERT(REPLAY_POSITION_NEAR_RIGHT == B_POSITION_PLAYER_RIGHT, ReplayPositionNearRight);
STATIC_ASSERT(REPLAY_POSITION_FAR_RIGHT == B_POSITION_OPPONENT_RIGHT, ReplayPositionFarRight);
STATIC_ASSERT(REPLAY_SIDE_NEAR == REPLAY_POSITION_NEAR, ReplaySideNearIsItsLeftPosition);
STATIC_ASSERT(REPLAY_SIDE_FAR == REPLAY_POSITION_FAR, ReplaySideFarIsItsLeftPosition);

// The status1 of each REPLAY_STATUS_*. The stream gives no sleep turns, and the status icon shows
// sleep only while turns are left, so a sleeping mon gets three.
static const u32 sStatus1[] =
{
    [REPLAY_STATUS_NONE] = 0,
    [REPLAY_STATUS_SLP]  = STATUS1_SLEEP_TURN(3),
    [REPLAY_STATUS_PSN]  = STATUS1_POISON,
    [REPLAY_STATUS_BRN]  = STATUS1_BURN,
    [REPLAY_STATUS_FRZ]  = STATUS1_FREEZE,
    [REPLAY_STATUS_PAR]  = STATUS1_PARALYSIS,
    [REPLAY_STATUS_TOX]  = STATUS1_TOXIC_POISON,
};

// length is the stream's room: the bytes written for a replay, the slot's whole stream for a live
// stream, which grows into it.
enum ReplayError Replay_Load(const volatile u8 *stream, u32 length, enum ReplayEnd end)
{
    struct ReplayStreamFacts facts;
    enum ReplayError error = Replay_ValidateStream(stream, length, &facts);
    u32 offset;

    memset(&gReplayProgress, 0, sizeof(gReplayProgress));
    memset(&gReplayLive, 0, sizeof(gReplayLive));
    memset(&sReplay, 0, sizeof(sReplay));
    gReplayProgress.error = error;
    if (error != REPLAY_ERROR_NONE)
        return error;
    gReplayProgress.total = facts.count;
    sReplay.facts = facts;
    sReplay.stream = stream;
    offset = Replay_ReadU32(stream + REPLAY_STREAM_OFFSET_INSTRUCTIONS_OFFSET);
    sReplay.instructions = stream + offset;
    sReplay.length = Replay_ReadU32(stream + REPLAY_STREAM_OFFSET_INSTRUCTIONS_LENGTH);
    sReplay.room = length - offset;
    sReplay.hpNumbers = Replay_HasHpNumbers(stream);
    sReplay.end = end;
    sReplay.printWait = B_WAIT_TIME_LONG;
    sReplay.loaded = TRUE;
    return REPLAY_ERROR_NONE;
}

bool32 Replay_IsLoaded(void)
{
    return sReplay.loaded;
}

// A log of percentages does not carry the mons' numbers, so the replay shows the HP bar alone on
// both sides (docs/plan.md, "HP display"). The header's flag says that the near side's numbers are
// the mons' own: in a live stream (#192) and in a replay whose log has them (#218).
bool32 Replay_HidesHpNumbers(void)
{
    return sReplay.loaded && !sReplay.hpNumbers;
}

void Replay_Unload(void)
{
    memset(&sReplay, 0, sizeof(sReplay));
}

// gBattleMainFunc is DoBattleIntro here; the INTRO op runs it through sReplay.upstreamIntro.
// BattleMainCB2 quits a recorded battle on a held B until its playback counts as finished, so the
// playback counts as finished from here on and B does nothing during the replay or after END
// (#68). Only InitBattleControllers resets it (RecordedBattle_Init), and that ran before.
void Replay_TakeOverBattleMain(void)
{
    if (!sReplay.loaded)
        return;
    sReplay.upstreamIntro = gBattleMainFunc;
    gBattleMainFunc = Replay_RunBattle;
    gCurrentMove = MOVE_NONE;
    gReplayProgress.playing = TRUE;
    RecordedBattle_SetPlaybackFinished();
#if TESTING
    ReplayTest_AtFrame();
#endif
}

// The KO animation (#24). When a mon faints, the faint handler starts the animation of the mon
// that stays (AnimateMonAfterKnockout in battle_controllers.c, B_ANIMATE_MON_AFTER_KO), and the
// faint text prints while it runs. BattleScript_FaintBattler (data/battle_scripts_1.s) waits for
// it before its next step:
//     dofaintanimation BS_FAINTED
//     ...
//     printstring STRINGID_BATTLERFAINTED
//     ...
//     flushtextbox
//     waitanimation
// and Cmd_waitanimation (src/battle_script_commands.c) returns while
//     gBattleControllerExecFlags != 0 || gBattleStruct->battlerKOAnimsRunning != 0
// So the PRINT right after a FAINT, the faint text, starts during the animation, and every other op
// waits for its end, a later PRINT such as the next send-out text included. The faint handler
// (BtlController_HandleFaintAnimation in battle_controllers.c) starts the animation on each frame
// it runs. A mon in the open takes two frames, so after its faint the counter is 2 and both
// animations end on the same frame. A mon behind a substitute takes one frame more for each frame
// of B_ANIM_SUBSTITUTE_TO_MON, and the counter is a 3-bit field (battlerKOAnimsRunning:3 in
// include/battle.h), so there the count wraps and does not say how many animations run.
static bool32 Replay_WaitsForKOAnimation(u32 op, u32 step)
{
    if (step != 0 || gBattleStruct->battlerKOAnimsRunning == 0)
        return FALSE;
    return op != REPLAY_OP_PRINT || sReplay.lastOp != REPLAY_OP_FAINT;
}

// A refused part stops the battle: nothing of it runs from here on, and the refusal screen of the
// boot (replay_refusal.c) names the reason. The battle's window buffers go first, so the screen's
// window finds room in the heap.
static void Replay_RefusePart(enum ReplayError error)
{
    gReplayProgress.error = error;
    gBattleMainFunc = Replay_Hold;
    gMain.callback1 = NULL;
    SetHBlankCallback(NULL);
    ScanlineEffect_Stop();
    m4aMPlayAllStop();
    FreeAllWindowBuffers();
    SetMainCallback2(CB2_ReplayRefused);
}

// At the end of the instructions it holds: the same length in the header waits for the page's
// next part, a longer one within the room is checked and taken, and a shorter one or one past the
// room is refused as HEADER. A replay ends with END, which leaves this loop, so only a live stream
// gets here.
static bool32 Replay_TakePart(void)
{
    u32 length = Replay_ReadU32(sReplay.stream + REPLAY_STREAM_OFFSET_INSTRUCTIONS_LENGTH);
    enum ReplayError error;

    if (length == sReplay.length)
    {
#if TESTING
        ReplayTest_AtHeldEnd();
#endif
        return FALSE;
    }
    if (length < sReplay.length || length > sReplay.room)
        error = REPLAY_ERROR_HEADER;
    else
        error = Replay_ValidatePart(sReplay.stream, sReplay.length, length, &sReplay.facts);
    if (error != REPLAY_ERROR_NONE)
    {
        Replay_RefusePart(error);
        return FALSE;
    }
    sReplay.length = length;
    gReplayProgress.total = sReplay.facts.count;
    return TRUE;
}

static void Replay_RunBattle(void)
{
    const volatile u8 *instruction;

#if TESTING
    ReplayTest_AtFrame();
#endif
    Replay_LiveAtFrame();
    if (gBattleControllerExecFlags || IsTextPrinterActiveOnWindow(B_WIN_MSG))
        return;
    if (sReplay.wait != 0)
    {
        sReplay.wait--;
        return;
    }
    if (sReplay.at == sReplay.length && !Replay_TakePart())
        return;
    instruction = sReplay.instructions + sReplay.at;
    if (Replay_WaitsForKOAnimation(instruction[0], sReplay.step))
        return;
#if TESTING
    if (sReplay.step == 0)
        ReplayTest_AtOpStart(gReplayProgress.done);
#endif
    if (!sOps[instruction[0]](instruction + REPLAY_INSTRUCTION_HEADER_SIZE, sReplay.step))
    {
        sReplay.step++;
        return;
    }
    gReplayProgress.done++;
    sReplay.lastOp = instruction[0];
    sReplay.step = 0;
    sReplay.at += REPLAY_INSTRUCTION_HEADER_SIZE + instruction[1];
}

// After the outro: the screen stays black, or a live battle's last picture, and nothing runs in the
// battle's main loop.
static void Replay_Hold(void)
{
}

// After END in the tests: the test runner checks the battle while it is still up, then the battle
// is left as a B press leaves a recorded battle (BattleMainCB2). gMain.savedCallback runs after
// CB2_QuitRecordedBattle.
static void Replay_Exit(void)
{
#if TESTING
    ReplayTest_AtFrame();
    ReplayTest_AtEnd();
#endif
    gBattleMainFunc = Replay_Hold;
    ResetPaletteFadeControl();
    BeginNormalPaletteFade(PALETTES_ALL, 0, 0, 16, RGB_BLACK);
    SetMainCallback2(CB2_QuitRecordedBattle);
}

// END: gBattleOutcome, then, from the next frame, once END counts as done, the outro
// (replay_outro.c) or, in most tests, the way out of the battle. The recorded battle's playback
// has counted as finished since the takeover, so a held B does not leave the outro (#30).
static bool32 Op_End(const volatile u8 *operands, u32 step)
{
    gBattleOutcome = sOutcomes[operands[0]];
    gReplayProgress.finished = TRUE;
    if (sReplay.end == REPLAY_EXIT_AT_END)
        gBattleMainFunc = Replay_Exit;
    else
        Replay_StartOutro(operands[0], sReplay.facts.positionsOutAtEnd, Replay_IsLive(sReplay.stream));
    return TRUE;
}

void Replay_EndOutro(void)
{
    if (sReplay.end == REPLAY_OUTRO_THEN_EXIT)
        gBattleMainFunc = Replay_Exit;
    else
        gBattleMainFunc = Replay_Hold;
}

// TURN: the number of the turn that starts. No move of the last turn is still in action, as
// HandleAction_ActionFinished clears gCurrentMove after each action. A MOVE_TYPE that no MOVE took
// ends with it, and so does the gimmick of a Z-Move that played no MOVE (Replay_EndZMoves).
static bool32 Op_Turn(const volatile u8 *operands, u32 step)
{
    gCurrentMove = MOVE_NONE;
    gBattleStruct->dynamicMoveType = TYPE_NONE;
    Replay_EndZMoves();
    gReplayProgress.turn = Replay_ReadU16(operands);
    return TRUE;
}

u32 Replay_GetBattler(u32 position)
{
    return GetBattlerAtPosition(position);
}

void Replay_Wait(u32 frames)
{
    sReplay.wait = frames;
}

u32 Replay_GetStatus1(u32 status)
{
    return sStatus1[status];
}

// A live stream only grows, so a MON's record stays where it is.
void Replay_KeepRecord(u32 side, u32 slot, const volatile u8 *record)
{
    sReplay.records[side][slot] = record;
    memset(sReplay.maxPp[side][slot], 0, sizeof(sReplay.maxPp[side][slot]));
}

void Replay_KeepMaxPp(u32 side, u32 slot, u32 place, u32 maxPp)
{
    sReplay.maxPp[side][slot][place] = maxPp;
}

// While the party list is open, the game holds the player's party in the list's order
// (UpdatePartyToBattleOrder), and the summary counts its mons in that order too. An even row's party
// slot is the high four bits of its byte.
u32 Replay_GetSummaryMaxPp(u32 row, u32 place, u32 fallback)
{
    u32 slot, maxPp;

    if (!sReplay.loaded || row >= PARTY_SIZE)
        return fallback;
    slot = gBattlePartyCurrentOrder[row / 2];
    slot = (row & 1) ? slot & 0xF : slot >> 4;
    if (slot >= PARTY_SIZE)
        return fallback;
    maxPp = sReplay.maxPp[REPLAY_SIDE_NEAR][slot][place];
    return maxPp != 0 ? maxPp : fallback;
}

static const volatile u8 *GetRecord(u32 side, u32 slot)
{
    if (sReplay.records[side][slot] != NULL)
        return sReplay.records[side][slot];
    return Replay_GetMon(sReplay.stream, side, slot);
}

// As the engine does when a mon enters: the battle mon is a copy of the party mon. The party mon
// takes the species of its record first, the team table's or that of a MON (#258), so a mon that left the field in another
// form (FORM_CHANGE) enters in its own, as the game's Castform does after a switch; Showdown logs
// no change back. That holds unless its party slot Mega Evolved (MEGA_EVOLVE): the game reverts a
// Mega only when it faints or the battle ends (CanBattlerFormChange), so a Mega enters as the
// Mega. It takes the record's shininess too. The side is the battler's (REPLAY_SIDE_NEAR is
// B_SIDE_PLAYER, replay_setup.c).
void Replay_PutMonOnField(u32 battler, u32 slot, u32 hp, u32 status)
{
    struct Pokemon *mon = &GetBattlerParty(battler)[slot];
    u32 side = GetBattlerSide(battler);
    const volatile u8 *record = GetRecord(side, slot);
    u32 species = sReplay.lastingForms[side][slot];
    u32 status1 = sStatus1[status];
    u8 shiny = record[REPLAY_MON_OFFSET_SHINY];

    if (species == SPECIES_NONE)
        species = Replay_ReadU16(record + REPLAY_MON_OFFSET_SPECIES);
    gBattlerPartyIndexes[battler] = slot;
    if (GetActiveGimmick(battler) != GIMMICK_MEGA)
        SetMonData(mon, MON_DATA_SPECIES, &species);
    SetMonData(mon, MON_DATA_IS_SHINY, &shiny);
    hp = min(hp, GetMonData(mon, MON_DATA_MAX_HP));
    SetMonData(mon, MON_DATA_HP, &hp);
    SetMonData(mon, MON_DATA_STATUS, &status1);
    PokemonToBattleMon(mon, &gBattleMons[battler]);
    sReplay.takenGimmicks[battler] = GIMMICK_NONE;
}

void Replay_KeepForm(u32 battler, u32 species)
{
    sReplay.lastingForms[GetBattlerSide(battler)][gBattlerPartyIndexes[battler]] = species;
}

// The game keeps the gimmick with the party slot, and a disguised Zoroark plays by the slot of the
// mon it copies. So the battler that took it is noted beside it, for the end of a disguise
// (TakeOffDisguise in replay_ops_switch.c).
void Replay_GiveGimmick(u32 battler, u32 gimmick)
{
    SetActiveGimmick(battler, gimmick);
    sReplay.takenGimmicks[battler] = gimmick;
}

u32 Replay_GetTakenGimmick(u32 battler)
{
    return sReplay.takenGimmicks[battler];
}

void Replay_SwapTakenGimmicks(u32 battler1, u32 battler2)
{
    u32 temp;

    SWAP(sReplay.takenGimmicks[battler1], sReplay.takenGimmicks[battler2], temp);
}

// The text is broken into the text box's lines with scroll prompts as
// BattleStringExpandPlaceholders breaks the engine's messages. The test runner records it, as
// BtlController_HandlePrintString does, and headless tests skip the window. A recorded battle
// scrolls the text by itself.
bool32 Replay_PrintText(const volatile u8 *text, u32 frames)
{
    u32 i;

    for (i = 0; text[i] != EOS; i++)
        gDisplayedStringBattle[i] = text[i];
    gDisplayedStringBattle[i] = EOS;
    BreakStringAutomatic(gDisplayedStringBattle, BATTLE_MSG_MAX_WIDTH, BATTLE_MSG_MAX_LINES, FONT_NORMAL, SHOW_SCROLL_PROMPT);
    if (gTestRunnerEnabled)
    {
        TestRunner_Battle_RecordMessage(gDisplayedStringBattle);
        if (gTestRunnerHeadless)
            return FALSE;
    }
    gBattle_BG0_X = 0;
    gBattle_BG0_Y = 0;
    BattlePutTextOnWindow(gDisplayedStringBattle, B_WIN_MSG);
    Replay_Wait(frames);
    return TRUE;
}

// The instruction after the current one. What the stream holds ends with END or, live, with CHOOSE
// or PART_END (order rule 9), so every other op has one.
static const volatile u8 *GetNextInstruction(void)
{
    const volatile u8 *instruction = sReplay.instructions + sReplay.at;

    return instruction + REPLAY_INSTRUCTION_HEADER_SIZE + instruction[1];
}

// PRINT: the backend's finished text. The op ends once the printer is done and B_WAIT_TIME_LONG
// frames have passed, as after a battle script's waitmessage, or the frames a PRINT_WAIT right
// before it set. The PRINT right before END, the end line, may start the victory music first.
static bool32 Op_Print(const volatile u8 *operands, u32 step)
{
    const volatile u8 *next = GetNextInstruction();
    u32 frames = sReplay.printWait;

    if (step != 0)
        return TRUE;
    if (next[0] == REPLAY_OP_END)
        Replay_StartVictoryMusic(next[REPLAY_INSTRUCTION_HEADER_SIZE]);
    sReplay.printWait = B_WAIT_TIME_LONG;
#if TESTING
    ReplayTest_AtPrint(frames);
#endif
    return !Replay_PrintText(operands, frames);
}

// PRINT_WAIT: the wait after the text of the PRINT right after it, which the order rules put there,
// as the line's battle script waits (#146): B_WAIT_TIME_MED after "Time to Dynamax!", and none
// where the script shows its next thing with no waitmessage, such as the animation of a weather an
// ability starts. The PRINT takes it once.
static bool32 Op_PrintWait(const volatile u8 *operands, u32 step)
{
    sReplay.printWait = sWaits[operands[0]];
    return TRUE;
}

bool32 Replay_FlushTextBox(void)
{
    return Replay_PrintText(gText_EmptyString3, 1);
}

// FLUSH_TEXT_BOX: the text box emptied, as BattleScript_FlushMessageBox does before each later hit
// of a multi-hit move (MoveEndMultihitMove).
static bool32 Op_FlushTextBox(const volatile u8 *operands, u32 step)
{
    if (step != 0)
        return TRUE;
    return !Replay_FlushTextBox();
}

// PAUSE: a battle script's pause before what follows, as Cmd_pause waits its frames before the
// next command. BattleScript_WeatherAbilityActivates and the terrain surges pause
// B_WAIT_TIME_SHORT before their pop-up, BattleScript_ProteanActivates B_WAIT_TIME_SHORTEST and
// the form changes 5 frames. The game then runs one command a frame up to showabilitypopup, so
// the lead adds those frames less one. The next op starts once both have run, on the frame after.
static bool32 Op_Pause(const volatile u8 *operands, u32 step)
{
    Replay_Wait(sWaits[operands[0]] + operands[1]);
    return TRUE;
}

// INTRO: the game's own intro (DoBattleIntro, saved by Replay_TakeOverBattleMain) up to its first
// text. It loads the battle mons, slides the scene in, and draws both trainers and their party
// summaries; the texts and send-outs after it come as PRINT and SEND_OUT.
static bool32 Op_Intro(const volatile u8 *operands, u32 step)
{
    u32 state = gBattleStruct->eventState.battleIntro;

    if (state >= BATTLE_INTRO_STATE_INTRO_TEXT)
        return TRUE;
    sReplay.upstreamIntro();
    if (state == BATTLE_INTRO_STATE_DRAW_PARTY_SUMMARY && gBattleStruct->eventState.battleIntro != state)
        Replay_LimitPartySummaries(sReplay.stream);
    return FALSE;
}

bool32 Replay_FollowsDisguise(void)
{
    return sReplay.lastOp == REPLAY_OP_DISGUISE;
}

// SEND_OUT: the trainer throws the mon's ball at the start of the battle, as DoBattleIntro does
// for each side (BATTLE_INTRO_STATE_TRAINER_1_SEND_OUT_ANIM, _PRINT_PLAYER_1_SEND_OUT_TEXT). In a
// double the throw of the left battler brings both mons of the side out (TwoMonsAtSendOut in
// src/battle_controllers.c), so the right SEND_OUT, which comes first, throws nothing.
static bool32 Op_SendOut(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);

    if (step != 0)
        return TRUE;
    Replay_PutMonOnField(battler, operands[1], Replay_ReadU16(operands + 2), operands[4]);
    Replay_KeepDisguiseAlone(battler);
    if (operands[0] & BIT_FLANK)
        return TRUE;
    BtlController_EmitIntroTrainerBallThrow(battler, B_COMM_TO_CONTROLLER);
    MarkBattlerForControllerExec(battler);
    return FALSE;
}

// TOGETHER: the hits or the HP bars of a spread move's targets at the same time, as the engine
// emits each target's command before it waits for any (CancelerHitAnimation and
// CancelerHealthBarUpdate in battle_move_resolution.c). The order rules let only HITs alone or HPs
// alone through, so all of them take the same steps and end on the same one. They count as done
// with the TOGETHER.
static bool32 Op_Together(const volatile u8 *operands, u32 step)
{
    const volatile u8 *first = GetNextInstruction();
    const volatile u8 *instruction = first;
    bool32 done = TRUE;
    u32 i;

    for (i = 0; i < operands[0]; i++)
    {
        if (!sOps[instruction[0]](instruction + REPLAY_INSTRUCTION_HEADER_SIZE, step))
            done = FALSE;
        instruction += REPLAY_INSTRUCTION_HEADER_SIZE + instruction[1];
    }
    if (done)
    {
        gReplayProgress.done += operands[0];
        sReplay.at += instruction - first;
    }
    return done;
}

// PART_END (#265): the end of a live part that the player has nothing to pick at. It draws nothing
// and keeps what the ops before it left, such as the move that a Baton Pass's switch reads, and the
// interpreter then waits at the end of what it holds (Replay_TakePart). As every op but a faint's
// PRINT, it starts once the KO animation has ended.
static bool32 Op_PartEnd(const volatile u8 *operands, u32 step)
{
    return TRUE;
}
