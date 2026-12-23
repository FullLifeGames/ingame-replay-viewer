#include "global.h"
#include "battle.h"
#include "battle_gfx_sfx_util.h"
#include "battle_interface.h"
#include "replay_interpreter.h"
#include "replay_ops.h"
#include "replay_stream.h"
#include "constants/battle.h"

// The ops of the field and the ability pop-ups (#6): WEATHER, TERRAIN (#146), VOLATILE and
// ABILITY. They change the battle's state and send no controller command; the animations and texts
// around them come as ops of their own.

// The gBattleWeather of each REPLAY_WEATHER_*: the weather a move or an ability starts. The
// stream says when it ends, so it gets no duration.
static const u16 sWeathers[] =
{
    [REPLAY_WEATHER_NONE]         = B_WEATHER_NONE,
    [REPLAY_WEATHER_RAIN]         = B_WEATHER_RAIN_NORMAL,
    [REPLAY_WEATHER_SUN]          = B_WEATHER_SUN_NORMAL,
    [REPLAY_WEATHER_SAND]         = B_WEATHER_SANDSTORM,
    [REPLAY_WEATHER_HAIL]         = B_WEATHER_HAIL,
    [REPLAY_WEATHER_SNOW]         = B_WEATHER_SNOW,
    // The primal weathers (#227).
    [REPLAY_WEATHER_HEAVY_RAIN]   = B_WEATHER_RAIN_PRIMAL,
    [REPLAY_WEATHER_HARSH_SUN]    = B_WEATHER_SUN_PRIMAL,
    [REPLAY_WEATHER_STRONG_WINDS] = B_WEATHER_STRONG_WINDS,
};

STATIC_ASSERT(ARRAY_COUNT(sWeathers) == REPLAY_WEATHER_STRONG_WINDS + 1, ReplayWeathersCoverTheFormat);

// WEATHER: the battle's weather.
bool32 Replay_OpWeather(const volatile u8 *operands, u32 step)
{
    gBattleWeather = sWeathers[operands[0]];
    return TRUE;
}

// The enum BattleTerrain of each REPLAY_TERRAIN_*. The stream says when a terrain ends, so it gets
// no timer.
static const u8 sTerrains[] =
{
    [REPLAY_TERRAIN_NONE]     = B_TERRAIN_NONE,
    [REPLAY_TERRAIN_ELECTRIC] = B_TERRAIN_ELECTRIC,
    [REPLAY_TERRAIN_GRASSY]   = B_TERRAIN_GRASSY,
    [REPLAY_TERRAIN_MISTY]    = B_TERRAIN_MISTY,
    [REPLAY_TERRAIN_PSYCHIC]  = B_TERRAIN_PSYCHIC,
};

STATIC_ASSERT(ARRAY_COUNT(sTerrains) == REPLAY_TERRAIN_PSYCHIC + 1, ReplayTerrainsCoverTheFormat);

// TERRAIN: the battle's terrain, set where the game sets it, before what plays of it
// (TryChangeBattleTerrain, setterrain). With B_TERRAIN_BG_CHANGE, LoadDefaultBg draws the terrain's
// background after every animation, and B_ANIM_RESTORE_BG fades to it.
bool32 Replay_OpTerrain(const volatile u8 *operands, u32 step)
{
    gFieldTimers.terrain = sTerrains[operands[0]];
    return TRUE;
}

// VOLATILE: Substitute, the only volatile of the format. The controller puts the mon's sprite
// behind its substitute after the Substitute move's animation (TrySetBehindSubstituteSpriteBit);
// when the substitute goes, the sprite bit goes with it, as the fade animation clears it on screen.
bool32 Replay_OpVolatile(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    bool32 on = operands[2];

    gBattleMons[battler].volatiles.substitute = on;
    if (!on)
        ClearBehindSubstituteBit(battler);
    return TRUE;
}

// ABILITY: the mon's ability, as Trace leaves it, and its pop-up. Show draws it as
// BS_ShowAbilityPopup does and waits B_WAIT_TIME_SHORT frames; hide lets it slide out as
// BS_DestroyAbilityPopup does, and the pop-up frees its own graphics once it is gone.
bool32 Replay_OpAbility(const volatile u8 *operands, u32 step)
{
    u32 battler = Replay_GetBattler(operands[0]);
    u32 ability = Replay_ReadU16(operands + 1);

    if (step != 0)
        return TRUE;
    gBattleMons[battler].ability = ability;
    if (!operands[3])
    {
        DestroyAbilityPopUp(battler);
        return TRUE;
    }
    CreateAbilityPopUp(battler, ability, IsDoubleBattle());
    Replay_Wait(B_WAIT_TIME_SHORT);
    return FALSE;
}
