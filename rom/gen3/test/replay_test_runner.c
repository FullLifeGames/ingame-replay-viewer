#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "battle_controllers.h"
#include "battle_gfx_sfx_util.h"
#include "battle_main.h"
#include "battle_util.h"
#include "battle_util2.h"
#include "m4a.h"
#include "main.h"
#include "palette.h"
#include "pokemon.h"
#include "replay_ops.h"
#include "sound.h"
#include "sprite.h"
#include "window.h"
#include "test/replay_test.h"
#include "constants/rgb.h"
#include "constants/songs.h"

// The runner of REPLAY_TEST (#7). It borrows upstream's event queue and matchers: SCENE queues
// into gBattleTestRunnerState, and the recorders in test_runner_battle.c match each message, HP
// change, animation, ability pop-up, status icon and effectiveness sound against it. The battle
// itself is ours: Replay_Start sets it up from the stream. After END, or after the outro of a test
// that calls ReplayTest_PlayOutro, the interpreter calls ReplayTest_AtEnd, which runs THEN while
// the battle is still up, and then leaves the battle through CB2_QuitRecordedBattle into
// CB2_ReplayTest_Done.

#define STATE gBattleTestRunnerState
#define DATA gBattleTestRunnerState->data

EWRAM_DATA bool8 gReplayTestRunStream = FALSE;
static EWRAM_DATA u16 sCheckedProgress = 0;
static EWRAM_DATA u8 sKOAnimsAtOpStart[REPLAY_TEST_RECORDED_OPS] = {0};
static EWRAM_DATA u32 sFrame = 0;
static EWRAM_DATA u32 sFramesAtOpStart[REPLAY_TEST_RECORDED_OPS] = {0};
static EWRAM_DATA u8 sAnimMoveTurnsAtOpStart[REPLAY_TEST_RECORDED_OPS] = {0};
static EWRAM_DATA u8 sMoveTypesAtOpStart[REPLAY_TEST_RECORDED_OPS] = {0};
static EWRAM_DATA bool8 sIndicatorsShownAtOpStart[REPLAY_TEST_RECORDED_OPS][REPLAY_STREAM_SIDE_COUNT] = {0};
static EWRAM_DATA bool8 sPopUpsHeldAtOpStart[REPLAY_TEST_RECORDED_OPS] = {0};
static EWRAM_DATA u16 sPrintWaits[REPLAY_TEST_RECORDED_OPS] = {0};
static EWRAM_DATA bool8 sMoveAnimRecorded = FALSE;
static EWRAM_DATA u8 sMoveTypeAtMoveAnim = TYPE_NONE;
static EWRAM_DATA struct ReplayTestTrainerSprite sTrainerSpritesAtOpStart[REPLAY_TEST_RECORDED_OPS][REPLAY_STREAM_SIDE_COUNT] = {0};
static EWRAM_DATA bool8 sPlayOutro = FALSE;
static EWRAM_DATA bool8 sHoldB = FALSE;
static EWRAM_DATA struct ReplayProgress sProgressAtOutroStart = {0};
static EWRAM_DATA bool8 sLowHpBeepAtOutroStart = FALSE;
static EWRAM_DATA bool8 sVisibleAtOutroReturn[MAX_BATTLERS_COUNT] = {0};
static EWRAM_DATA bool8 sAloneAtOutroReturn[MAX_BATTLERS_COUNT] = {0};

static void CB2_ReplayTest_Done(void);

static void InvokeReplayTest(const struct BattleTest *test)
{
    test->function.singles(NULL, 0, &gBattleMons[B_POSITION_PLAYER_LEFT], &gBattleMons[B_POSITION_OPPONENT_LEFT]);
}

