# Wave 13: Emerald plays the KO at once, and Black 2 runs faster

The user played battles of their own in both games at wave 12's gate and set the course on 28.12.2026: Random Battles in Black 2 with a plan and a trial first (`wave13-cut` a), all three bundles of leftovers as issues (`w13-fixes` a), the button after a reload as it is (`reload-by-itself` a). Two notes came first. In Emerald a KO stayed out of sight until the other player had sent out the next Pokémon. In Black 2 the user wants a word during that wait, less lag, a choice of the scenery and a larger battle.

| Stage | Lane | Issue                | Pull request | Head     | Merge    | Merged            |
| ----- | ---- | -------------------- | ------------ | -------- | -------- | ----------------- |
| S1    | b    | #265                 | #274         | a49b74ca | d088ce6a | 29.12.2026, 05:14 |
| S1    | a    | #266                 | #274         | a49b74ca | d088ce6a | 29.12.2026, 05:14 |
| S2    | a    | #267                 |              |          |          |                   |
| S2    | a    | #273, stages 1 and 2 |              |          |          |                   |
| S2    | b    | #271                 |              |          |          |                   |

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

### Black 2 runs faster (#266)

- The page runs its own build of the emulator's core, made from the same sources as EmulatorJS's with other compiler flags. A frame takes 28.5 to 32.8 % less time in Chromium and Firefox on the build machine, with both Pokémon standing.
- The diagnosis and the ranked ways stand on the issue. The published core let each of 5,028 functions stop and go on, for a wait that happens in one place; ours keeps that on 795.
- The panel under "Black 2" in the battle room says how fast the game runs, and "Copy the speed" copies the line. It names no player, battle or file.
- The page fetches the core from its own server, and never from EmulatorJS's public one. Where nobody has built ours, it takes the published core from the same server.
- The licences page names our build, its sources, its flags and the commit of its script.
- Black 2 starts where the browser refuses its storage, as Firefox does for a frame in Showdown's page with the storage of other sites blocked. EmulatorJS reads the storage at its start and stopped there. The page hides a refused storage from it, and a full one, so the game plays with EmulatorJS's defaults.

### Black 2 says whom it waits for (#267)

- When a Pokémon faints and the other player has to send in the next one, the bar over Black 2 reads "Waiting for the other player to pick a Pokémon." It comes once the game has played all it has, so it gives no KO away, and it goes at the next menu.
- Showdown sends the battle log before the request, so the page knows of the wait only when the KO is already in the game.

### Small faults of Emerald's live play (#271)

- A benched Pokémon and a locked move show the PP that Showdown has. The page takes the PP it saw last and subtracts what the battle log has spent since (`src/live/spent-pp.ts`). A copy by Transform has a count of its own.
- The party list shows your fainted Pokémon as Showdown names it, without a forme it took in the battle. One that Revival Blessing brings back comes in with no Mega Evolution and no Terastallization.
- A copy of a Gigantamax by the move Transform takes the usual form. Imposter did so before, and both go by one rule now.
- The winner's trainer and the win line stay in the picture after a live battle, and the music fades out.
- "The battle is over." comes once the game has played the last KO and its end.
- The runs' judges report no miss for Hyper Voice with Pixilate as a Max Move, or for a disguise that comes and goes between two menus.

Why the picture turned black: the game ended a live battle as it ends a replay. The outro faded the screen to black and then held it. The page and the browser had no part in it. A live stream now has no fade, and its outro ends once the music has faded. The instruction stream stands at version 22, in which a silent change of forme may name a fainted Pokémon.

### A background for Black 2, without its button (#273)

- Live play can take one of Black 2's backgrounds for a battle, at its start and while it runs. Our own routine in C does the change (`rom/gen5/scenery.c`), and it takes each number of the game from its order block.
- A change goes in at an open menu or once no turn plays. At a party list it waits for the pick.
- A battle keeps the choice it began with, or the last one made in it.
- Nothing on the page offers this yet. The button waits for the user's answer on how to pick (`scenery-picker`).

## Evidence

### #265

- The ROM's tests on the new C: 723 of 725 of `Replay` pass, and the two others fail in the game as it ships. `*Illusion`: 20 of 20. Of the new tests, 12 failed on the old C.
- Frame by frame against the build before: 21 streams of ours, eight test replays and three jumps, all equal.
- The module's runs hold the foe's pick back until the game has played all it has: KOs at turns 4 and 6 and a pivot at turn 7 in a single, one KO at turn 1 and two at turn 14 in a double, and a late start at a held KO. Parties and positions agree at each.
- The battle room in Chromium and in Firefox: the game plays 12 instructions after the pick and stands at the KO, the line comes then and in no look before, the next menu shows both parties as Showdown has them. At the second KO the run reloads the tab, and the game's picture after it equals the one before, byte for byte. The first try of this run missed two checks, because the run took a long animation for a standing game; the page was right. The run now asks for the last instruction of the part: 31 of 31 and 47 of 47.
- No run in the battle room shows a foe's Volt Switch or U-turn. The module's run does.

### #266

