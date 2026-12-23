#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "test/battle.h"
#include "test/replay_test.h"
#include "constants/abilities.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/items.h"
#include "constants/moves.h"
#include "constants/species.h"

// The primal weathers (#227): Primordial Sea's heavy rain, Desolate Land's harsh sunlight and Delta
// Stream's strong winds. Each has a test in which the pinned game brings the weather in, says its
// turn and ends it as its mon goes back, and tests in which the interpreter plays the ops for the
// same. Heavy rain and harsh sunlight have the line and the animation of rain and sun for each
// turn; strong winds have their own. The game prints the start's line with no waitmessage, so its
// PRINT_WAIT is none, and the pause before the pop-up is BattleScript_WeatherAbilityActivates'.

struct PrimalWeather
{
    u16 species;
    u16 ability;
    u8 weather; // REPLAY_WEATHER_*
    u8 anim;    // REPLAY_ANIM_*
    u8 gameAnim; // B_ANIM_*
    u16 gameWeather; // B_WEATHER_*
    const u8 *starts;
    const u8 *continues;
    const u8 *ends;
};

enum { HEAVY_RAIN, HARSH_SUN, STRONG_WINDS };

static const struct PrimalWeather sPrimals[] =
{
    [HEAVY_RAIN] =
    {
        .species = SPECIES_KYOGRE_PRIMAL,
        .ability = ABILITY_PRIMORDIAL_SEA,
        .weather = REPLAY_WEATHER_HEAVY_RAIN,
        .anim = REPLAY_ANIM_RAIN_CONTINUES,
        .gameAnim = B_ANIM_RAIN_CONTINUES,
        .gameWeather = B_WEATHER_RAIN_PRIMAL,
        .starts = COMPOUND_STRING("A heavy rain began to fall!"),
        .continues = COMPOUND_STRING("Rain continues to fall."),
        .ends = COMPOUND_STRING("The heavy rain has lifted!"),
    },
    [HARSH_SUN] =
    {
        .species = SPECIES_GROUDON_PRIMAL,
        .ability = ABILITY_DESOLATE_LAND,
        .weather = REPLAY_WEATHER_HARSH_SUN,
        .anim = REPLAY_ANIM_SUN_CONTINUES,
        .gameAnim = B_ANIM_SUN_CONTINUES,
        .gameWeather = B_WEATHER_SUN_PRIMAL,
        .starts = COMPOUND_STRING("The sunlight turned extremely harsh!"),
        .continues = COMPOUND_STRING("The sunlight is strong."),
        .ends = COMPOUND_STRING("The extremely harsh sunlight faded!"),
    },
    [STRONG_WINDS] =
    {
        .species = SPECIES_RAYQUAZA_MEGA,
        .ability = ABILITY_DELTA_STREAM,
        .weather = REPLAY_WEATHER_STRONG_WINDS,
        .anim = REPLAY_ANIM_STRONG_WINDS,
        .gameAnim = B_ANIM_STRONG_WINDS,
        .gameWeather = B_WEATHER_STRONG_WINDS,
        .starts = COMPOUND_STRING("Mysterious strong winds are protecting Flying-type Pokémon!"),
        .continues = COMPOUND_STRING("The mysterious strong winds blow on regardless!"),
        .ends = COMPOUND_STRING("The mysterious strong winds have dissipated!"),
    },
};

// The primal's mon far and Wobbuffet near, both on the field, with a Wobbuffet behind each.
static void StartBattle(const struct PrimalWeather *primal)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, primal->species, 100);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WOBBUFFET, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
}

// BattleScript_WeatherAbilityActivates.
static void StartWeather(u32 side, const struct PrimalWeather *primal)
{
    ReplayStream_Pause(REPLAY_WAIT_SHORT, 1);
    ReplayStream_Ability(side, primal->ability, TRUE);
    ReplayStream_Weather(primal->weather);
    ReplayStream_PrintWait(REPLAY_WAIT_NONE);
    ReplayStream_Print(primal->starts);
    ReplayStream_Anim(side, primal->anim);
    ReplayStream_Ability(side, primal->ability, FALSE);
}

static void QueueStart(u32 line, struct BattlePokemon *mon, const struct PrimalWeather *primal)
{
    QueueAbility(line, mon, (struct AbilityEventContext) { .ability = primal->ability });
    QueueMessage(line, primal->starts);
    QueueAnimation(line, ANIM_TYPE_GENERAL, primal->gameAnim, (struct AnimationEventContext) { .attacker = mon });
}

#define START_TEST(_name, _primal) \
    REPLAY_TEST(_name) \
    { \
        STREAM \
        { \
            StartBattle(&sPrimals[_primal]); \
            StartWeather(REPLAY_SIDE_FAR, &sPrimals[_primal]); \
            ReplayStream_End(REPLAY_OUTCOME_NEAR_WON); \
        } \
        SCENE { QueueStart(__LINE__, farMon, &sPrimals[_primal]); } \
        THEN { EXPECT_EQ(gBattleWeather, sPrimals[_primal].gameWeather); } \
    }