static void ReplayTest_SetUp(void *data)
{
    memset(STATE, 0, sizeof(*STATE));
    STATE->battlersCount = 2;
    DATA.queuedEventsFailIndex = MAX_QUEUED_EVENTS;
    sCheckedProgress = 0;
    memset(sKOAnimsAtOpStart, 0, sizeof(sKOAnimsAtOpStart));
    sFrame = 0;
    memset(sFramesAtOpStart, 0, sizeof(sFramesAtOpStart));
    memset(sAnimMoveTurnsAtOpStart, 0, sizeof(sAnimMoveTurnsAtOpStart));
    memset(sMoveTypesAtOpStart, 0, sizeof(sMoveTypesAtOpStart));
    memset(sIndicatorsShownAtOpStart, 0, sizeof(sIndicatorsShownAtOpStart));
    memset(sPopUpsHeldAtOpStart, 0, sizeof(sPopUpsHeldAtOpStart));
    memset(sPrintWaits, 0, sizeof(sPrintWaits));
    sMoveAnimRecorded = FALSE;
    sMoveTypeAtMoveAnim = TYPE_NONE;
    memset(sTrainerSpritesAtOpStart, 0, sizeof(sTrainerSpritesAtOpStart));
    sPlayOutro = FALSE;
    sHoldB = FALSE;
    memset(&sProgressAtOutroStart, 0, sizeof(sProgressAtOutroStart));
    sLowHpBeepAtOutroStart = FALSE;
    memset(sVisibleAtOutroReturn, 0, sizeof(sVisibleAtOutroReturn));
    memset(sAloneAtOutroReturn, 0, sizeof(sAloneAtOutroReturn));
    Replay_Unload();
}

static void ReplayTest_Run(void *data)
{
    enum ReplayError error;

    ReplayStream_Begin();
    gReplayTestRunStream = TRUE;
    STATE->runScene = TRUE;
    InvokeReplayTest(data);
    gReplayTestRunStream = FALSE;
    STATE->runScene = FALSE;
    error = Replay_Start(ReplayStream_Data(), ReplayStream_Length(), sPlayOutro ? REPLAY_OUTRO_THEN_EXIT : REPLAY_EXIT_AT_END, CB2_ReplayTest_Done);
    if (error != REPLAY_ERROR_NONE)
        Test_ExitWithResult(TEST_RESULT_FAIL, SourceLine(0), "%s:%d: the interpreter refused the stream with error %d", gTestRunnerState.test->filename, SourceLine(0), error);
}

// As TestRunner_Battle_AfterLastTurn: every queued event matched, NOT groups aside.
static void CheckQueuedEvents(void)
{
    const struct QueuedEvent *event;
    u32 line;

    while (DATA.trial.queuedEvent < DATA.queuedEventsCount
        && DATA.queuedEvents[DATA.trial.queuedEvent].groupType == QUEUE_GROUP_NONE_OF)
        DATA.trial.queuedEvent += DATA.queuedEvents[DATA.trial.queuedEvent].groupSize;
    if (DATA.trial.queuedEvent == DATA.queuedEventsCount)
        return;
    event = &DATA.queuedEvents[DATA.trial.queuedEvent];
    line = SourceLine(event->sourceLineOffset);
    if (event->type == QUEUED_MESSAGE_EVENT)
        Test_ExitWithResult(TEST_RESULT_FAIL, line, "%s:%d: Unmatched MESSAGE(\"%S\")", gTestRunnerState.test->filename, line, event->as.message.pattern);
    Test_ExitWithResult(TEST_RESULT_FAIL, line, "%s:%d: Unmatched event of type %d", gTestRunnerState.test->filename, line, event->type);
}

// After END, while the battle is still up: the SCENE events, then the THEN block.
void ReplayTest_AtEnd(void)
{
    CheckQueuedEvents();
    STATE->runThen = TRUE;
    InvokeReplayTest(gTestRunnerState.test->data);
    STATE->runThen = FALSE;
}

static void RecordTrainerSprites(struct ReplayTestTrainerSprite *recorded)
{
    u32 side;

    for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
    {
        const struct Sprite *sprite = &gSprites[gBattleStruct->trainerSlideSpriteIds[Replay_GetBattler(side)]];

        recorded[side].images = sprite->images;
        recorded[side].affineParam = sprite->oam.affineParam;
        recorded[side].paletteTag = GetSpritePaletteTagByPaletteNum(sprite->oam.paletteNum);
        recorded[side].inUse = sprite->inUse;
    }
}

static void RecordIndicators(bool8 *shown)
{
    u32 side;

    for (side = 0; side < REPLAY_STREAM_SIDE_COUNT; side++)
        shown[side] = !gSprites[gBattleStruct->gimmick.indicatorSpriteId[Replay_GetBattler(side)]].invisible;
}

