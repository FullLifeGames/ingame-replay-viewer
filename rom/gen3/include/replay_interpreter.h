#ifndef GUARD_REPLAY_INTERPRETER_H
#define GUARD_REPLAY_INTERPRETER_H

#include "main.h"
#include "replay_live.h"
#include "replay_progress.h"

// The ROM interpreter (#6): our stand-in for the battle engine. It plays an instruction stream
// (replay_stream.h) in a recorded link battle: BeginBattleIntro hands the battle main loop to it
// (patch 0001), and each frame it runs one step of the current instruction.

// Why the interpreter refuses a stream. It checks the whole stream before a battle starts, and each
// part of a live stream before it plays it (#192).
// REPLAY_ERROR_ORDER stays last: the refusal texts (replay_refusal.c), their STATIC_ASSERT and
// their test count the codes up to it.
enum ReplayError
{
    REPLAY_ERROR_NONE,
    REPLAY_ERROR_EMPTY,   // a stream of no bytes, as in the replay slot of the built ROM
    REPLAY_ERROR_VERSION, // a stream version other than REPLAY_STREAM_VERSION
    REPLAY_ERROR_HEADER,  // a header size, table entry size or instruction span of another layout, or a replay slot header the ROM cannot read
    REPLAY_ERROR_OP,      // an op outside the format
    REPLAY_ERROR_SIZE,    // a size byte other than the op's own
    REPLAY_ERROR_OVERRUN, // an instruction running past the end of the instructions
    REPLAY_ERROR_NO_END,  // the instructions do not end with their only END, or a live stream's or its part's with CHOOSE or PART_END
    REPLAY_ERROR_OPERAND, // an operand outside its range, a party slot without a mon, a MON's record that is no mon, or a PRINT text that is not glyphs and one EOS
    REPLAY_ERROR_TEAM,    // a trainer or team table entry outside its range, a trainer pic its side cannot draw, or a side without a mon
    REPLAY_ERROR_ORDER,   // an instruction that breaks the order rules (replay_stream.h)
};

// What the interpreter does after END. The ROM plays the outro (replay_outro.c) and then holds
// the black screen; the tests leave the battle through CB2_QuitRecordedBattle at once, or after
// the outro.
enum ReplayEnd
{
    REPLAY_OUTRO_THEN_HOLD,
    REPLAY_EXIT_AT_END,
    REPLAY_OUTRO_THEN_EXIT,
};

// How far the replay is. The tests read it, and the screenshot tool finds it by its symbol.
struct ReplayProgress
{
    u16 done;  // instructions finished
    u16 total; // instructions in the stream
    u16 turn;  // the number of the last TURN
    u8 error;  // enum ReplayError
    u8 finished;
    u8 playing; // the interpreter runs the battle: from the frame BeginBattleIntro hands it gBattleMainFunc
    u8 padding[3]; // the 12 bytes the GBA build's -mabi=apcs-gnu gives the struct, spelt out for the WebAssembly build
};

STATIC_ASSERT(offsetof(struct ReplayProgress, done) == REPLAY_PROGRESS_OFFSET_DONE, ReplayProgressDoneOffset);
STATIC_ASSERT(offsetof(struct ReplayProgress, total) == REPLAY_PROGRESS_OFFSET_TOTAL, ReplayProgressTotalOffset);
STATIC_ASSERT(offsetof(struct ReplayProgress, turn) == REPLAY_PROGRESS_OFFSET_TURN, ReplayProgressTurnOffset);
STATIC_ASSERT(offsetof(struct ReplayProgress, error) == REPLAY_PROGRESS_OFFSET_ERROR, ReplayProgressErrorOffset);
STATIC_ASSERT(offsetof(struct ReplayProgress, finished) == REPLAY_PROGRESS_OFFSET_FINISHED, ReplayProgressFinishedOffset);
STATIC_ASSERT(offsetof(struct ReplayProgress, playing) == REPLAY_PROGRESS_OFFSET_PLAYING, ReplayProgressPlayingOffset);
STATIC_ASSERT(sizeof(struct ReplayProgress) == REPLAY_PROGRESS_SIZE, ReplayProgressSize);