- Trial on the build machine, three pairs of 9 s at a battle's first menu: Chromium 32.1, 32.6 and 32.4 ms a frame against 23.0, 23.2 and 23.0; Firefox 37.5, 38.6 and 37.3 against 26.4, 25.9 and 26.6.
- The same test replay on both cores: 38 of 38 blocks, 456 HP checks without a difference, 674 of 674 marks equal in frame and memory, and the 674 pictures equal byte for byte. Three jumps, no HP off.
- Whole games in the battle room on our core in Chromium and in Firefox. Both short runs missed one check, a forced send-in that chance did not bring. A longer run in each browser had it and passed; the one in Firefox took ten turns and a second battle, on both lanes together, with both parties right at 12 of 12 menus.
- Pause, a hidden tab, 20 saved states, vsync and the start without a built core: 35 checks passed and one missed, on both cores alike. After a freeze and thaw through the browser's debugger the page drew no frame within 3 s; the cause is unknown.
- The build machine never reaches the DS's 59.8 frames a second in a battle, so no run shows how the sound paces a game at full speed.
- The browser specs in Chromium on both lanes together found one fault of the page: with a refused storage Black 2 did not start. In the real game the mended page starts there and asks no other server for anything; the page before showed no start within 150 s. The other red specs were at fault themselves, most of them because their stand-in for the game lacked a switch that the speed line needs.
- `npm run check` on both lanes together: 13,838 passed, 40 skipped, with 97.76 % of lines and 93.86 % of branches covered. The fixes after it touch the start of Black 2's page and specs, and CI is green on them.

### #267

- The battle room in Chromium with the real game, the other player's pick held back: the line came in no look while the game still played, stood for five seconds at the wait and went at the next menu. Both parties agreed at two menus.

### #271

- The ROM's tests on the new C: 736 of 738 of `Replay` pass, and the two others fail in the game as it ships. `*Illusion`: 20 of 20. Ten new tests failed on the old C.
- Frame by frame against the build before: 21 streams of ours and three jumps equal. Of 32 test replays 31 equal their reference. The other one, 2719775756, is the same in versions 21 and 22. Its reference dates from 22.12.2026, two days before the ROM learned to keep a substitute after Shed Tail (#240).
- Six live battles in the module, among them National Dex and Gen 8's Random Battle: parties and positions agree at each menu, and the last frame holds the trainer and the win line. The build before fails the same run with a black last frame.
- The PP counted from the log alone against the simulator: 15,168 of 15,244 agree. The other 76 are Gen 8's Max Guard on a Pokémon with two status moves, where the log does not say which one it was.
- An independent review found three miscounts of the PP: a copy locked into its move, Pursuit on a switching foe, and Pressure in Gen 3, which the page does not offer. All three are mended, each with a spec that failed first.

### #273

- The real Black 2 in Chromium: 20 changes in a single and 20 in a double left both parties the same, 37 to 44 frames each. They went in at an open menu, in an open move list, with the game idle and between turns.
- After the review's fixes, 7 changes more in a single and 7 in a double did the same, and the last menu took a move. In the double a Pokémon stood behind its substitute during three of them, and the doll stayed.
- No run shows a change in the battle room, in Firefox or during a two-turn move. The last stage of #273 owes them.

### Both lanes together

- `npm run check`: 13,998 passed, 38 skipped, with 97.72 % of lines and 93.7 % of branches covered.
- The browser specs: 71 passed and 1 skipped in Chromium, 23 passed and 1 skipped in Firefox. One more was red in Chromium: it waits for "Going to turn 5", and Emerald had reached the turn between two looks of the page, which looks twice a second. The page was right. The spec now makes the page look each 20 ms, and it passed 8 times in Chromium and 3 times in Firefox.

## Decided without the user

Each entry gives the scene, the choice and what a reversal costs.

- **The end of a part (#265).** A new op ends a part with no menu. The other choice was a menu that asks nothing. Reversal: one op and one game build (W13-7).
- **Where the wait stands (#265).** In the bar, in the same words for both games, and not in the game's text box, which keeps the last line of the battle. Reversal: one sentence in the game, with no new C (W13-7).
- **When it stands there (#265).** Once the game has played the move, so the bar does not give the KO away. Reversal: one condition (W13-14).
- **The frame comparison (#265).** The eight test replays of wave 12 took the place of all 32, which take two hours of the machine. Reversal: one command (W13-11).
- **Our own build of the core (#266).** The other choices were EmulatorJS's build as it is and its next version, which its makers do not call stable. No line of the emulator's source changes. Reversal: remove the built core and build the page again (W13-5).
- **Which of the four trial builds ships (#266).** The one that keeps the checks on the wait for the sound. Link-time optimisation takes another 7.3 to 11.7 % off, and RetroArch's makefile warns that it breaks some cores, so it waits for the user's word on the lag. Reversal: one build name (W13-21).
- **Where the speed line stands (#266).** In the panel under "Black 2", out of the way of the game. Reversal: one place in the page (W13-5).
- **A full or refused storage (#266).** The game runs without the player's saved volume and keys for that visit, and a full storage keeps them for the next one. The other choice was to remove them. Reversal: one module (W13-42).
- **#266 stays open.** The user says whether the game still lags, once they have played on the new core. Reversal: none (W13-28).
- **One pull request for the stage.** Both lanes reach `master` together, with one full check on the merged state. Reversal: none needed (W13-27).
- **The last KO of a battle (#265).** The bar still says "The battle is over." while that KO plays. #271 takes it. Reversal: none, it stands as before (W13-24).
- **A party list and a change of the background (#273).** The change waits for the pick, since U-turn's list stands inside a turn. Reversal: one condition and a run with the game (W13-55).
- **Two battles and one choice (#273).** Each battle keeps its own, so a second one open beside it does not change the first one's background. Reversal: one line (W13-55).
- **The reference of 2719775756 (#271).** It stays as it is, with a newer one beside it on the build machine. Reversal: one file (W13-68).
- **The check of the last frame (#271).** The run asks for more than one colour. The ROM's tests hold the trainer and the win line. Reversal: one check (W13-66).
- **The backgrounds go to `master` without a button.** So #267 and #271 do not wait for the answer on the picker. Reversal: none, the page offers nothing (W13-50).
- **#194 closed.** The user's note on Emerald in the battle room names no format, and the card named #194 as covered. Reversal: reopen it (W13-3).

## Gate

Open until the wave ends.

## Rests

Collected at the wave's end.