void ReplayTest_AtOpStart(u32 op)
{
    if (op >= REPLAY_TEST_RECORDED_OPS)
        return;
    sKOAnimsAtOpStart[op] = gBattleStruct->battlerKOAnimsRunning;
    sFramesAtOpStart[op] = sFrame;
    sAnimMoveTurnsAtOpStart[op] = gAnimMoveTurn;
    sMoveTypesAtOpStart[op] = gBattleStruct->dynamicMoveType;
    RecordIndicators(sIndicatorsShownAtOpStart[op]);
    sPopUpsHeldAtOpStart[op] = gBattleScripting.fixedPopup;
    RecordTrainerSprites(sTrainerSpritesAtOpStart[op]);
}

void ReplayTest_PlayOutro(void)
{
    sPlayOutro = TRUE;
}

void ReplayTest_HoldB(void)
{
    sHoldB = TRUE;
}

// The interpreter calls ReplayTest_AtFrame from the battle's main function, which runs before the
// controllers (BattleMainCB1). Controller_DoMoveAnimation launches the animation on one frame and
// runs its script from the next, so the first frame that sees it active comes before its first
// command, and the type it reads here is the type that jumpifmovetypeequal reads.
static void RecordMoveTypeAtMoveAnim(void)
{
    if (sMoveAnimRecorded || !gAnimScriptActive || gAnimMoveIndex == MOVE_NONE)
        return;
    sMoveAnimRecorded = TRUE;
    sMoveTypeAtMoveAnim = GetBattleMoveType(gCurrentMove);
}

// ReadKeys sets gMain.heldKeys from KEYINPUT at the start of each frame, before callback1 runs
// the battle's main function, so a key added here is held when BattleMainCB2 reads it. A battle
// left before END (BattleMainCB2 on a held B) has CB2_QuitRecordedBattle as its callback2 while
// its fade runs, and THEN would never run.
void ReplayTest_AtFrame(void)
{
    sFrame++;
    RecordMoveTypeAtMoveAnim();
    if (gMain.callback2 == CB2_QuitRecordedBattle)
        Test_ExitWithResult(TEST_RESULT_FAIL, SourceLine(0), "%s:%d: the battle left before END, at op %d of %d", gTestRunnerState.test->filename, SourceLine(0), gReplayProgress.done, gReplayProgress.total);
    if (sHoldB)
        gMain.heldKeys |= B_BUTTON;
}

void ReplayTest_AtOutroStart(void)
{
    sProgressAtOutroStart = gReplayProgress;
    sLowHpBeepAtOutroStart = ReplayTest_PlaysLowHpBeep();
}

const struct ReplayProgress *ReplayTest_ProgressAtOutroStart(void)
{
    return &sProgressAtOutroStart;
}

// The beep plays on the music player SE3 (sound/song_table.inc) until m4aSongNumStop stops it or
// its song ends.
bool32 ReplayTest_PlaysLowHpBeep(void)
{
    return gMPlayInfo_SE3.songHeader == gSongTable[SE_LOW_HEALTH].header && IsSpecialSEPlaying();
}

bool32 ReplayTest_LowHpBeepAtOutroStart(void)
{
    return sLowHpBeepAtOutroStart;
}

void ReplayTest_AtOutroReturn(u32 position)
{
    sVisibleAtOutroReturn[position] = !gSprites[gBattlerSpriteIds[Replay_GetBattler(position)]].invisible;
    sAloneAtOutroReturn[position] = (gBattleControllerExecFlags == 0);
}

bool32 ReplayTest_VisibleAtReturn(u32 position)
{
    return sVisibleAtOutroReturn[position];
}

bool32 ReplayTest_AloneAtReturn(u32 position)
{
    return sAloneAtOutroReturn[position];
}

static void CheckRecordedOp(u32 op)
{
    if (op >= REPLAY_TEST_RECORDED_OPS)
        Test_ExitWithResult(TEST_RESULT_FAIL, SourceLine(0), "%s:%d: op %d is past the %d recorded ops", gTestRunnerState.test->filename, SourceLine(0), op, REPLAY_TEST_RECORDED_OPS);
}

u32 ReplayTest_KOAnimsAtOpStart(u32 op)
{
    CheckRecordedOp(op);
    return sKOAnimsAtOpStart[op];
}

u32 ReplayTest_FrameAtOpStart(u32 op)
{
    CheckRecordedOp(op);
    return sFramesAtOpStart[op];
}

