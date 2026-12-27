# Wave 11: the game inside Showdown's page, and more of live play

Wave 10's gate of 24.12.2026 set the course: more live play (`wave11-cut` b), the three bundles of leftovers as issues (`w11-fixes` a), the trial's roles and efforts kept (`agent-trial` a), the add-on may notice a pick made in the Showdown tab (`addon-own-pick` a), and the six trainer pictures as Nate, Rosa, Hilbert and Hilda (`trainer-pick` a). The wave ran on 24. and 25.12.2026. Eight pull requests took its lanes to `master`, one for each lane:

| Stage | Lane | Issue | Pull request | Head     | Merge    | Merged     |
| ----- | ---- | ----- | ------------ | -------- | -------- | ---------- |
| S1    | b    | #243  | #244         | 6e6654b8 | 4f74fccd | 24.12.2026 |
| S2    | a    | #242  | #245         | 2b4732f3 | 6e617f61 | 24.12.2026 |
| S2    | b    | #240  | #246         | 818cc6c0 | f0febcde | 24.12.2026 |
| S3    | b    | #241  | #249         | 59b18373 | e011ff73 | 24.12.2026 |
| S3    | a    | #247  | #250         | 3b387c3c | 84e08004 | 25.12.2026 |
| S4    | b    | #248  | #253         | 4e0b7855 | 5d2e761f | 25.12.2026 |
| S6    | b    | #251  | #254         | 46e5524a | fd6e7e97 | 25.12.2026 |
| S7    | a    | #252  | #255         | dc9f2494 | 590b6d2d | 25.12.2026 |

Departures from the plan:

- AGENTS.md has a pull request for each stage. This wave opened one for each lane.
- The game inside Showdown's page was to take lane a's worktree at the start. #242 had it first, while the live lane was at its plan, and #247 then built on `wave/11-s3a`.
- #248's lane split into side branches (`wave/11-s4b9`, `-s4b12b`, `-s4b12d`, `-s4b12g`), so that builders could work on separate files.
- #251 and #252 overlapped. #252 stood on #251's branch and took it in as it grew.
- At times a third builder worked in the integrator's own worktree beside the two lanes.
- #247, #248, #251 and #252 were filed during the wave on the answer `wave11-cut` b.

The working files sit under `.waves/11/` (gitignored); this booking keeps what lasts.

## Goal

Live play, first inside Showdown's own page. The user wrote at the gate: "The most interesting part would be the integrated play in Showdown", and on 22.12.2026 had described it: two instances of Showdown with two users, one with the add-on; that one starts the game in Showdown and plays there, the other plays as usual. The integrator read it as the game standing in the battle room, where Showdown draws the battle.

