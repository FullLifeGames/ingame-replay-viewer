#include "global.h"
#include "battle.h"
#include "battle_controllers.h"
#include "battle_interface.h"
#include "battle_main.h"
#include "move.h"
#include "replay_interpreter.h"
#include "replay_ops.h"
#include "replay_stream.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/battle_move_effects.h"
#include "constants/moves.h"

// The ops of a switch (#6): WITHDRAW and SWITCH_IN, as a battle script switches a mon
// (returntoball, then switchindataupdate and switchinanim in BattleScript_EffectBatonPass and the
// switch scripts). After a faint the stream has no WITHDRAW: the faint animation has taken the mon
// off the field.

void Replay_ReturnMonToBall(u32 position)
{
    u32 battler = Replay_GetBattler(position);

    BtlController_EmitReturnMonToBall(battler, B_COMM_TO_CONTROLLER, FALSE);
    MarkBattlerForControllerExec(battler);
}

// The stream plays the battle log's disguise by its party slot, and the end of the disguise as
// ILLUSION_OFF. The game's own Illusion would pick a disguise of its own, the last alive party
// member (SetIllusionMon), the first time a sprite, a healthbox or a message asks for it
// (GetIllusionMonPtr). So the mon that enters has it off before its animation reads it, as after
// B_ANIM_ILLUSION_OFF.
void Replay_KeepIllusionOff(u32 battler)
{
    gBattleStruct->illusion[battler].state = ILLUSION_OFF;
}

// WITHDRAW: the mon goes back into its ball.
bool32 Replay_OpWithdraw(const volatile u8 *operands, u32 step)
{
    if (step != 0)
        return TRUE;
    Replay_ReturnMonToBall(operands[0]);
    return FALSE;
}

// SWITCH_IN: the party mon takes the field, the engine clears what a mon that enters loses
// (SwitchInClearSetData: stat stages, volatiles, notOnField after a faint), and the ball releases
// it. After Baton Pass the stages and the substitute stay, as Cmd_switchindataupdate and
// switchinanim keep them; SwitchInClearSetData carries the volatiles over from the old copy.
// Baton Pass counts only for the switch of its user, and only once: the engine clears gCurrentMove
// when the action ends (HandleAction_ActionFinished), and so does this op, before
// SwitchInClearSetData reads it for any other switch and after it for the Baton Pass one.
bool32 Replay_OpSwitchIn(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    u32 slot = operands[1];
    bool32 batonPass = (battler == gBattlerAttacker && GetMoveEffect(gCurrentMove) == EFFECT_BATON_PASS);
    struct BattlePokemon old;

    if (step != 0)
        return TRUE;
    old = gBattleMons[battler];
    Replay_PutMonOnField(battler, slot, Replay_ReadU16(operands + 2), operands[4]);
    if (batonPass)
        memcpy(gBattleMons[battler].statStages, old.statStages, sizeof(old.statStages));
    else
        gCurrentMove = MOVE_NONE;
    SwitchInClearSetData(battler, &old.volatiles);
    gCurrentMove = MOVE_NONE;
    Replay_KeepIllusionOff(battler);
    BtlController_EmitSwitchInAnim(battler, B_COMM_TO_CONTROLLER, slot, FALSE, batonPass);
    MarkBattlerForControllerExec(battler);
    return FALSE;
}

// The real mon behind a disguise takes the position from its party slot, as Replay_PutMonOnField
// puts a mon there. It keeps the HP, the status, the stat stages and the volatiles of the
// disguise: in the game the two are one battle mon, and the battle log's client copies HP and
// status over too.
static void TakeOffDisguise(u32 battler, u32 slot)
{
    struct BattlePokemon disguise = gBattleMons[battler];

    Replay_PutMonOnField(battler, slot, disguise.hp, REPLAY_STATUS_NONE);
    SetMonData(GetBattlerMon(battler), MON_DATA_STATUS, &disguise.status1);
    gBattleMons[battler].status1 = disguise.status1;
    memcpy(gBattleMons[battler].statStages, disguise.statStages, sizeof(disguise.statStages));
    gBattleMons[battler].volatiles = disguise.volatiles;
}

// The animations of BattleScript_IllusionOff: the morph, with a substitute swapped away before it
// and back after it.
static const u16 sIllusionOffAnims[] =
{
    B_ANIM_SWAP_FROM_SUBSTITUTE,
    B_ANIM_ILLUSION_OFF,
    B_ANIM_SWAP_TO_SUBSTITUTE,
};

// ILLUSION_OFF: the disguise ends in place, as BattleScript_IllusionOff plays it before
// STRINGID_ILLUSIONWOREOFF, which comes as PRINT. B_ANIM_ILLUSION_OFF's AnimTask_TransformMon
// draws the species of the battler's party mon (HandleSpeciesGfxDataChange) and reads no Illusion
// state, which stays off. A mon behind a substitute swaps it away first and back after. Then the
// healthbox shows the real mon: the game's updatenick redraws the name alone, as its level and HP
// were the real mon's all along, and the stream's were the disguise's, so the whole healthbox is
// redrawn.
bool32 Replay_OpIllusionOff(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    bool32 substitute = gBattleMons[battler].volatiles.substitute;
    // Without a substitute the two swaps, the first and the last animation, are left out.
    u32 first = substitute ? 0 : 1;
    u32 end = substitute ? ARRAY_COUNT(sIllusionOffAnims) : ARRAY_COUNT(sIllusionOffAnims) - 1;

    if (step == 0)
        TakeOffDisguise(battler, operands[1]);
    if (first + step < end)
    {
        BtlController_EmitBattleAnimation(battler, B_COMM_TO_CONTROLLER, sIllusionOffAnims[first + step], 0);
        MarkBattlerForControllerExec(battler);
        return FALSE;
    }
    UpdateHealthboxAttribute(gHealthboxSpriteIds[battler], GetBattlerMon(battler), HEALTHBOX_ALL);
    return TRUE;
}