u32 ReplayTest_AnimMoveTurnAtOpStart(u32 op)
{
    CheckRecordedOp(op);
    return sAnimMoveTurnsAtOpStart[op];
}

u32 ReplayTest_MoveTypeAtOpStart(u32 op)
{
    CheckRecordedOp(op);
    return sMoveTypesAtOpStart[op];
}

bool32 ReplayTest_IndicatorShownAtOpStart(u32 op, u32 side)
{
    CheckRecordedOp(op);
    return sIndicatorsShownAtOpStart[op][side];
}

bool32 ReplayTest_PopUpHeldAtOpStart(u32 op)
{
    CheckRecordedOp(op);
    return sPopUpsHeldAtOpStart[op];
}

// gReplayProgress.done is the number of the op that runs: it counts the ops that ended.
void ReplayTest_AtPrint(u32 frames)
{
    if (gReplayProgress.done < REPLAY_TEST_RECORDED_OPS)
        sPrintWaits[gReplayProgress.done] = frames;
}

u32 ReplayTest_PrintWait(u32 op)
{
    CheckRecordedOp(op);
    return sPrintWaits[op];
}

u32 ReplayTest_MoveTypeAtMoveAnim(void)
{
    return sMoveTypeAtMoveAnim;
}

const struct ReplayTestTrainerSprite *ReplayTest_TrainerSpriteAtOpStart(u32 op, u32 side)
{
    CheckRecordedOp(op);
    return &sTrainerSpritesAtOpStart[op][side];
}

// The color BlendPalette makes of color, coeff sixteenths of the way to blendColor.
static u16 BlendColor(u16 color, u32 coeff, u16 blendColor)
{
    s32 r = GET_R(color), g = GET_G(color), b = GET_B(color);

    return RGB(r + (((GET_R(blendColor) - r) * (s32)coeff) >> 4),
               g + (((GET_G(blendColor) - g) * (s32)coeff) >> 4),
               b + (((GET_B(blendColor) - b) * (s32)coeff) >> 4));
}

bool32 ReplayTest_IsPaletteBlended(u32 battler, u32 coeff, u16 color)
{
    const u16 *own = GetMonFrontSpritePal(GetBattlerMon(battler));
    u32 i;

    for (i = 0; i < 16; i++)
    {
        if (gPlttBufferUnfaded[OBJ_PLTT_ID(battler) + i] != BlendColor(own[i], coeff, color))
            return FALSE;
    }
    return TRUE;
}

bool32 ReplayTest_ShowsIndicator(u32 battler, u32 paletteTag)
{
    const struct Sprite *indicator = &gSprites[gBattleStruct->gimmick.indicatorSpriteId[battler]];

    return !indicator->invisible && indicator->oam.paletteNum == IndexOfSpritePaletteTag(paletteTag);
}

static void CB2_ReplayTest_Done(void)
{
    Replay_Unload();
    SetMainCallback2(CB2_TestRunner);
}

// As TearDownBattle in test_runner_battle.c, for a battle that ended or was cut short: each free
// does nothing for what is already freed.
static void ReplayTest_TearDown(void *data)
{
    u32 i;

    for (i = 0; i < MAX_BATTLE_TRAINERS; i++)
    {
        ZeroPartyMons(gParties[i]);
        gPartiesCount[i] = 0;
    }
    for (i = 0; i < MAX_BATTLERS_COUNT; i++)
    {
        gBattlerBattleController[i] = BATTLE_CONTROLLER_NONE;
        gBattlerPartyIndexes[i] = 0;
    }
    FreeMonSpritesGfx();
    FreeBattleSpritesData();
    FreeBattleResources();
    FreeAllWindowBuffers();
    gMain.inBattle = FALSE;
    Replay_Unload();
}

// Without progress for 60 seconds the runner stops the test as a timeout.
static bool32 ReplayTest_CheckProgress(void *data)
{
    bool32 madeProgress = sCheckedProgress < gReplayProgress.done;
    sCheckedProgress = gReplayProgress.done;
    return madeProgress;
}

const struct TestRunner gReplayTestRunner =
{
    .setUp = ReplayTest_SetUp,
    .run = ReplayTest_Run,
    .tearDown = ReplayTest_TearDown,
    .checkProgress = ReplayTest_CheckProgress,
};
