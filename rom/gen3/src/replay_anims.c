#include "global.h"
#include "battle.h"
#include "battle_controllers.h"
#include "replay_interpreter.h"
#include "replay_ops.h"
#include "replay_stream.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"

// ANIM (#6): the stream's own animation numbers (REPLAY_ANIM_*) mapped to the game's. A general
// animation is a B_ANIM_* of the battle animation table, played as a battle script's
// playanimation plays it; a status animation is chosen by a STATUS1_* mask, as
// InitAndLaunchChosenStatusAnimation chooses it, so the table holds the mask; a volatile animation
// is chosen there by a VOLATILE_* id, as the battle script's volatileanimation sends it.

enum ReplayAnimKind
{
    REPLAY_ANIM_KIND_GENERAL,
    REPLAY_ANIM_KIND_STATUS,
    REPLAY_ANIM_KIND_VOLATILE,
};

struct ReplayAnim
{
    u8 kind; // enum ReplayAnimKind
    u32 id;  // B_ANIM_*, STATUS1_* or VOLATILE_*
};

static const struct ReplayAnim sAnims[] =
{
    [REPLAY_ANIM_SUBSTITUTE_FADE]     = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_SUBSTITUTE_FADE },
    [REPLAY_ANIM_HELD_ITEM_EFFECT]    = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_HELD_ITEM_EFFECT },
    [REPLAY_ANIM_HELD_ITEM_BERRY]     = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_HELD_ITEM_BERRY },
    [REPLAY_ANIM_RAIN_CONTINUES]      = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_RAIN_CONTINUES },
    [REPLAY_ANIM_SUN_CONTINUES]       = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_SUN_CONTINUES },
    [REPLAY_ANIM_SANDSTORM_CONTINUES] = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_SANDSTORM_CONTINUES },
    [REPLAY_ANIM_HAIL_CONTINUES]      = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_HAIL_CONTINUES },
    [REPLAY_ANIM_LEECH_SEED_DRAIN]    = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_LEECH_SEED_DRAIN },
    [REPLAY_ANIM_FOCUS_PUNCH_SETUP]   = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_FOCUS_PUNCH_SETUP },
    [REPLAY_ANIM_WISH_HEAL]           = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_WISH_HEAL },
    [REPLAY_ANIM_ITEM_STEAL]          = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_ITEM_STEAL },
    [REPLAY_ANIM_STATUS_PSN]          = { REPLAY_ANIM_KIND_STATUS,  STATUS1_POISON },
    [REPLAY_ANIM_STATUS_BRN]          = { REPLAY_ANIM_KIND_STATUS,  STATUS1_BURN },
    [REPLAY_ANIM_STATUS_SLP]          = { REPLAY_ANIM_KIND_STATUS,  STATUS1_SLEEP },
    [REPLAY_ANIM_STATUS_PRZ]          = { REPLAY_ANIM_KIND_STATUS,  STATUS1_PARALYSIS },
    [REPLAY_ANIM_STATUS_FRZ]          = { REPLAY_ANIM_KIND_STATUS,  STATUS1_FREEZE },
    [REPLAY_ANIM_SIMPLE_HEAL]         = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_SIMPLE_HEAL },
    [REPLAY_ANIM_SNOW_CONTINUES]      = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_SNOW_CONTINUES },
    [REPLAY_ANIM_HANGED_ON]           = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_HANGED_ON },
    // The fade to the terrain's background, or back to the battle's, after a terrain's line (#146).
    [REPLAY_ANIM_RESTORE_BG]          = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_RESTORE_BG },
    // Attract's hearts, B_ANIM_STATUS_INFATUATION, as BattleScript_MoveUsedIsInLove and
    // BattleScript_CuteCharmActivates play them (#146).
    [REPLAY_ANIM_INFATUATION]         = { REPLAY_ANIM_KIND_VOLATILE, VOLATILE_INFATUATION },
    // The confusion's animation, B_ANIM_STATUS_CONFUSION, as BattleScript_MoveUsedIsConfused and
    // BattleScript_ConfusionAfterRampage play it (#198).
    [REPLAY_ANIM_CONFUSION]           = { REPLAY_ANIM_KIND_VOLATILE, VOLATILE_CONFUSION },
    // The shield of a block by Protect's family, as BattleScript_TargetProtected plays it (#203).
    [REPLAY_ANIM_PROTECTED_ITSELF]    = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_PROTECTED_ITSELF },
    // Delta Stream's winds, as BattleScript_WeatherAbilityActivates and BattleScript_WeatherContinues
    // play them; heavy rain and harsh sunlight have the rain's and the sun's animation (#227).
    [REPLAY_ANIM_STRONG_WINDS]        = { REPLAY_ANIM_KIND_GENERAL, B_ANIM_STRONG_WINDS },
};

STATIC_ASSERT(ARRAY_COUNT(sAnims) == REPLAY_ANIM_STRONG_WINDS + 1, ReplayAnimsCoverTheFormat);

// ANIM: the animation on the side's mon; the op ends when the controller has played it.
bool32 Replay_OpAnim(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    const struct ReplayAnim *anim = &sAnims[operands[1]];

    if (step != 0)
        return TRUE;
    if (anim->kind == REPLAY_ANIM_KIND_STATUS)
        BtlController_EmitStatusAnimation(battler, B_COMM_TO_CONTROLLER, FALSE, anim->id);
    else if (anim->kind == REPLAY_ANIM_KIND_VOLATILE)
        BtlController_EmitStatusAnimation(battler, B_COMM_TO_CONTROLLER, TRUE, anim->id);
    else
        BtlController_EmitBattleAnimation(battler, B_COMM_TO_CONTROLLER, anim->id, 0);
    MarkBattlerForControllerExec(battler);
    return FALSE;
}

// TRAP_TURN: the end-of-turn animation of a trapped mon. BattleScript_WrapTurnDmg plays
// B_ANIM_TURN_TRAP with the trapping move as its argument (HandleEndTurnWrap), and
// AnimTask_GetTrappedMoveAnimId picks that move's own animation from it: Fire Spin's, Whirlpool's,
// Clamp's, Sand Tomb's, or the squeeze of Bind and Wrap.
bool32 Replay_OpTrapTurn(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);

    if (step != 0)
        return TRUE;
    BtlController_EmitBattleAnimation(battler, B_COMM_TO_CONTROLLER, B_ANIM_TURN_TRAP, Replay_ReadU16(operands + 1));
    MarkBattlerForControllerExec(battler);
    return FALSE;
}