Beside it: the three bundles of leftovers (#240 to #242), the trainer pictures (#243), then doubles in Emerald (#251) and Mega Evolution and Z-Moves there (#252).

## Delivered

### S1: trainer pictures (#243)

- Black 2 ties ten of Showdown's avatar names to the six unnamed pictures, the four `-dueldisk` names among them, since the pinned client draws them as the Wonder Launcher ones. 187 of 294 numbered avatars find a class, 183 before.
- The Gen 2 test replay's far trainer is Hilda, so its list loses the `avatar` row.

### S2: the replay pages and Emerald's doll, disguise and pop-ups (#242, #240)

- Black 2's page plays another replay without a reload: the run goes back to the state the page keeps from before any battle. EmulatorJS's Restart plays the replay from its beginning. A Go past the last turn says so. The Emerald viewer takes a dropped replay file, and both pages share one stylesheet for the "Not shown in the game" list.
- Emerald keeps a doll through Shed Tail and its user's own Ally Switch, shows each box's own HP while a disguised Zoroark stands beside the Pokémon it copies, opens the pop-ups of Toxic Debris, Emergency Exit and Wimp Out, and says the lines of Shed Tail and a revival. The stream stays at version 17. Our own C gives the doll back at Ally Switch, and a sixth upstream patch redraws the boxes of a shared slot.

### S3: Black 2 live, and Black 2 in the battle room (#241, #247)

- The live page lists what the game does not show. After Transform, Mimic or Imposter the game's menu holds the copied moves with their PP, and a Choice item's lock refuses the other moves in the game's own words.
- In a Gen 5 battle the add-on offers "Play in Black 2" in Showdown's old and new client. Our live page stands in a frame over the scene (ADR 0012) and takes picks by touch and keys. A bar holds the live lines, the list, sound and full screen. The browser keeps the game file for the next battle. A pick on Showdown's own buttons shows in the game as "You picked on Showdown"; the add-on passes on that the player picked or cancelled, never the move (ADR 0011).
- `/start` on the local client's address opens two windows for two players on one computer.

### S4: Emerald in the battle room (#248)

- "Play in Emerald" stands in Gen 9 singles battles with Team Preview. A frame on another site gets no shared memory in Firefox, so Emerald's module also runs on the page's own thread and suspends at each frame. That needs Firefox 153 or Chrome 137, or later.
- Sound plays where Showdown's page came over https. The local client and page server can stand behind https addresses.
- Where Showdown's new client draws its controls into the scene (a low window), the frame clears the view until the battle begins.

### S6: doubles in Emerald (#251)

- Two Pokémon, two menus, the game's own target cursor, both forced lists. Formats that bring part of the team play (VGC, Battle Stadium Singles, 1v1). A foe's forme that Team Preview hid comes in as it is.
- Stream version 18. A seventh patch gives the move info its power for a move with an accuracy of 100.

### S7: Mega Evolution and Z-Moves in Emerald (#252)

- Emerald's move menu offers what the request offers: Mega Evolution, a Z-Move, Ultra Burst or Terastallization, with the game's own trigger. Champions formats with Team Preview get the button. The new C is our own file; stream version 19.
- Return, Frustration and Extreme Evoboost no longer stop a battle.
- Showdown's info box no longer covers the game's menu, in both games.

## Issues that stay open

- #247: two criteria. The frame's file question as the answer `keep-file` says (built by the recommendation), and the user's own battle. Ten criteria are ticked.
- #248: the sound in the room over https that does not run dry. Nobody hears it on the build machine, so the user's computer decides. Five criteria are ticked.
- #185 and #194: the user's own battle. The checks `try-room-black2` and `try-room-emerald` replace `check-185-again` and `check-194`.
- #178: the user's own battle, as in waves 9 and 10.

## Open questions

On the review page: `room-place`, `room-log`, `keep-file`, and the checks `try-room-black2`, `try-room-emerald` and `tryout-public`. The store holds no answer newer than 24.12.2026, 09:09. The built code follows the recommendation on the three room questions. `vgc-which` left the page, since both VGC formats play, and `dynamax-when` gave way to `wave12-cut` at the gate.

## Evidence

CI ran on each pushed step and was green on each pull request's head. It went red on lane pushes for the shot tool's own copy of a rule that a step had changed, a missing entry in a table of error texts, stream snapshots whose checksum holds the version byte, an export without a caller (knip), and once because GitHub answered the fetch of pokebw2 with 403; the second attempt passed. `npm run check` on the build machine is on record before #255 alone. The other pull requests rest on CI's check. Browser tests, ROM tests, module and emulator runs ran on the build machine alone.

### #243

- Far Nate and far Rosa in the game from power-on: own picture, animation and challenge line. Red first with 12 specs.
- Not run here: far Hilbert and far Hilda, which stood in wave 10's run with the same ties.

### #242

- 53 browser tests without the game. In Black 2, five replays one after the other on one page (63 of 64 checks, 67 frames looked at; the miss was the screen lock that the test browser refuses) and Restart in play, in a pause, after the end, during a jump and in another replay's opening. The list's styles, places and pictures are equal before and after. The change spec on the game file passed.
- Not run: a jump with EmulatorJS's fast-forward already on (the build machine cannot show it), and the trial of the opening's skip.

### #240

- ROM tests 573 passed, 2 expected failures; each new test of a changed scene failed on the old C first. One more, on a doll, passes on both and guards the place of the blend. 21 own streams and 7 recorded replays draw the same pictures as before. The test replays' streams change by 35 pauses in 11 replays and one Shed Tail line.
- Jumps in the module: 18 of 18, 8 of 8 and 11 of 11, then the one test replay with Shed Tail, 4 turns. 17 picture sheets looked at.

### #241

- A live battle in Black 2 of 26 menus against a simulated Showdown: all 14 scenes came up, parties, moves and PP equal to Showdown's request at each menu. The Gen 5 specs passed whole, 4,399 of 4,399. The first try of the run crashed for want of memory.
- Not run: the game through the add-on.

### #247

- The real Black 2 in the battle room with Showdown's new client in Chromium: 20 of 20 checks, a battle of five turns and a second from the kept file, menus 135 s and 120 s after the press; at pixel ratio 2, 13 of 13 checks. With the old client in Firefox: 20 of 20, menus 114 s and 156 s after the press. With both windows and a tab of its own, Firefox held at most 5.5 GB.
- Speed without a cap against a tab of its own, three rounds each, frames a second: Chromium tab 18.6, 17.0, 15.2 and room 16.9, 17.5, 15.9; Firefox tab 14.3, 16.0, 15.7 and room 11.6, 17.7, 14.5. The rounds differ more among themselves than the two ways do.
- Browser tests of live play: 120 passed, 7 skipped, 2 failed on a fault of the specs' helpers, mended in 3453b770.
- The real Violentmonkey in Firefox, old and new client, before the review's fixes: button, picks, own pick, small window, room switch, end. It found "Forget the game file" breaking a start in Firefox, mended.
- The start page's spec failed in Chromium with the old client in 7 of 22 repeats: the friend's window got no name. The same browser without the test tool opened both windows 28 times without the fault. The specs now wait for the name; 10 of 10 repeats passed.
- Not run: no person has heard the sound in the room, and the user has not played there.

### #248

- Without shared memory, two whole live battles in Node (33 and 41 menus) chose the same, held the same parties and drew the same pictures as with it.
- The real Emerald in the room, against the server's log: Chromium with the new client over https 16 of 16 checks (first menu 40.8 s, 59.7 frames a second); Firefox with the old client every check in the fourth run (59.7 frames a second, sound at 1.000 of its rate). Two runs before it missed the sound's rate alone (0.927 and 0.806, at 55.4 and 48.1 frames a second). A thread sampler in the passing run alone measured the frame's one thread at 0.58 to 0.83 of a core against 0.44 to 0.51 for a tab's worker, so a busy machine is the likely cause of the slow runs and no measured one.
- Outside the room, master's state and the lane's in turns, three rounds: twelve checks green.
- The last browser run: the low-window specs fail without the last change (4 of 4) and pass with it in both browsers; Showdown's own client 16 of 16 in each.
- The real Violentmonkey: old and new client over http and the new one over https, 59.8 frames a second, sound by the press alone.
- Not run: no browser run compares the parties; and the Violentmonkey runs tried no truly hidden tab, no sound by ear and not Violentmonkey's install page. The real battle runs came before the low-window change.

### #251

- ROM tests 609 passed, 2 expected failures. 21 own streams and seven recorded replays equal the reference. Three doubles in the module by keys alone (Doubles OU won by each side, one VGC with four of six): species, HP and status of both parties equal at each of 119 menus, and the singles keep their picks.
- Browser battles against the server's log: Doubles OU in the room, Firefox (17 of 17) and Chromium over https (18 of 19, the miss being the run's own reading of the result line a frame early, mended); VGC in the page's own tab (14 turns, 34 menus); a single in the room (every check).
- A turn of a double takes 2,700 to 3,000 game frames against 1,600 to 1,700 in a single; the VGC run took 49.9 s a turn in the median.
- Not run: the Chromium doubles run was not repeated after its one miss, and no run in the battle room plays VGC.

