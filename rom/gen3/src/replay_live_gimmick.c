#include "global.h"
#include "battle.h"
#include "battle_controllers.h"
#include "battle_dynamax.h"
#include "battle_gimmick.h"
#include "battle_message.h"
#include "item.h"
#include "main.h"
#include "move.h"
#include "pokemon.h"
#include "replay_interpreter.h"
#include "replay_ops.h"
#include "replay_stream.h"
#include "sprite.h"
#include "string_util.h"
#include "constants/battle.h"
#include "constants/items.h"
#include "constants/moves.h"
#include "constants/pokemon.h"

// The gimmick of live play's move menu (#252): START switches it on, as in the game. CHOOSE names the
// one that Showdown offers the battler, and the expansion's own menu shows it by usableGimmick: Mega
// Evolution, Ultra Burst, Dynamax and Tera with the trigger alone, a Z-Move with a view of its own.
//
// A Z-Move's menu asks the battle for more: the crystal in the battle mon's item, the Z-Power Ring in
// the bag, and the battle mon's PP, as a move without any has no Z-Move. A replay's battle has none of
// them. So the menu gets them for as long as it is open, and Replay_WithdrawGimmick takes them back.

STATIC_ASSERT(REPLAY_GIMMICK_NONE == GIMMICK_NONE, ReplayGimmickNone);
STATIC_ASSERT(REPLAY_GIMMICK_MEGA == GIMMICK_MEGA, ReplayGimmickMega);
STATIC_ASSERT(REPLAY_GIMMICK_ULTRA_BURST == GIMMICK_ULTRA_BURST, ReplayGimmickUltraBurst);
STATIC_ASSERT(REPLAY_GIMMICK_Z_MOVE == GIMMICK_Z_MOVE, ReplayGimmickZMove);
STATIC_ASSERT(REPLAY_GIMMICK_DYNAMAX == GIMMICK_DYNAMAX, ReplayGimmickDynamax);
STATIC_ASSERT(REPLAY_GIMMICK_TERA == GIMMICK_TERA, ReplayGimmickTera);
STATIC_ASSERT(REPLAY_GIMMICK_TERA + 1 == GIMMICKS_COUNT, ReplayGimmicksCoverTheGame);

// What the battle held before a Z-Move's menu.
struct ZMoveLoan
{
    u16 item;
    u16 moves[MAX_MON_MOVES];
    u8 pp[MAX_MON_MOVES];
    bool8 out;  // the battle mon holds the menu's crystal, moves and PP
    bool8 ring; // the bag's Z-Power Ring is ours
};

static EWRAM_DATA struct ZMoveLoan sLoan = {0};

static void LendZMove(u32 battler, u32 crystal, const struct ChooseMoveStruct *moves)
{
    struct BattlePokemon *mon = &gBattleMons[battler];
    u32 i;

    sLoan.item = mon->item;
    mon->item = crystal;
    for (i = 0; i < MAX_MON_MOVES; i++)
    {
        sLoan.moves[i] = mon->moves[i];
        sLoan.pp[i] = mon->pp[i];
        mon->moves[i] = moves->moves[i];
        mon->pp[i] = moves->currentPP[i];
    }
    sLoan.ring = !CheckBagHasItem(ITEM_Z_POWER_RING, 1) && AddBagItem(ITEM_Z_POWER_RING, 1);
    sLoan.out = TRUE;
}

static void TakeZMoveBack(u32 battler)
{
    struct BattlePokemon *mon = &gBattleMons[battler];
    u32 i;

    if (!sLoan.out)
        return;
    mon->item = sLoan.item;
    for (i = 0; i < MAX_MON_MOVES; i++)
    {
        mon->moves[i] = sLoan.moves[i];
        mon->pp[i] = sLoan.pp[i];
    }
    if (sLoan.ring)
        RemoveBagItem(ITEM_Z_POWER_RING, 1);
    memset(&sLoan, 0, sizeof(sLoan));
}

// The menu's own marks. The engine clears viewing only as the player leaves the view by a key.
static void ClearMarks(void)
{
    gBattleStruct->gimmick.playerSelect = FALSE;
    gBattleStruct->zmove.viewing = FALSE;
}

