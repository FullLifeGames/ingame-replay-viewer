#include "global.h"
#include "battle.h"
#include "battle_anim.h"
#include "test/battle.h"
#include "constants/abilities.h"
#include "constants/battle_anim.h"
#include "constants/items.h"
#include "constants/moves.h"
#include "constants/songs.h"
#include "constants/species.h"

// A spread move (#160) in the pinned expansion's own battle engine. The backend writes a spread
// move's instructions in the order these tests pin, with the lines they read.

DOUBLE_BATTLE_TEST("Replay: engine: Earthquake says each target's lines in battler order, its faint before the next one's")
{
    GIVEN
    {
        ASSUME(GetMoveTarget(MOVE_EARTHQUAKE) == TARGET_FOES_AND_ALLY);
        PLAYER(SPECIES_PIKACHU) { HP(1); }
        PLAYER(SPECIES_WOBBUFFET);
        OPPONENT(SPECIES_WYNAUT);
        OPPONENT(SPECIES_TANGELA);
    }
    WHEN
    {
        TURN { MOVE(playerRight, MOVE_EARTHQUAKE); }
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, MOVE_EARTHQUAKE, playerRight);
        HP_BAR(playerLeft);
        HP_BAR(opponentLeft);
        HP_BAR(opponentRight);
        MESSAGE("It's super effective on Pikachu!");
        MESSAGE("Pikachu fainted!");
        MESSAGE("It's not very effective on the opposing Tangela.");
    }
}

// The line for two foes belongs to the one opposite the user, so the other one has none.
DOUBLE_BATTLE_TEST("Replay: engine: a spread move from the right says both foes' line after the left one fainted")
{
    GIVEN
    {
        ASSUME(GetMoveTarget(MOVE_PRECIPICE_BLADES) == TARGET_BOTH);
        PLAYER(SPECIES_WYNAUT);
        PLAYER(SPECIES_WOBBUFFET);
        OPPONENT(SPECIES_GOLEM) { HP(1); }
        OPPONENT(SPECIES_ONIX);
    }
    WHEN
    {
        TURN { MOVE(playerRight, MOVE_PRECIPICE_BLADES); }
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, MOVE_PRECIPICE_BLADES, playerRight);
        HP_BAR(opponentLeft);
        HP_BAR(opponentRight);
        NOT MESSAGE("It's super effective on the opposing Golem!");
        MESSAGE("The opposing Golem fainted!");
        MESSAGE("It's super effective on the opposing Onix and Golem!");
    }
}

// The engine plays one sound for all targets: with none hit super effectively, the last one's.
DOUBLE_BATTLE_TEST("Replay: engine: a spread move's sound without a super effective hit is its last target's")
{
    u32 left, right, sound;
    PARAMETRIZE { left = SPECIES_WYNAUT;  right = SPECIES_TANGELA; sound = SE_NOT_EFFECTIVE; }
    PARAMETRIZE { left = SPECIES_TANGELA; right = SPECIES_WYNAUT;  sound = SE_EFFECTIVE; }
    PARAMETRIZE { left = SPECIES_PIKACHU; right = SPECIES_TANGELA; sound = SE_SUPER_EFFECTIVE; }
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET);
        PLAYER(SPECIES_SKARMORY);
        OPPONENT(left);
        OPPONENT(right);
    }
    WHEN
    {
        TURN { MOVE(playerLeft, MOVE_EARTHQUAKE); }
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, MOVE_EARTHQUAKE, playerLeft);
        EFFECTIVENESS_SE(opponentLeft, sound);
        HP_BAR(opponentLeft);
        HP_BAR(opponentRight);
    }
}

// With one target protected the move still names its targets, and the protected one's line and
// the berry that weakens the hit come before the animation.
DOUBLE_BATTLE_TEST("Replay: engine: a spread move plays after the lines of those it does not hit and after a berry")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET);
        PLAYER(SPECIES_SKARMORY);
        OPPONENT(SPECIES_PIKACHU) { Item(ITEM_SHUCA_BERRY); }
        OPPONENT(SPECIES_WYNAUT);
    }
    WHEN
    {
        TURN { MOVE(opponentRight, MOVE_PROTECT); MOVE(playerLeft, MOVE_EARTHQUAKE); }
    }
    SCENE
    {
        MESSAGE("Wobbuffet used Earthquake!");
        MESSAGE("The opposing Wynaut protected itself!");
        MESSAGE("It doesn't affect Skarmory…");
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_HELD_ITEM_BERRY, opponentLeft);
        ANIMATION(ANIM_TYPE_MOVE, MOVE_EARTHQUAKE, playerLeft);
        HP_BAR(opponentLeft);
        MESSAGE("It's super effective on the opposing Pikachu!");
        MESSAGE("The opposing Pikachu's Shuca Berry lessened the damage it took!");
    }
}

