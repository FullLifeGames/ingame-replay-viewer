# Wave 10: the viewer's second version, and the leftovers of wave 9

Issues of milestone 5 (#215 to #223) and the nine leftovers of wave 9 (#224 to #232). Wave 9's gate of 21.12.2026 set the course: the viewer's second version (`wave10-cut` a), Emerald first and then Black 2, and every leftover as an issue in the second lane (`w10-fixes` a), the statuses that an ability sets and Black 2's doubles first. The user also answered `usage-meter`: under three quarters, so the wave starts with two lanes, and the question left the review page for good. The plan and its review made 18 issues, #215 to #232, in six stages (W10-2, W10-3). One pull request per stage to `master`:

- #233 (S1, head c6843ef, merge 7b06123, 22.12.2026, closes #215, #216 and #224)
- #234 (S2, head 1abe5a3, merge a1ac004, 22.12.2026, closes #217 and #225)
- #235 (S3, head 9c33a80, merge 6f1ac3d, 22.12.2026, closes #218 and #226; #219 closed the same day with the user's answer)
- #236 (S4, head d5d1d04, merge 88c8ff6, 23.12.2026, closes #220, #221 and #222, part of #185)
- #237 (S5, head 615a395, merge 37ae23d, 23.12.2026, closes #223, #227 and #228)
- #238 (S6, head cf375b0, merge bac2714, 24.12.2026, closes #229, #230, #231 and #232)

| Stage | Lane | Issues           | Pull request | State           |
| ----- | ---- | ---------------- | ------------ | --------------- |
| S1    | a    | #224             | #233         | merged, 7b06123 |
| S1    | b    | #215, #216       | #233         | merged, 7b06123 |
| S2    | a    | #225             | #234         | merged, a1ac004 |
| S2    | b    | #217             | #234         | merged, a1ac004 |
| S3    | a    | #226             | #235         | merged, 6f1ac3d |
| S3    | b    | #218, #219       | #235         | merged, 6f1ac3d |
| S4    | a    | #220, #221, #222 | #236         | merged, 88c8ff6 |
| S5    | a    | #223             | #237         | merged, 37ae23d |
| S5    | b    | #227, #228       | #237         | merged, 37ae23d |
| S6    | a, b | #229 to #232     | #238         | merged, bac2714 |

`wave/10` started from `master` at 36600a3 on 21.12.2026. Lane a ran in the worktree `-wa` and took Black 2 in the main; lane b ran in `-wb`, which holds the pinned expansion tree, and took Emerald and all C. Each lane branched from `wave/10` as `wave/10-s<k>a` or `wave/10-s<k>b`. Departures:

- Stage 3's lane b merged late enough that stage 4's lane a took `wave/10-s3b` in before that merge, at 454794b7 (W10-41).
- Stage 4 lane a's work on own replays (`gen5-own-replays` a) went in front of #222's second step, which then built on top of it (D-W10-54).
- The stages were cut twice. Stage 4 closed lane a's three issues alone, so that they did not wait about four hours of queue for lane b (D-W10-63). Stage 5 then took #223 beside #227 and #228, and #229 and #230 moved to stage 6 (W10-87). So four branches carry another number than their stage: #222 ran on `wave/10-s5a` in stage 4, #223 on `wave/10-s6a` and #227 and #228 on `wave/10-s4b` in stage 5, and #229 and #230 on `wave/10-s5b` in stage 6. Lane b joined them there, and the whole stage ended on that branch (W10-124).
- Long runs played from copies of a lane's commit, so the worktree stayed free for the next step (W10-88).
- The merge script refuses a merge beside a red push run. Wave 9's last pull request had merged with one (W10-1).

The working files sit under `.waves/10/` (gitignored); this booking keeps what lasts.

## Goal

Milestone 5: jump to a turn, watch from the other side, exact HP for random battles, a background per kind of format and the players' ratings, in Emerald and then in Black 2. Beside it run the nine leftovers of wave 9: the statuses that an ability sets (#224), a third round of Black 2's doubles (#225), the reasons for barred moves (#226), the primal weathers and Emerald's small cases (#227, #228), Emerald's list and picker (#229), the loose ends of live play (#230), Emerald's live list and Revival Blessing (#231), and more trainer pictures with the pace checks' blind spots (#232).

The user answered six questions on 22.12.2026 (W10-53):

- `hp-numbers` a: numbers under the near Pokémon alone, both bars exact.
- `format-grounds` a: the groups as shown, and the replay's number picks inside the group.
- `gen5-own-replays` a: the Black 2 page takes a replay link and a replay file in stage 4.
- `tryout-swap` a: restart the try-out at any time once a stage is merged.
- `upstream-report` a: the two wrong sound lines in the pinned expansion stay unreported upstream.
- `check-185` b: Black 2's live play over plain HTTP by address has a fault. Picks in the game do not reach Showdown, and Breloom "struggles".

The user also okayed a disk cleanup in the chat on 22.12.2026. The standing rule of 25.11.2026 held: stage pull requests merge once review, fixes, the check and CI are done.

## Delivered

### S1, lane b: the other side and the ratings (#215, #216)

- "Watch from the other side" on the viewer and the emulator page. The "Not shown in the game" list follows, and on the viewer the panel and the team list do too. A flip during a run or a pause starts the replay again at the same speed; after the end nothing starts on the viewer. A link with `?p2` opens flipped.
- The panel and the team list show each player's rating beside the name, and the rating follows its player. The emulator page adds the ratings to its line for a picked replay. A rating that is no whole number above 0 is left out, where the page refused the replay before (W10-12).

### S1, lane a: statuses that abilities set (#224)

- Wave 9's R23 was wrong about Emerald. It said that Emerald leaves out the ability's pop-up, but Emerald has opened the contact abilities' pop-up since an early wave. It lacked Synchronize's alone, from Gen 5 on. The issue's title and text were corrected (W10-4).
- Black 2 plays Static, Flame Body, Poison Point, Effect Spore, Poison Touch and Synchronize inside the holder's pop-up, between two hits of a multi-hit move and before a knock-out's faint. Tail Slap into Flame Body, where Black 2 left out the whole move, plays too.
- Emerald opens Synchronize's pop-up around the status it gives back.
- Where Synchronize meets a Pokémon with another status, Showdown marks the move line as still and drops its target. Both games play that move at its target, through one reader (`src/script/synchronize.ts`, W10-9, W10-14).
- Of wave 9's source line, Cute Charm stays: it sets a condition and no status (D-W10-4-cute-charm). Cursed Body's Disable plays since #226.

### S2, lane b: the jump to a turn in Emerald (#217)

- The page builds a second stream from the whole replay's bytes, a catch-up to turn N and then the replay's own instructions (`src/gen3/jump/`). The format and the ROM stay. The game plays the catch-up without picture and sound, and `docs/jump.md` holds what differs.
- A turn field with Go, Previous turn and Next turn; `?turn=` and `?t=` in a link; a jump during a pause stays paused; a flip keeps the turn.
- `npm run wasm:jump` compares a jump with the whole replay, picture by picture.

### S2, lane a: Black 2's doubles, third round (#225)

- The issue's reading of wave 9's groups was corrected by the plan: "Rock Slide" is the Substitute group, Lightning Rod's and Storm Drain's draws were a sequence no rest named, and the lost faint of two alike was in the script and so in both games, not in Zoroark (W10-11).
- Wide Guard, Quick Guard, Telepathy, Lightning Rod, Storm Drain and Defiant; the first turn of every two-turn move, with Sky Drop taking its target along; spread moves that meet a Substitute; the Eject Button, a berry that Bug Bite or Pluck eats, Yawn and the end of confusion; the turn check before a side's or field's end; two alike side by side in both games (`src/script/refs.ts`).
- Found on the way: Poison Gas and Growl on two targets showed no look, and in Gen 2 to 4 logs a move that Protect blocked showed one that the game leaves out.
- Over the same 156 public doubles, 227 events in 77 replays waited after stage 1, 38 in 21 after this stage and 35 in 20 after stage 3 (`docs/gen5-backend.md`).
- Rests of wave 9's source line that stay: the game runs Download before turn 1 itself; two alike of which one comes back at another place, and a Zoroark beside its copy, stop by name; a charge that a Power Herb skips stays unplayed.

### S3, lane b: real HP and a floor per kind of format in Emerald (#218, #219)

- A replay whose log carries real HP plays on each Pokémon's real maximum, and the near box of a single shows the numbers (`src/script/exact-hp.ts`). No rerun of the battle from its seed is needed. A new maximum (Dynamax, Zygarde, Terapagos, a disguised Zoroark) reaches the game through the new op `MAX_HP`, stream version 15.
- Each kind of format plays on its own floors, and the replay's ID picks one (`src/script/format-group.ts`, `src/gen3/backgrounds.ts`). The live page keeps the Battle Frontier's floor. All 23 floors draw as in the pinned game.
- A jump past an Ally Switch in a double put the two Pokémon in each other's places with each other's HP. The fault had been in `master` since stage 2; no test replay holds an Ally Switch, and the jump's specs read the stream with the jump's own rules (W10-42). A hand-made battle now compares that jump with the ROM.

### S3, lane a: why a move is barred (#226)

- In live play Black 2's menu refuses a move under Torment, Disable, Heal Block, Gravity or a known Imprison in the game's own words, and picks Struggle once each move is barred. In a replay the line of a stopped move plays for Disable, Heal Block, Imprison and Gravity.
- Torment has no such line in Showdown or in the game, so the issue's second criterion holds for four of the five.
- A Mental Herb that ends Heal Block, Taunt or Encore plays its use; a turn of Bide counts as the Pokémon's action.
- Wave 9's R25 rested on a wrong premise: a log does reach the refusal of a Zoroark that never showed itself. A Gen 5 or 9 log without Team Preview whose fainted Pokémon comes in again reaches it, and both specs use that log (W10-33).
- The long run scripts of live play are split, and Gen 2's test replay played whole again, 115 of 115 blocks.
- Of wave 9's source line, the kinds of target that no run has met stay, named in `docs/gen5-backend.md`; the runs for Me First and Curse come with #230.

### S4: Black 2's page, both sides, real HP, own replays and places (#220, #221, #222, part of #185)

- A panel names both players with their ratings and the turn. "Watch from the other side" picks the near side before the game starts, and the tab keeps it across a reload.
- A replay link, ID or saved file loads and plays, through the loader that the Emerald pages share (`src/web/replay-source.ts`). A file dropped on the running game no longer reaches the emulator, which would load it as a savestate.
- A replay with real HP writes each maximum into both parties and shows the near box's numbers, in singles and doubles. A replay's run now compares every party slot's HP and maximum in the game's memory with the replay's at each answer.
- Each kind of format has its group of Black 2's 32 places, by the rule of #219, and live play follows it. The live practice's `--room film` is gone.
- The fix for #185: the page gave Black 2's opening 1000 frames. Leads that announce two abilities on entry, such as Intimidate and Sand Stream, needed more, so the page stopped following and the game played on with its own opponent, which explains "Breloom is also struggling". The opening may now take 4000 frames, a stop pauses the game and says why above it, a sent pick says that it waits for the other player, and the page works over plain HTTP. The same fault had stopped the test replay `smogtours-gen3ou-994176` (W10-64, W10-68, W10-72).

### S5, lane a: the jump to a turn in Black 2 (#223)

- A third way beside the issue's two: the page keeps one state of the emulator at the start of turn 1, loads it for each jump and plays the commands before turn N under Black 2's own skip for recorded battles. The game stays unmodified (`src/gen5/backend/jump.ts`, `docs/jump.md`).
- The spike's figures, kept here: a state is 7 MB, 1.6 MB packed, and taking it takes 20 ms. In trial runs on a Gen 5 OU replay, order, HP and every compared byte of the battle's memory equalled the whole replay's. Leaving out the displays of stays that ended takes 77 frames to turn 14 (4.2 s on the build machine), against about 200 for the plain skip and 1,453 for a quiet replay of today's commands. To turn 126 of the longest replay tried it takes 156 frames and 7.7 s, against 1,759 frames and 84.9 s for the plain skip (W10-67, W10-76).
- The turn row, `?turn=` and `?t=`, turn 0 for the opening, and a cover with the last picture and no sound over the way. "Watch from the other side" works during a run and keeps the turn; the page keeps the state of turn 1 for both sides.
- A kept side costs about 11 MB of the visitor's memory: 7 MB of state and 4 MB for the copy of main memory that checks its load. The parked state costs the same. No state leaves memory.
- The criterion "red first" was met by mutation: most of the jump's modules came before their specs (W10-87).

### S5, lane b: the primal weathers and Emerald's small cases (#227, #228)

- Heavy rain, extremely harsh sunlight and strong winds start, go on and end as the pinned game plays them, stream version 16. A weather move that they keep out says the weather's line, pauses and says "But it failed!".
- "became confused!" plays its animation; a miss, "But it failed!", "It doesn't affect" and the "already" lines pause as the game's scripts do, and so do the lines behind a pop-up; Axe Kick's and Supercell Slam's crash lines; a Gem and a weakening berry leave the text box; Booster Energy goes after its last line; the health box hides at a Terastallization.
- Wish names who used it, a disguise and its copy keep their effectiveness lines apart, a player line after the start drops as `rejoin`, and a one-hit KO on an `-immune` line is no longer a dropped line.
- A public Gen 7 double and two hand-made battles drive the Primals, Ultra Burst, Power Construct and the Tera formes through the module. The ROM runner's malloc stop after a timeout is reproduced, named and fixed.
- Of wave 9's source lines, a miss by Fly or Dig stays (R40). The five scenes of wave 9's R43 have ROM tests now; specs alone compare the other new lines of wave 9 with the pinned tree's text.

### S6: the pages, live play and the checks (#229 to #232)

- **#229:** on the viewer and the emulator page, empty lines, time stamps and end-of-turn marks stand in a closed part under the list with their own count, and the example picker stands by generation. One module (`src/web/not-shown-parts.ts`) splits the rows for all three replay pages.
- **#230, Black 2:** a click on the game in live play brings up no bar of EmulatorJS; the button "Sound and full screen" opens it, without pause, restart, save or load.
- **#230, Emerald:** more than four moves, a move without PP, Struggle, a recharge turn and a pick made in the Showdown tab each give the right menu or a line that says why, and a pick that came too late opens no old menu. A game file that fails to load is named on each page of the module.
- **#230, the add-on:** each Showdown tab holds a Web Lock, so another tab of the battle takes over when a closing tab's last write is lost. A pick made while the tab is offline sends nothing, and both games say so. A battle that the player closes and opens again in the same tab goes on. `RELAY_VERSION` stays 1.
- **#230, the runs:** the Emerald practice compares each pick Showdown received with the one the page handed out, a free seed fails by the name of the scene its battle missed, and the local server ends with the script that started it.
- **What #223's tester found** around Black 2's jump: a volume set under the cover stays, a field with the focus keeps it when the game starts, the turn field takes whole numbers up to the last turn, and a cover that stays longer than 2 s says "Going to turn N".
- **#231:** Revival Blessing opens Emerald's own list for reviving (stream version 17, a third menu value of CHOOSE). The list takes a fainted Pokémon, refuses an able one and closes when the pick falls in the Showdown tab. The revived Pokémon stands in the game's own party with half its HP and no status, in replays and live play, on both sides; before, it stood there at 0 HP.
- **#231, the live list:** Emerald's live page lists what the battle does not show, in the viewer's words and parts. A row comes with the part of the stream that the game gets, so none runs ahead of the game.
- **#231, the boxes of a disguise and its copy:** a health box that the game redraws from the shared party slot gets the battler's own HP first, also at a Terastallization and a Dynamax.
- **#232, trainers:** the generator reads the picture each trainer class draws. 183 of the 294 numbered avatars find a class in Black 2 (181 before; Colress and Harlequin are new). Among the 18 classes that the sources leave without a name, twelve draw the picture of a named class, so the gallery leaves them out. Six have a picture of their own: Nate and Rosa with the Wonder Launcher, Hilbert and Hilda, and both with the Wonder Launcher. The user's answer to `trainer-pick` is open, so Hilbert and Hilda keep the stand-in.
- **#232, checks and pages:** the page's own pace has a band of one hundredth to each side, a spec holds the two half seconds of lead equal, and a browser test holds the clock's grants back for 1.2 s. The avatar names come from a generated table, which takes 142 KB of script (30 KB packed) off the pages.

### Issues that stay open

- #185: the fault is fixed and reproduced; the user's own battle has not been repeated (`check-185-again`). Which two Pokémon led the user's battle is not known.
- #194 and #178: the user's own battles, as in wave 9.
- #201 closes with this booking. Its fourth criterion is met: the user decided that the two wrong sound lines stay unreported upstream (`upstream-report` a).
- #145 keeps the Gen 5 page's rests below; #147, #29 and #49 stay parked.

## Evidence

Every pushed lane step ran its check in CI, and each stage ran `npm run check` on the build machine before its pull request, stage 2 on each lane's branch. Browser tests and engine runs ran on the build machine alone. CI ran green on each pull request. Among others, CI went red on lane pushes for a spec of the login server that compared whole seconds with the clock (once, and once before on wave 9's booking branch; a fixed clock ended it, b9dfb9a), tables of error texts and hand-read names that a step had not extended (four times), and an import without its file ending in a script that plain Node starts. Test first was missed in #226's live run script, where three mutants stand in (W10-35), in #223 (W10-87), and in step 2's corrected ROM tests and step 5's count specs of #228 (W10-88).

The plan's review found 7 faults to fix before the filing, 7 more findings and 3 on wording; all were worked in (W10-3).

- S1: `npm run check` on the merge (c69c6d1) 660 spec files, 9,155 passed, 449 skipped, lines 95.4 %, branches 93.9 %; 548 specs against the pinned tree. Black 2's statuses scene 28 of 28 blocks in 20 min; Emerald's module 57 of 57 instructions, frames looked at. Browser: 29 of 29 before the review's fixes, 6 of 6 after. Reviews: #224 one bug in both games (a contact move by a Synchronize user into a Static or Flame Body holder that had a status was aimed at its user), seven specs red first; #215 and #216 three faults where a press meets a loading pick, and no Node spec for the viewer's own presses.
- S2, jump: the module spike 17 hand-made turns, arrival 1.6 to 4.7 s. The spec opens every turn of every Emerald test replay from both sides (2,298 at stage 3) and 21 short battles. The module run over 108 turns of six replays and two hand-made battles: 103 equal to the pixel at the turn's and the next turn's first frame, 5 with a known difference, none failed; arrival 3.2 s at the median, 5.2 s at worst. A first run had 13 turns that took a cry of the opening along; a wait of 128 frames ended that. In the browser a jump took 2.0 to 3.7 s. The lane's check 683 spec files, 9,912 passed, lines 95.6 %, branches 94.0 %. Review: no state lost, two faults in the page's presses.
- S2, doubles: drawn battles of `@pkmn/sim`, 60 doubles on who is out of reach turn by turn (30 of them with No Guard) and 30 on spread moves and Substitutes, agree. Black 2 played the scene `guards` 39 of 39 blocks (the first try ended when another project's session closed the port) and `gen5doublesou-2698319551` 43 of 43 in 24 min, both parties right at each answer. Check 9,355 passed, 449 skipped. Review: two faults in the picture or the game's state and one log line in no block, fixed red first.
- S3, Emerald: ROM tests 495 of 495; 53 streams with a reference equal frame for frame to version 14; the five real-HP replays end with exit 0 in `rom:shots` and `wasm:run`, numbers of four digits fit the box; eight replays in mGBA without a fault and 24 module runs for the floors. The jump against the whole replay: 266 turns, 254 equal, 12 with a named difference. Browser 55 passed. A tester's look in the browser and a live practice of 7 turns found nothing from the lane and one older fault (Shed Tail, R29). Review: two faults (the jump past an Ally Switch, a Zoroark fainting under Dynamax that showed 0/438), both fixed.
- S3, Black 2: drawn battles against a model of the menu, 485 battles and 14,548 requests with no mismatch (273 mismatches in 1,747 requests before the step), 11 of 11 mutants; after the review 14,850 requests without Ally Switch and 14,848 with it. The live run `--bars` in 27 min: 19 turns, 24 menus, 13 scenes, both parties right at 18 of 18 checks. Gen 2's replay whole in 39.5 min, longest block 1,038 of 3,000 frames; the script's exit 1 comes from the comparison with wave 8's run alone, whose marks part where #195's clearing commands play after Whirlwind. Review: no blocker, three faults.
- S3, the stage: check 10,576 passed, 35 skipped, lines 95.8 %, branches 93.9 %.
- S4: the Gen 5 random battle whole from player 2's side, 74 of 74 blocks, 814 checks of HP and maximum, none off; a double with real HP 48 checks, none off; one opening per kind of format, 5 of 5 blocks, 54 checks. The fix for #185: the failing leads over plain HTTP reach the menu in 1160 frames, 3 of 3 picks at Showdown; a forced stop leaves 0 frames played in the next 3 s. Check 10,861 passed, 35 skipped. Browser 64 of 64. Testers: names and ratings of 18 replays equal the log from both sides; a linked and a saved replay play as their logs say. Reviews: #220 and #221 four faults (the gravest: a disguised Zoroark that leaves unseen gave the copied Pokémon Zoroark's maximum, which the run's own HP check could not see); steps 5 and 6 four faults in the pick and the drop and stale sentences; the fix for #185 five wrong, six unclear.
- S5, #223: the model of the client ends as after the whole replay at each of 1,798 arrivals and in 24 drawn doubles. Runs in Black 2 to turns of several battles, with order and HP equal at each arrival. The integrator walked the turn row and the flip in the game: a jump 0.8 to 6 s, the first change of side about 48 s in a single and 80 to 89 s in a double, each later one 3 to 4 s in a single. Review: 11 wrong, 1 thin spec, 2 unclear, none in a jump of ordinary use. A tester found no fault on the game's screen; jumped turns equal played ones in both HP boxes to the pixel. Two of its ten findings around the game were repaired before the merge.
- S5, #227 and #228: ROM tests 534 passed, 2 expected failures; module: 21 own streams and 7 test replays equal the reference byte for byte. Jumps into five battles, 57 turns: 52 equal, 4 known, 1 new (Air Lock's pop-up, now listed in `docs/jump.md`). 85 streams unchanged but for pauses and pop-up timing, whose pauses go from 212 to 2,824. Review: 6 wrong, 4 unclear, repaired.
- S5, the stage: browser 120 passed; check 11,274 passed. Six further specs could not run or timed out in the copy that ran it: five of `scripts/rom-tree.test.ts`, which pass in CI, and the literals spec, which passes alone (14 passed). The user's test server and the Emerald preview run the merged stage.
- S6, the pages and the add-on (#229, #230): each browser proof fails on the code before its step and passes after it: the closed part and the picker (28 tests, two of them in a repeat with a warm server), a lost last write and a tab offline (six of eight fail before, 26 pass after), a tab that leaves its battle in both of Showdown's clients, a game file that fails to load, the bar of EmulatorJS (12 repeats of the test that had been unsteady), and what #223's tester found (five of seven fail before, 7 pass after). A full practice battle on the local server through Showdown's own client ran in each game, with no request off the machine. Black 2's had 21 turns and 26 menus in 53 min, the parties equal at each menu, and a closed, a crashed and a reloaded Showdown tab among its scenes. It ended with exit 1 on one page error: headless Chromium refuses the screen lock that EmulatorJS asks for. The run grants the lock since 1081a98f, and a practice to turn 3 then passed with exit 0; the whole battle was not repeated (W10-125, W10-136). Emerald's had 73 turns and 82 menus, each pick received as the page handed it out, and one winner in the log, on the page and in the module. The Emerald run compares no parties (`docs/gen3-live.md`). A live double in Black 2 met Me First at both foes and a Ghost's Curse at both, the parties equal at its four menus, and its RUN brought the game's own refusal and the menu again. A free seed without its scene ends with exit 1 by the scene's name, and a killed parent leaves no process of the server after 5 s.
- S6, the reviews of #230 and #229: the first found that two open tabs of one battle could take turns at writing without end (red with 50 writes for 2), the second the same between two tabs without a client, the third that a battle closed and opened again in one tab stayed lost until a reload, a fault as old as live play. Random orders of up to three tabs, about 41,000 and 4,000, end without a loop.
- S6, #231: ROM tests 549 passed, 2 expected failures; four tests of the new list time out with its mutant. The module of version 17 plays 21 own streams and 7 test replays byte for byte as the reference, and its menus run gives eight picks, the revival's list among them; that run had been red since stage 3 unseen, because its hand-made battle did not mark its HP as real. Three live battles in the module, 42, 41 and 33 menus, had both parties equal to Showdown's requests at all 116; in the first a Pawmot's Revival Blessing opened the list, took the fainted Rillaboom and gave it 170 of 341 HP. The browser test of the live list fails on the page before the step and on a list written anew with each part, and passes on the lane's. Reviews: lane b 4 wrong and 4 unclear, none in the C of the revival; the live list 3 wrong and 5 unclear, no row ahead of the game.
- S6, #232: on the drawn openings a far Hilbert and a far Hilda stand in Black 2 with their own picture, animation and class word. The runner's copy alone held the two ties for it; the tree's table stays empty until `trainer-pick` has its answer (W10-123, W10-132). With the clock's grants held back the page keeps 0.997 of its rate; a lead of 0.4 s gives 0.846 and one of 0.7 s gives 1.065, both red.
- S6, the stage: a last walk through Black 2's turn row, volume and reload, 10 checks, none failed; a short practice battle and the live double on the final code, no miss. The browser suite had 144 of 146 tests green; one test, played for the first time, closed a battle's room before the add-on had written it, in both of Showdown's clients. It waits now, and its file passed again whole, 18 of 18. The full check ended twice: first ESLint ran out of memory (W10-138), then `npm run check` passed on fc059b4 with 11,072 tests, 488 skipped, lines 97.8 %, branches 94.5 %. The 26 spec files that need the pinned tree or the module ran beside it, 701 passed, 1 skipped.

The agents' costs, read on 24.12.2026 (`docs/agent-costs.md`): a finished building step at about $3.32, against $5.20 in the baseline and $3.55 in wave 9. None of 71 builder runs ended STUCK. At one price a step costs $5.18, as before the trial, so the drop is the smaller model's price.

## Decided without the user

Each entry gives the scene, the options, the choice and what a reversal costs. "By recommendation" means the planner's recommended option.

### The plan

From section 6 of the wave's plan (W10-2). Entries that the user's answers or a lane's plan replaced left the list.

- P1 A random battle's log holds `173/303` already. (a) read the log, (b) run the simulator from the seed. Chosen a. Reversal: a feature of its own.
- P2 Real HP or percentages. (a) told by the log's maxima, (b) by the format's name. Chosen a, since a random battle uploaded before its end has percentages. Reversal: one function.
- P3 The jump in Emerald. (a) a stream that opens at turn N, (b) run ahead at full speed, (c) a snapshot of the module. Chosen a: b takes minutes for a late turn, c cannot restore. Reversal: b costs one step.
- P4 (a) one issue for Emerald's jump with its spike, (b) a spike issue first. Chosen a. Reversal: the finding becomes an issue.
- P5 The turn field. (a) no total, and a turn past the end names the last one, so the field does not give away that the battle ends next turn, (b) a bar with all turns. Chosen a. Reversal: one line.
- P6 During the catch-up. (a) the last picture and a status line, (b) black, (c) the opening at high speed. Chosen a. Reversal: a few lines.
- P7 The emulator page gets flip, ratings, HP and backgrounds, and no jump, since its emulator gives the page no way to read the turn. Reversal: a jump there would show its opening.
- P8 (a) the flip before the jump, restarting the replay until the jump exists, (b) after it. Chosen a. Reversal: the order.
- P9 A new pick in Emerald opens from player 1's side, as on Showdown; (b) the page remembers the flip. Reversal: one state.
- P10 A pasted link's `?p2` and `?turn=` count, as on Showdown. Reversal: two lines.
- P11 Ratings. (a) the battle's start, on the page alone, (b) also the change at the end, (c) inside the game. Chosen a: b would give the winner away. Reversal: one step.
- P12 Doubles: no numbers in Emerald, numbers in Black 2, as each game shows them. Reversal: one flag in C.
- P13 A Dynamax shows the doubled HP, as the game does; (b) the usual maximum. Reversal: one operand.
- P14 (a) one stream version for HP and background, (b) two. Chosen a, since a ROM cycle takes hours here. Reversal: a second version.
- P15 The background's patch. (a) one macro of the test runner asks our file, (b) a patch at three places. The plan's review chose b: the macro's other form is not compiled into the ROM tests. Reversal: a.
- P16 The kinds of format come from words in the format's name; the library has no such grouping. Reversal: one module.
- P17 In Black 2 the look depends on the replay inside its group: (a) group, place, look, (b) one look per group. Chosen a, which keeps all 179 looks. Reversal: the table.
- P18 Black 2's kept states live in memory alone. Reversal: a gate question.
- P19 (a) a new test replay, a Gen 5 random battle of 22 turns, (b) the first turns of the old one of 192. Chosen a. Reversal: delete a file.
- P20 (a) Emerald in `-wb` and Black 2 in `-wa`, the viewer changing lanes after stage 3, (b) a second ROM tree. Chosen a. Reversal: one clone.
- P21, P22 The leftovers' order and classes: what makes a game show something new is a feature, the rest small fixes. Reversal: an order, a label.
- P23 `docs/jump.md` holds both games' jumps; (b) sections in two long documents. Reversal: a move.
- P24 A replay of the joke format Super Staff Bros stops the battle script at a move of its own. Left as a rest (R50). Reversal: an issue.

### S1

- D-W10-3-options The drafts that a pending question touches are filed with each option left open, instead of after the answers. Reversal: an edit.
- D-W10-4-issue-emerald (a) correct #224's wrong premise on GitHub, (b) explain it in the pull request. Chosen a. Reversal: an edit.
- D-W10-4-multi-hit-status Tail Slap into Flame Body. (a) build it, (b) a rest. Chosen a, since the viewer lost the move and not only the burn. Reversal: about 20 lines.
- D-W10-4-cute-charm Cute Charm and Cursed Body set conditions. (a) rests, (b) in #224. Chosen a. Reversal: an issue.
- D-W10-4-ability-names Poison Touch and Synchronize stand by name in the code for their own lines. (a) keep both, held to pokebw2's handlers by the hand-list guard, (b) generate them. Chosen a. Reversal: a generator change.
- D-W10-7-ratings-line The emulator page has no panel. (a) its line for a pick adds "Ratings: A 1256, B 1494.", (b) the replay's label, (c) a panel. Chosen a. Reversal: one line.
- D-W10-8-synchronize-refusal Synchronize meets a type or the same status in Emerald. (a) the pop-up, then the log's line, (b) the pop-up alone as the pinned script shows it. Chosen a, since the line says why nothing happened. Reversal: one condition.
- D-W10-15-flip-while-loading Replay B loads while A is shown and you press the flip. (a) nothing, (b) B opens from the other side, (c) A turns and B is dropped. Chosen a. Reversal: one condition.

### S2

The jump (W10-10, W10-18), all by recommendation:

- D-W10-10-jump-pause A jump during a pause shows the turn's first picture and stays paused; (b) it plays. Reversal: one flag.
- D-W10-10-jump-start The field holds 31 and you press Start: from turn 31; (b) from the beginning. Restart plays from the beginning. Reversal: one line.
- D-W10-10-jump-last-line The last line stands again in the text box; (b) empty. Reversal: one line.
- D-W10-10-jump-bench HP and marks of benched Pokémon that nothing shows again are left out and named; (b) restored at up to 4,000 frames. Reversal: one condition.
- D-W10-10-jump-copy A Ditto whose target has left copies in the species' usual looks; (b) the target comes out first. No test replay holds the case. Reversal: about 20 lines.
- D-W10-10-jump-tool, -spec-sides `npm run wasm:jump` stays, and the spec checks every turn from both sides. Reversal: delete it, one constant.
- D-W10-18-steps-rest Previous and Next rest while the page shows another replay than the game plays; (b) they count from the other one. Reversal: one condition.

The doubles (W10-11, W10-20, W10-23), by recommendation:

- D-W10-11-alike Two Tyranitar side by side and an Earthquake fells both. (a) the script gives each faint to the right one, in both games, (b) Black 2 stops by name. Chosen a. Reversal: three lines.
- D-W10-11-neighbours Quick Guard's and Telepathy's blocks and Intimidate against a Substitute join step 2 beyond the issue. Reversal: one line each.
- D-W10-11-yawn Yawn plays its line, and the game's own mark for it is not sent, since nothing on the screen reads it. Reversal: a generator change and one command.
- D-W10-11-skydrop-hold The marks of a charge and of Sky Drop are not sent, since the game would pick a move or bar the menu by itself; live play answers from Showdown's request. Reversal: two commands and their ends.
- D-W10-11-charge-all Each charge move's first turn plays, not Sky Drop's alone. Reversal: none needed.
- D-W10-11-eject The Eject Button's recall is written when the newcomer enters, so a live battle never changes a block that has played. Reversal: a move of the commands.
- D-W10-11-log-order Recoil stands before the Eject Button and Bug Bite's berry right after the hit: (a) the log's order, (b) the game's. Chosen a, and the record names both. Reversal: one place in the sequence each.
- D-W10-20-old-protect Older logs write Protect's block without `move:`, and Black 2 showed the blocked move's look. (a) fix, with the kept bytes of the Gen 2 to 4 replays taken anew, (b) a rest. Chosen a. Reversal: one condition.
- D-W10-23-first-look The log names the target of a first turn for Sky Drop alone. (a) the look aims at the first foe that stands, (b) the turn waits for the release's target, which would change a block that live play has shown. Chosen a. Reversal: one function.

### S3

Real HP and the floors (W10-19), by recommendation:

- D-W10-19-hp-by-side A log from a player's own client has real HP for one side. (a) numbers by side, (b) both or none. Chosen a. Reversal: one line.
- D-W10-19-max-hp-op A new maximum travels in (a) an op of its own, (b) fields of the change ops, (c) not at all. Chosen a; b changes the bytes of replays in percent. Reversal: a stream version.
- D-W10-19-doubles-by-log Doubles are read from the log's game type and the name. Reversal: one condition.
- D-W10-19-kinds-order random, doubles, Ubers, OU, other: a random double plays with the randoms. Reversal: two lines.
- D-W10-19-national-dex A tier without "OU" in its name counts as other; (b) a list of names beside OU. Reversal: one word per format.
- D-W10-19-live-floor, -live-flag A live battle keeps the Frontier's floor, and its stream sets the flag for the numbers. Reversal: one line each.
- D-W10-19-compare-first The comparison with version 14 runs before a stream picks a floor. Reversal: none needed.
- W10-36 After a disguise ends or a Pokémon leaves, the partner that shares its party slot gets the slot back through one `MAX_HP`; without it a status before its next HP would draw Zoroark's bar. Reversal: drop `giveSlotBack`.
- W10-36 An HP line that brings a new maximum with no Dynamax or form behind it starts its bar at the old HP scaled onto the new maximum. Reversal: one function.
- W10-36 `scripts/rom-shot-hp.ts` holds the maximum's rule a second time, since plain Node cannot load `src/gen3/jump/`; its spec compares the two over all test replays. Reversal: one import, once Node can.
- D-W10-40-no-id A saved file without a usable ID takes the reader's placeholder ID, so its floor stays the same. Reversal: one condition.
- D-W10-47a The last HP under Dynamax gives way to the usual number after at most 65 frames, with no added wait, as in the game. Reversal: one row.
- D-W10-47b "Not shown in the game" keeps the log's line "HP is shown in percentages" for a random battle that shows numbers, since the list quotes the log. Reversal: one entry.

The bars (W10-24, W10-30), by recommendation:

- D-W10-24-previous-move Torment bars "the move used last". (a) the client learns it for Torment's holder alone, (b) after every move, which moves the bytes of every replay. Chosen a. Reversal: one condition.
- D-W10-24-imprison The player knows two of the four sealed moves. (a) the game refuses those, Showdown's words cover the rest, (b) a refused try teaches the game a third. Chosen a. Reversal: small.
- D-W10-24-gen2-run, -guards Gen 2's replay plays whole, in parts only if memory runs out; the two guards no spec reaches go. Reversal: a run, two lines.
- D-W10-24-target-kinds (a) the record names the kinds of target no run has met, (b) a run of its own. Chosen a. Reversal: that run.
- D-W10-30-locked Fly charges and Torment bars Fly, the one move Showdown takes. (a) any pick goes out as the locked move, (b) the page keeps "must use its move again" and the player has no way on. Chosen a. Reversal: `lockBars` in `live-round.ts`.

### S4

The stage's cut:

- D-W10-63 Stage 4 goes to `master` with lane a's three issues, rather than holding them until lane b ends. Reversal: none needed.

Both sides and real HP in Black 2 (W10-34), by recommendation:

- D-W10-34-side-kept The side is kept for the browser tab; (b) for good, (c) in the address. With b each replay weeks later starts from the other side. Reversal: one line.
- D-W10-34-link-side, -one-sided `?p2` sets the side for that replay alone; a log from one player shows numbers only while that player is near. Reversal: small, one condition.
- D-W10-34-disguise-digits A disguised Zoroark has 240 HP and copies a Pokémon with 300. (a) scale onto the copy's maximum, (b) Zoroark's own numbers, which needs a command nobody has tried. Chosen a. Reversal: an issue.
- D-W10-34-replay-field, -made-double Whether numbers show is a field of the replay (version 8), and the double with numbers plays from a made log. Reversal: an hour of specs, none.
- D-W10-54 The link and the file (#220) are built before #222's second step, whose runs play from a copy. Reversal: none needed.
- D-W10-55 The panel's turn is enough during play; the status line's block count stays above it. Reversal: one line.
- D-W10-57 The drop box stands on the Black 2 page alone. Reversal: half a step.
- D-W10-58 A link that loads and does not build takes the shown replay away in Black 2, while Emerald keeps it. Reversal: one step, with #145.

The places (W10-49): the integrator planned #222 without a planner. The groups follow Emerald's kinds, film sets count as other alone, one number of the ID serves both games and `--room film` goes. Reversal: names moved between groups, one format in the practice run.

The fix for #185:

- D-W10-64a The opening may take 4000 frames; (b) 2000, (c) a limit counted from the log. The limit decides when a dead entry is named, so more costs nothing in play. Reversal: one constant.
- D-W10-64b A stop pauses the game and puts its sentence above it; (b) the sentence alone. Reversal: one call.
- D-W10-64c The page works over plain HTTP, without the hash check and the thread core; (b) it refuses, as Emerald's page does. Reversal: small.
- D-W10-64d The page says that a pick went to Showdown and waits, since Showdown's own tab keeps its buttons and reads like a lost pick. Reversal: one sentence.
- D-W10-66 EmulatorJS's Play button can let a stopped game run on; the sentence stays and the document says so. (b) take the button away. Reversal: small. Stage 6 settled it: after a stop no Play button comes back in live play (W10-90).

### S5

The jump in Black 2 (W10-61, plan section 9), by recommendation:

- D-W10-61a Each jump starts from turn 1's state, and the page keeps no state per played turn (b, pixel-equal ways back). The text box is empty on arrival (b, the last line, one to two seconds more). A link's turn covers the opening (b, show it, then jump). The cover shows the last picture (b, plain). A jump ends EmulatorJS's own pause (b, pause again). Turn 0 plays the opening again (b, treat it as turn 1). The row stands beside the game (b, under it). The "Not shown" list stays whole. The game's skip of the opening stays out, unproven. Reversals: one or a few lines each; a state per turn costs about two steps.
- D-W10-61b Lane a took the generator's new skip module and its version 23, and lane b's generator step waited. Reversal: none needed.
- W10-80 `scripts/gen5-jump.ts` gets no `--flip` and no `--then`; two plain runs and a walk on the page show the same. Reversal: two options.
- D-W10-83 (`flip-both`) The page keeps turn 1's state for both sides, so a press back takes a jump's time; (b) replay the opening each time. Reversal: one map.
- W10-100 The tester's walk through #223 found eight open points around the game, among them a volume set under the cover that got lost and the focus that left the turn field. (a) stage 5 merges and stage 6 repairs them, (b) the merge waits. Chosen a, since none stops a jump. Reversal: none needed.
- W10-87 (order of the lanes) #223 is finished before lane b's #229 and #230 begin, so stage 5 takes it. The other way leaves lane a's worktree idle. Reversal: none needed.

Emerald's weathers and cases (W10-38), by recommendation:

- D-W10-38-tail Intimidate's line starts 2 frames early after its pop-up. (a) a counted pause from the translator, (b) a longer wait in C. Chosen a. Reversal: one module.
- D-W10-38-end-wait "The extremely harsh sunlight faded!" gives way to the send-out once printed, as in the game. Reversal: one row.
- D-W10-38-gem-flush A flag on the item pop-up empties the Gem's text box. Reversal: the next version.
- D-W10-38-fixture, -looks The public double `gen7vgc2019ultraseries-1056095123` joins the test replays, and two invented battles drive the lasting forms. Reversal: remove files and rows.
- D-W10-38-rejoin, -already A closing player line drops with a reason of its own; the "already" lines get their pauses too. Reversal: one word.
- D-W10-38-malloc-bound, -r4-size Three rounds for the malloc stop, then the record; the short list compares with version 14. Reversal: none.
- W10-78 A weather move that a primal weather keeps out says the weather's line and then "But it failed!"; the plan had the first line alone. Reversal: one line and a spec row.
- W10-88 (work while the queue was held by another project) Queued runs read a copy of the lane, and #230's first step starts before stage 5 merges. Reversal: none needed.

### S6

The plan of #230 and #229 (W10-77), by recommendation; its sixth point widens ADR 0011 and went to the user as `addon-own-pick`:

- D-W10-77-1 EmulatorJS's bar stays away in Black 2's live play, and a button of the page opens it; (b) the bar moves elsewhere on the screen, which breaks with each update of EmulatorJS; (c) no bar at all, and no volume with it. Reversal: one listener, one button.
- D-W10-77-2 Pause, restart, save and load are hidden in live play, since they break the battle's timing or take the game back. Reversal: a list of names.
- D-W10-77-3 A request with more than four moves shows four and says so in a line; (b) refuse the battle at turn 1, which takes away battles that play. Reversal: one check in `emerald-start.ts`.
- D-W10-77-4 A recharge turn keeps its menu, with a line; (b) the page answers by itself, and the turn's lines then wait until the other player has picked. Reversal: a change of the stream.
- D-W10-77-5 A pick made in the Showdown tab leaves the game's menu open, so a wrong click there can be corrected in the game; (b) close the menu. The line that would say so is not built, since the page learns of the tab's pick only with a yes to `addon-own-pick`. Reversal: small, the way to close exists.
- D-W10-77-7 Web Locks tell when a tab closed without its last write; (b) a tab takes over after some seconds of silence, which sends two commands when a tab is slow; (c) the page asks the player, as before. Reversal: one module.
- D-W10-77-8 The add-on refuses a pick made while the tab is offline; (b) it queues the pick, and no page can tell when it goes out. Reversal: one check.
- D-W10-77-9 A press holds until its battle ends; (b) a longer time, with the same trap later. Reversal: one condition.
- D-W10-77-10 A scene that a battle misses fails `wasm:live` for any seed and is a printed line in `live:emerald`. Reversal: a flag.
- D-W10-77-11 The live double for wave 9's R27 runs, 25 to 30 min, although W10-24 had left it out. Reversal: leave `--targets` out.

The plan of #231 and #232 (W10-82), by recommendation:

- D-W10-82-1, -2 The revival is a third menu value of CHOOSE and ends with the switch's own end value, with no flag byte. Reversal: the next stream version.
- D-W10-82-3 A pick of an able Pokémon gets the game's own beep and no text of ours, as in the pinned game. Reversal: a few lines of C.
- D-W10-82-4 The revived Pokémon's HP goes into the game's party in replays too, on both sides. Reversal: one condition.
- D-W10-82-5, -6 The redraw of a disguise and its copy joined the C step; the white doll after a Terastallization behind a Substitute stays, since the pinned game has it too (R28). Reversal: a few lines each.
- D-W10-82-7 The list stands under the keys, so the game and its lines keep their place. Reversal: one element.
- D-W10-82-8, -9 The page's pace may leave 1.00 by 0.01, and the late start of the check comes from a held grant instead of load. Reversal: one constant, one spec.
- D-W10-82-10, -11, -12 A generated table replaces `@pkmn/img` on the pages, the gallery of trainer pictures comes from the pinned sources without a run, and a tie names a pair of classes by its place, which keeps the game's numbers out of the tree. Reversal: one import, a run, one file.

On the way:

- W10-133 #230 and wave 9's R27 asked for the question behind RUN in a live double of Black 2. There is none: the direct entry starts a trainer battle, and the game refuses RUN in its own words and opens the menu again; the question belongs to battles over a link and in facilities. The live run now checks the refusal. Giving up stays with the Showdown tab. Reversal: a battle of another type, which changes more than RUN.
- D-W10-91 After a late pick the menu opens again when Showdown sends the same request once more or the page joins again; (b) it waits for a new request, which leaves a player without a menu after a reload. Reversal: one condition.
- W10-99 `src/web/not-shown-list.ts` keeps its type import from the Gen 5 backend, since it is the one module with the words of both games' fallbacks. Reversal: a file of its own for the kinds' names.
- W10-106 A link reads leading digits as Showdown's page does (`?turn=3abc` is 3), and a change of side under the cover says "Going to turn N" too. Reversal: one function, one word.
- W10-115 A battle that the player closes and opens again in the same Showdown tab is followed anew. The fault was as old as live play. Reversal: one condition. Black 2's page plays from the beginning when the turn field holds "1.5" at the pick of the game file, as `docs/jump.md` says. Reversal: one check.
- W10-117 The line for a battle that the tab left says "Your Showdown tab left this battle. If it still runs, open it there again." Reversal: one sentence.
- W10-122, W10-124 #232's trainer pictures and the last two steps of #231 were built on lane a's branch, and the two lanes joined there before the module build ended. The other way waits hours for the machine's queue. Reversal: one merge.
- W10-130 Emerald's live list leaves out chat, the timer and people who join or leave, which the viewer's list of a finished replay shows: the player has the Showdown tab open for them, and they would flood the list. `docs/gen3-live.md` says so. Reversal: one line that adds the room's dropped lines.
- W10-138 The `lint` script gives ESLint a heap of 4 GB, since the tree has outgrown Node's limit on a machine with 12 GB; (b) a setting outside the repository, which each checkout would need. Reversal: one line of `package.json`.
- W10-128 `not-shown.css` serves the live page alone, and a spec holds it equal to the viewer's rules. Reversal: move the three replay pages to it.

## Gate

State on 24.12.2026: all 18 issues of the wave are built and merged. The stages and their pull requests stand in the table above.

Criteria that stand other than as written:

- #226: a line for Torment in a replay. Neither Showdown nor the game has one (W10-24, W10-47).
- #230: RUN's question in a live double. The game refuses RUN in a trainer battle and has no question there (W10-133).
- #223: "red first" was met by mutation for most of the jump's modules (W10-87).
- #230: Emerald's pages import no type from a Gen 5 file. `src/web/not-shown-list.ts` still takes one from the Gen 5 backend, since it holds the words for both games' fallbacks (W10-99).
- #232: a gallery with the picture of each unnamed class. It shows the six that have a picture of their own; the other twelve draw a named class's picture and offer nothing new (W10-127).

On the review page at the gate:

1. `wave11-cut`: what wave 11 builds. (a) The viewer goes online on a subdomain (#62, #145, #79), with live play and the add-on left out. The user put the deployment off on 23.11.2026 to build first. (b) More live play: doubles in Emerald, then Mega Evolution, Z-Moves and Dynamax as choices. The user's own three battles are still open. (c) A time-boxed spike on Pokémon XD's port. (d) The leftovers alone. Recommended: a.
2. `w11-fixes`: the leftovers as three issues (below). (a) all three, (b) some, by the note, (c) none now. Recommended: a.
3. `agent-trial`: the trial of 11.12.2026. (a) keep it, (b) every building step on the bigger model again. Recommended: a.
4. `addon-own-pick`: the add-on may notice a pick made in the Showdown tab, which means that it sees what the tab sends (#230). (a) yes, (b) no. Recommended: a.
5. `trainer-pick`: the six pictures without a name as Nate, Rosa, Hilbert and Hilda (#232). (a) all six, (b) Hilbert and Hilda without the Wonder Launcher, (c) none. Recommended: a.
6. `check-185-again`, `check-194` and `tryout-public`: the user's own battles (#185, #194, #178).

The bundles of `w11-fixes`, three issue proposals:

- Emerald's Substitute, Zoroark and pop-ups: the doll after Shed Tail and after an Ally Switch, the HP boxes of a disguised Zoroark and its copy in a double (R29 to R33), the pop-ups of Toxic Debris and Emergency Exit, the pause before a Substitute's line and the game's own words for a revival (R53, R54).
- Black 2's live page: the list of what the battle does not show, the game's own words for a Choice item's lock, the moves after Transform and Mimic (R12, R14, R45).
- The replay pages: another replay in Black 2 without a reload and a shorter opening (R44), the same game file again after a failed start (R42), EmulatorJS's Restart and fast-forward after a jump (R43), a line for a turn past the end and the volume of a sound source made under the cover (R46), one stylesheet for the list (R47), and a drop box on the Emerald pages, which D-W10-57 had left out.

R28, the white doll after a Terastallization, stays a note, since the pinned game draws it the same way.

The answers of 24.12.2026:

- `wave11-cut` b: more live play. The user added: "The most interesting part would be the integrated play in Showdown". It fits the note of 22.12.2026 to `check-185`: two people play on Showdown, one of them has the add-on, the game starts in Showdown's page for that player, and they play it there.
- `w11-fixes` a: all three bundles become issues.
- `agent-trial` a: the trial's roles and efforts stay.
- `addon-own-pick` a: the add-on may notice a pick made in the Showdown tab.
- `trainer-pick` a: all six pictures, as Nate, Rosa, Hilbert and Hilda.
- `check-185-again`, `check-194` and `tryout-public` have no answer yet.

## The next wave

Wave 11 builds more live play (`wave11-cut` b), and its first subject is the game inside Showdown's own page. Beside it run the three bundles of leftovers and the two answers on the add-on and the trainers. Two other candidates were looked at on 24.12.2026 (W10-139). The Black 2 hack that milestone 8 names still has no public source, no licence and no build method, so it is no option. The port of Pokémon XD stands at version 0.9.19 with a release nearly each day; its pages name no web build and no way to hand it a battle. Milestone 5 names music too. No issue of the wave covers it, and nobody has said what it should do.

## Rests

Each rest names its scene and its source. "Gate proposal" marks those the notes put forward. Numbers follow the order here.

Black 2's replays:

- R1. Cute Charm's Attract stays unplayed (W10-4).
- R2. A Gen 3 or 4 Synchronize that Static wakes does not nest in Black 2's pop-up, and Gen 4's form of a failed Synchronize was not looked at (W10-6, W10-14).
- R3. A move's own Charge start has no sequence (W10-6).
- R4. A charge that a Power Herb skips and Smack Down's own start stay unplayed (W10-23).
- R5. In a spread move, what a hit on a doll sets off (a drain, a reaction) shows after the direct hits, where the game has it before them; a called move's named target still half-plays on its doll (W10-25).
- R6. A battle that ends between an Eject Button's use and its switch keeps the item in the game (W10-27).
- R7. The game runs Download before turn 1 itself. Two alike of which one comes back at another place, and a Zoroark beside its copy, stop by name. Whether a Red Card on a Sky Drop's release drags the hidden user was not read (W10-28).
- R8. A Mental Herb that ends Attract and Taunt together leaves its use unplayed, since the log ends Attract first (W10-39).
- R9. 35 events in 20 of the 156 doubles wait, by name in `docs/gen5-backend.md` (W10-39).
- R10. A disguised Zoroark's digits differ from the log; a Zoroark with more HP than the Pokémon it copies keeps the copy's maximum in a log that never shows it as itself (W10-46, W10-52).
- R11. The jump leaves out the display that keeps a fainted Pokémon's species for the film sets' commentary; no effect seen (W10-87).

Black 2's live play:

- R12. An own Pokémon that used Transform or Mimic shows its old moves in the menu, and a pick of one stops the battle by name. An own Ditto after Transform under a seal can use Struggle by itself, and the page then sends the first open move (W10-30, W10-37).
- R13. The drawn battles hold Zoroark in singles only, since the backend refuses it beside its copy (W10-30).
- R14. A Choice item's lock shows Showdown's words and not the game's (W10-24, gate proposal).
- R15. No frame shows Torment's start line or a cure's (W10-35).
- R16. No first menu of a run held the target kinds of Acupressure, Gravity, Reflect, Heal Bell, Fly, Spikes, Outrage and Counter (W10-39).
- R17. A live run's verdict on a refusal passes on a dropped key, so its frames carry the proof; the lock's bar is held by the dry spec alone; `@pkmn/sim` 0.11.0 writes Pursuit's line so that it reads as a called move (W10-37).
- R18. The single's live run closes EmulatorJS's controls before a retry alone (W10-33).
- R19. With Showdown's own client, Practice Foe always brings the format's second sample team (W10-64, W10-68).
- R20. A pick can vanish without a word on a Black 2 page opened before stage 6 that meets the new add-on offline, and when a Showdown tab whose connection died unnoticed takes a pick and is closed (W10-99).

The add-on and live play:

- R21. Over plain HTTP the browser has no Web Locks, so a lost last write behaves as before; no test covers the new client reconnecting by itself. The user installs the add-on once more (W10-94).
- R22. A tab that took over and crashes with its last write lost leaves the tab that left silent; two tabs that left could both write the same "no battle open", and no command goes out (W10-109). A tab that hears the store late can still send a pick after another tab answered (W10-115).
- R23. The stand-in move of a recharge turn shows one PP too many when it is the move just used, and a recharge request sent again under a new ID opens its menu once more (W10-91).
- R24. In Emerald the turn's lines wait while the other player still decides; showing them needs a part of the stream without a menu (the plan of #231 and #232, section 13).
- R25. In Emerald a part of the stream that only renews a menu brings no rows; they come with the next part (W10-128).
- R26. In Emerald's live list a text selection goes when the next part comes, and a status line can outlive its menu by one frame (W10-130).
- R27. No mutant proves the held-lines assertion of the Baton Pass spec (W10-89).

Emerald and the module:

- R28. A Terastallization behind a Substitute leaves the doll white until the next move in the whole replay; the jump shows its colours. The pinned game does the same (W10-13, W10-38, gate proposal).
- R29. A Pokémon that enters by Shed Tail stands without the doll (W10-47, gate proposal).
- R30. After its own Ally Switch a Substitute's user stands without its doll until its next move (W10-45, gate proposal).
- R31. While a disguised Zoroark and its copy are both out, a spread move that hits both draws the first bar from the partner's numbers, and Ally Switch's own animation draws both boxes from the shared slot, so one box can show the other's HP until its next change. Doubles only, read in the code and not seen. Needs C (W10-31, W10-36, W10-127, gate proposal).
- R32. After `ILLUSION_OFF` the copied Pokémon's slot keeps the disguise's Dynamax in the ROM. Needs C (W10-45).
- R33. After two Pokémon shared a party slot, a lone one's status can differ from its slot's, and the jump writes the Pokémon's own (W10-32).
- R34. Known differences of a jump, in `docs/jump.md`: a shiny copy's colours, Carbink 1 pixel aside, Persian or its doll 1 to 2 pixels off, Air Lock's pop-up from the turn before, the low-HP beep again, and a long Mega cry past the wait (W10-13, W10-45, W10-93). Read in the C and not run: after a Dynamax ends, the whole replay draws a copy as its own species (W10-21).
- R35. The module's comparison has no picture of Palafin, Shed Tail, a revived Mega or a copy that Dynamaxed, and the "Details" of a jump show two stream sizes (W10-22).
- R36. Not tried in a browser: turn 0, Previous in turn 1, a jump after another pick, a trap of the module during an opening (W10-26).
- R37. No ROM run shows Tera Shift or a Dynamax that a switch ends; specs hold them (W10-36).
- R38. A format named "Ubers UU" plays with Ubers; a log with `|split|` lines would play both HP lines (Showdown's replays have none); the floor of a saved file of a private replay was not tried (W10-42).
- R39. The gym's and the gym leader's floor differ in the opening's colour alone (W10-40).
- R40. A miss by Fly or Dig gets no pause of its own, since the log does not tell it from an accuracy miss. Ice Face's line starts one frame early; the health box at a Terastallization keeps its old look for about a frame (read from the code); the ROM runner's malloc stop has no tracked regression test (W10-88).

The pages:

- R41. Black 2's page: a 37 px jump when the speed line fills, EmulatorJS's menu over the lower screen at the start, gaps in the sentence for a wrong file (W10-55, #145).
- R42. After a start that fails for another cause than the link, the same dump cannot be picked again without a reload; a dropped folder shows the browser's own error; the drop box gives no sign while a file hangs over it and offers the drop while the game runs (W10-65, #145).
- R43. EmulatorJS's Restart boots to the title while the page still names the turn; Previous turn from turn 1 plays the opening again, about 50 s; a jump turns EmulatorJS's fast-forward off while its menu says Enabled (W10-100, gate proposal).
- R44. The road of the jump could play another replay without a reload, and the game's own skip could shorten the opening of a flip or a link (W10-61, W10-79, gate proposal).
- R45. Black 2's live page lists nothing of what the game does not show; only its replay page does (W10-82, gate proposal).
- R46. A Go past the last turn gets the browser's bubble at the field and no line in the page; a second press of Next while the first waits for the module can get the line for a turn past the end; a sound source that EmulatorJS would make new under the cover comes back at full volume (W10-106, W10-107).

- R47. The three replay pages keep the list's rules in their HTML beside the live page's `not-shown.css` (W10-128).

Tooling and checks:

- R48. The pace check cannot see a slow clock behind a slow game, one gap of about 1.1 s while the game stands half a second behind, a lead that is wrong at double speed alone, and a wrong second of owed frames on a quiet machine (W10-116).
- R49. The mutant's run of the revival's ROM tests is incomplete (523 of 551 reported, one runner hung), with the four tests in question red (W10-129).
- R50. A replay of the format Super Staff Bros stops the battle script at a move of that format (the plan, P24).
- R51. In a copy of the lane whose caches are links, five specs of `scripts/rom-tree.test.ts` cannot run, and `scripts/gen5-literals-real.test.ts` can pass its 120 s limit beside another suite (W10-97).

Pictures, lines and pauses:

- R52. Dawn, Lucas, Ethan and Lyra stand in Black 2 as the Youngster, since the game has no picture of them. In a count of 2,230 logs, 485 far avatars found no class, and 292 of them are these four (W10-82).
- R53. For a revival Emerald has a line of its own, "... was revived and is ready to fight again!"; ours says that HP was restored (the plan of #231 and #232, section 13, gate proposal).
- R54. The stream opens no pop-up for Toxic Debris and for Emergency Exit, where Emerald opens one and pauses behind it. Emerald also pauses before "put in a substitute!", which the stream leaves out. Read in the pinned scripts and tried in the translator, not measured in the ROM (the plan of #227 and #228, section 9, gate proposal).

Older rests keep their place: #147, #145 and #29 stay parked; #49 waits for phones.

Rests of wave 9 that #230 names and that stay, by their numbers there:

- R1 is a limit of both games, in `docs/gen3-live.md` and `docs/gen5-backend.md`: the foe's nickname stays as Team Preview gives it, since no later request updates it.
- R28 and R29 are limits of Black 2, in `docs/gen5-backend.md`: a foe's Zoroark beside the Pokémon it poses as stops a live double by name, since no request tells the far side's truth. The last able Zoroark shows itself where Showdown's log names another Pokémon, since the game has a rule of its own for that disguise.
- R9 waits for `addon-own-pick`: while the other player decides, a pick in the game replaces the one already made in the Showdown tab, and the page does not say that the tab had picked.
- R13 in part: the live server takes a page build longer to start, since it builds the page it serves.
- R14 in part: some of the work in steps 4 and 5 of #194 has no kept red log, and nobody can make one up now.
- R20 in part: `main.ts` of Emerald's live page has the browser test as its one guard, since it only wires the page.
- R30: no run has needed the way back out of a party list after a lost input. A spec holds it.

## Notes

- Black 2 runs need 4.7 GB of free memory and a whole Gen 2 run 6.5 GB, so long runs queued, at times behind another project's checks. On 23.12.2026 the machine's out-of-memory guard ended a browser test while two builders compiled beside it; since then no third builder starts while a run is going.
- The disk cleanup of 22.12.2026 removed 37,695 outputs of waves 8 and 9, a set of old Gen 5 frames and two logs, with the user's okay: 3.1 GB, the disk from 79 % to 75 %.
- The try-out restarted on stage 4's code on 23.12.2026 from a copy of its own, and took stage 5's merged state the same day from a second copy; the way back is the copy of stage 4 (`tryout-swap` a).
- Each lane step that adds a module under `src/gen5/` or `src/script/` has to run `scripts/node-scripts.test.ts` and `scripts/gen5-errors.test.ts`; four CI runs went red without them.
- The stream is at version 17 and the generator's numbers file at version 24: each other checkout needs a module build and a new `build/gen5/bw2.json`.
- A page of ours opened by address over plain HTTP gets no `crypto.subtle`, no `SharedArrayBuffer` and no clipboard. New code on the Gen 5 and live pages works there or says why not.
- The try-out and the Emerald preview took stage 6's merged state on 24.12.2026 from a third copy; the way back is the copy of stage 5.