START_TEST("Primordial Sea: the pop-up, the heavy rain's line, then the rain's animation", HEAVY_RAIN)
START_TEST("Desolate Land: the pop-up, the harsh sunlight's line, then the sun's animation", HARSH_SUN)
START_TEST("Delta Stream: the pop-up, the strong winds' line, then their animation", STRONG_WINDS)

// BattleScript_WeatherContinues, after a move: Weather Ball reads the weather for its look, and no
// move ends a primal weather.
#define TURN_TEST(_name, _primal) \
    REPLAY_TEST(_name) \
    { \
        STREAM \
        { \
            StartBattle(&sPrimals[_primal]); \
            ReplayStream_Weather(sPrimals[_primal].weather); \
            ReplayStream_Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR, MOVE_WEATHER_BALL); \
            ReplayStream_Print(sPrimals[_primal].continues); \
            ReplayStream_Anim(REPLAY_SIDE_FAR, sPrimals[_primal].anim); \
            ReplayStream_Turn(2); \
            ReplayStream_End(REPLAY_OUTCOME_NEAR_WON); \
        } \
        SCENE \
        { \
            ANIMATION(ANIM_TYPE_MOVE, MOVE_WEATHER_BALL, nearMon, target: farMon); \
            QueueMessage(__LINE__, sPrimals[_primal].continues); \
            ANIMATION(ANIM_TYPE_GENERAL, sPrimals[_primal].gameAnim, farMon); \
        } \
        THEN { EXPECT_EQ(gBattleWeather, sPrimals[_primal].gameWeather); } \
    }

TURN_TEST("Heavy rain stays past a move and plays its turn", HEAVY_RAIN)
TURN_TEST("Harsh sunlight stays past a move and plays its turn", HARSH_SUN)
TURN_TEST("Strong winds stay past a move and play their turn", STRONG_WINDS)

// trytoclearprimalweather: the end's line comes after the return and before the send-out.
#define END_TEST(_name, _primal) \
    REPLAY_TEST(_name) \
    { \
        STREAM \
        { \
            StartBattle(&sPrimals[_primal]); \
            ReplayStream_Weather(sPrimals[_primal].weather); \
            ReplayStream_Withdraw(REPLAY_SIDE_FAR); \
            ReplayStream_Weather(REPLAY_WEATHER_NONE); \
            ReplayStream_PrintWait(REPLAY_WAIT_NONE); \
            ReplayStream_Print(sPrimals[_primal].ends); \
            ReplayStream_Print(COMPOUND_STRING("Bob sent out Wobbuffet!")); \
            ReplayStream_SwitchIn(REPLAY_SIDE_FAR, 1, 100, REPLAY_STATUS_NONE); \
            ReplayStream_End(REPLAY_OUTCOME_NEAR_WON); \
        } \
        SCENE \
        { \
            QueueMessage(__LINE__, sPrimals[_primal].ends); \
            MESSAGE("Bob sent out Wobbuffet!"); \
        } \
        THEN { EXPECT_EQ(gBattleWeather, B_WEATHER_NONE); } \
    }

END_TEST("The heavy rain lifts: no weather", HEAVY_RAIN)
END_TEST("The harsh sunlight fades: no weather", HARSH_SUN)
END_TEST("The strong winds dissipate: no weather", STRONG_WINDS)

REPLAY_TEST("A primal weather takes the place of another with no end between them")
{
    STREAM
    {
        StartBattle(&sPrimals[HEAVY_RAIN]);
        StartWeather(REPLAY_SIDE_NEAR, &sPrimals[HARSH_SUN]);
        StartWeather(REPLAY_SIDE_FAR, &sPrimals[HEAVY_RAIN]);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        QueueStart(__LINE__, nearMon, &sPrimals[HARSH_SUN]);
        QueueStart(__LINE__, farMon, &sPrimals[HEAVY_RAIN]);
    }
    THEN { EXPECT_EQ(gBattleWeather, B_WEATHER_RAIN_PRIMAL); }
}

// The game itself.