### #252

- ROM tests 645 passed, 2 expected failures. Five whole battles in the module picked every kind by keys (National Dex singles and doubles from each side, Gen 8 with a Gigantamax): parties and positions on the field equal the simulator's at each menu. Six earlier live battles kept their picks, and their positions equal the requests', which also ticked #251's criterion on the positions.
- Browser battles, all passed after the runs' own faults were mended: Champions VGC in the room in Firefox (menus 36.6 s and 30.2 s, 72.0 s a turn) and in Chromium over https (35.7 s and 30.9 s, 68.5 s), a National Dex single in the room (25.8 s a turn), a National Dex double in the tab (19 turns, 46 menus). Each held 59.7 frames a second where measured.
- With the final rule for the info box, a National Dex single in the room passed in both browsers with no box over a menu in six looked at, and 10 of 10 browser tests passed. A probe without the add-on showed the page error on "gender" to be Showdown's own.
- `npm run check` on the build machine: 12,384 passed, 496 skipped, lines 97.9 %, branches 94.4 %.
- The last three commits (c87126fe, 87b17d56, dc9f2494) come from the integrator, after the third review, and had no independent review.
- A Black 2 battle in the room on the merged state, in Firefox with the old client: 20 of 20 checks, no info box over a menu, both parties equal to the request at 6 of 6 menus, menus 99 s and 89 s after the press.
- Not run: nobody has played a Champions or National Dex battle against a person. Dynamax is offered in no live format.

