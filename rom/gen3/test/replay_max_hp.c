#include "global.h"
#include "battle.h"
#include "battle_gimmick.h"
#include "pokemon.h"
#include "sprite.h"
#include "test/replay_test.h"
#include "constants/battle.h"
#include "constants/battle_anim.h"
#include "constants/moves.h"
#include "constants/pokemon.h"
#include "constants/songs.h"
#include "constants/species.h"

// MAX_HP (#218): a party slot's new max HP and its HP, for a replay whose log carries the mons' own
// numbers. A Dynamax doubles them and its end halves them, Power Construct and Terapagos's changes
// raise the maximum, and a disguised Zoroark enters by the party slot of the mon it copies with its
// own. The op draws nothing; the op after it shows both numbers.

#define CRADILY_HP 291
#define LATIOS_HP  301

static struct Pokemon *PartyMon(u32 side, u32 slot)
{
    return &GetBattlerParty(GetBattlerAtPosition(side))[slot];
}

static u32 LowHpSong(u32 side)
{
    return gBattleSpritesDataPtr->battlerData[GetBattlerAtPosition(side)].lowHpSong;
}

// Cradily near with this HP and Latios behind it, Wobbuffet far. The near box prints its numbers.
static void StartCradily(u32 hp)
{
    ReplayStream_HpNumbers();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_CRADILY, CRADILY_HP);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_LATIOS, LATIOS_HP);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, hp, REPLAY_STATUS_NONE);
}

REPLAY_TEST("MAX_HP before DYNAMAX doubles the maximum, and the HP stays above the old one")
{
    STREAM
    {
        StartCradily(200);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, 2 * CRADILY_HP, 400);
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(nearMon->maxHP, 2 * CRADILY_HP);
        EXPECT_EQ(nearMon->hp, 400);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_MAX_HP), 2 * CRADILY_HP);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_HP), 400);
        EXPECT(ReplayTest_IsHealthboxCurrent(REPLAY_SIDE_NEAR));
    }
}

// Live play (#258): the player's own Pokémon Dynamaxes with its real numbers, and a menu opens before
// the Dynamax and while it lasts.
static void ChooseTackle(void)
{
    struct ReplayStreamChoose choose = { .menu = REPLAY_CHOOSE_MENU_TURN, .moves = { { MOVE_TACKLE, 35, 35 } }, .order = { 0, 1, 2, 3, 4, 5 }, .taken = REPLAY_CHOOSE_TAKEN_NONE };
    ReplayStream_Choose(REPLAY_POSITION_NEAR, &choose);
    ReplayStream_Part();
}

static const u16 sTackleKeys[] = { A_BUTTON, A_BUTTON, A_BUTTON, A_BUTTON };

static void StartLiveDynamax(void)
{
    ReplayStream_Live();
    StartCradily(200);
    ChooseTackle();
    ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, 2 * CRADILY_HP, 400);
    ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
    ChooseTackle();
    ReplayTest_PressKeys(sTackleKeys, ARRAY_COUNT(sTackleKeys));
}

static void EndLiveDynamax(void)
{
    ReplayStream_Print(COMPOUND_STRING("The menus are done."));
    ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    ReplayStream_Part();
}

REPLAY_TEST("Live: MAX_HP before DYNAMAX keeps the doubled numbers through the next menu")
{
    STREAM
    {
        StartLiveDynamax();
        EndLiveDynamax();
    }
    THEN
    {
        EXPECT_EQ(gReplayLive.menu, 2);
        EXPECT_EQ(nearMon->maxHP, 2 * CRADILY_HP);
        EXPECT_EQ(nearMon->hp, 400);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_MAX_HP), 2 * CRADILY_HP);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_HP), 400);
        EXPECT(ReplayTest_IsHealthboxCurrent(REPLAY_SIDE_NEAR));
    }
}

