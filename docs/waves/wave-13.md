# Wave 13: Emerald plays the KO at once, and Black 2 runs faster

The user played battles of their own in both games at wave 12's gate and set the course on 28.12.2026: Random Battles in Black 2 with a plan and a trial first (`wave13-cut` a), all three bundles of leftovers as issues (`w13-fixes` a), the button after a reload as it is (`reload-by-itself` a). Two notes came first. In Emerald a KO stayed out of sight until the other player had sent out the next Pokémon. In Black 2 the user wants a word during that wait, less lag, a choice of the scenery and a larger battle.

| Stage | Lane | Issue                | Pull request | Head     | Merge    | Merged            |
| ----- | ---- | -------------------- | ------------ | -------- | -------- | ----------------- |
| S1    | b    | #265                 | #274         | a49b74ca | d088ce6a | 29.12.2026, 05:14 |
| S1    | a    | #266                 | #274         | a49b74ca | d088ce6a | 29.12.2026, 05:14 |
| S2    | a    | #267                 | #275         | 5d6f651e | a78d0ea3 | 31.12.2026, 22:45 |
| S2    | a    | #273, stages 1 and 2 | #275         | 5d6f651e | a78d0ea3 | 31.12.2026, 22:45 |
| S2    | b    | #271                 | #275         | 5d6f651e | a78d0ea3 | 31.12.2026, 22:45 |
| S3    | a    | #269                 | #276         | 62317079 | cd7b3822 | 31.12.2026, 22:46 |
| S3    | a    | #272                 | #276         | 62317079 | cd7b3822 | 31.12.2026, 22:46 |
| S3    | b    | #270                 | #276         | 62317079 | cd7b3822 | 31.12.2026, 22:46 |
| S3    | b    | #268                 | #276         | 62317079 | cd7b3822 | 31.12.2026, 22:46 |
| S4    | a    | #270, #248: words    | #277         | 34b05459 | d8ad9967 | 31.12.2026, 22:46 |
| S5    | a, b | #273, stages 3 to 6  | open         |          |          |                   |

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
- Nothing on the page offers this yet. The button came with stage 5.

### Gen 5 Random Battles in Black 2 (#269)

- The button for Black 2 and the practice battle take a Gen 5 Random Battle. The page knows a foe's Pokémon only once Showdown sends it in, so Black 2 starts with placeholders in the foe's party, and each Pokémon you meet takes the place of one before it comes in.
- A foe's Pokémon has its species, level, forme, gender and HP. Its later item and moves stay out, as the page does not learn them.
- Zoroark comes in as the Pokémon it poses as, and Roar and Dragon Tail bring in one you have not met.
- A foe's Pokémon that comes in for the first time has its cry.
- A Random Battle with the custom rule Team Preview takes the foe's party from Team Preview.
- Black 2 refuses every other random format with "Black 2 plays only Gen 5 Random Battles and battles with Team Preview."

### The battle room after a reload and in a small window (#270)

- A pick you made on Showdown before a reload still stands after it, and both games say so. While the game is on its way they read "Your pick stands. Black 2 is catching up." or "Your pick stands. Emerald is catching up.", and in turn 1 "is starting" until the first menu. Until Black 2 has its game file they read "Your pick stands. Waiting for the other player." At a menu of the turn they read "Your pick stands. Waiting for the other player. A pick here replaces it."
- After a reload without a pick the bar says "Black 2 is catching up." until the game stands at the battle's turn.
- Showdown's server names your move when the page asks for the battle anew. The add-on cuts the name in the Showdown tab, so the game's page learns that you picked and never which move. A refused pick made on Showdown's buttons passes without its reason, which can name the move.
- In a low window, where Showdown draws its buttons into the scene, the frame leaves them free before turn 1 and, after a reload, until the game stands at the battle's turn, except while it asks for the game file. From then on it covers them, at an open menu as well as while a turn plays or a pick stands. You pick in the game, or take "Back to Showdown's view" for Cancel. Before this stage an old client's window of 570 px and less had them covered from the start.
- While the window grows and the buttons move under the scene, the frame stays off them until the page has answered. With both screens one above the other the touch screen then lies over them, as it does in any higher window.
- After a reload in a low window, or with the layout that draws Showdown's buttons into the scene, Black 2 starts in Chromium too. The game never started there before.
- In a page under 560 px the bar's lines have a row of their own above the buttons.
- "Not shown in the game" holds the format, its rules and Team Preview in its closed part, on the replay pages too. On one test replay 30 lines stand in the open part, where 57 stood before.