## Decided without the user

Each entry gives the scene, the choice and what a reversal costs.

### By the plans' recommendations

- #240 (D1 to D8). The doll comes back after its user's Ally Switch, which the pinned game leaves out. Emergency Exit's slide stays out, since it needs stream version 18. The bars of a shared slot move one after the other. A sixth patch redraws the health boxes at Ally Switch. Tera under a disguise gets Dynamax's repair. A byte per battler notes who took the gimmick. Shed Tail's own line and failure line joined step 1.
- #242 (D1 to D10). A pick during the run plays at once. A link that fails leaves the running replay. The drop box takes a replay during the run, which changed the issue's second criterion. Restart plays from the beginning. A start with "None" or a save still needs a reload. The emulator page gets no file field (#56). The trial of the opening's skip (up to 30 minutes of the machine for about 30 s on each new side) was dropped, because the live lane needed the machine; a reversal costs the trial.
- #241 (D1 to D7). A later Ditto keeps its picture and a leading one takes the foe's; playing Transform is a gate proposal (reversal: two hard steps). The five "never shows" rows wait for the battle's end. Copied moves are written into memory, since no command sets their count (reversal: one module). The list waits until the game has played its place, which is stricter than Emerald's.
- #247. One press for each battle. A reload of the Showdown tab ends the game in the room. Showdown's sound is off while the game shows. A hidden game runs on without sound. Firefox joins the e2e for the battle room's specs.
- #251 (D1 to D12). One CHOOSE for each place; stream version 18; a party without holes; Team Preview stays on Showdown; the left place takes the last Pokémon after two faints; B goes back to the first Pokémon; an own Illusion stays refused.
- #252 (D1 to D11). Mega Evolution and Z-Moves before Dynamax; one kind for each menu; stream version 19; the item and the ring lent for the menu alone; Gen 6 to 8 with Dynamax in an issue of their own (`dynamax-when`).

### During the build