REPLAY_TEST("Live: MAX_HP before DYNAMAX_END brings the old numbers back after a menu")
{
    STREAM
    {
        StartLiveDynamax();
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, CRADILY_HP, 200);
        ReplayStream_DynamaxEnd(REPLAY_SIDE_NEAR);
        EndLiveDynamax();
    }
    THEN
    {
        EXPECT_EQ(gReplayLive.menu, 2);
        EXPECT_EQ(GetActiveGimmick(GetBattlerAtPosition(REPLAY_SIDE_NEAR)), GIMMICK_NONE);
        EXPECT_EQ(nearMon->maxHP, CRADILY_HP);
        EXPECT_EQ(nearMon->hp, 200);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_MAX_HP), CRADILY_HP);
        EXPECT(ReplayTest_IsHealthboxCurrent(REPLAY_SIDE_NEAR));
    }
}

// The page writes a benched mon's heal that the log does not name, Regenerator's or Natural Cure's,
// ahead of the next menu (#261).
REPLAY_TEST("Live: MAX_HP and STATUS of a benched mon show in the next CHOOSE's list")
{
    static const u16 keys[] = { REPLAY_TEST_KEY_LOOK(0), DPAD_DOWN, A_BUTTON, A_BUTTON };
    struct ReplayStreamChoose choose = { .menu = REPLAY_CHOOSE_MENU_SWITCH, .order = { 0, 1, 2, 3, 4, 5 }, .taken = REPLAY_CHOOSE_TAKEN_NONE };

    STREAM
    {
        StartCradily(200);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 1, LATIOS_HP, 100);
        ReplayStream_Status(REPLAY_SIDE_NEAR, 1, REPLAY_STATUS_PSN);
        ReplayStream_Faint(REPLAY_SIDE_NEAR);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 1, LATIOS_HP, 200);
        ReplayStream_Status(REPLAY_SIDE_NEAR, 1, REPLAY_STATUS_NONE);
        ReplayStream_Choose(REPLAY_POSITION_NEAR, &choose);
        ReplayStream_Print(COMPOUND_STRING("The menu is done."));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
        ReplayTest_PressKeys(keys, ARRAY_COUNT(keys));
    }
    THEN
    {
        EXPECT_EQ(ReplayTest_Look(0)->partySpecies[1], SPECIES_LATIOS);
        EXPECT_EQ(ReplayTest_Look(0)->partyHp[1], 200);
        EXPECT_EQ(ReplayTest_Look(0)->partyStatus[1], 0);
        EXPECT_EQ(gReplayLive.end, REPLAY_LIVE_END_SWITCH);
        EXPECT_EQ(gReplayLive.slot, 1);
    }
}

REPLAY_TEST("HP after MAX_HP moves the bar up to the new maximum")
{
    STREAM
    {
        StartCradily(CRADILY_HP);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, 2 * CRADILY_HP, 400);
        ReplayStream_Hp(REPLAY_SIDE_NEAR, 500);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { HP_BAR(nearMon, hp: 500); }
    THEN
    {
        EXPECT_EQ(nearMon->hp, 500);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_HP), 500);
    }
}

REPLAY_TEST("MAX_HP before DYNAMAX_END brings the old maximum back")
{
    STREAM
    {
        StartCradily(200);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, 2 * CRADILY_HP, 400);
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, CRADILY_HP, 200);
        ReplayStream_DynamaxEnd(REPLAY_SIDE_NEAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(GetActiveGimmick(GetBattlerAtPosition(REPLAY_SIDE_NEAR)), GIMMICK_NONE);
        EXPECT_EQ(nearMon->maxHP, CRADILY_HP);
        EXPECT_EQ(nearMon->hp, 200);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_MAX_HP), CRADILY_HP);
        EXPECT(ReplayTest_IsHealthboxCurrent(REPLAY_SIDE_NEAR));
    }
}