extern struct ReplayProgress gReplayProgress;

// What live play reports (#191): CHOOSE's menu and its pick. replay_live.h says how the page reads
// and closes it.
struct ReplayLive
{
    u16 menu;  // the number of the last CHOOSE that opened a menu, from 1
    u16 close; // written by the page: the number of the menu to close
    u8 state;  // REPLAY_LIVE_STATE_*
    u8 end;    // REPLAY_LIVE_END_*
    u8 slot;   // a move's place 0 to 3, or the party slot 0 to 5
    u8 gimmick; // the move was picked with the gimmick that CHOOSE offers
    u8 target; // REPLAY_POSITION_*: where a move aims
    u8 padding[3]; // as ReplayProgress's
};

STATIC_ASSERT(offsetof(struct ReplayLive, menu) == REPLAY_LIVE_OFFSET_MENU, ReplayLiveMenuOffset);
STATIC_ASSERT(offsetof(struct ReplayLive, close) == REPLAY_LIVE_OFFSET_CLOSE, ReplayLiveCloseOffset);
STATIC_ASSERT(offsetof(struct ReplayLive, state) == REPLAY_LIVE_OFFSET_STATE, ReplayLiveStateOffset);
STATIC_ASSERT(offsetof(struct ReplayLive, end) == REPLAY_LIVE_OFFSET_END, ReplayLiveEndOffset);
STATIC_ASSERT(offsetof(struct ReplayLive, slot) == REPLAY_LIVE_OFFSET_SLOT, ReplayLiveSlotOffset);
STATIC_ASSERT(offsetof(struct ReplayLive, gimmick) == REPLAY_LIVE_OFFSET_GIMMICK, ReplayLiveGimmickOffset);
STATIC_ASSERT(offsetof(struct ReplayLive, target) == REPLAY_LIVE_OFFSET_TARGET, ReplayLiveTargetOffset);
STATIC_ASSERT(sizeof(struct ReplayLive) == REPLAY_LIVE_SIZE, ReplayLiveSize);

extern struct ReplayLive gReplayLive;

// The ROM's first callback (replay_boot.c, patch 0003): plays the stream in the replay slot.
void CB2_ReplayBoot(void);

// Checks a stream without playing it.
enum ReplayError Replay_Validate(const volatile u8 *stream, u32 length);

// Checks a stream and, if it plays, sets up the recorded battle and starts it with CB2_InitBattle.
// afterBattle runs when the battle has been left.
enum ReplayError Replay_Start(const volatile u8 *stream, u32 length, enum ReplayEnd end, MainCallback afterBattle);

// The seed of the generator Replay_Start draws the replay mons' personalities from (#103);
// replay_setup.c says why it is 129600.
// MON draws its mon's from a generator of the slot's own, whose seed counts on from it.
#define REPLAY_PERSONALITY_SEED 129600

// Called at the end of BeginBattleIntro (patch 0001): takes over gBattleMainFunc while a replay is
// loaded, and does nothing in any other battle.
void Replay_TakeOverBattleMain(void);

bool32 Replay_IsLoaded(void);

// Called by the recorded controllers when they draw a trainer (patch 0004): the stream's trainer
// pic of the battler's side while a replay is loaded, else fallback, so every other battle keeps
// its own pic.
u32 Replay_GetTrainerPic(u32 battler, u32 fallback);

// Called as the intro has sent both rows of balls to the controllers, which draw them after it:
// takes the balls past the team size off in a live stream (#252).
void Replay_LimitPartySummaries(const volatile u8 *stream);

// Called where the battle picks its environment and draws its background (patch 0005): the stream's
// background plus one while a replay is loaded, else what the test runner forces, 0 for none, so
// every other battle keeps its own.
u32 Replay_GetForcedEnvironment(void);

// Called at the start of ReloadBattlerSprites (patch 0006), which draws a battler's sprite and
// healthbox again from its party slot in Ally Switch's animation: while a replay is loaded, a slot
// that both allies share gets the battler's own numbers first. Does nothing in any other battle.
void Replay_BeforeBattlerReload(u32 battler);