void Replay_OfferGimmick(u32 battler, const volatile u8 *operands, const struct ChooseMoveStruct *moves)
{
    u32 gimmick = operands[REPLAY_CHOOSE_OFFSET_GIMMICK];
    u32 value = Replay_ReadU16(operands + REPLAY_CHOOSE_OFFSET_GIMMICK_VALUE);

    memset(&sLoan, 0, sizeof(sLoan));
    ClearMarks();
    gBattleStruct->gimmick.usableGimmick[battler] = gimmick;
    if (gimmick == GIMMICK_TERA)
        SetMonData(GetBattlerMon(battler), MON_DATA_TERA_TYPE, &value);
    else if (gimmick == GIMMICK_Z_MOVE)
        LendZMove(battler, value, moves);
}

// A Max Move's name sets the type of the next move's animation (RedrawMaxMoves), so that goes too.
void Replay_WithdrawGimmick(u32 battler)
{
    TakeZMoveBack(battler);
    Replay_ShowGigantamax(battler, FALSE);
    ClearMarks();
    gBattleStruct->gimmick.usableGimmick[battler] = GIMMICK_NONE;
    gBattleStruct->dynamicMoveType = TYPE_NONE;
}

// The factor stays off everywhere else: with it the game draws a Dynamaxed mon as its Gigantamax form
// when it loads the sprite again, as after the party list.
void Replay_ShowGigantamax(u32 battler, bool32 shown)
{
    struct Pokemon *mon = GetBattlerMon(battler);

    if (GetMonData(mon, MON_DATA_GIGANTAMAX_FACTOR) != shown)
        SetMonData(mon, MON_DATA_GIGANTAMAX_FACTOR, &shown);
}

static bool32 ShowsMaxMoves(u32 battler)
{
    return GetActiveGimmick(battler) == GIMMICK_DYNAMAX || IsGimmickSelected(battler, GIMMICK_DYNAMAX);
}

// GetMaxMove leaves the type of a move that changes it, such as Weather Ball or Hidden Power, in
// dynamicMoveType, and then names every later Max Move in the menu by that type. So the four names
// are printed again, each with the type clear, unless the move's description covers them. As in
// MoveSelectionDisplayMoveNames, the cursor's place at a move is cleared before its name is printed:
// the first window of a row is wide enough for a Z-Move's name and covers the place at the
// right-hand move, where a tile of that move's name would show (#259). So the cursor goes last.
static void RedrawMaxMoves(u32 battler)
{
    const struct ChooseMoveStruct *moves = (const struct ChooseMoveStruct *)(&gBattleResources->bufferA[battler][4]);
    u32 i;

    if (gBattleStruct->dynamicMoveType == TYPE_NONE)
        return;
    gBattleStruct->dynamicMoveType = TYPE_NONE;
    if (!ShowsMaxMoves(battler) || gBattleStruct->descriptionSubmenu)
        return;
    for (i = 0; i < MAX_MON_MOVES; i++)
    {
        MoveSelectionDestroyCursorAt(i);
        StringCopy(gDisplayedStringBattle, GetMoveName(GetMaxMove(battler, moves->moves[i])));
        BattlePutTextOnWindow(gDisplayedStringBattle, i + B_WIN_MOVE_NAME_1);
        gBattleStruct->dynamicMoveType = TYPE_NONE;
    }
    MoveSelectionCreateCursorAt(gMoveSelectionCursor[battler], 0);
}

// Three gaps of the expansion's Z-Move menu, each seen on the frame after the key that opens it:
// - START at a move whose Z-Move has no trigger, as one without PP, would change a sprite that is not
//   there. It goes no further.
// - B from the show of a spread's or a field's targets leaves the Z-Move on the screen without its
//   view. The view comes back, and B leaves it for the four moves.
// - B from the target cursor goes back to the four moves with the trigger still pressed.
static void TendZMove(u32 battler)
{
    u32 trigger = gBattleStruct->gimmick.triggerSpriteId;

    if (gBattlerControllerFuncs[battler] != HandleInputChooseMove)
        return;
    if (!gBattleStruct->zmove.viable)
        gMain.newKeys &= ~START_BUTTON;
    if (gBattleStruct->gimmick.playerSelect)
        gBattleStruct->zmove.viewing = TRUE;
    else if (trigger != 0xFF && gSprites[trigger].animNum != 0)
        ChangeGimmickTriggerSprite(trigger, 0);
}

void Replay_TendMoveMenu(u32 battler)
{
    RedrawMaxMoves(battler);
    if (gBattleStruct->gimmick.usableGimmick[battler] == GIMMICK_Z_MOVE)
        TendZMove(battler);
}