REPLAY_TEST("MAX_HP keeps the HP at the new maximum")
{
    STREAM
    {
        StartCradily(CRADILY_HP);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, 145, 200);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(nearMon->hp, 145);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_HP), 145);
    }
}

REPLAY_TEST("MAX_HP of a benched slot leaves the mon on the field alone")
{
    STREAM
    {
        StartCradily(200);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 1, 582, 400);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(nearMon->maxHP, CRADILY_HP);
        EXPECT_EQ(nearMon->hp, 200);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_MAX_HP), CRADILY_HP);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 1), MON_DATA_MAX_HP), 582);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 1), MON_DATA_HP), 400);
    }
}

REPLAY_TEST("A benched slot's MAX_HP counts when its mon comes in")
{
    STREAM
    {
        StartCradily(200);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 1, 582, 582);
        ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
        ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 400, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(nearMon->species, SPECIES_LATIOS);
        EXPECT_EQ(nearMon->maxHP, 582);
        EXPECT_EQ(nearMon->hp, 400);
    }
}

// A revived mon gets its HP on the bench. The battler that fainted stays at 0 HP until the next mon
// comes in, as FAINT leaves it: with HP left, a KO animation would start on its freed sprite.
REPLAY_TEST("MAX_HP of the slot that fainted leaves the battler at 0 HP")
{
    STREAM
    {
        StartCradily(200);
        ReplayStream_Hp(REPLAY_SIDE_NEAR, 0);
        ReplayStream_Faint(REPLAY_SIDE_NEAR);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, CRADILY_HP, 145);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    THEN
    {
        EXPECT_EQ(nearMon->hp, 0);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_HP), 145);
    }
}

// The form changes that raise the maximum: Zygarde's Power Construct, Terapagos's Tera Shift at its
// entry, and its Stellar form, which FORM_CHANGE sets with no look before the TERA. The far mon has
// all of its HP of 418 before the change and 600 of 700 after it.
#define FORM_HP      418
#define NEW_FORM_HP  700

static void StartFormWithMaxHp(u32 species)
{
    ReplayStream_Mon(REPLAY_SIDE_FAR, 0, species, FORM_HP);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, FORM_HP, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_MaxHp(REPLAY_SIDE_FAR, 0, NEW_FORM_HP, 650);
}

static bool32 HasNewFormHp(u32 species)
{
    const struct BattlePokemon *mon = &gBattleMons[GetBattlerAtPosition(REPLAY_SIDE_FAR)];

    return mon->species == species
        && mon->maxHP == NEW_FORM_HP
        && mon->hp == 600
        && GetMonData(PartyMon(REPLAY_SIDE_FAR, 0), MON_DATA_MAX_HP) == NEW_FORM_HP
        && GetMonData(PartyMon(REPLAY_SIDE_FAR, 0), MON_DATA_HP) == 600;
}

REPLAY_TEST("Power Construct keeps the HP that MAX_HP gives above the old maximum")
{
    STREAM
    {
        StartFormWithMaxHp(SPECIES_ZYGARDE_50_POWER_CONSTRUCT);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_ZYGARDE_COMPLETE, REPLAY_FORM_LOOK_POWER_CONSTRUCT, TRUE);
        ReplayStream_Hp(REPLAY_SIDE_FAR, 600);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { HP_BAR(farMon, hp: 600); }
    THEN
    {
        EXPECT(HasNewFormHp(SPECIES_ZYGARDE_COMPLETE));
        EXPECT(ReplayTest_IsHealthboxCurrent(REPLAY_SIDE_FAR));
    }
}

REPLAY_TEST("Tera Shift keeps the HP that MAX_HP gives above the old maximum")
{
    STREAM
    {
        StartFormWithMaxHp(SPECIES_TERAPAGOS_NORMAL);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_TERAPAGOS_TERASTAL, REPLAY_FORM_LOOK_CHANGE, TRUE);
        ReplayStream_Hp(REPLAY_SIDE_FAR, 600);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { HP_BAR(farMon, hp: 600); }
    THEN { EXPECT(HasNewFormHp(SPECIES_TERAPAGOS_TERASTAL)); }
}