### Black 2's words and pop-ups (#272)

- Each ability pop-up names its ability. The game forgot a foe's ability when the Pokémon left, so a second pop-up came up without a name.
- The game refuses a move that Taunt bars with Taunt's words. Before, a Pokémon that had picked one move since it came in could get the words of a Choice item for it.
- Under Struggle a move that something else bars keeps its PP, a copied one too.
- Trick into a foe's Sticky Hold opens the pop-up with "Sticky Hold" in it. Showdown's log names no ability there.

### A larger battle in Showdown's room (#268)

- The game stands larger in the battle room: at 1600 x 900 and 1920 x 1080 Black 2's top screen is 768 px wide in place of 485, and Emerald's picture 720 in place of 480. The battle's column grows, the chat gets narrower, and Showdown's buttons move down. With one screen or both side by side the frame covers none of them. One above the other the two screens reach to the room's foot, as before.
- At 1280 x 720 Black 2 gains 6 % and Emerald nothing, since the buttons need the height.
- "Smaller" in the bar goes back to the old size and "Larger" returns. Your browser keeps the choice for both games.
- The picture takes a whole multiple of the game's pixels where that costs it less than a quarter of its size, counted on the monitor's own pixels, and else the largest size that fits.
- With an add-on from before this stage the game stands as before, without the button.

### Words after the test of stage 3