- **The morph's colours.** A Terastallized Zoroark shows its own colours for about 45 frames. (a) Record it, (b) a seventh patch. Chosen a, since the end state is right. Reversal: the patch, a ROM and a module build.
- **The button past turn 1.** Chosen: it shows up to turn 1, so a tab that joined late does not offer what it cannot play. After a reload the turn can be unknown, and the button shows (R22).
- **The kept file.** The plan kept it on both live pages. Chosen: the frame in the battle room alone, since `keep-file` asks about the room. Reversal: one call.
- **"Forget" during a load.** Firefox takes the bytes away from a file that waits for its read. Chosen: the panel offers it once the game has started or failed.
- **Sound over plain http.** (a) Emerald plays without sound and points to https, (b) it refuses the game. Chosen a. Reversal: one condition.
- **The frame's size.** A frame with one screen reaches 8 px below Showdown's scene, so the picture is twice the game's size. Reversal: one line.
- **Champions before #252.** No button in Champions formats, since nothing had played one live. #252 reversed it.
- **The sound's wait.** A sound that took over 3 s from the page's load was gone for the battle. Now the wait counts from the game's start. Reversal: one rule.
- **The keys.** The game takes them once when the battle begins, unless a text field holds text; an empty chat box does not count, because the new client focuses it at a press of its own buttons. Reversal: one rule.
- **A silent game.** The sentence stands at the picture's edge for 10 s and stays as the button's title. The picture grows by whole multiples of the screen's pixels from two times on. Reversal: the ratio in `fitPicture`.
- **Part of the team before #251.** (a) No button and a refusal by name, (b) a broken party list, (c) build the slot map in #248. Chosen a. Reversal: three lines, which #251 removed.
- **The try-out before the merge.** It ran #248's lane state on 25.12. at 07:42, reviewed and green in CI, since that was what the user asked to try. Way back: the copy before it.
- **A low window.** (a) A sentence that names "Back to Showdown's view", (b) the frame clears the view by itself until the battle begins, (c) no frame before turn 1. Chosen b. Reversal: one word of the port and one rule.
- **The empty "PWR:".** An upstream line needed one more byte. Chosen: patch 0007. Reversal: one entry of the list. Nothing goes upstream (`upstream-report` a).
- **Hidden formes.** The game reads the species from the stream's team table at each switch-in, so the page writes it there without a new build. Reversal: one channel word for each slot.
- **Champions' button with #252's step 1**, not with #251, so that the try-out needs one new install. Reversal: the order of two merges.
- **One run not repeated.** The doubles run in Chromium missed one check by its own fault; a later run covered the same client, browser and end. Reversal: 11 minutes of the machine.
- **Showdown's info box.** It opened by itself over the game's menu under the resting mouse. (a) Leave it, (b) hide it over the game until the mouse moves, (c) put every box under the frame. Chosen b. The first rule failed in the run, so the box now shows over the game only while the mouse, moved there, is on an element that opens one, after the Tab key, or once a long press locks it. Reversal: one module and one line of CSS.

## Gate

State on 25.12.2026: the wave's eight issues are built and merged. #247 and #248 stay open for the user's own battles.

The user's course `wave11-cut` b named three parts. Emerald plays doubles live, and its menu offers Mega Evolution and Z-Moves. The menu holds Dynamax too, but no format that plays live reaches it. On Showdown a player can Dynamax in Gen 8 Random Battle, which has no Team Preview, and in old formats when a friend takes the challenge.

Criteria that stand other than as written:

- #240: a shared HP box through a spread move held before the change, so Ally Switch alone has a ROM test that failed first. Emergency Exit's slide off the screen is not drawn (R20).
- #242: Restart plays the replay from its beginning, but not while the page has yet to reach the state it keeps from before any battle (R21). The opening plays again at a change of side; the record says why (R17).
- #251: the page's own tab did not refuse a Champions battle, and #252 made that criterion void, since Champions plays now.

On the review page at the gate:

1. `wave12-cut`: what wave 12 builds. (a) Random Battles in the battle room: Emerald plays Gen 9's, singles and doubles, then Gen 8's with Dynamax. The game would learn the other player's team one Pokémon at a time, as the player does. That needs new C and a new stream version, since the game builds both parties once at the start, and it needs the player's own Zoroark (R8). (b) The viewer goes online on a subdomain (#62, #145, #79), with live play and the add-on left out. (c) Gen 6 to 8 with Team Preview and Dynamax there, for challenges in old formats and for Gen 6 and 7 OU. (d) The leftovers alone. Recommended: a. The question takes the place of `dynamax-when`.
2. `w12-fixes`: the leftovers as three issues (below). (a) all three, (b) some, by the note, (c) none now. Recommended: a.
3. `room-place`, `room-log` and `keep-file`: three choices about the battle room, built by the recommendation.
4. `try-room-black2`, `try-room-emerald` and `tryout-public`: the user's own battles (#247, #185, #248, #194, #178).

The bundles of `w12-fixes`, three issue proposals:

- The battle room: the game comes back after a reload of the Showdown tab (R22), a cancelled pick (R23), the keys at turn 1 (R24), what shows during a start and after a failed one (R29, R31), a renamed room and a forfeit at Team Preview (R30), the two ways to dial over the wrong address (R32), and a late join (R33).
- Emerald: Zoroark in the player's own team (R8), the HP of a benched Pokémon that heals (R9), a revival without a candidate and the place of the last Pokémon in a double (R10), the ball row of four-of-six battles in replays (R7), and a browser run that compares the parties (R36).
- Black 2's live battles: the picture of a transformed Pokémon (R14), the copied moves at a late join (R15), the last PP of a Choice holder and its lock in the first menu (R16), and a message the page cannot read (R18).

The answers of 25.12.2026:

- `wave12-cut` a: Random Battles in the battle room, Gen 9's first, then Gen 8's with Dynamax.
- `w12-fixes` a: all three bundles become issues.
- `room-log` a and `keep-file` a: both stay as built.
- `room-place` without a choice, with a note: "Can't we have it window size dependent? I like the widescreen option. I would also maybe just show the top screen and keep the other options from Showdown, that might be the best option actually". In the chat the user named the Gen 5 display the most influential point. So wave 12 begins with it: Black 2's top screen alone over Showdown's scene, with Showdown's own buttons below, and both screens by the window's size.
- `try-room-black2`, `try-room-emerald` and `tryout-public` have no answer yet.

## Rests

Each rest names its scene and its source. "Gate proposal" marks those the notes put forward.

Emerald:

- R1. After B from a view of both foes the "L MOVE INFO" button stays away until the next menu, as in the expansion's own code (W11-121).
- R2. With Dynamax on after a Z view in one battle a corner of a letter stands beside the right names. No live format reaches it; it belongs to the Dynamax issue (W11-121, W11-123).
- R3. A Pokémon that fainted as a Mega or by Ultra Burst keeps that form in the game's party. Primal and Tera forms that go back at a faint would read as a difference in the module runs, which fail loudly (W11-120, W11-133).
- R4. The HP numbers of a Dynamaxed Pokémon stand at half of Showdown's (W11-120).
- R5. A custom game shows the foe's exact HP, and a dry run found the translation off by one against it. A team over six members is untried (ledgers of #247 and #252).
- R6. `gen9championsrosterranchrumble`, where the server draws the teams, and `gen9metronomebattle`, without Team Preview, get a button (ledger and review of #252).
- R7. A replay of a four-of-six battle shows six balls at the start. One line of C, a build and new baselines would end it. Gate proposal (W11-112).
- R8. An own Illusion stays refused in live play (D7 of #251's plan). Gate proposal.
- R9. The party list keeps the old HP of a benched Pokémon that heals with no log line (Regenerator, Natural Cure) (#254).
- R10. A revival with an empty bench still takes `pass`, and two forced places with one Pokémon left always send it to the left (review and ledger of #251).
- R11. A transformed holder of one species' own crystal gets no Z trigger (W11-103).
- R12. The frame needs more of one core than a tab's worker, so a busy machine slows the game there first (W11-82).
- R13. Over plain http the sound's sentence covers the top of the picture for about ten seconds; "Click the game for its sound." may flash for about 2 s on a return over https; a sound that opens more than 3 s after the game's start needs it stays gone for the battle (W11-87, W11-89).

Black 2:

- R14. A later Ditto keeps its own picture and a leading one takes the foe's; a Pokémon that uses Transform keeps its picture. Gate proposal (W11-12, W11-20, W11-26).
- R15. A tab that joins after Team Preview with a copied Ditto in front gives Ditto's party the copies (W11-17, W11-26).
- R16. A Choice-locked holder out of PP shows its last PP and goes out as Struggle. The first menu of a battle gets no lock, nor does a holder that used another move under Embargo or Magic Room (W11-19, W11-25).
- R17. A change of side or a new replay plays the opening again. The trial of the skip did not run (W11-8).
- R18. A page that cannot read Showdown's message tells Emerald's game, and Black 2's open menu stays (review of #251).
- R19. Nobody has looked at `Return 102` in Black 2. The code takes the number off the name (ledger of #252).

Emerald's replays and the jump:

- R20. Emergency Exit's slide off the screen; the mark of a shared party slot; a National Dex Mega's mark after its copy Terastallized; the Tera of a Zoroark that leaves with its disguise unbroken; its own colours for about 45 frames in the Tera morph (W11-3, W11-6, W11-10).
- R21. A jump switches the menu's fast-forward off first (W11-8); specs show it, and nobody has seen it in a browser. A replay that stops before the page holds the state from before any battle ignores Restart (W11-7).

The battle room and the add-on:

- R22. A reload of the Showdown tab ends the game. After a reload at turn 2 or later the button still stands there and leads to the refusal. A catch-up from the kept start was left out (W11-11, W11-39).
- R23. After the game's own pick a Cancel on Showdown leaves "Sent to Showdown. Waiting for the other player." up. A refused Cancel takes the own-pick line off although the pick stands. A lead and a typed `/move` do not count as a pick (W11-27, W11-45).
- R24. A press within a moment of turn 1 can leave the keys with the chat, and a player who has clicked into an empty chat then loses them (W11-63, W11-69).
- R25. In Firefox a computer with no sound output cannot start Black 2 (W11-36, W11-49).
- R26. Under the test tool the friend's window of the start page got no name in 7 of 22 repeats. 28 opens without the tool had no fault. The cause is unknown (W11-65 to W11-68).
- R27. A renamed friend may be "Blue" again when the start page is opened over https (W11-46).
- R28. The kept file is stored on a best-effort basis, and a second tab's "Forget" while the first loads breaks that start in Firefox (W11-38).
- R29. With a kept file the frame shows briefly before it clears the lead's buttons, and the old client's controls lose 1 to 2 px under it (W11-87).
- R30. A renamed battle room loses its frame after 10 s; a forfeit at Team Preview leaves no "Close the game"; the button stands beside "Turn 100" (W11-16, W11-21, ledger of #247).
- R31. Under a failed start EmulatorJS's own "Settings" button shows, and the game's area can stand white during a start (W11-39, W11-32).
- R32. Over http the new client's direct fallback dials no port, and over https the old client dials `ws` for the host `localhost` (ledger of #248).
- R33. A join queued in the port when a frame drops may still reach the tab's store (ledger of #247).
- R34. Showdown's public site may make Chrome ask for `local-network-access` (W11-16).
- R35. Firefox logs a harmless warning that it skips `autoplay` in `room-frame.ts` (the Violentmonkey runs). The rule for Showdown's own tooltip error knows Chromium's words, so in Firefox the runs would count it as a miss.

Checks and runs:

- R36. No browser run of Emerald compares the parties; its Node and module runs do, and so does Black 2's run in the battle room (W11-45, W11-69).
- R37. `startEmeraldStack` repeats part of `startRoomStack`, the tab-words pattern stands twice, and the start page's wiring in `startLive` has no spec of its own (W11-69, review of #248).
- R38. `scripts/live-client-check.ts` found its anchors on Showdown's `master` on 24.12.2026, at 33 of them. The anchors added since were checked at the pin alone (ledger of #247).

## Notes

- Black 2 runs need most of the build machine's memory, so long runs queued, at times behind another project's checks. One run of #241 ended without a verdict for want of memory.
- Firefox has no sound output on the build machine, and a game there stands still. The runs give it a sound server of their own with a null sink (W11-49).
- The fetch of pokebw2 failed once in CI, with a 403. AGENTS.md sends it to a gate after two failed fetches a day apart.
- The stream is at version 19 and Black 2's numbers file at version 25: another checkout needs a ROM and module build and a new `build/gen5/bw2.json`.
- An add-on installed before #252 offers no button for Champions and refuses the new picks; it needs one new install.
- The try-out restarted on `master` on 24.12., on #248's lane state and then its merge on 25.12., and on the merged #252 at 15:03 on 25.12. The way back is the copy before it.
- A request to delete 64 old copies of earlier waves (14.3 GB) waits for the user's yes (W11-132).