REPLAY_TEST("Terapagos's Stellar form keeps the HP that MAX_HP gives through its TERA")
{
    STREAM
    {
        StartFormWithMaxHp(SPECIES_TERAPAGOS_TERASTAL);
        ReplayStream_FormChangeAs(REPLAY_SIDE_FAR, SPECIES_TERAPAGOS_STELLAR, REPLAY_FORM_LOOK_NONE, TRUE);
        ReplayStream_Tera(REPLAY_SIDE_FAR, TYPE_STELLAR);
        ReplayStream_Hp(REPLAY_SIDE_FAR, 600);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE { HP_BAR(farMon, hp: 600); }
    THEN
    {
        EXPECT(HasNewFormHp(SPECIES_TERAPAGOS_STELLAR));
        EXPECT(ReplayTest_IsHealthboxCurrent(REPLAY_SIDE_FAR));
    }
}

// Zoroark in slot 2 enters by Latios's slot with its own maximum, then the disguise ends.
REPLAY_TEST("ILLUSION_OFF gives the position Zoroark's own maximum and keeps the disguise's HP")
{
    STREAM
    {
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 2, SPECIES_ZOROARK, 261);
        StartCradily(200);
        ReplayStream_Withdraw(REPLAY_SIDE_NEAR);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 1, 219, 219);
        ReplayStream_SwitchIn(REPLAY_SIDE_NEAR, 1, 219, REPLAY_STATUS_NONE);
        ReplayStream_Hp(REPLAY_SIDE_NEAR, 150);
        ReplayStream_IllusionOff(REPLAY_SIDE_NEAR, 2);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(nearMon->species, SPECIES_ZOROARK);
        EXPECT_EQ(nearMon->maxHP, 261);
        EXPECT_EQ(nearMon->hp, 150);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 2), MON_DATA_MAX_HP), 261);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 1), MON_DATA_MAX_HP), 219);
        EXPECT(ReplayTest_IsHealthboxCurrent(REPLAY_SIDE_NEAR));
    }
}

// Latios at the near left and a Zoroark disguised as it at the near right: both play by Latios's
// party slot, which holds the numbers of whichever changed last.
#define ZOROARK_HP 219

static void StartLatiosBesideItsDisguise(void)
{
    ReplayStream_Double();
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_LATIOS, LATIOS_HP);
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 1, SPECIES_CRADILY, CRADILY_HP);
    ReplayStream_Mon(REPLAY_SIDE_FAR, 1, SPECIES_WYNAUT, 100);
    ReplayStream_Intro();
    ReplayStream_SendOut(REPLAY_POSITION_FAR_RIGHT, 1, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_FAR, 0, 100, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR_RIGHT, 1, CRADILY_HP, REPLAY_STATUS_NONE);
    ReplayStream_SendOut(REPLAY_POSITION_NEAR, 0, LATIOS_HP, REPLAY_STATUS_NONE);
    ReplayStream_Withdraw(REPLAY_POSITION_NEAR_RIGHT);
    ReplayStream_MaxHp(REPLAY_POSITION_NEAR_RIGHT, 0, ZOROARK_HP, ZOROARK_HP);
    ReplayStream_SwitchIn(REPLAY_POSITION_NEAR_RIGHT, 0, ZOROARK_HP, REPLAY_STATUS_NONE);
}