SINGLE_BATTLE_TEST("Replay: engine: a primal weather starts, plays its turn, and ends between the return and the send-out")
{
    u32 species, item;
    const struct PrimalWeather *primal;

    PARAMETRIZE { species = SPECIES_KYOGRE;  item = ITEM_BLUE_ORB; primal = &sPrimals[HEAVY_RAIN]; }
    PARAMETRIZE { species = SPECIES_GROUDON; item = ITEM_RED_ORB;  primal = &sPrimals[HARSH_SUN]; }

    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET);
        OPPONENT(species) { Item(item); }
        OPPONENT(SPECIES_WOBBUFFET);
    }
    WHEN
    {
        TURN { }
        TURN { SWITCH(opponent, 1); }
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_PRIMAL_REVERSION, opponent);
        QueueAbility(__LINE__, opponent, (struct AbilityEventContext) { .ability = primal->ability });
        QueueMessage(__LINE__, primal->starts);
        ANIMATION(ANIM_TYPE_GENERAL, primal->gameAnim);
        QueueMessage(__LINE__, primal->continues);
        ANIMATION(ANIM_TYPE_GENERAL, primal->gameAnim);
        if (species == SPECIES_KYOGRE)
            MESSAGE("2 withdrew Kyogre!");
        else
            MESSAGE("2 withdrew Groudon!");
        QueueMessage(__LINE__, primal->ends);
        MESSAGE("2 sent out Wobbuffet!");
        NOT QueueMessage(__LINE__, primal->continues);
    }
    THEN { EXPECT_EQ(gBattleWeather, B_WEATHER_NONE); }
}

SINGLE_BATTLE_TEST("Replay: engine: strong winds start with Mega Rayquaza, play their turn, and end as it goes back")
{
    const struct PrimalWeather *primal = &sPrimals[STRONG_WINDS];

    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET);
        OPPONENT(SPECIES_RAYQUAZA) { Moves(MOVE_DRAGON_ASCENT, MOVE_CELEBRATE); }
        OPPONENT(SPECIES_WOBBUFFET);
    }
    WHEN
    {
        TURN { MOVE(opponent, MOVE_CELEBRATE, gimmick: GIMMICK_MEGA); }
        TURN { SWITCH(opponent, 1); }
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_MEGA_EVOLUTION, opponent);
        ABILITY_POPUP(opponent, ABILITY_DELTA_STREAM);
        QueueMessage(__LINE__, primal->starts);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_STRONG_WINDS);
        QueueMessage(__LINE__, primal->continues);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_STRONG_WINDS);
        QueueMessage(__LINE__, primal->ends);
        MESSAGE("2 sent out Wobbuffet!");
        NOT QueueMessage(__LINE__, primal->continues);
    }
    THEN { EXPECT_EQ(gBattleWeather, B_WEATHER_NONE); }
}

// CancelerWeatherPrimal: the move is said and stopped with no animation.
SINGLE_BATTLE_TEST("Replay: engine: harsh sunlight stops Water Gun and heavy rain stops Ember, each with its line")
{
    u32 species, item, move;
    const u8 *stopped;

    PARAMETRIZE { species = SPECIES_GROUDON; item = ITEM_RED_ORB;  move = MOVE_WATER_GUN; stopped = COMPOUND_STRING("The Water-type attack evaporated in the extremely harsh sunlight!"); }
    PARAMETRIZE { species = SPECIES_KYOGRE;  item = ITEM_BLUE_ORB; move = MOVE_EMBER;     stopped = COMPOUND_STRING("The Fire-type attack fizzled out in the heavy rain!"); }

    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET);
        OPPONENT(species) { Item(item); }
    }
    WHEN { TURN { MOVE(player, move); } }
    SCENE
    {
        if (move == MOVE_WATER_GUN)
            MESSAGE("Wobbuffet used Water Gun!");
        else
            MESSAGE("Wobbuffet used Ember!");
        NOT ANIMATION(ANIM_TYPE_MOVE, move, player);
        QueueMessage(__LINE__, stopped);
        NOT MESSAGE("But it failed!");
    }
}

// PRE_ANIM_STRONG_WINDS: once for the move, before its animation, though both targets are Flying.
DOUBLE_BATTLE_TEST("Replay: engine: strong winds weaken a spread Rock Slide with one line before its animation")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET) { Speed(1); }
        PLAYER(SPECIES_WOBBUFFET) { Speed(2); }
        OPPONENT(SPECIES_RAYQUAZA) { Moves(MOVE_DRAGON_ASCENT, MOVE_CELEBRATE); Speed(4); }
        OPPONENT(SPECIES_PIDGEOT) { Speed(3); }
    }
    WHEN
    {
        TURN { MOVE(opponentLeft, MOVE_CELEBRATE, gimmick: GIMMICK_MEGA); MOVE(playerLeft, MOVE_ROCK_SLIDE); }
    }
    SCENE
    {
        MESSAGE("Wobbuffet used Rock Slide!");
        MESSAGE("The mysterious strong winds weakened the attack!");
        ANIMATION(ANIM_TYPE_MOVE, MOVE_ROCK_SLIDE, playerLeft);
        NOT MESSAGE("The mysterious strong winds weakened the attack!");
        HP_BAR(opponentLeft);
        HP_BAR(opponentRight);
    }
}