- The start page asks for the add-on again, also from somebody who has an older one. It opens the two windows before it speaks of reloading one, and it ends with the button over the scene, the game file and the picks (#248).
- A pick that stands while its game starts or catches up says so. Before, the bar spoke of the other player through a start of 57 seconds (#270).
- At an open menu the bar says "Pick in the game.", or "Pick your next Pokémon in the game." where a Pokémon has to come in. Black 2 says it with both screens, Emerald at each menu that has no line of its own (#270).

### You pick Black 2's scenery by small pictures (#273)

- The bar in the battle room has a button for the scenery. It opens a panel over the right part of the game with 32 places in four groups, each with a small picture of its top screen, and "As the battle gives it". Under the list stand the looks of a place that has more than one, such as a season or a ground.
- A click or an arrow key changes the scenery at once at an open menu or while the game waits. At other times the panel says when the change comes. Your browser keeps the choice for the next battles.
- The pictures come from your own game. "Take the pictures" walks through the places that have none, from the list's top down. The game's last picture stands over the game meanwhile, the game is silent, and Showdown's buttons and timer go on. "Stop", a choice of yours or the battle's next message ends the walk, and the pictures taken so far stay.
- Your browser keeps the pictures beside the game file, and "Forget the game file" removes both.
- A change goes through an unbroken black. The cover of the walk, of a jump and of a change of side comes up with its picture painted.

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

### Both lanes of stage 2 together

- `npm run check`: 13,998 passed, 38 skipped, with 97.72 % of lines and 93.7 % of branches covered.
- The browser specs: 71 passed and 1 skipped in Chromium, 23 passed and 1 skipped in Firefox. One more was red in Chromium: it waits for "Going to turn 5", and Emerald had reached the turn between two looks of the page, which looks twice a second. The page was right. The spec now makes the page look each 20 ms, and it passed 8 times in Chromium and 3 times in Firefox.

### #269

- The trial before the plan ran four battles in the real game: a foe's Pokémon can join while the battle runs, by writing to the game's memory alone. Picture, name, level, sex and HP bar were right, and both parties agreed at 19 of 19 menus (W13-33).
- 200 drawn battles through the page's follower without a wrong stop, and 42 through the whole page with the runs in shuffled order: 189 Pokémon joined, none late and none twice.
- The real Black 2 in Chromium, scripted Random Battles: one with a Zoroark (6 menus), one with Imposter, a drag and a replaced placeholder (7 menus), one entered late (3 menus). Both parties and the foes were the server's at each menu.
- A whole Gen 5 Random Battle in the battle room in Firefox with sound, in Showdown's old client: 30 turns, 34 menus, both parties right at all 34. After the check of the foes got sharper, a second whole battle of 55 turns had both parties and the foes right at all 57 menus (W13-109).
- An earlier try crashed when another project's jobs had taken the machine's memory. The browser's own memory did not grow over the 70 minutes of the run that passed.
- The practice battle in a Random Battle and Team Preview by a custom rule rest on specs. Nobody has played either in the real game.

### #270

- The real Emerald in the battle room, new client, Chromium: after a reload "Your pick stands. Waiting for the other player." stood on the way and "A pick here replaces it." at the menu, and the game played the picked move. No sound came on the way (W13-122).
- The real Black 2 in a low window of the old client, Firefox with sound: at 1100 x 560 both screens stand side by side with no choice of views, and a pick by taps in the game stood in the server's log. The run passed all 15 checks (W13-183).
- The real Black 2 in a low window of the new client, Chromium: all 18 checks passed. While the turn played, the growing window showed 83 and 85 of the browser's frames with none of Showdown's buttons under ours. After a reload with a pick standing the game started out of sight, never showed before the turn, stood there after 60 s, said that the pick stands and played it. Both parties were right at 4 of 4 menus (W13-188).
- The first run of that kind found a fault no spec had: after a reload in a low window the game never started. The add-on held the frame out of sight below the window, and Chromium gives a frame of another site that stands outside the window no animation frame, so Black 2's core stood still: 0 frames in ten seconds, against 360 to 465 in the window, hidden or not. Firefox runs it anywhere (225 to 471). A hidden frame now stands in the window's corner from its first moment (W13-178, W13-181). The new browser check fails on the old source, 3 of 3, and passes since (W13-184, W13-186).
- In Chromium the frame lay over Showdown's buttons for three of the browser's frames while a low window grew right after presses in the bar. The add-on took the page's word on such a press for the answer it waited for. The page now repeats the add-on's word right before an answer. A model of both ends had 20 of 36 cases covered before and none after (W13-164). The browser spec for it fails on the old source in both clients and passes in Chromium and Firefox since (W13-172 to W13-174).
- A layout probe over every width from 280 to 640 px in both browsers set the two widths at which the bar changes.

### #272

- 209 random battles against the simulator: words and PP right at 8,377 menus. 150 battles: 2,684 pop-ups named right but for Trick into a Sticky Hold that no line had shown, which is mended since.
- The real Black 2, a double of eight turns: a Ditto comes in twice, and each time the pop-up names Imposter and then the copied Pressure. Every scene of the run was met with no miss (W13-118).
- The real Black 2 under Taunt: ten turns, four scenes met, no miss. The game refuses Splash with "Mew can't use Splash after the taunt!" and, under the Choice Scarf, the other moves with "The Choice Scarf allows the use of only Psychic!" (W13-131).
- The real Black 2 with Transform and Imposter: 34 turns, 20 scenes met, no miss. Party, moves and PP stand as in the request at each menu, and the game refuses seven picks in its own words: under Taunt, Encore, Disable and Torment, and three times for the Choice Scarf (W13-137).
- The real Black 2 with barred moves: 18 menus, 13 scenes met, no miss. The game refuses in its own words under Gravity, Heal Block, Disable, Torment and Imprison, and it goes to Struggle by itself where Torment bars the one move left (W13-140).

### #268

- The real Black 2 in the battle room, Gen 5 OU in the new client, Chromium. At a screen ratio of 1 the top screen stands at 768 x 576, at 1.25 at 614.4 x 460.8 of the page's pixels. No block of 3 x 3 mixes two colours, on the canvas or on a screenshot (W13-148).
- Its speed, three readings at each size in turn: 28.4, 31.0 and 27.6 ms a frame in the core at the larger size against 28.6, 29.0 and 27.3 at the smaller one. The frames a second over a minute: 32.5, 29.2 and 33.0 against 32.4, 31.4 and 34.0. An earlier run read 35.5, 38.1 and 26.3 against 37.0, 35.0 and 32.6. "Costs no speed" holds for the core's time; the build machine draws without a graphics card, so the frames a second need the user's PC.
- The real Emerald in the battle room, new client, Chromium, on the stage's code: 720 x 480 with none of 38,400 blocks of 3 x 3 in two colours, 480 x 320 after "Smaller", and 720 x 480 again. The run went on through a reload with a pick standing and passed; one check stayed open, because the Pokémon fainted before its later pick (W13-177).
- A sweep over 15 screen ratios: no window gets a picture smaller than before (W13-146).
- The browser specs of the larger battle: 12 in Firefox and 12 in Chromium, in both clients, singles and a double's second request among them. In Chromium the two doubles of Black 2 were red at first by the spec's fault: its team holds a Zoroark, so Showdown asks for the order of all six, and the spec gave two (W13-152, W13-154, W13-160).

### Both lanes of stage 3 together

- A test's battle did not begin twice in Chromium, once in each of Showdown's clients, because "Find a user" stayed out of sight in a fresh window. A battle left open under the same name does that each time: Showdown puts the player back into it, and its room covers the menu. Five specs had closed their windows without waiting for the battle's end, the one before both failures among them. They wait now, and a run that meets it again says how the client's window lay. That a battle was left open in those two runs is likely and not shown (W13-88, W13-179, W13-187).
- `npm run check` on the build machine: 14,520 unit tests in 1,038 files, 97.7 % of lines and 93.7 % of branches covered (W13-193).
- The browser specs of the battle room on the stage's last code: 129 tests in Chromium, 55 of them in Firefox as well (low, narrow and growing windows, the larger battle, the top screen, a standing pick, the player's own pick and Showdown's info box). All passed (W13-191 to W13-195).

### Words after the test of stage 3

- The test on stage 3's code, Firefox with sound: seven battles in both games and both of Showdown's clients, among them a Gen 5 Random Battle of nine turns. No wrong picture, Pokémon or HP. A pick made before a reload played in both games, at 1600 x 900 and in a low window (W13-201).
- The browser specs that show the changed lines: 66 passed in Chromium and 51 in Firefox on the first code, and after the review's fixes the three that show them again: 16 of 16 in Chromium and 16 of 16 in Firefox (W13-205).
- The real Emerald in the battle room with a reload and a pick standing: no check failed, and one stayed open: the Pokémon fainted before it could play its later pick. On the way to the turn the bar read "Emerald is catching up.", at the menu "Your pick stands. Waiting for the other player.", and Emerald played the move picked before the reload. The real Black 2 in a low window with the same: all 18 checks passed, and Black 2 stood at the turn 66 s after the press. The run before it missed one of the 18 by a fault of its own. It wanted the button of "Not shown in the game" away in every battle, but Showdown gives a guest one of a few trainer pictures by chance, and Black 2 has no match for some of them. That battle's list held such a row, so the button belonged in the bar. The run now compares the button with the list. (W13-206).
- `npm run check`: 14,537 tests passed and 40 skipped in 1,038 files, 97.7 % of lines and 93.73 % of branches. One commit came after it, a check of the low window's run; its specs and CI passed.
- One review with six findings. The one fault: Emerald's "is starting" stayed through turn 1 when its first menu was left behind, as after two picks on Showdown during the start. A spec holds it now (W13-204).

### #273 in the battle room

- Three runs with the real Black 2 passed every check on the build machine: Firefox with sound, the new client and the top screen; Chromium, the old client and both screens; a double in Firefox. Around the changes and walks they compare, HP, status, stages, weather and the sides' conditions stayed as they were, in the game and on Showdown's page (W13-230).
- A whole walk took 21 to 28 s on the build machine, which plays at a third of the DS's speed, and left 32 pictures of 32 places. After a message in the middle of a walk the cover was gone within 1.6 to 4.5 s.
- The first of these runs showed one frame without the Pokémon after a walk that ended where the battle stood. The scenery now comes back after every pose.
- A test by hand in both browsers, seven battles: nine faults, none of which breaks a battle (W13-230). The largest was a bright picture in the black of a change. The game writes the new textures to video memory over several frames, and the DS went on drawing the old place in the new colours. Filmed frame by frame, each of 14 changes held 2 to 5 such frames before, and none of 14 changes in a single and 8 in a double does now (W13-234).
- The browser specs of both lanes together: 88 passed in Chromium with one skipped, and 24 in Firefox (W13-242).
- The real Black 2 on both lanes together: two battles in Firefox with sound, the new client and the top screen, passed all 28 checks, and a double in Firefox all 18. Two in Chromium, the old client and both screens, passed 27 and missed one by a fault of the run. It wanted the panel's old sentence at U-turn's party list, where the game and the panel were right; the run now reads the sentence from the page's own words (W13-242 to W13-246).
- `npm run check` on both lanes together: 14,737 tests passed and 40 skipped in 1,051 files, 97.18 % of lines and 93.55 % of branches. Three commits came after it, two for the third review and one for a sentence that a run expected; their specs and CI passed (W13-239, W13-241, W13-243).
- Three reviews with 18 findings, no crash and no lost pick among them (W13-225, W13-235, W13-238).
- No run shows a walk in a tab that is hidden, a second game file after "Forget the game file", or the game at its full speed.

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
- **What a refusal says in Random Battles (#269).** The sentence names the two kinds that Black 2 plays. Reversal: one sentence (W13-61).
- **Two of a species in a Random Battle (#269).** The page counts on one, since the format's generator gives one; a spec holds it on a sample. Reversal: a second key for a foe (W13-34).
- **The HP of an unmasked Zoroark (#269).** Once the real Pokémon has come in, the Zoroark may stand at full HP in the game's party after its faint, since no command plays that faint (#159). Reversal: none (W13-86).
- **The name of your move after a reload (#270).** The add-on cuts it out of Showdown's own line. It had reached the page's data since wave 8, where nothing showed it. Reversal: one line (W13-72).
- **The reason of a refused pick (#270).** The page gets it for a pick from the game alone. Reversal: one rule (W13-75, W13-108).
- **The format and Team Preview in the closed part of the list (#270).** On the replay pages too, so their counts fall. Reversal: one word (W13-72).
- **A window dragged higher during a turn (#270).** It shows the top screen until the next request. Reversal: a threshold (W13-108).
- **The words when a holder is both locked and taunted (#272).** The lock's, in the game's own order. Reversal: one condition (W13-85).
- **A move used and barred in one turn (#272).** It shows one PP too many until the next menu. Reversal: 15 lines (W13-85).
- **Larger by default (#268).** The bar holds "Smaller". Reversal: one default (W13-106).
- **The size's steps (#268).** The game takes a whole multiple of its pixels where that costs less than a quarter of the size, so that each of its pixels is as large as the next. Reversal: one rule in the shared fit (W13-106).
- **Which reasons of a refusal pass (#270).** A closed list, and the reason has to fit the command that the add-on sent for the game. The words of a gimmick, a maximum move or a slot are cut even after the game's own pick. Reversal: one list (W13-119).
- **A pick that Showdown calls unavailable (#270).** The server's next request tells which move it was, and that stays as it is. Reversal: none (W13-94).
- **The higher bar in the old client's windows of 440 to 559 px (#270).** It costs some of the picture there. Reversal: one width (W13-94).
- **A window of 1280 x 720 (#268).** The column keeps its width there, and only Showdown's buttons move. Reversal: one floor (W13-113).
- **Both screens larger (#268).** The bar stays above them. Reversal: one line (W13-113).
- **A scroll in the new client's column (#268).** The frame goes back to the old size until you press "Larger" or change the window. Reversal: one field (W13-113).
- **Where "Larger" would draw a smaller picture (#268).** The old frame stays, without the button where the window is too narrow to ever grow it. Reversal: one comparison (W13-146).
- **Our style rule in Showdown's page (#268).** One rule for the one room moves the chat and the buttons; ADR 0012 has a note on it. Reversal: none (W13-106).
- **Where to pick, in every window (#270).** The game's open menu says "Pick in the game." also where Showdown's buttons stand free under it, so the page needs no word from the add-on about what the frame covers. Reversal: one condition for Black 2, one word of the port for Emerald (W13-203).
- **"You picked on Showdown first." with both screens (#270).** At the next menu "Pick in the game." takes its place, since the game's text box has said it. Reversal: one condition (W13-204).
- **The words in a stage of their own.** #275 and #276 stay the state that the user was asked about. Reversal: none (W13-202).
- **The scenery alone in the tiles (#273).** The drawing showed whole battle pictures. They would keep another battle's Pokémon and hide half of the place. Reversal: an hour, and the player takes the pictures anew (W13-214).
- **The walk starts on a press (#273).** The other choice was the first menu of a battle, by itself. Reversal: one call (W13-214).
- **The pictures go with the game file (#273).** They come from it, and another file may be another game. Reversal: one line in two places (W13-214).
- **No picture from the player's own changes (#273).** Each change would hide the Pokémon for eight frames. Reversal: one value, with that blink (W13-214).
- **A walk that the battle ended does not go on by itself (#273).** The next press takes the rest. Reversal: a few lines (W13-214).
- **The walk in the order of the list (#273).** The first pictures had landed out of sight. Reversal: one list (W13-230).
- **The black of a change, one frame longer (#273).** The old scenery leaves the picture a frame before the next one loads. Reversal: none, the bright frames come back (W13-234).

## Gate

Open until the wave ends.

Answers on the way, 31.12.2026, after battles on the preview:

- The larger battle has the size the user wants (`try-larger` a), and a Random Battle works in Black 2 (`try-random-black2` a).
- #275, #276 and #277 merged on the user's yes (`merge-275-276-277` a).
- The player picks the scenery by small pictures, which the browser takes from the player's own game (`scenery-picker` b). The recommendation was a list of names. #273's stages 3 and 4 follow that answer.

## Rests

Collected at the wave's end. So far:

- The add-on has to be installed anew once for the stage (#268, #269, #270).
- Showdown takes Me First under Taunt; Black 2 refuses it in the game.
- In a replay a Mew that copied an ability holds it in its party from the start.
- Two tabs of one battle, and a pick made while the client was offline: the page does not know such a pick as yours.
- In a double a foe's Zoroark that comes in beside the Pokémon it poses as stops Black 2 (5 of 200 battles of a probe). The document names it under "What stops".
- Black 2 leaves out Truant's "is loafing around!", so that Pokémon's turn seems lost. It has a line for sleep, full paralysis, freeze, a flinch and a barred move; every other reason stands in "Not shown in the game" alone.
- In Showdown's old client at a width of 640 px and less the "Chat" button lies under the frame.
- At an address of 127.0.0.1 or localhost EmulatorJS asks its public server for the newest version number. Over the network it does not, by its code.
- "Forget the game file" does not say that the sceneries' pictures go too (#273).
- With the top screen alone the open panel of the sceneries covers the foe and the own HP box (#273).
- In one run Showdown's old client offered no team for Gen 5 Doubles OU within 60 s, so the double with the sceneries was played in the new client alone.
- A game that stops in the middle of a walk shows the frozen place behind the stop's sentence (#273).
- In the first half of a U-turn's turn the panel says "Changes after this turn.", though the change comes inside that turn, after the pick of the next Pokémon (#273).