REPLAY_TEST("Double: two mons with one party slot keep a maximum each over their HPs in turn")
{
    STREAM
    {
        StartLatiosBesideItsDisguise();
        ReplayStream_Hp(REPLAY_POSITION_NEAR, 290);
        ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 100);
        ReplayStream_Hp(REPLAY_POSITION_NEAR, 280);
        ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 300);
        ReplayStream_Pause(REPLAY_WAIT_LONG, 0);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    SCENE
    {
        HP_BAR(&gBattleMons[REPLAY_POSITION_NEAR], hp: 290);
        HP_BAR(&gBattleMons[REPLAY_POSITION_NEAR_RIGHT], hp: 100);
        HP_BAR(&gBattleMons[REPLAY_POSITION_NEAR], hp: 280);
        HP_BAR(&gBattleMons[REPLAY_POSITION_NEAR_RIGHT], hp: ZOROARK_HP);
    }
    THEN
    {
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].maxHP, LATIOS_HP);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].hp, 280);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].maxHP, ZOROARK_HP);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].hp, ZOROARK_HP);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_MAX_HP), ZOROARK_HP);
    }
}

// 50 of 301 is in the red and 50 of 219 is not: the last step of the left mon's HP reads its own
// maximum, though the right mon's HP wrote the slot after its first step.
REPLAY_TEST("Double: TOGETHER, two mons with one party slot take the low-HP beep by their own maximum")
{
    STREAM
    {
        StartLatiosBesideItsDisguise();
        ReplayStream_Together(2);
        ReplayStream_Hp(REPLAY_POSITION_NEAR, 50);
        ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 100);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(LowHpSong(REPLAY_POSITION_NEAR), 1);
        EXPECT_EQ(LowHpSong(REPLAY_POSITION_NEAR_RIGHT), 0);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].hp, 50);
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR_RIGHT].hp, 100);
    }
}

REPLAY_TEST("Double: the party slot that a fainted mon shares holds the maximum of the one that stays")
{
    STREAM
    {
        StartLatiosBesideItsDisguise();
        ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 0);
        ReplayStream_Faint(REPLAY_POSITION_NEAR_RIGHT);
        ReplayStream_Print(COMPOUND_STRING("Latios fainted!"));
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        EXPECT_EQ(gBattleMons[REPLAY_POSITION_NEAR].hp, LATIOS_HP);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_MAX_HP), LATIOS_HP);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_HP), LATIOS_HP);
    }
}

// The slot holds the disguise's 100 of 219 when Latios's box is redrawn, and the redraw shows
// Latios's own numbers (#231). The bar's values are those of the last draw.
static void HurtBoth(void)
{
    StartLatiosBesideItsDisguise();
    ReplayStream_Hp(REPLAY_POSITION_NEAR, 290);
    ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 100);
}

static void ExpectBar(u32 position, u32 hp, u32 maxHp)
{
    const struct BattleBarInfo *bar = &gBattleSpritesDataPtr->battleBars[GetBattlerAtPosition(position)];

    EXPECT_EQ(bar->oldValue, hp);
    EXPECT_EQ(bar->maxValue, maxHp);
}

REPLAY_TEST("Double: a redraw of the mon beside its disguise shows its own HP, and then the disguise's")
{
    STREAM
    {
        HurtBoth();
        ReplayStream_FormChange(REPLAY_POSITION_NEAR, SPECIES_LATIOS_MEGA);
        ReplayStream_FormChange(REPLAY_POSITION_NEAR_RIGHT, SPECIES_LATIOS_MEGA);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectBar(REPLAY_POSITION_NEAR, 290, LATIOS_HP);
        ExpectBar(REPLAY_POSITION_NEAR_RIGHT, 100, ZOROARK_HP);
    }
}