// Called by the summary's move page (patch 0008): the max PP that SET gave the move at place (0 to 3)
// of the mon in this row of the party list, while a replay is loaded. fallback is the game's own
// count, for a mon that no SET named and for every other battle.
u32 Replay_GetSummaryMaxPp(u32 row, u32 place, u32 fallback);

// Called by UpdateHpTextInHealthbox (patch 0002): TRUE while a replay is loaded whose
// header does not set REPLAY_STREAM_FLAG_HP_NUMBERS, so the near side's healthbox shows its HP bar
// without numbers, as the far side's does.
bool32 Replay_HidesHpNumbers(void);

#if TESTING
// Defined by the test runner (test/replay_test_runner.c): the interpreter calls it once it leaves
// the battle, after END or after the outro, while the battle is still up.
void ReplayTest_AtEnd(void);
// Called when op number op (counted from 0) starts, after every wait before it.
void ReplayTest_AtOpStart(u32 op);
// Called when a PRINT puts its text up, with the frames it waits after it.
void ReplayTest_AtPrint(u32 frames);
// Called once, when the outro runs its first step: on the frame after END, as END leaves no
// controller busy and no wait, or later when END showed a hidden mon.
void ReplayTest_AtOutroStart(void);
// Called on each frame the interpreter runs the battle, from the takeover to END, before
// BattleMainCB2 reads the held keys on that frame.
void ReplayTest_AtFrame(void);
// Called when the outro sends the mon at a position (REPLAY_POSITION_*) back into its ball, before
// the controller command.
void ReplayTest_AtOutroReturn(u32 position);
// Called on each frame the interpreter waits at the held end of a live stream (#192), before it
// returns; a raise of the header's length there reaches the interpreter on the next frame.
void ReplayTest_AtHeldEnd(void);
// Called when the refusal screen of a refused part is up: the test checks the battle there and
// leaves it.
void ReplayTest_AtRefusal(void);
#endif

// Forgets the loaded replay; gReplayProgress stays readable.
void Replay_Unload(void);

// For replay_setup.c: checks the stream and loads it into the interpreter.
enum ReplayError Replay_Load(const volatile u8 *stream, u32 length, enum ReplayEnd end);

// What the checks find in the instructions they let through, and what the next part of a live
// stream starts from (#192).
struct ReplayStreamFacts
{
    u16 count;            // the instructions
    u8 positionsOutAtEnd; // a bit for each REPLAY_POSITION_* whose battler is out after the last instruction, for the outro
    u8 presence[4];       // where the battler of each REPLAY_POSITION_* is, for the order rules
    bool8 introduced;     // the first instruction is INTRO
    bool8 ended;          // the last instruction is END
    u8 held[2];           // for each side, a bit for each party slot that holds a mon: the table's or a MON's
    u8 shown[2];          // for each side, a bit for each party slot that an op brought to the field, for MON
};

// For the interpreter: Replay_Validate, which also gives the stream's facts (replay_stream_check.c).
// It checks the header, the teams and the instructions the header's length holds.
enum ReplayError Replay_ValidateStream(const volatile u8 *stream, u32 length, struct ReplayStreamFacts *facts);

// Checks the instructions from byte from to byte to of a stream that Replay_ValidateStream let
// through, a part the page appended to a live stream, with the facts of the instructions before
// it, and adds the part's facts.
enum ReplayError Replay_ValidatePart(const volatile u8 *stream, u32 from, u32 to, struct ReplayStreamFacts *facts);

// Reads from a stream, which may lie in ROM (replay_stream.c). Numbers are little-endian.
u32 Replay_ReadU16(const volatile u8 *bytes);
u32 Replay_ReadU32(const volatile u8 *bytes);
bool32 Replay_IsDouble(const volatile u8 *stream);
bool32 Replay_IsLive(const volatile u8 *stream);
bool32 Replay_HasHpNumbers(const volatile u8 *stream);
const volatile u8 *Replay_GetTrainer(const volatile u8 *stream, u32 side);
const volatile u8 *Replay_GetMon(const volatile u8 *stream, u32 side, u32 slot); // the table's record
bool32 Replay_HoldsMon(const volatile u8 *stream, u32 side, u32 slot);

#endif // GUARD_REPLAY_INTERPRETER_H