DOUBLE_BATTLE_TEST("Replay: engine: a spread move says a Focus Sash and a berry with each one's own lines")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET);
        PLAYER(SPECIES_SKARMORY);
        OPPONENT(SPECIES_PIKACHU) { HP(20); MaxHP(20); Item(ITEM_FOCUS_SASH); }
        OPPONENT(SPECIES_RAICHU) { Item(ITEM_SHUCA_BERRY); }
    }
    WHEN
    {
        TURN { MOVE(playerLeft, MOVE_EARTHQUAKE); }
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_HELD_ITEM_BERRY, opponentRight);
        ANIMATION(ANIM_TYPE_MOVE, MOVE_EARTHQUAKE, playerLeft);
        HP_BAR(opponentLeft);
        HP_BAR(opponentRight);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_HANGED_ON, opponentLeft);
        MESSAGE("The opposing Pikachu hung on using its Focus Sash!");
        MESSAGE("It's super effective on the opposing Pikachu and Raichu!");
        MESSAGE("The opposing Raichu's Shuca Berry lessened the damage it took!");
    }
}

// The scene of #203: two knock-outs, the first with a neutral hit and so no line, the second with
// its own effectiveness line. The game says that line after the first one's faint.
DOUBLE_BATTLE_TEST("Replay: engine: two knock-outs by a spread move say the second one's effectiveness after the first one's faint")
{
    GIVEN
    {
        ASSUME(GetMoveTarget(MOVE_EARTHQUAKE) == TARGET_FOES_AND_ALLY);
        PLAYER(SPECIES_WOBBUFFET);
        PLAYER(SPECIES_SKARMORY);
        OPPONENT(SPECIES_WYNAUT) { HP(1); }
        OPPONENT(SPECIES_PIKACHU) { HP(1); }
    }
    WHEN
    {
        TURN { MOVE(playerLeft, MOVE_EARTHQUAKE); }
    }
    SCENE
    {
        ANIMATION(ANIM_TYPE_MOVE, MOVE_EARTHQUAKE, playerLeft);
        HP_BAR(opponentLeft);
        HP_BAR(opponentRight);
        MESSAGE("The opposing Wynaut fainted!");
        MESSAGE("It's super effective on the opposing Pikachu!");
        MESSAGE("The opposing Pikachu fainted!");
    }
}

// The targets not hit say so before the animation, a step at a time (`CancelerTargetFailure`): the
// protected foe first, then the ally that the move does not affect, whatever slot each one has.
DOUBLE_BATTLE_TEST("Replay: engine: a spread move tells a protected foe before an ally it does not affect")
{
    GIVEN
    {
        PLAYER(SPECIES_WOBBUFFET);
        PLAYER(SPECIES_SKARMORY);
        OPPONENT(SPECIES_WYNAUT);
        OPPONENT(SPECIES_TANGELA);
    }
    WHEN
    {
        TURN { MOVE(opponentLeft, MOVE_PROTECT); MOVE(playerLeft, MOVE_EARTHQUAKE); }
    }
    SCENE
    {
        MESSAGE("Wobbuffet used Earthquake!");
        MESSAGE("The opposing Wynaut protected itself!");
        MESSAGE("It doesn't affect Skarmory…");
        ANIMATION(ANIM_TYPE_MOVE, MOVE_EARTHQUAKE, playerLeft);
        HP_BAR(opponentRight);
    }
}

// An ability that absorbs the move comes after Protect, though it stands on the left.
DOUBLE_BATTLE_TEST("Replay: engine: a spread move tells a protected foe before a foe that absorbs it")
{
    GIVEN
    {
        ASSUME(GetMoveType(MOVE_SURF) == TYPE_WATER);
        ASSUME(GetMoveTarget(MOVE_SURF) == TARGET_FOES_AND_ALLY);
        PLAYER(SPECIES_WOBBUFFET);
        PLAYER(SPECIES_WOBBUFFET);
        OPPONENT(SPECIES_POLIWAG) { Ability(ABILITY_WATER_ABSORB); HP(1); MaxHP(100); }
        OPPONENT(SPECIES_WYNAUT);
    }
    WHEN
    {
        TURN { MOVE(opponentRight, MOVE_PROTECT); MOVE(playerLeft, MOVE_SURF); }
    }
    SCENE
    {
        MESSAGE("The opposing Wynaut protected itself!");
        ABILITY_POPUP(opponentLeft, ABILITY_WATER_ABSORB);
        MESSAGE("The opposing Poliwag had its HP restored.");
    }
}

// A miss comes after Protect, though the missed foe stands on the left.
DOUBLE_BATTLE_TEST("Replay: engine: a spread move tells a protected foe before a foe it misses")
{
    GIVEN
    {
        ASSUME(GetMoveTarget(MOVE_BLIZZARD) == TARGET_BOTH);
        PLAYER(SPECIES_WOBBUFFET);
        PLAYER(SPECIES_WOBBUFFET);
        OPPONENT(SPECIES_PIKACHU);
        OPPONENT(SPECIES_WYNAUT);
    }
    WHEN
    {
        TURN { MOVE(opponentRight, MOVE_PROTECT); MOVE(playerLeft, MOVE_BLIZZARD, hit: FALSE); }
    }
    SCENE
    {
        MESSAGE("The opposing Wynaut protected itself!");
        MESSAGE("The opposing Pikachu avoided the attack!");
    }
}