REPLAY_TEST("Double: TERA of the mon beside its disguise redraws its own HP")
{
    STREAM
    {
        HurtBoth();
        ReplayStream_Tera(REPLAY_POSITION_NEAR, TYPE_STEEL);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { ExpectBar(REPLAY_POSITION_NEAR, 290, LATIOS_HP); }
}

REPLAY_TEST("Double: DYNAMAX of the mon beside its disguise redraws its own HP")
{
    STREAM
    {
        HurtBoth();
        ReplayStream_Dynamax(REPLAY_POSITION_NEAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { ExpectBar(REPLAY_POSITION_NEAR, 290, LATIOS_HP); }
}

// Ally Switch's animation draws both boxes again from the slot (ReloadBattlerSprites), the right mon's
// first, so the slot holds the left mon's numbers after it (#240).
REPLAY_TEST("Double: Ally Switch beside a disguise shows each its own HP where it went")
{
    STREAM
    {
        HurtBoth();
        ReplayStream_Move(REPLAY_POSITION_NEAR, REPLAY_POSITION_NEAR, MOVE_ALLY_SWITCH);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectBar(REPLAY_POSITION_NEAR, 100, ZOROARK_HP);
        ExpectBar(REPLAY_POSITION_NEAR_RIGHT, 290, LATIOS_HP);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_MAX_HP), ZOROARK_HP);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_HP), 100);
    }
}

REPLAY_TEST("Double: a disguise's own Ally Switch shows each its own HP where it went")
{
    STREAM
    {
        HurtBoth();
        ReplayStream_Hp(REPLAY_POSITION_NEAR, 280);
        ReplayStream_Move(REPLAY_POSITION_NEAR_RIGHT, REPLAY_POSITION_NEAR_RIGHT, MOVE_ALLY_SWITCH);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectBar(REPLAY_POSITION_NEAR, 100, ZOROARK_HP);
        ExpectBar(REPLAY_POSITION_NEAR_RIGHT, 280, LATIOS_HP);
        EXPECT_EQ(GetMonData(PartyMon(REPLAY_SIDE_NEAR, 0), MON_DATA_MAX_HP), ZOROARK_HP);
    }
}

// The shared slot holds the status of whichever mon took one last, as it does the HP (#240). Latios is
// burned with 290 of 301 and the disguise paralyzed with 100 of 219; once one of them is gone, the
// slot holds all three of the one that stays. The slot 2 mon is the Zoroark of ILLUSION_OFF.
static void BurnLatios(void)
{
    ReplayStream_Hp(REPLAY_POSITION_NEAR, 290);
    ReplayStream_Status(REPLAY_POSITION_NEAR, 0, REPLAY_STATUS_BRN);
}

static void ParalyzeDisguise(void)
{
    ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 100);
    ReplayStream_Status(REPLAY_POSITION_NEAR_RIGHT, 0, REPLAY_STATUS_PAR);
}

static void StartWithZoroark(void)
{
    ReplayStream_Mon(REPLAY_SIDE_NEAR, 2, SPECIES_ZOROARK, ZOROARK_HP);
    StartLatiosBesideItsDisguise();
}

static void ExpectSlot(u32 slot, u32 hp, u32 maxHp, u32 status1)
{
    struct Pokemon *mon = PartyMon(REPLAY_SIDE_NEAR, slot);

    EXPECT_EQ(GetMonData(mon, MON_DATA_HP), hp);
    EXPECT_EQ(GetMonData(mon, MON_DATA_MAX_HP), maxHp);
    EXPECT_EQ(GetMonData(mon, MON_DATA_STATUS), status1);
}

