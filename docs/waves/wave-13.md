# Wave 13: Emerald plays the KO at once, and Black 2 runs faster

The user played battles of their own in both games at wave 12's gate and set the course on 28.12.2026: Random Battles in Black 2 with a plan and a trial first (`wave13-cut` a), all three bundles of leftovers as issues (`w13-fixes` a), the button after a reload as it is (`reload-by-itself` a). Two notes came first. In Emerald a KO stayed out of sight until the other player had sent out the next Pokémon. In Black 2 the user wants a word during that wait, less lag, a choice of the scenery and a larger battle.

| Stage | Lane | Issue | Pull request | Head | Merge | Merged |
| ----- | ---- | ----- | ------------ | ---- | ----- | ------ |
| S1    | b    | #265  |              |      |       |        |

The working files sit under `.waves/13/` (gitignored); this booking keeps what lasts.

## Goal

What the user met in their own battles, first: the late KO in Emerald (#265), Black 2's lag (#266), the word during the other player's pick (#267), the scenery (#273) and a larger battle in the room (#268). After that Gen 5 Random Battles in Black 2 (#269) and the three bundles of leftovers (#270, #271, #272).

## Delivered

### Emerald plays the KO at once (#265)

- A move that knocks out the foe's Pokémon plays when Showdown shows it, with its animation, the HP and the faint. The game then stands with its last line in the text box while the other player picks. The same holds for Volt Switch, U-turn and the other pivot moves, Baton Pass, Eject Button, Emergency Exit, Revival Blessing and a double in which one side alone replaces a Pokémon.
- Once the game stands, the bar says "Waiting for the other player to pick a Pokémon." Until then the bar gives no KO away.
- A reload of the Showdown tab in that moment comes back to the same picture.
- After a pick on Showdown's own buttons the bar says "You picked on Showdown. Waiting for the other player. A pick here replaces it.", in both games.

The cause: a part of the live stream could end with a menu or with the battle's end alone, so the page held the lines back until the next menu. The instruction stream has a new op, PART_END, and stands at version 21.

## Evidence

### #265

- The ROM's tests on the new C: 723 of 725 of `Replay` pass, and the two others fail in the game as it ships. `*Illusion`: 20 of 20. Of the new tests, 12 failed on the old C.
- Frame by frame against the build before: 21 streams of ours, eight test replays and three jumps, all equal.
- The module's runs hold the foe's pick back until the game has played all it has: KOs at turns 4 and 6 and a pivot at turn 7 in a single, one KO at turn 1 and two at turn 14 in a double, and a late start at a held KO. Parties and positions agree at each.
- The battle room in Chromium and in Firefox: the game plays 12 instructions after the pick and stands at the KO, the line comes then and in no look before, the next menu shows both parties as Showdown has them. At the second KO the run reloads the tab, and the game's picture after it equals the one before, byte for byte. The first try of this run missed two checks, because the run took a long animation for a standing game; the page was right. The run now asks for the last instruction of the part: 31 of 31 and 47 of 47.
- No run in the battle room shows a foe's Volt Switch or U-turn. The module's run does.

## Decided without the user

Each entry gives the scene, the choice and what a reversal costs.

- **The end of a part (#265).** A new op ends a part with no menu. The other choice was a menu that asks nothing. Reversal: one op and one game build (W13-7).
- **Where the wait stands (#265).** In the bar, in the same words for both games, and not in the game's text box, which keeps the last line of the battle. Reversal: one sentence in the game, with no new C (W13-7).
- **When it stands there (#265).** Once the game has played the move, so the bar does not give the KO away. Reversal: one condition (W13-14).
- **The frame comparison (#265).** The eight test replays of wave 12 took the place of all 32, which take two hours of the machine. Reversal: one command (W13-11).
- **The last KO of a battle (#265).** The bar still says "The battle is over." while that KO plays. #271 takes it. Reversal: none, it stands as before (W13-24).
- **#194 closed.** The user's note on Emerald in the battle room names no format, and the card named #194 as covered. Reversal: reopen it (W13-3).

## Gate

Open until the wave ends.

## Rests

Collected at the wave's end.
