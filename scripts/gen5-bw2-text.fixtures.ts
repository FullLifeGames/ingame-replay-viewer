// The invented text banks that the text reader's specs hand to it (#107, #109, #110, #142): the labels
// the backend names, in an order of their own between filler labels, and each bank's pad line last.
// The text after each label is our own plain words, with none of the game text's tags. The reader
// keeps a label's line index, so scripts/gen5-fixtures-real.test.ts compares those indices with the
// generated ones.
import type { TextInput } from './gen5-bw2-text.ts'

const bank = (lines: readonly string[]) => `${lines.join('\n')}\n`

/** A standard bank of twenty-four labels and a set bank of a hundred and one, each with filler labels
 * between the backend's own, a move bank of four rows, and btl_string.c's move line rule (#142). */
export const TEXT_INPUT: TextInput = {
  standardBank: bank([
    'Bank0019_Text_FillerAlpha = An invented line.',
    'Bank0019_Text_CriticalHit = An invented line for a hard hit.',
    'Bank0019_Text_FillerBeta = Another invented line.',
    'Bank0019_Text_ItsNotVeryEffective = An invented line for a weak hit.',
    'Bank0019_Text_ButFailed = An invented line for a move that\\ndid nothing.',
    'Bank0019_Text_FillerGamma = A third invented line.',
    'Bank0019_Text_ItsSuperEffective = An invented line for a strong hit.',
    'Bank0019_Text_FillerEta = A fourth invented line.',
    'Bank0019_Text_PointedStonesDisappearedFrom = The invented line of a side swept clean.',
    'Bank0019_Text_FillerTheta = A fifth invented line.',
    'Bank0019_Text_PointedStonesFloatAir = The invented line of stones around a side.',
    'Bank0019_Text_SpikesDisappearedFromAround = The invented line of spikes swept away.',
    'Bank0019_Text_FillerIota = A sixth invented line.',
    'Bank0019_Text_SpikesWereScatteredAll = The invented line of spikes strewn around a side.',
    'Bank0019_Text_SoothingAromaWaftedThrough = The invented line of a scent that soothes.',
    'Bank0019_Text_FillerKappa = A seventh invented line.',
    'Bank0019_Text_BellChimed = The invented line of a bell that rings.',
    'Bank0019_Text_FillerLambda = An eighth invented line.',
    'Bank0019_Text_TeamsReflectWoreOff = The invented line of a wall that fades.',
    'Bank0019_Text_HurtItselfItsConfusion = The invented line of a Pokémon that hits itself.',
    'Bank0019_Text_ReflectRaisedTeamsDefense = The invented line of a wall set up.',
    'Bank0019_Text_FillerMu = A ninth invented line.',
    'Bank0019_Text_TeamBecameCloakedMystical = The invented line of a veil drawn over a side.',
    'Bank0019_Text_TeamNoLongerProtected = The invented line of a veil that lifts.',
    '\\pad{9}',
  ]),
  setBank: bank([
    'Bank0018_Text_DoesntAffect = The target shrugs off the invented line.',
    'Bank0018_Text_FillerDelta = An invented line on the target.',
    'Bank0018_Text_RestoredLittleHpUsing = The holder feels better with its item.',
    'Bank0018_Text_AvoidedAttack = The target steps aside in an invented line.',
    'Bank0018_Text_FillerEpsilon = Another invented line.',
    'Bank0018_Text_DraggedOut = The invented line of a Pokémon pulled in.',
    'Bank0018_Text_FillerZeta = A last invented line.',
    'Bank0018_Text_Fainted = The invented line of a Pokémon that falls.',
    'Bank0018_Text_SubstituteTookDamage = The doll takes the hit in an invented line.',
    'Bank0018_Text_FillerIota = An invented line in between.',
    'Bank0018_Text_HurtByItsBurn = The invented line of a burn that stings.',
    'Bank0018_Text_Burned = The invented line of a Pokémon set alight.',
    'Bank0018_Text_SAirBalloonPopped = The invented line of a balloon gone.',
    'Bank0018_Text_FillerKappa = Another invented line in between.',
    'Bank0018_Text_FastAsleep = The invented line of a Pokémon that sleeps on.',
    'Bank0018_Text_SAttackFell = The invented line of a stat that drops.',
    'Bank0018_Text_KnockedOffS = The invented line of an item knocked away.',
    'Bank0018_Text_ProtectedItself_2 = The invented line of a guard that holds.',
    'Bank0018_Text_FillerLambda = A third invented line in between.',
    'Bank0018_Text_FellAsleep = The invented line of a Pokémon that dozes off.',
    'Bank0018_Text_PointedStonesDugInto = The invented line of stones that cut.',
    'Bank0018_Text_LostSomeItsHp = The invented line of an orb that costs health.',
    'Bank0018_Text_ThawedOut = The invented line of ice that melts.',
    'Bank0018_Text_FillerMu = A fourth invented line in between.',
    'Bank0018_Text_SAttackWontGo_2 = The invented line of a stat at its floor.',
    'Bank0018_Text_BadlyPoisonedBy = The invented line of an orb that poisons.',
    'Bank0018_Text_PutSubstitute = The invented line of a doll set up.',
    'Bank0018_Text_FrozenSolid = The invented line of a Pokémon iced over.',
    'Bank0018_Text_FillerNu = A fifth invented line in between.',
    'Bank0018_Text_HadItsEnergyDrained = The invented line of a drained target.',
    'Bank0018_Text_SLetMoveFirst = The invented line of a berry that hurries.',
    'Bank0018_Text_Poisoned = The invented line of a Pokémon poisoned.',
    'Bank0018_Text_FlinchedCouldntMove = The invented line of a Pokémon that flinches.',
    'Bank0018_Text_FillerXi = A sixth invented line in between.',
    'Bank0018_Text_SAttackRose = The invented line of a stat that climbs.',
    'Bank0018_Text_TighteningItsFocus = The invented line of a Pokémon that focuses.',
    'Bank0018_Text_WokeUp = The invented line of a Pokémon that wakes.',
    'Bank0018_Text_BuffetedByHail = The invented line of hail that hurts.',
    'Bank0018_Text_FillerOmicron = A seventh invented line in between.',
    'Bank0018_Text_ParalyzedMayUnableMove = The invented line of a Pokémon gone stiff.',
    'Bank0018_Text_SSubstituteFaded = The invented line of a doll that fades.',
    'Bank0018_Text_Hurt_2 = The invented line of barbs that prick.',
    'Bank0018_Text_FrozenSolid_2 = The invented line of a Pokémon stuck in ice.',
    'Bank0018_Text_FillerPi = An eighth invented line in between.',
    'Bank0018_Text_RestoredItsHealthUsing = The invented line of a berry that heals.',
    'Bank0018_Text_SAttackWontGo = The invented line of a stat at its ceiling.',
    'Bank0018_Text_BadlyPoisoned = The invented line of a Pokémon badly poisoned.',
    'Bank0018_Text_ProtectedItself = The invented line of a Pokémon that braces.',
    'Bank0018_Text_FillerRho = A ninth invented line in between.',
    'Bank0018_Text_HurtByPoison = The invented line of poison that hurts.',
    'Bank0018_Text_FloatsAirItsAir = The invented line of a balloon that lifts.',
    'Bank0018_Text_BuffetedBySandstorm = The invented line of sand that hurts.',
    'Bank0018_Text_ParalyzedCantMove = The invented line of a Pokémon too stiff to move.',
    'Bank0018_Text_FillerSigma = A tenth invented line in between.',
    'Bank0018_Text_SStatusReturnedNormal = The invented line of a Pokémon back to normal.',
    'Bank0018_Text_FillerTau = An eleventh invented line in between.',
    'Bank0018_Text_AbsorbedLight = The invented line of a Pokémon that gathers sunlight.',
    'Bank0018_Text_FillerUpsilon = A twelfth invented line in between.',
    'Bank0018_Text_HurtByRockyHelmet = The invented line of a helmet that bruises.',
    'Bank0018_Text_FillerPhi = A thirteenth invented line in between.',
    'Bank0018_Text_DamagedByRecoil = The invented line of a hit that strikes back.',
    'Bank0018_Text_FillerChi = A fourteenth invented line in between.',
    'Bank0018_Text_SHpRestored = The invented line of a Pokémon that mends itself.',
    'Bank0018_Text_ExertingItsPressure = The invented line of a Pokémon that bears down.',
    'Bank0018_Text_FillerPsi = A fifteenth invented line in between.',
    'Bank0018_Text_RadiatingBlazingAura = The invented line of a Pokémon wreathed in fire.',
    'Bank0018_Text_HurtBySpikes = The invented line of spikes that jab.',
    'Bank0018_Text_FillerOmega = A sixteenth invented line in between.',
    'Bank0018_Text_BreaksMold = The invented line of a Pokémon that breaks the rules.',
    'Bank0018_Text_RadiatingBurstingAura = The invented line of a Pokémon crackling with sparks.',
    'Bank0018_Text_ObtainedOne = The invented line of a Pokémon handed an item.',
    'Bank0018_Text_FillerDigamma = A seventeenth invented line in between.',
    'Bank0018_Text_SwitchedItemsItsTarget = The invented line of two Pokémon that trade items.',
    'Bank0018_Text_PowerSFireType = The invented line of a Pokémon that drinks the flame.',
    'Bank0018_Text_WentBack = The invented line of a Pokémon that heads home.',
    'Bank0018_Text_FillerKoppa = An eighteenth invented line in between.',
    'Bank0018_Text_SItemCannotStolen = The invented line of an item that stays put.',
    'Bank0018_Text_FillerSampi = A nineteenth invented line in between.',
    'Bank0018_Text_CuredParalysis = The invented line of a Pokémon that moves freely again.',
    'Bank0018_Text_HeldUpItsRed = The invented line of a card shown to the attacker.',
    'Bank0018_Text_SBurnHealed = The invented line of a burn that fades.',
    'Bank0018_Text_FillerStigma = A twentieth invented line in between.',
    'Bank0018_Text_CuredItsPoisoning = The invented line of poison that wears off.',
    'Bank0018_Text_FillerHeta = A twenty-first invented line in between.',
    'Bank0018_Text_SWokeUp = The invented line of an item that wakes its holder.',
    'Bank0018_Text_BecameConfused = The invented line of a Pokémon that loses its bearings.',
    'Bank0018_Text_TracedS = The invented line of an ability copied.',
    'Bank0018_Text_FillerSan = A twenty-second invented line in between.',
    'Bank0018_Text_SHealedItsBurn = The invented line of an item that soothes a burn.',
    'Bank0018_Text_StoleS_2 = The invented line of an item stolen.',
    'Bank0018_Text_CutItsOwnHp = The invented line of a drum beaten hard.',
    'Bank0018_Text_FillerSho = A twenty-third invented line in between.',
    'Bank0018_Text_SCuredItsPoison = The invented line of an item that clears poison.',
    'Bank0018_Text_RaisedSAttack = The invented line of an item that lifts a stat.',
    'Bank0018_Text_SleptBecameHealthy = The invented line of a Pokémon that rests.',
    'Bank0018_Text_FillerYot = A twenty-fourth invented line in between.',
    'Bank0018_Text_SStatsWereNot = The invented line of stats that hold.',
    'Bank0018_Text_Confused = The invented line of a Pokémon still lost.',
    'Bank0018_Text_SDefrosted = The invented line of an item that thaws its holder.',
    'Bank0018_Text_ProtectedBySafeguard = The invented line of a veil that keeps a status off.',
    'Bank0018_Text_SCuredItsParalysis = The invented line of an item that loosens its holder.',
    '\\pad{5}',
  ]),
  // Rows of four lines a move, the foe's first and the own last, as GetMonVariant below returns
  // them; the row of move 0 holds no move, and the third move's foe label is cut short.
  moveBank: bank([
    'Bank0016_Text_Empty = !',
    'Bank0016_Text_Empty_2 = !',
    'Bank0016_Text_Empty_3 = !',
    'Bank0016_Text_Empty_4 = !',
    "Bank0016_Text_FoesUsedSprout = The foe's {0102:0} used\\nSprout!",
    'Bank0016_Text_FriendUsedSprout = A friend {0102:0} used\\nSprout!',
    'Bank0016_Text_WildUsedSprout = The wild {0102:0} used\\nSprout!',
    'Bank0016_Text_UsedSprout = {0102:0} used\\nSprout!',
    "Bank0016_Text_FoesUsedBrambleLash = The foe's {0102:0} used\\nBramble Lash!",
    'Bank0016_Text_FriendUsedBrambleLash = A friend {0102:0} used\\nBramble Lash!',
    'Bank0016_Text_WildUsedBrambleLash = The wild {0102:0} used\\nBramble Lash!',
    'Bank0016_Text_UsedBrambleLash = {0102:0} used\\nBramble Lash!',
    "Bank0016_Text_FoesUsedThistl = The foe's {0102:0} used\\nThistle-Down!",
    'Bank0016_Text_FriendUsedThistl = A friend {0102:0} used\\nThistle-Down!',
    'Bank0016_Text_WildUsedThistl = The wild {0102:0} used\\nThistle-Down!',
    'Bank0016_Text_UsedThistleDown = {0102:0} used\\nThistle-Down!',
    '\\pad{3}',
  ]),
  // The move line's rule, in a stride and variants of its own: a wild Pokémon's row, the foe's,
  // then the own.
  stringC: `// Invented
static inline int GetMonVariant(u8 monId) {
    if (sWork.noFoeVariants == 0 &&
        AreClientsOnOppositeSides(sWork.mainModule, sWork.clientId, GetClientIDFromMonID(monId))) {
        if (BtlSetup_GetBattleType(sWork.mainModule) == BTL_TYPE_WILD) {
            return 2;
        }
        return 0;
    }
    return 3;
}

void BtlString_FormatMoveMsg(StrBuf *strbuf, u8 monId, u16 move) {
    int variant = GetMonVariant(monId);

    move *= 4;
    GFL_MsgDataLoadStrbuf(sWork.msgData[2], (u16)(move + variant), sWork.strbuf);
}
`,
}