REPLAY_TEST("Double: a disguise that goes back into its ball leaves its slot to the mon beside it")
{
    STREAM
    {
        StartWithZoroark();
        BurnLatios();
        ParalyzeDisguise();
        ReplayStream_Withdraw(REPLAY_POSITION_NEAR_RIGHT);
        ReplayStream_SwitchIn(REPLAY_POSITION_NEAR_RIGHT, 1, CRADILY_HP, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectSlot(0, 290, LATIOS_HP, STATUS1_BURN);
    }
}

REPLAY_TEST("Double: a mon that goes back into its ball leaves its slot to the disguise beside it")
{
    STREAM
    {
        StartWithZoroark();
        ParalyzeDisguise();
        BurnLatios();
        ReplayStream_Withdraw(REPLAY_POSITION_NEAR);
        ReplayStream_SwitchIn(REPLAY_POSITION_NEAR, 1, CRADILY_HP, REPLAY_STATUS_NONE);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectSlot(0, 100, ZOROARK_HP, STATUS1_PARALYSIS);
    }
}

REPLAY_TEST("Double: a disguise that faints leaves its slot and its status to the mon beside it")
{
    STREAM
    {
        StartWithZoroark();
        BurnLatios();
        ParalyzeDisguise();
        ReplayStream_Hp(REPLAY_POSITION_NEAR_RIGHT, 0);
        ReplayStream_Faint(REPLAY_POSITION_NEAR_RIGHT);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectSlot(0, 290, LATIOS_HP, STATUS1_BURN);
    }
}

REPLAY_TEST("Double: a mon that faints leaves its slot and its status to the disguise beside it")
{
    STREAM
    {
        StartWithZoroark();
        ParalyzeDisguise();
        BurnLatios();
        ReplayStream_Hp(REPLAY_POSITION_NEAR, 0);
        ReplayStream_Faint(REPLAY_POSITION_NEAR);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectSlot(0, 100, ZOROARK_HP, STATUS1_PARALYSIS);
    }
}

REPLAY_TEST("Double: ILLUSION_OFF leaves the slot to the mon beside it and takes the status along")
{
    STREAM
    {
        StartWithZoroark();
        BurnLatios();
        ParalyzeDisguise();
        ReplayStream_IllusionOff(REPLAY_POSITION_NEAR_RIGHT, 2);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectSlot(0, 290, LATIOS_HP, STATUS1_BURN);
        ExpectSlot(2, 100, ZOROARK_HP, STATUS1_PARALYSIS);
        ExpectBar(REPLAY_POSITION_NEAR_RIGHT, 100, ZOROARK_HP);
    }
}

REPLAY_TEST("Double: a redraw of the mon beside its disguise reads its own status")
{
    STREAM
    {
        StartWithZoroark();
        BurnLatios();
        ParalyzeDisguise();
        ReplayStream_FormChange(REPLAY_POSITION_NEAR, SPECIES_LATIOS_MEGA);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN
    {
        ExpectSlot(0, 290, LATIOS_HP, STATUS1_BURN);
    }
}

// The log writes no end of the Dynamax for a mon that faints under it: the backend writes the old
// maximum with no HP, the end and the faint.
REPLAY_TEST("A mon that faints under Dynamax has its old maximum, and no low-HP beep is left")
{
    STREAM
    {
        StartCradily(200);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, 2 * CRADILY_HP, 400);
        ReplayStream_Dynamax(REPLAY_SIDE_NEAR);
        ReplayStream_Hp(REPLAY_SIDE_NEAR, 40);
        ReplayStream_Hp(REPLAY_SIDE_NEAR, 0);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, CRADILY_HP, 0);
        ReplayStream_DynamaxEnd(REPLAY_SIDE_NEAR);
        ReplayStream_Faint(REPLAY_SIDE_NEAR);
        ReplayStream_End(REPLAY_OUTCOME_FAR_WON);
    }
    SCENE
    {
        HP_BAR(nearMon, hp: 40);
        HP_BAR(nearMon, hp: 0);
        ANIMATION(ANIM_TYPE_GENERAL, B_ANIM_FORM_CHANGE, nearMon);
    }
    THEN
    {
        EXPECT_EQ(nearMon->maxHP, CRADILY_HP);
        EXPECT_EQ(nearMon->hp, 0);
        EXPECT_EQ(LowHpSong(REPLAY_SIDE_NEAR), 0);
        EXPECT(!ReplayTest_PlaysLowHpBeep());
    }
}

// The pixels of a battler's HP bar: six tiles of its bar's sprite, after the two of "HP".
static const u8 *HpBarTiles(u32 side)
{
    const struct Sprite *box = &gSprites[gHealthboxSpriteIds[GetBattlerAtPosition(side)]];
    const struct Sprite *bar = &gSprites[box->data[5]]; // hMain_HealthBarSpriteId in battle_interface.c

    return (const u8 *)OBJ_VRAM0 + (bar->oam.tileNum + 2) * TILE_SIZE_4BPP;
}

// Shedinja's bar takes one step of a whole maximum. The far Wobbuffet's bar empties beside it.
REPLAY_TEST("HP 0 of a maximum of 1 empties the bar")
{
    STREAM
    {
        ReplayStream_HpNumbers();
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_SHEDINJA, 1);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 1, REPLAY_STATUS_NONE);
        ReplayStream_Hp(REPLAY_SIDE_FAR, 0);
        ReplayStream_Hp(REPLAY_SIDE_NEAR, 0);
        ReplayStream_Pause(REPLAY_WAIT_LONG, 0);
        ReplayStream_End(REPLAY_OUTCOME_TIE);
    }
    SCENE { HP_BAR(nearMon, hp: 0); }
    THEN
    {
        EXPECT_EQ(nearMon->maxHP, 1);
        EXPECT_EQ(nearMon->hp, 0);
        EXPECT_EQ(memcmp(HpBarTiles(REPLAY_SIDE_NEAR), HpBarTiles(REPLAY_SIDE_FAR), 6 * TILE_SIZE_4BPP), 0);
        EXPECT_EQ(LowHpSong(REPLAY_SIDE_NEAR), 0);
    }
}

REPLAY_TEST("MAX_HP into the red starts no low-HP beep")
{
    STREAM
    {
        StartCradily(200);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, CRADILY_HP, 20);
        ReplayStream_Pause(REPLAY_WAIT_LONG, 0);
        ReplayStream_End(REPLAY_OUTCOME_TIE);
    }
    THEN
    {
        EXPECT_EQ(nearMon->hp, 20);
        EXPECT_EQ(LowHpSong(REPLAY_SIDE_NEAR), 0);
        EXPECT(!ReplayTest_PlaysLowHpBeep());
    }
}

REPLAY_TEST("The HP after a MAX_HP into the red starts the low-HP beep, with no way for the bar to go")
{
    STREAM
    {
        StartCradily(200);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, CRADILY_HP, 20);
        ReplayStream_Hp(REPLAY_SIDE_NEAR, 20);
        ReplayStream_End(REPLAY_OUTCOME_TIE);
    }
    THEN
    {
        EXPECT_EQ(nearMon->hp, 20);
        EXPECT_EQ(LowHpSong(REPLAY_SIDE_NEAR), 1);
        EXPECT(ReplayTest_PlaysLowHpBeep());
    }
}

// The flag of the header, not the live one, shows the numbers (Replay_HidesHpNumbers).
REPLAY_TEST("A replay with the HP numbers' flag shows the HP numbers")
{
    STREAM
    {
        StartCradily(200);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { EXPECT(!Replay_HidesHpNumbers()); }
}

REPLAY_TEST("A replay without the HP numbers' flag hides the HP numbers of any maximum")
{
    STREAM
    {
        ReplayStream_Mon(REPLAY_SIDE_NEAR, 0, SPECIES_CRADILY, CRADILY_HP);
        ReplayStream_Intro();
        ReplayStream_SendOut(REPLAY_SIDE_FAR, 0, 100, REPLAY_STATUS_NONE);
        ReplayStream_SendOut(REPLAY_SIDE_NEAR, 0, 200, REPLAY_STATUS_NONE);
        ReplayStream_MaxHp(REPLAY_SIDE_NEAR, 0, 2 * CRADILY_HP, 400);
        ReplayStream_End(REPLAY_OUTCOME_NEAR_WON);
    }
    THEN { EXPECT(Replay_HidesHpNumbers()); }
}
