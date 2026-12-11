# Wave 8: doubles on both games, live play in Black 2 through the player's own Showdown tab, and every background Black 2 holds

Issues of five milestones: M2 (#56, #57, #58, #165, #166), M3 (#146, #163, #164, #171, #172, #189), M4 (#157, #160, #168), M6 (#158, #159, #161, #162, #167, #169, #170, #179, #182) and M7 (#175, #176, #177, #178, #185). Wave 7's gate of 04.12.2026 set the course. During the wave the user added live play (04.12.2026, W8-19), took the module trap into the wave as #189 with `issue-trap` a (10.12.2026, W8-148), and answered the questions listed under "Gate" on the review page and in the chat. Nine pull requests to `master`, one per stage: stages 1 to 7 and 9 from the wave branch frozen at the stage's end, stage 8 from its lane branch:

- #174 (S1, lanes a and b, head da3255e, merge 721defb, 04.12.2026, closes #157, #158 and #159)
- #180 (S2, lanes a and b, head 03fb26e, merge 07f8a0d, 05.12.2026, closes #160 and #161)
- #181 (S3, lanes a and b, head b790cff, merge 069cf34, 05.12.2026, closes #175, #176, #163 and #164)
- #183 (S4, lanes a and b, head df9d4b3, merge c115b60, 06.12.2026, closes #165, #166, #168 and #177; part of #178)
- #184 (S5, lanes a and b, head 0d5d28d, merge 8a508de, 07.12.2026, closes #171 and #172; part of #146 and #178)
- #186 (S6, lanes a and b, head 5fb0855, merge ae430b0, 07.12.2026, closes #170, #179, #182, #146, #56, #57 and #58; part of #178)
- #187 (S7, lanes a and b, head fc82292, merge 9604e29, 08.12.2026, closes #162 and #167)
- #188 (S8, lane a, head d1812fa, merge ff214f6, 09.12.2026, part of #185)
- #190 (S9, lanes a and b, head 71e3c03, merge bf037f0, 11.12.2026, closes #169 and #189)

Wave 7's booking reached `master` as #173 (merge b79bab0, 04.12.2026) before the wave began, and it closed #47 and #59.

`wave/08` started from `master` at b79bab0 on 04.12.2026. Lane a ran in the worktree `-wa` and held Black 2 and live play (milestones 6 and 7); lane b ran in `-wb` and held Gen 3, the battle script and the pages (milestones 2 to 4) through stage 5. In stages 6 and 7 both lanes worked on Gen 5 in files apart (W8-84, W8-93); in its second part, stage 6's lane b went on with #146's form fix in Gen 3 and the ROM (W8-97, W8-101). Each lane branched from `wave/08` as `wave/08-s<k>a` or `wave/08-s<k>b` and merged back after its review and fix rounds; at each stage's end the integrator froze `wave/08` as `wave/08-s<k>`. Departures:

- Lane b of stage 2 branched from `wave/08` at 7c0821c before stage 1 froze (W8-10).
- Lane b took #176 from aa2c301 as `wave/08-s3b` before stage 2 froze, and merged after it (W8-32).
- Stage 3 split: lane a's #175 entered `wave/08` beside lane b's #176, and lane a went on as `wave/08-s4a` while lane b finished #163 and #164 (W8-44). Lane b of stage 4 branched from `master` after #181 (W8-48).
- Lane b of stage 6 ran a second part, `s6b2`, for the user's `form-tear` b, so the stage's pull request closed #146 (W8-97).
- Stage 8 held one lane, and its pull request came from the lane branch `wave/08-s8a` (W8-145).
- Stage 9's planner read in `-wb` at fc82292 while stage 8's runs waited; lane a's builders then worked in `-wa` on `wave/08-s9a` (W8-137).
- Stage 9 grew a second lane after `issue-trap` a: lane b ran #189 in `-wb` on `wave/08-s9b` from d1812fa, and the stage's pull request waited for both lanes (W8-148).

The working files sit under `.waves/08/` (gitignored); this booking keeps what lasts.

## Goal

Wave 7's gate set cut A (`wave8-cut` a): doubles on both games, with the rests as fixes. Lane b takes Gen 3: the battle script reads doubles (#157), doubles play on Gen 3 (#160), the failing replays (#163), the small fixes (#164), the words and the late dump (#165), checks under load (#166), VGC and Champions formats (#168), then the move looks, the missing lines and the pop-ups that wait (#146, #171, #172). Lane a takes Black 2: the guards for the public log (#158), Zoroark and the server's order (#159), more backgrounds and the far trainer (#161), Gen 1 to 4 (#162), doubles (#167), the spike on borrowed slots (#169) and the Gen 5 words (#170). The user's note on `looks-w7`, "even more backgrounds", went into #161.

On 04.12.2026 the user asked to play a real battle on Showdown in Black 2 (W8-19). Live play became milestone 7's issues #175 to #178 and later #185, and the user put #162's rest, #167 and #169 after it (`live-issues` a, W8-24). On 10.12.2026 the user answered `issue-trap` a: the module trap on Phantom Force's and Shadow Force's hit became #189 and stage 9's lane b (W8-148). The user's rule of 25.11.2026 held for the whole wave: stage pull requests merge without a question once review, fixes, the local check and CI are done, and the integrator asks the user on how to go on and shows results (W6-70).

## Delivered

### S1, lane b: the battle script reads doubles (#157)

- An event that names a Pokémon in place names its position. A spread move names each target, a move at an ally names the ally, and `|swap|` has a rule. The refusal of doubles moved from `src/script/build.ts` into each game backend, so the visitor reads the same line as before. Triples, multi battles and free-for-alls stay refused in the battle script.
- A team member keeps its index when Illusion shows it twice (W8-7). Emerald showed Terrakion for Toxicroak and the other way round in `smogtours-gen5ou-996395`; it shows the right Pokémon now.
- Two VGC test replays joined in `test/fixtures/replays/doubles/`, which no page read until #160.

### S1, lane a: guards on the public log, and Zoroark in Black 2 (#158, #159)

- #158: the derivation check reads byte writes, and `AdapterNumbers` goes under the fixtures' and the literals' checks. A spec reads every error of `src/gen5/` and fails on one that prints a number of the game. The generator compares each form record with @pkmn's forme at its place, and `scripts/gen5-hand-lists-real.test.ts` holds the backend's hand lists to pokebw2's handler tables by name.
- #159: a Zoroark that faints under its disguise no longer stops the build, and a Zoroark sent in under its own name shows as itself. Heal Bell's cure on the bench, Red Card, the release after a charge turn, Pursuit on a switch and Dry Skin play as their handlers send them, and a doll's degree follows a type change before the hit.

### S2, lane b: doubles play on Gen 3 (#160)

- A VGC replay plays from the send-outs to the last line. One throw sends out both Pokémon of a side; a spread move plays one animation, its hits, then its targets' HP bars together, and each target's own lines follow.
- The stream moves to version 9 with four positions, and the new op TOGETHER plays several hits or bars at once. Two VGC replays of Gen 5 and Gen 9 join the viewer's examples, and the team list and the panel hold a double.
- Singles replays with Frisk, Fling, Red Card, Tailwind or Wide Guard print those lines as the game does; no other singles stream changes but for its version.

### S2, lane a: every battle background Black 2 holds, and the far trainer (#161, #162's first step)

- A replay plays on one of 81 backgrounds in 32 places, 46 of them film sets of Pokéstar Studios (W8-28, W8-34). The replay's ID picks the place, then one of its looks. `docs/gen5-backend.md` names each background and gives a reason for each picture left out.
- A reconnect line that names no avatar keeps the one before, in both games, and an avatar with no match lists a row under "Not shown in the game" (W8-35).
- #162's first step: Rest, Belly Drum, Thief, Trace, confusion, the Lum Berry, the stat berries and Heal Bell's cure play in Black 2.

### S3, lane a: a pick in Black 2's own menus (#175)

- `src/gen5/menu.ts` opens the game's turn menu, the party list after a faint and the list after U-turn, reads the pick back, sets each move's PP, prints a refused pick's reason and closes an open menu from outside. The Gen 5 page sets melonDS's touch mode to Touch (W8-43).

### S3, lane b: a running battle, and more replays in Emerald (#176, #163, #164)

- #176: the battle script builds from either player's side, and `src/live/` follows a running battle message by message and answers each request with Showdown's ID, or names why a choice is locked. Chat and the lines only a live room adds drop with a reason.
- #163: the battle script follows a disguised Zoroark that fainted under another name, a cure that names a benched Pokémon, and National Dex Pokémon the log's generation lacks. Of 1,796 fetched public logs Emerald refused 75; now 41 (W8-39, W8-41, W8-46).
- #164: Trace, Mold Breaker, Teravolt and Turboblaze print the game's lines in their pop-ups; Dragon Darts empties the box before its second hit; Focus Band hangs on as Focus Sash does; a heal whose HP shows no status clears the icon; TURN ends a Z-Move's gimmick that no MOVE ended.

### S4, lane a: Black 2 plays a battle as it arrives, through the add-on (#177, part of #178)

- #177: the player's party comes from Showdown's request, with the IVs, EVs and nature that give its stats, so the party list and the HP box show real HP (the user's `live-hp` a). The backend checks at each message that no block Black 2 played changes, and live play refuses by name before the start for what it cannot play (W8-56).
- #178: a user script for Violentmonkey hooks the Showdown client's own `receive` and `send`, old and new, and talks to the Gen 5 page through the script manager's storage (the user's `live-login` c). Nothing leaves the Showdown tab before "Join my battle", and the add-on sends a move or a switch, once per press. The Gen 5 page serves at `/live/`. A practice battle runs against a random player on a pinned local Showdown server behind a guard that refuses every host off the machine. ADR 0010 records the way.

### S4, lane b: plain words, steadier checks, VGC and Champions on Gen 3 (#165, #166, #168)

- #165: `src/script/details.ts` holds the words of every "Not shown" detail; errors name their log line counted from 1; Emerald's fallback lines print an effect's name where they printed its ID (W8-54). The page refuses a file of the wrong size before it reads a byte, and Restart after a wrong pick plays the dump that passed (W8-55).
- #166: the pace gate takes out the game worker's own wait for a core, read from `/proc` in the same window; the pause test counts dry spells by the ring's fill; the layer specs take a 30 s limit; `rom:shots` empties only its own folders.
- #168: Champions' tier 2 effectiveness prints the expansion's own lines; the team list shows open team sheets; two test replays join (Gen 9 VGC Reg I and Champions Reg M-C). A team member keeps the species of its first switch-in, so a Mega that lives to the end Mega Evolves in battle (W8-59).

### S5, lane a: the add-on follows your battle with no reload (part of #178)

- The add-on runs on every page of Showdown's client, and `src/live/follow.ts` decides which battle a tab follows. When the tab that holds the battle closes, another tab of the same battle takes over (the user's `live-reload` b, W8-73, W8-74). ADR 0011 replaces ADR 0010's battle pages and reload.

### S5, lane b: terrains, Illusion and the game's lines in Emerald (#171, #172, part of #146)

- The stream moves to version 10 with `PRINT_WAIT`, `TERRAIN` and `ILLUSION_OFF`; PAUSE takes a pop-up lead, FORM_CHANGE a look and a lasting flag.
- #146: the four terrains fade their backgrounds in and out; Illusion's end morphs the sprite in place; Sky Drop lifts both Pokémon; Attract shows its hearts each turn; a move may target a place a faint or a withdraw left empty (W8-81).
- #171: a census of 660 Gen 7 and Gen 8 singles logs, and the game's lines for Battle Bond, Ash-Greninja's change and Magma Storm, Trick Room, Gravity, Magic Room, Wonder Room, the Z effects, the G-Max side effects and Hadron Engine. Lasting form changes keep their form when the Pokémon comes back.
- #172: each named pop-up waits as its script does, its lead counted from the pinned script by a spec.

### S6, lane a: the game's mixed grounds, the disc as an option, Set style (#179, #182, part of #178)

- #179: 40 of the game's own mixes join, a zone's backdrop over another of its grounds; ten snow mixes outside winter stay out by their frames (W8-91). A place keeps its share of the replays.
- #182: a box on the Gen 5 page hides the pale disc under the Pokémon in every film set, from the next replay or battle (`disc-bg` b, `disc-floor` b).
- Live play: the direct entry writes Set style, so the game offers no switch after a foe faints (the user's `tryout-black2` note, W8-99).

### S6, lane b: Black 2's lists in plain words, and a whole health box (#170, #146)

- #170: the backend's "Not shown" rows take their words from the shared table, and every error of seven modules names its line counted from 1.
- #146: the user chose to fix the torn first frame after a form change (`form-tear` b). The mGBA build hides the health box for one frame and redraws it hidden; the WebAssembly module draws each frame in one go and redraws in place (W8-101). #146 closed.
- #56, #57 and #58 passed the user's checks on the PC, and phones left the scope (W8-98, W8-100).

### S7, lane a: the sequences of Gen 1 to 4 replays in Black 2 (#162)

- Perish Song, Mean Look, Block, Spider Web, Destiny Bond, multi-hit moves, a move Sleep Talk calls, Leech Seed, Wish, Wrap, Encore and Taunt play as pokebw2's server sends them. No Gen 1 to 5 test replay lists an `unplayed` row but the double's Bullet Seed.
- `smogtours-gen5ou-996006` joins the test replays with Teravolt. The moment script gains the hand scenes `absorbs` and `conditions`.

### S7, lane b: double battles in Black 2 (#167)

- The backend writes a double's blocks by position. Spread moves, a move at an ally and Helping Hand play; both near boxes hide their HP numbers; the forfeit and the winner show in a double's window. The picker offers `gen5vgc2013-2715845058` after the singles.
- A log with Ally Switch, or with a disguised Zoroark sent in beside the Pokémon it copies, is refused by name. Of 156 public Gen 5 doubles replays, 154 build.

### S8, lane a: Showdown's own client on the build machine (part of #185)

- `node scripts/live-client.ts --fetch` fetches smogon/pokemon-showdown-client at a pinned commit, checks its tar by hash, applies a counted edit list of seven rules and builds the client under the guard. `node scripts/gen5-serve.ts --built --live` serves the old client and the new one, with a login stand-in that signs a chosen name and knows no accounts.
- The client is under the AGPL-3.0, and its server answers `/licences.html` with both source archives, the edit list and the licence texts (W8-133 D3).
- After a reload the add-on rejoins a battle the client joined before its name or before the hook (W8-135, W8-140), only under a press that took no other battle (W8-143). The practice run takes `--client stand-in|old|new`.
- #185 stays open at Gate until the user's own battle in the served client, its fourth criterion (`check-185`, W8-144).

### S9, lane a: newer formats in Black 2, a spike on borrowed slots (#169)

- The count: `node scripts/gen5-newer.ts <folder>` counts what a Gen 6 to 9 replay holds that Gen 5 lacks: species, moves, abilities, items, mechanics, and newer species whose shown name passes the game's nickname room. Over the five newest public replays of each of gen6ou to gen9ou, fetched on 09.12.2026 with their IDs kept, 0 of 20 hold Gen 5 content alone, and 14 hold a Mega Evolution, a Z-Move or a Terastallization. Megas lead the mechanics (10 replays), Tera follows (4); 7 newer species in 8 replays pass the nickname room (W8-151).
- One rule for the shown name: `shownMembers` in `src/gen5/backend/teams.ts` gives a party member the name the game shows, and both the party and the count call it. `scripts/replay-metadata.ts` holds a replay's upload day and the players' mask for the newer count and both censuses (W8-151, W8-154).
- The probe, outside the tree: it borrowed the far lead's slot in one battle for Kingambit, Kowtow Cleave, Supreme Overlord and Heavy-Duty Boots. Route R writes the emulator's copy of the cartridge in memory: our test pattern in our colours stands where Darmanitan stood, and the ability and the item show their borrowed names; the move keeps its old name, since its line comes from a per-move message file the probe left alone. Route M writes main RAM alone: the pattern's shape in Darmanitan's colours, the ability drawn in the game's own small font, the move and the item through #118's text box (W8-147).
- The write-up, `docs/gen5-newer.md`: a verdict per kind and route, what a newer format needs, the options a to c and the recommendation c. Newer formats stay with Emerald, which plays their Megas, Z-Moves, Dynamax and Tera in the game's own looks, and a Gen 5 expansion (milestone 8) comes later. `GLOSSARY.md` gains "Borrowed slot", `docs/plan.md` milestone 6's line gives the result, and `AGENTS.md` lists the counter (W8-149). #169 closed with #190; its options and ADR 0007's question went to the gate as `borrowed-slots`, which took c.

### S9, lane b: the Emerald viewer plays through Phantom Force and Shadow Force (#189)

- The WebAssembly module trapped with "memory access out of bounds" on the hit of Phantom Force and Shadow Force, on `master` too and since wave 5: 11 of 147 Gen 8 OU census logs, no shipped replay (W8-103, W8-104). Patch 0012 skips a song number past the song table in the module's three song calls, under `IRV_WASM` alone, so the ROM keeps its hash (W8-152).
- A hand stream, `two-turn`, plays Phantom Force's charge and hit, then Shadow Force from the far side, in `rom:shots` and `wasm:run`. `docs/wasm-spike.md` lists the patch among the overlay's ten.
- After the user's `issue-trap` a on 10.12.2026 the integrator filed it, and #190 closed it.

### Issues that stay open

- #178 (the Gen 5 page joins your battle on Showdown): every step is built. Open: the user's own Gen 5 OU battle against a friend on Showdown's public server (`tryout-public`). #178 closes once that passes, with its practice battle on a phone named out of scope by the user's rule of 07.12.2026 (W8-98, `close-178`). The user's try-out on the PC passed with the new client (`tryout-live`, W8-67).
- #185 (Showdown's own client): at Gate until `check-185` (W8-144).
- #49 parked since 07.12.2026, its trigger the user bringing phones back into scope (W8-98). #145, #147 and #29 stay parked.

## Evidence

The merge checks of stages 1, 2, 4, 5, 6, 8 and 9 ran in a checkout that holds no copy of the pinned expansion, so the specs that read it skipped there; each lane b check ran them, and an exit of 0 shows that each of `src/script/`, `src/gen3/`, `src/gen5/` and `src/patch/` stayed at 90 % or more. Every step ran its red specs before its code but two booked cases (one step of #178 in S4, with three e2e checks that never ran red, and 4fb923c in S8) and its check before its push. CI ran green on every push of the lane branches but two: 492c28a in stage 1, the merge of `wave/08` into lane a, where a spec sent in a Pokémon that stood in place and a commit on top fixed it, and 21260e9 (W8-102). GitHub started no run for one more push (W8-119). The browser tests and every engine run ran on the build machine alone. On the 34 lane pushes of stages 6 to 8 that CI ran, its check job took 162 to 276 s and the pokebw2 step 2 to 4 s, inside #158's 30 s rule.

- S1, lane b: a census of 396 public doubles logs with 0 unknown lines; 27 of 27 singles snapshots byte-equal; 2 of 1,387 logs named wrong Pokémon before 157-R and 0 after (W8-7); `smogtours-gen5ou-996395` to END in mGBA, 887 of 887 ops with each of 44 send-ins right (W8-8); its check 5,917 passed, 13 skipped. Review: 12 Confirmed, 2 Wrong, 0 Unclear (W8-8).
- S1, lane a: CI's job 151 to 183 s, the pokebw2 step 3 s against 2 to 3 s in the five runs before (W8-5, W8-16); the errors' check caught 19 of 21 mutants (W8-9); the census replay 159 of 159 blocks in 68 minutes and a run of `gen5ou-2718717830` with 981 of 981 marks equal to wave 7's (W8-16); 421 fetched replays and 350 simulated Zoroark battles with no wrong species, HP or status (W8-17). Reviews: #158 14 Confirmed, 2 Wrong, 4 Unclear (W8-6); #159 18 Confirmed, 2 Wrong, 2 Unclear (W8-17).
- S1, the stage: the check 419 files, 5,776 passed, 282 skipped; the browser suite 35 of 36, the pace test passing alone; `rom:shots` 48 of 48.
- S2, lane b: 357 of 357 public doubles logs build (W8-11, W8-14); "Not shown" rows over them 704 to 416 (W8-15); 296 of 296 ROM tests after the fix round (W8-23); lane end 2 with 50 of 50 streams in mGBA and the module and no frame apart from the baseline (W8-30); a pace failure measured in turns with the base, four runs, the base failing one (W8-31); its check 6,195 tests. Review: 14 Confirmed, 1 Wrong, 2 Unclear (W8-21).
- S2, lane a: 36 openings in 40 minutes from a state at the park (W8-22); the film-set trial 59 of 59 blocks (W8-28); 27 of 29 Gen 3 snapshots and 10 of 15 Gen 5 replays gain the avatar row, no stream or block moved (W8-35). Review: 3 Wrong, 2 Unclear, none blocking (W8-37).
- S2, the stage: the check 432 files, 6,019 passed, 298 skipped, and 319 expansion specs on the merged stage; the browser suite 39 of 39 after reruns; whole Black 2 battles on the two heaviest film sets, 59 of 59 and 107 of 107 blocks (W8-37, W8-40).
- S3, lane a: 9 of 9 choices read back in one whole run, 6 by touch; its check 6,055 passed. Review: 24 Confirmed, 2 Wrong, 3 Unclear (W8-43).
- S3, lane b: refusals over 1,796 public logs 75 to 41 and over 144 simulated 61 to 10 (W8-41, W8-46); the lane end's module run over 50 streams, every frame equal to the baseline (W8-47). Reviews: #176 1 blocking, 6 other, 2 Unclear (W8-38); #163 and #164 26 Confirmed, 2 Wrong, 1 Unclear (W8-46).
- S3, the stage: the check with the expansion 449 files, 6,635 passed, 28 skipped, after ten Gen 5 spec files failed on a stale copy of pokebw2's numbers; `rom:check` 299 of 299; the browser suite 39 of 39.
- S4, lane a: the simulated live run 55 minutes, 24 turns, 31 menus, both parties right at 29 of 29 checks (W8-63); both Gen 5 OU replays 59 of 59 and 78 of 78; the practice run 52 minutes, 21 turns, parties right at 26 of 26 menus, the guard refusing the server's two hosts and nothing else; the live browser files 19 of 19. Reviews: #177 4 Wrong, 2 of them blocking, 2 Unclear; its re-review clean with five loose ends (W8-72); #178 9 Wrong, 1 blocking, 1 Unclear (W8-70).
- S4, lane b: its check 6,878 passed, 30 skipped; `rom:check` 301 of 301; the browser suite 42 of 43, a fast window passing alone (W8-59). Reviews: #165 and #166 22 Confirmed, 3 Wrong, 9 Unclear (W8-57); #168 21 Confirmed, 6 Wrong, 6 Unclear (W8-58). Tester: every changed scene works on both pages (W8-55, W8-62).
- S4, the stage: the check 480 files, 6,846 passed, 324 skipped; the browser suite 62 passed, 1 skipped, in 10.7 minutes (W8-77).
- S5, lane a: the live browser files 22 of 22, the practice battle whole with each client and no reload (41 and 28 turns); 14 of 14 client anchors. Review: nothing blocking, six points (W8-79).
- S5, lane b: its check 7,123 passed, 30 skipped; `rom:check` 346 of 346; `rom:shots` 52 of 52; in the module 26 streams equal the old baseline, and each of the other 26 differs from an op the lane changed; the browser suite 43 of 44 (W8-80). Review: nothing blocking, seven points; tester: nothing broken (W8-82).
- S5, the stage: the check 500 files, 7,034 passed, 406 skipped; the browser suite 64 passed, 2 skipped, after a first run on the checkout's version 9 build failed eight stream tests (W8-83).
- S6, lane a: 50 of 50 mixes to the action menu and a whole replay on `route_19_water`, 59 of 59 blocks (W8-91); 46 of 46 film sets with and without the disc (W8-96); a Set style practice run matched every menu to turn 18 (W8-105); its check 7,084 passed. Review: 3 Wrong, 1 Unclear, none blocking. Tester: 0 broken, six findings older than the lane (W8-106).
- S6, lane b: over 257 census logs no row or error moved but the words (W8-92); its check 7,465 passed; `rom:check` 347 of 347 (W8-103). Reviews: #170 nothing blocking (W8-89); the form fix 0 blockers (W8-101). Tester: eight points fixed after the change (W8-90).
- S6, the stage: the check in `-wa` at 5fb0855 507 files, 7,129 passed, 406 skipped, lines 95.58 %, branches 94.43 %; the browser suite 68 of 68 in 13.3 minutes (W8-107, W8-108).
- S7, lane a: Gen 4 52 of 52, Gen 3 68 of 68, Gen 1 92 of 92 and Gen 2 113 of 113 blocks, Gen 2 on its third try (W8-122, W8-126); `smogtours-gen5ou-996006` 38 of 38; the scenes `absorbs` 30 of 30 and `conditions` 62 of 62 (W8-120); its check 7,285 passed. Review: 14 Confirmed, 6 Wrong, 5 Unclear (W8-123).
- S7, lane b: the double whole, 27 of 27 blocks in 18.2 minutes (W8-116); both Gen 5 OU replays at the head and the base, 981 of 981 and 1,197 of 1,197 marks; 29 looks in a double (W8-124); its check 7,593 passed. Review: 5 Wrong, 4 Unclear (W8-125).
- S7, the stage: the check 526 files, 7,759 passed, 30 skipped, lines 95.75 %, branches 94.51 %, `bw2.json` at version 16 (W8-128); the merged whole runs 27 of 27, 59 of 59 and 78 of 78 with every mark equal (W8-129); the browser suite 65 passed, 2 skipped, the late-dump sound check failing in both trees alike (W8-130). Tester: 0 broken (W8-131).
- S8, lane a: the client fetch and build in 5:25 (W8-134); `practice-new-4` 32 turns, 38 menus, parties right at all 38, every scene (W8-141); `practice-old-8` 33 turns, 39 menus, parties right at all 39, one miss of two taps (W8-144); the reload probe with the real new client, the e2e and the check on c78bc57 (W8-143); the check 531 files, 7,514 passed. Review: 1 blocker, 3 to fix, 9 nits, 1 Unclear (W8-142).
- S9, lane a: the count over 20 replays, all built, nothing on stderr; the rerun after the review moved the nickname room's figure from 12 species in 8 replays to 7 in 8 by the name the game shows, and stayed byte-equal once the count called `shownMembers` (W8-151, W8-154); the probe's four runs, two a route with one retry each, every request local, and nine frames the integrator checked against the builder's table (W8-147); its checks 7,524, 7,525 and 7,530 passed; CI green on b1a0347 and 9bbb149 (W8-146, W8-150). Review: 24 Confirmed, 6 Wrong, 2 Unclear; option c's Emerald claim and the counts of 14 and 0 of 20 held (W8-150).
- S9, lane b: red, `wasm:run -- two-turn` trapped after 1,476 frames while mGBA played its 29 of 29 ops to the end; green, the module played 29 of 29 ops and stopped after 2,930 frames, the ROM's SHA-256 unchanged; the A/B 54 of 54, the 53 old streams equal to the baseline on all 1,599,831 frames; `gen8ou-2719001833` in Node trapped at frame 18,190 before and reached END at frame 60,097 after, 815 of 815 ops; its check 7,906 passed, 30 skipped; CI green on 9eaf6cc (W8-152, W8-153). Review: 21 Confirmed, 2 Wrong, 3 met with a gap (W8-153). Tester: the same replay in the Emerald page to END at frame 60,097, 815 of 815 instructions, no console or page error and no request off the machine (W8-155).
- S9, the stage: the check on the merged tree 535 files, 7,536 tests, 406 skipped, exit 0; CI green on the push of `wave/08`, the push of `wave/08-s9` and the pull request (W8-155).

## Decided without the user

Each entry gives the scene, the choice and what a reversal costs, and the options where the choice had more than one; "by recommendation" means the planner's or reviewer's recommended option, with options and reversals in the plan or review. 110 entries hold a choice, the last four taken at the gate; records with no choice and the user's answers sit at the end.

### Before the stages

- W8-2 #161's reconnect fault sits in `src/gen3/translate/intro.ts`, a lane b file. (a) lane a takes that file by grant, (b) lane b fixes it in its batch. Chosen (a): the trainer rule is one rule on both backends. #165's shared word table goes to its planner; #172 sits with #146, since both step the stream version. Reversal: the order of two edits.

### S1

- W8-3 #158 and #159's plan, D1 to D6 and D8 to D11 by recommendation. D7, the census log that fails today: (a) `test/fixtures/gen5-census/`, read by its spec alone, (b) `test/fixtures/replays/`, lane b's, which about 30 specs read. Chosen (a). D12, #159's Natural Cure frame, which Black 2 changes once the box is off screen: (a) frames of the box leaving and the Pokémon back, (b) not met, (c) cure before the recall against the server's order. Chosen (a), with #159's text changed. Reversal: move one file; the text.
- W8-4 #157's plan, D1 to D4 by recommendation, the doubles replays in their own folder. O1, new event kinds fail the Gen 5 table: (a) three `unplayed` rows by grant, (b) no new kinds. Chosen (a). O2, lane b's edits in three files outside its list: granted. Reversal: three rows; those files.
- W8-5 p7-1's diagnosis was wrong: @pkmn/client shifts team indices when a disguised double faints, in both games. Who fixes it: (a) lane b in `src/script/` before 157-4, lane a builds on it, (b) lane a by grant beside lane b's edits. Chosen (a). Reversal: the order of two steps.
- W8-6 Review of #158. (a) one fix round after p7-1a, (b) merge and file the rest. Chosen (a): W1, W2 and U4; U1 the integrator's CI timing. Reversal: three small edits.
- W8-7 A disguise beside the Pokémon it copies: (a) both share one team index, each in its own position, (b) a seventh member. Chosen (a); #160 and #167 meet one member in two places. Reversal: the rule in `src/script/client.ts`.
- W8-8 Review of #157, W2: a double the battle script cannot follow gives the visitor the log-line message (0 of 396 logs). (a) leave it, since #160 ends the refusal, (b) catch it and refuse as a double. Chosen (a). Reversal: one catch.
- W8-10 Lane b starts stage 2's #160 from 7c0821c while lane a runs: (a) now, (b) after the stage closes. Chosen (a); the stage 1 branch freezes before any stage 2 merge. Reversal: none needed.
- W8-12 A revealed Zoroark that switches out alive for the Pokémon it posed as stays refused. (a) fix it in #159 as p7-1c, (b) a rest. Chosen (a): a common play. Reversal: one rule.
- W8-17 Review of #159, U1: a foe's move at a disguised Zoroark that fainted on entry (17 of 250 simulated battles). (a) fix here, (b) a rest. Chosen (a). Reversal: one rule.

### S2

- W8-11 #160's plan, D1 to D12 by recommendation: version 9 with four positions, TOGETHER, a doubles list beside `TEST_REPLAYS`. O1 `intro.ts`: (a) lane a edits it after 160-4 merges, (b) lane b fixes it; chosen (a), else (b). O2 one op number left for #146 and #172; O3 Trick Room stays with #171; O4 the lane merges whole. Reversal: the order of two edits.
- W8-18 #161 and #162's plan by recommendation: B1 all 36 backgrounds, B2 one flat list, B3 to B8; T1 the last avatar named counts on both backends, T2 numeric avatars listed, T3 no row without an avatar; G1 to G4. B1 moves most replays' background, and T2 adds a row to many. Reversal: as in the plan.
- W8-20 Live play's plan: its integrator table (`src/live/`, the pinned local server, `@pkmn/sim` for specs) by recommendation once the issues are filed. Reversal: the table.
- W8-21 #160's review and lane end 1. (a) one fix round for W1, U1, U2 and the outro's health box, since the ROM builds again anyway, (b) the two faults seen, U1 and U2 rests. Chosen (a), with "Lv. 50" on one line. Reversal: a commit each.
- W8-22 161-3. `brush_2` left out for a hole in the floor; the four White Treehollow colours: (a) all four, (b) one. Chosen (a), with `looks-bg` on the page. Reversal: the list, and the test replays' backgrounds move.
- W8-24 After the live play answers, lane a's order: 162-1, #175, then 161-4 and 162-5 once #160 merges; #162's rest and #167 after live play. Reversal: the order.
- W8-25 #178 planned anew for the add-on, D1 to D9 by recommendation: a Violentmonkey user script, the manager's storage, the client's `receive` and `send`, battle pages alone with one reload, a local server with no login, ADR 0010, no public offer. Reversal: as in the plan.
- W8-26 More backgrounds by recommendation: P1 try the film sets, P2 every look that plays whole, W the ID picks the place then its look, P3 the gym's floor, P4 other combinations out. Reversal: as in the plan.
- W8-27 The rest of #162 follows live play; the film sets' trial runs now. Reversal: the order.
- W8-28 After the trial: (a) all looks that play whole join, (b) one look per set. Chosen (a): the user asked for more twice. Reversal: the list.
- W8-34 The gym's floor draws a pale disc in every film set but the harbour. (a) keep it, (b) two writes to hide it, untried. Chosen (a) after the integrator looked at all 54 frames, with `disc-bg` on the page. Reversal: a step of its own.
- W8-35 161-4: numeric avatars list now (T2 a); names through @pkmn/img stay a rest. Reversal: the row's kind.

### S3

- W8-33 #176's plan by recommendation: chat and clock lines stay out of the log, the request comes after its part, doubles get a reason, simulated teams from `@pkmn/data`. Reversal: as in the plan.
- W8-36 #175's plan by recommendation: one run per update, a pure `src/gen5/menu.ts`, PP by subtraction, a refused pick in our own text, a close through the client's time limit. Reversal: as in the plan.
- W8-39 #163 and #164's plan, D1 to D9 by recommendation. Two causes outside #163's text join it: a species the log's generation lacks (14 public logs) and Z-Power after a spread move (4 of 150). Reversal: one argument and one rule.
- W8-41 A target with no slot that names no member seen goes to its side's last Pokémon to faint, with or without `[notarget]`, against the plan's `[notarget]`-only rule. Cost: a misspelled name finds that Pokémon in place of an error; the server writes none. Reversal: one condition in `targetOf`.
- W8-42 The heal rule that clears a status icon runs on every heal whose HP line shows no status while the icon knows one, not only on heals by a move (6 simulated logs, no public one). Reversal: one condition in `hp.ts` and a spec.
- W8-43 #175's spike: runs 5 to 7 as one whole run; melonDS's touch mode Touch on the Gen 5 page; the near party at level 100 with real max HP. Reversal: the run split; one line in `pacing.ts`; one function.
- W8-44 Stage 3 splits: `wave/08` takes lane a at 99a2176 (#175) and lane b at e8ba816 (#176); lane a goes on as `wave/08-s4a`, lane b stays until #163 and #164 pass review. Reversal: lane a waits for lane b's end.

### S4

- W8-45 #178's first steps, D1 to D15 by recommendation: lane a may touch `src/live/`, `src/web/addon/`, `src/web/practice/` and `e2e/`; the add-on refuses a choice for any request but the open one; the practice battle is Gen 5 Random Battle on a pinned local server; the script runs on the practice pages alone during L4-2. Reversal: as in the plan.
- W8-49 A second battle in the same Showdown tab would refuse its first choice as a repeat. The Showdown half starts its count anew at each join. Reversal: one line.
- W8-50 #165, #166 and #168's plan by recommendation. D1 the words in `src/script/details.ts`; reversal about 90 minutes. D2 the page refuses a file whose size is not the base ROM's before reading, the size joining the SHA1 in `rom/gen3/build.json`, the cartridge's size and no size of the user's files; reversal one field. D3 the pace reference is the worker's run-queue wait from `/proc`. D4 the pause test by the ring's fill. D5 two other VGC and Champions test replays than the issue names. D6 to D10 as planned, `@pkmn/sets` a new dependency, `eslint.config.js` merged by hand.
- W8-51 The pinned server refuses chat from guests, so a spec of the server's real framing cannot run with guests. Chosen: the local server's players sign in at each start with a key made in memory, its public half in the run's config, the private half never on disk, with no account on Showdown's servers. Not taken: recorded frames through the stand-in. Reversal: about an hour.
- W8-52 165-2 left raw IDs in the game's text box ("is under quarkdrivespe!"). (a) one more step, 165-4, puts them through the same table, red first, with a census, (b) a rest. Chosen (a). Reversal: one call.
- W8-53 After `disc-bg` b: without the option the film sets keep the disc as the game draws it; the option hides it for the whole page, and the page remembers it. Reversal: the default, one line.
- W8-55 The tester found Restart after a wrong pick doing nothing on the WebAssembly page, on `master` too. (a) step 165-5, red first, (b) an issue for the gate. Chosen (a). Reversal: one branch.
- W8-56 #177's plan by recommendation: D2 the player's IVs, EVs and nature solved from the request; D3 `scaleHp` takes a scale, granted to lane a; D4 a team member below level 100 stops live play before the start; D5 a Zoroark in the player's own team stops it; D6 to D14 as planned, D13 `wave/08` into lane a first. Reversal: one module or one step each.
- W8-57 Review of #165 and #166: W1 no pass past half a window excused; W2 dry spells against the ring's fill at Play; W3 #166's criterion 3 holds while the excused wait stays under about 5 % of the window, booked with a spec at the edge; U2 the game's own fallback text changes with the page's words, a departure from #165's "Leaves out"; U3 to U5 and U9 fixed; U1 to #170. Reversal: one bound, one comparison, one rule.
- W8-58 Review of #168: the real sheets join the script snapshots; one indicator check for the ROM tests; the glossary's open team sheet; kept: a sheet pairs with Team Preview by order. Reversal: one field.
- W8-59 A Mega that lives to the end left its ball Mega Evolved. (a) a small fix in lane b, test first, (b) an issue. Chosen (a): a team member keeps the species of its first switch-in. A lasting change the game cannot play shows the first species and lists under "Not shown"; not taken, the end forme for those. 335 public and 29 simulated streams move. Reversal: one rule each.
- W8-60 The fast pace window stays on the strict bound below 1.05; an excuse by raw wait would pass a page fast by its own code. Reversal: one branch in `judgePace`.
- W8-62 Lane b's tester: "Mega Raichu" without the "Y" stays, the expansion's own name; a replay picked mid-run shows its team list at once while the old run plays on. Not taken: an override of the game's name; the panel held until Start. Reversal: one name table; the panel's update moves to Start.
- W8-63 #177's criterion 5 rests on a Node probe: both replays write the same teams, parties, blocks and orders before and after; the old marks predate #161's last table. Not taken: two runs of about 25 minutes. Each refusal of Showdown prints, the same text twice included. Reversal: those two runs; the text compare.
- W8-64 #178's last steps by recommendation: D1 the page at `/live/`; D2 Gen 5 OU practice with two sample teams; D3 two status lines; D5 a battle met after turn 1 refused; D6 six against six; D7 a hand-run client check, no scheduled CI; D9 to D13 as planned, "the build machine" in tracked text. Reversal: as in the plan.
- W8-65 L4-3c starts before the user's first try-out ends, with its own output folders and a copy of the Showdown checkout, checked by hash. Not taken: hold lane a. Reversal: none.
- W8-69 The stage 4 pull request: (a) "Part of #178", (b) hold it for the try-out, (c) close #178 and track the checks elsewhere. Chosen (a). Reversal: a comment and a closed issue.
- W8-70 Reviews of #177 and #178: (a) fix every finding before the merge, in round A (#178) then B (#177), (b) the blocking ones, (c) merge and fix in stage 5. Chosen (a): the user's battle comes next. Reversal: none needed.
- W8-72 The re-review of round B found five loose ends, among them a stale menu on a forfeit mid-round. (a) round C before the pull request, (b) rests. Chosen (a). Reversal: about an hour.

### S5

- W8-61 #146, #171 and #172's plan by recommendation: one version bump to 10; `pause 5` as a wait name; PAUSE gains `lead`; PRINT_WAIT a new op; ops from 0x20 free by rule; TERRAIN plus ANIM; MOVE's target alone may name an empty place; ILLUSION_OFF if the engine shows the morph; the census per generation; D13 #171 plays the lasting formes; D14 two alike in Team Preview refused by name; D15 FORM_CHANGE gains `look` and `lasting`. D10 to the user. Reversal: one op or table each.
- W8-68 `src/live/simulated.test.ts` drew two alike Pokémon, and 171-1 refuses that log. (a) the spec draws six different species, (b) live play tells the near side's two apart by its requests, (c) drop the refusal for live play. Chosen (a), with a grant to lane b; the visitor gets a line without the report link. Reversal: (b) as a rest.
- W8-74 Plan 178c by recommendation: J1 a tab follows one battle, (a) one relay, (b) up to four, chosen (a); J2 a closed tab's battle taken over by another tab, chosen (b); J3 the battle's chat drops on the page, chosen (a); J4 a new ADR 0011, chosen (a); D1 to D12 as planned. Reversal: about 45 minutes; one condition; 30 minutes; two status lines.
- W8-76 Protean's pop-up plays after MOVE, where the game plays it first. (a) fix now, (b) a rest. Chosen (b): #172 leaves out pop-ups no rest names, and the fix moves a stream after the baseline. Reversal: a small fix and one baseline.
- W8-78 A reloaded tab whose message list equals the fed one leaves a lost pick unjudged. (a) fix it in this lane, red first, (b) a rest. Chosen (a). Reversal: one condition.
- W8-79 Review of plan 178c's lane: (a) a fix round for the takeover's false lost pick, the `unknown-client` from HTML pages without a client, the docs and a spec, (b) merge and book. Chosen (a). Reversal: about an hour.
- W8-80 Lane b's browser suite failed `wasm-play.spec.ts:161` on pace twice under other sessions' load; the lane changed no pace code. (a) not blocking, a rest, (b) block the lane. Chosen (a). Reversal: a fix step on the pace gate.
- W8-81 MOVE may target a place whose battler left by WITHDRAW as well as by FAINT, where the plan said "fainted". (a) keep the wider rule with a test on each side, (b) narrow both checkers. Chosen (a). Reversal: two checks and two tests.
- W8-82 The tester's three points on `master` too: Grassy Terrain's heal line, an "m" that reads as "n", Muddy Water after Water Absorb. (a) rests, (b) fix the heal line in lane b. Chosen (a). Reversal: one small-fix step.

### S6

- W8-84 Stage 6's cut: (a) lane a #179 and #182, lane b #170, the rest later, (b) one lane. Chosen (a): the lanes share few files. Reversal: the stage's cut.
- W8-85 Plan 179-182 by recommendation: J1 mixes in every season the row has, 50 looks; J2 water as the surf terrain alone, the other grounds a rest; J3 the disc option from the next start; J4 its browser test in a new spec. Reversal: drop 21 names; a later step; a live write; move one spec.
- W8-86 179-1 regenerates a file the user's try-out reads. (a) move the try-out to the main checkout now, (b) hold lane a. Chosen (a). Reversal: move it back.
- W8-87 Plan 170 by recommendation: J1 (b) an unplayed row names its cause and its effect where the table has words; J2 (b) the one shared phrase scene moves into `details.ts` by grant; J3 (a) errors count from 1, no rewording. Reversal: one function, one constant, one step.
- W8-88 The tester's three points outside #170: the picker's width at 390 px, empty lines and time stamps in the list, a closing `|player|` line. (a) rests, (b) fix the picker in lane b. Chosen (a). Reversal: a small fix after both lanes merge.
- W8-89 Review of #170: 14 dropped rows of 257 census logs keep developer words from the shared script. (a) a rest, with the criterion held for the fallback rows, (b) widen lane b to four strings. Chosen (a). Reversal: one step.
- W8-90 The tester's after-run, by recommendation: N1 (b) the detail names the game as subject; N2 a hit count reads as the multi-hit lines; N3 a called move reads "a move used through Sleep Talk"; N4 (a) no side in any row. Reversal: words in one table.
- W8-91 Ten snow mixes outside winter draw a grass ring around bare earth. (a) leave them out by their frames, (b) keep them as "snow", (c) another word. Chosen (a), the plan's rule; (c) offered on the page. Reversal: about an hour.
- W8-98 After the user put phones out of scope: the e2e cases at 360 and 390 px that exist stay; new work adds none. Reversal: one commit.
- W8-99 The user's try-out showed Shift style offering a switch Showdown has no choice for. Black 2 plays live battles in Set style, a small fix under #178; the note's second half went to the page as `live-instance`. Reversal: one write.
- W8-101 The form fix. (a) hide the box on both builds, (b) hide in the mGBA build, redraw in place in the module, which never tears, (c) drop the fix. Chosen (b): the user's rule holds on both pages. Reversal: one `#ifdef`.
- W8-104 The module trap's diagnosis: the issue's text by recommendation, test (a) a named stream, fix site (a) a bound on the song number in an overlay patch. Not a blocker, since no shipped replay hits it; `issue-trap` on the page. Reversal: none before the answer.
- W8-105 Set style's practice run showed no switch offer after a faint and no film set with the disc box. (a) both rests, (b) a room option for the run. Chosen (a). Reversal: about an hour.
- W8-107 The merged check in the main checkout failed 38 real Black 2 specs on its stale pokebw2 copy, which the running try-out reads. (a) run it in `-wa` at 5fb0855, (b) update the copy now. Chosen (a). Reversal: none needed.

### S7

- W8-93 Stage 7's cut: #162's rest in lane a, #167 in lane b, both planned while stage 6 ran. (a) plan both now, (b) wait. Chosen (a). Reversal: one lane in place of two.
- W8-94 Plan 167 by recommendation (a): the doubles replay `gen5vgc2013-2715845058`; a side of four holds the members sent in; Ally Switch refused by name; spread moves in the server's order; new marks for both OU replays; 25 risky backgrounds in a double; the moment from near left to far right. Reversal: as in the plan.
- W8-95 Plan 162 by recommendation (a): all 186 unplayed rows; Sleep Talk alone plays as a caller; one hand scene `conditions`; small hunks in the shared files; the status rule unconditional; the picker by specs. Reversal: as in the plan.
- W8-109 167-1's three files outside its list, each kept: the literal check names `BattleSetup`; the report spec's gauge line; the double's real specs in the battle spec. Reversal: one file each.
- W8-110 162-2: the invented text moved to `replay-text.fixtures.ts`, kept; the trapping moves by @pkmn ID, kept; an invented value matching a generated number: (a) a new value, (b) keep. Chosen (a). Reversal: one value.
- W8-111 167-2 copied `placeOf` into `party-state.ts`. (a) move it into a small `src/script` module, (b) keep the copy with a spec. Chosen (a), one rule in one module, by grant. Reversal: one commit.
- W8-113 162-3's check failed on the lint spec's 5 s limit at a load of 8 to 11. (a) push and let CI decide, (b) wait for a quiet machine, (c) raise the limit now. Chosen (a); W8-115 replaced it. Reversal: one rerun.
- W8-114 167-3: the doll's held cause borrowed other words. (a) a grant of one entry in `details.ts`, (b) a rest. Chosen (a). Reversal: one entry.
- W8-115 The lint spec failed each full check under a load of 11 to 12. (a) a 30 s limit for that case in 162-5, (b) push on interleaved timings. Chosen (a). Reversal: one line.
- W8-117 The rule for invented fixture values: a value at or above a bound past the file's small numbers equals no generated number; below it a match with an unrelated field stays a coincidence the guards judge. Reversal: new values for the small offsets.
- W8-119 GitHub started no Actions run for a4193dc. Lane b's lane end starts on the local check, with no empty commit; the lane end's push and the stage pull request run CI. Reversal: none.
- W8-121 Gen 2's whole run crashed Chromium at block 89 of 113. Rerun alone, then `smogtours-gen5ou-996006`, with no code change. Reversal: none.
- W8-122 The rerun crashed at block 112 of 113; cause: swap full and earlyoom's line. A third try with a start bar of 6.5 GB and a memory log. Reversal: none, evidence only.
- W8-123 Review of #162: U1, hand-listed move IDs, a rest to generate them as `stickyHoldMoves`; U2, a multi-hit knock-out with the faint before the count (205 of 212) waits whole as "several hits", listed, a rest. Reversal: a small module; an emulator check.
- W8-125 Review of #167: a gauge fixture on the public lane branch held a few real ordinals of pokebw2 that the guards did not compare. (a) fix forward with invented values, (b) rewrite the pushed branch. Chosen (a). Rest: the fixtures' check reads enum constants and table cells by name. Reversal: a rewrite and a force-push before the stage merged.
- W8-131 earlyoom ended the tester's renderer twice beside another project's checks under a lock of a newer round. The run scripts take that project's newest lock too. A machine-wide lock is the user's call. Reversal: two scripts.
- W8-132 `issue-trap` named stage 7; with stage 7 closed its option a reads "a stage beside #185" and (b) "the next wave", same id. Reversal: one page edit.

### S8

- W8-133 #185's plan by recommendation: D1 (a) a counted edit list before the build; D2 (a) our `action.php` signs a chosen name; D3 (a) a licences page on the client's port, since the AGPL asks a changed program to offer its source; D4 lane a gets `e2e/live-tabs.ts`; D5 to D9 Practice Foe, the first sample team, ports, the stand-in kept, no sprites. Reversal: the edit module; one step each.
- W8-134 185-3's rulings, kept: the login stand-in answers `getteams` with an empty list, refuses a request with no challenge, and keeps the user ID, so the name shows lower case after a reload. Reversal: prefer the old client's name cookie, a rest if the user minds.
- W8-135 After a reload the old client joins its battle as a guest and gets the watcher's log. (a) the add-on leaves and joins again after the name, (b) a client edit, our build only, (c) forbid spectators. Chosen (a): it covers Showdown's public site too. Reversal: the rejoin and its specs.
- W8-136 `practice-new-1` and `-2` lost Chromium to earlyoom beside another project's nightly job. Rerun the new client, then the old one, with 6.5 GB free. Skipping the old one leaves its evidence on an older tree. Reversal: none.
- W8-137 While runs wait: (a) 185-9a docs and #169's planner now, (b) wait. Chosen (a): neither touches the queued run. Reversal: the docs change in 185-9b.
- W8-139 `practice-new-3` stalled after its reload. (a) stop the old client's run and diagnose first, (b) run it as is. Chosen (a): the fix lands in the add-on both clients share. Reversal: none.
- W8-140 The fix of the stall. The page's line "Reload your Showdown tab." for an add-on installed before it: (a) keep, (b) remove. Chosen (a). Reversal: a few lines.
- W8-141 `practice-old-7` froze at turn 31 with EmulatorJS's pause menu, swap full. (a) a machine finding, one more run on the lane's last code, (b) diagnose first. Chosen (a). Reversal: a diagnosis if it freezes again.
- W8-142 Review of stage 8: the blocker, no old-client pass on the code that merges, and three points to fix. (a) fix, then the reload probe, the e2e, the check and `practice-old-8`, (b) both clients' full runs, about 3 hours. Chosen (a). Rests: the licences page's edit record, `scripts/live-serve.ts` at 294 of 300, the guard and a worker's HTTP requests. Reversal: 90 minutes per client.
- W8-143 185-10: a built client with a missing archive or licence text stops live play, the stand-in included. (a) the docs say so, (b) the stand-in starts alone. Chosen (a). Reversal: about an hour.
- W8-144 `practice-old-8` played whole with one miss of two taps after the crash scene, seen in earlier runs too. (a) take it as the old client's pass, the taps a rest, (b) run again, about 85 minutes. Chosen (a). The pull request says "Part of #185" until the user plays. Reversal: one run; nothing.
- W8-146 `issue-trap`'s option a now reads "in stage 9 beside #169", same id. Reversal: one page edit.

### S9

- W8-138 #169's plan by recommendation (a): D1 the Pokémon first; D2 the probe writes the emulator's copy of the cartridge in memory, the dump untouched, and the write-up puts ADR 0007's question to the gate; D3 a test pattern of ours, no sprite; D4 Kingambit, Kowtow Cleave, Supreme Overlord and Heavy-Duty Boots; D5 the five newest public replays per format; D6 the counter committed with a spec; D7 `docs/gen5-newer.md`; D8 the ability's name from the game's font; D9 milestone 6's line. Reversal: as in the plan; adopting D2 is the gate's.
- W8-147 AGENTS.md's project list: (a) one line for the counter, (b) none. Chosen (a). Reversal: one line.
- W8-150 Review of #169's lane: six Wrong, among them the nickname room counted on @pkmn's species name where the game shows the nickname, and two census helpers copied in place of one rule in one module. (a) fix all six before the merge as 169-4, red first for the count, (b) merge and keep them as rests. Chosen (a): a wrong figure in the write-up would reach the gate's question. The review's points that can wait stay as rests in `docs/gen5-newer.md`. Reversal: none needed.
- W8-151 169-4's rerun found 7 newer species in 8 replays past the nickname room, where the review counted 5 in 7; two species pass the room under long nicknames alone, so the rerun stands. The two leftovers of one rule in one module, the count's copy of the backend's shown-name rule and the Gen 3 census's own upload day: (a) fix now as 169-5, while lane b still runs, (b) rests. Chosen (a): the rule is the repository's, and lane b held the stage's pull request anyway. Reversal: none needed.
- W8-152 189-1's rulings, kept: the far side plays Shadow Force, so both sides' hits run the faulty command; patch 0012 is cut against the overlay's copy after 0004 and 0008; the Gen 8 OU replay runs in Node with the module the page loads. A re-export of `replayFile` for an e2e helper fell in the review (W8-153). Reversal: one stream; one patch.
- W8-153 Review of #189: two Wrong, the re-export kept for a test alone and a stop frame named as END in `docs/wasm-spike.md`; the integrator fixed both in 565b11e. Criterion 4 asks for the viewer's page, and the evidence ran in Node: (a) a tester plays the replay in the merged stage's page before the pull request, (b) the booking lets the Node run stand in. Chosen (a). The review's three points that can wait became R53 to R55. Reversal: none needed.

### At the gate

The integrator settled four detail questions on 11.12.2026; each keeps its word id from the review page (W8-156).

- `close-178` #178's practice criterion on a phone fell with phones out of scope (07.12.2026, W8-98). (a) close #178 once the user's public try-out passes, with its phone half named out of scope by the user's rule, (b) keep it open until phones return. Chosen (a). Reversal: reopen #178.
- `m8-candidate` Milestone 8's candidate, Boundless Black 2, had no source and no licence at wave 7's gate (W7-90). (a) a scout looks again, read only, at its source and licence when wave 9 is planned, (b) drop the candidate. Chosen (a). Reversal: none.
- `machine-lock` Heavy runs of this project and another one met on the build machine (W8-131, W8-154). W8-131 named a machine-wide lock the user's call, and the draft of the gate recommended asking the machine's admin for one. (a) each project keeps its own heavy locks, and our run scripts take the other project's newest probe lock as they do today, (b) ask the machine's admin for a machine-wide lock now. Chosen (a); the integrator put the choice on the review page under "Decided without you", where one line in the free field reverses it (W8-156). Reversal: that line, then a lock file and three scripts.
- `baselines-w8` The merged lanes' module runs and baselines, about 2 GB in `-wb`'s `build/wasm/run` and `build/wasm/baseline`, and 1.6 GB of frames in `-wa`'s `build/gen5`. The user's rule of 07.12.2026 removes a merged lane's outputs with the user's okay. (a) keep them until the disk needs the room, then delete with the user's okay, (b) delete now. Chosen (a), a deferral of that rule: the disk stands at 79 % with 21 GB free, so the integrator defers the ask and asks before it deletes (W8-156). Reversal: one okay and a delete.

### Planning wave 9

The plan of wave 9 and its review set these on 11.12.2026 (W8-161, W8-162); the issues' texts carry the plan's other decisions.

- W8-161 The worktrees. The ROM's pinned tree and its build, 740 MB, sit in `-wb` alone, and the local Showdown server's cache in `-wa`. (a) each role keeps one worktree, and `-wa` clones the tree, a first build of about 20 minutes, (b) the worktree follows the work, so live play moves from lane b to lane a at stage 3. Chosen (b). At stage 2's end the integrator copies the ROM patch, the slot file and the module's build outputs from `-wb` to `-wa`, since #193's page and browser test and #194's module run need them (W8-162 U2). Reversal: one clone.
- W8-162 U1 The party menu's return. Reading the code cannot tell whether the game's party menu returns into our battle main inside a recorded link battle. (a) #191's probe opens each menu once in the module and shows the return with a frame, a criterion of #191, and a menu the probe finds unusable comes from our own C code, (b) settle it by reading alone. Chosen (a). Reversal: the probe's finding becomes an issue of its own.
- W8-162 W3 The relay's rule. The add-on passes a move or a switch alone, so it refuses both a Tera pick and a Black 2 double's choice. (a) #193 widens the rule for both, so the player reinstalls the add-on once, and #199 builds on it, (b) each issue widens its own part, two reinstalls in one wave. Chosen (a); both issues name the widening of #178's criterion "The add-on sends a move or a switch and nothing else". Reversal: #199 takes the relay's files back.
- W8-162 W2 The party order. Showdown's request moves the incoming Pokémon to the front of the party, so after the first switch the request's slots and the game's party order part; Black 2 ties them with a rule in `src/gen5/live-round.ts`. (a) #192 lifts that rule into `src/live/party.ts`, and both games import it, (b) Emerald writes its own copy. Chosen (a), one rule in one module; (b) only if the probe finds that Emerald orders its party another way, with a comment that names the difference. Reversal: a copy back.
- W8-162 W4 R13's class. R13 is a larger bug, and AGENTS.md asks for a written diagnosis first. (a) #203 carries both `feature` and `larger bug`, and its first criterion is the diagnosis, whose findings set the fix's criteria before the fix starts, (b) R13 as an issue of its own, which gives the Emerald bundle four issues, over the gate's one to three. Chosen (a). Reversal: an issue of its own.
- W8-162 U5 R21 and R24's sound half. Neither cause is known. (a) small fixes whose criteria accept a named cause as their diagnosis, (b) larger bugs with a written diagnosis first. Chosen (a). Reversal: a relabel and a diagnosis step.
- W8-162 U3 R40. #145's text holds R40, but #145 waits parked for the deploy (#62), so R40 would not be built, while the user chose to file all. (a) R40 stays in #145, (b) #204 takes R40's criterion with a frame, and #145 keeps its broader criterion for the visitor's page. Chosen (b). Reversal: drop the criterion.
- W8-162 U4 Quark Drive. #197 takes Quark Drive's own lines (R11), and parked #147 holds a bullet on Quark Drive's end under "Not shown". (a) #197 takes that bullet too, (b) #197 names #147 and leaves the bullet there. Chosen (b). Reversal: a text edit.
- W8-162 U6 The upstream report. #201 reports the two expansion script lines from the trap's diagnosis on the expansion's tracker, public text outside the repository. (a) the report goes out only with the user's okay of its text, (b) the lane sends it. Chosen (a). Reversal: none needed.
- W8-162 U7 The stage pairing. AGENTS.md says "a stage that the rest depends on holds one", and stages 1 to 3 pair a live stage that later stages depend on with a fix lane. (a) pair them, since those fix lanes depend on nothing in the live lane, as wave 8's stage 3 did, (b) live stages alone. Chosen (a), AGENTS.md's rule read as the live lane's dependants waiting on the live lane alone. Reversal: three more stages.

### Records with no choice

- W8-9, W8-13 to W8-16, W8-23, W8-30, W8-37, W8-40, W8-47, W8-48, W8-77, W8-83, W8-92, W8-108, W8-116, W8-118, W8-120, W8-124, W8-126 to W8-128, W8-145, W8-154, W8-155, W8-157, W8-159, W8-163: steps, runs, merges, this booking's commits and the filing of #191 to #204 carried out.
- W8-31 (stage 2's pace failure is the machine's, four interleaved runs), W8-102 (CI red on 21260e9, the review point that caused it refused), W8-103 (the module trap found), W8-112 (a misread number scan corrected), W8-129 and W8-130 (the late-dump sound check fails alike on base and merge), W8-149 (the number scan's hits in the write-up are values of ours), W8-155 (the tester's one question, sound counters that climb after END, predates the fix): rulings on evidence.
- W8-32 (lane b takes #176), W8-38 (review of #176), W8-46 (review of #163 and #164), W8-54 (165-4 with a rest), W8-106 (lane a's tester), W8-158 (review of this booking), W8-75, W8-96 and W8-71 (questions put to the user).
- The user's answers: W8-1, W8-19, W8-24, W8-29, W8-53, W8-66, W8-67, W8-73, W8-97, W8-98, W8-99, W8-100, W8-148, W8-160.

## Gate

State on 11.12.2026:

| Stage | Lane | Issues                  | Pull request | State                                                     |
| ----- | ---- | ----------------------- | ------------ | --------------------------------------------------------- |
| S1    | b    | #157                    | #174         | merged, 721defb                                           |
| S1    | a    | #158, #159              | #174         | merged, 721defb                                           |
| S2    | b    | #160                    | #180         | merged, 07f8a0d                                           |
| S2    | a    | #161, #162 (step 1)     | #180         | merged, 07f8a0d                                           |
| S3    | a    | #175                    | #181         | merged, 069cf34                                           |
| S3    | b    | #176, #163, #164        | #181         | merged, 069cf34                                           |
| S4    | a    | #177, #178 (part)       | #183         | merged, c115b60                                           |
| S4    | b    | #165, #166, #168        | #183         | merged, c115b60; #166's criterion 3 not met as written    |
| S5    | a    | #178 (part)             | #184         | merged, 8a508de                                           |
| S5    | b    | #171, #172, #146 (part) | #184         | merged, 8a508de                                           |
| S6    | a    | #179, #182, #178 (part) | #186         | merged, ae430b0; #178 open for the user's battle          |
| S6    | b    | #170, #146              | #186         | merged, ae430b0; #170's criterion 1 for the fallback rows |
| S7    | a    | #162                    | #187         | merged, 9604e29                                           |
| S7    | b    | #167                    | #187         | merged, 9604e29                                           |
| S8    | a    | #185 (part)             | #188         | merged, ff214f6; #185 at Gate until `check-185`           |
| S9    | a    | #169                    | #190         | merged, bf037f0; `borrowed-slots` took c                  |
| S9    | b    | #189                    | #190         | merged, bf037f0; criterion 4 by a tester in the page      |

The user's answers during the wave:

- 04.12.2026: `live-game` a (Black 2, Gen 5 OU), `live-friend` a (a friend on Showdown, clock off), `live-login` c (a browser add-on; the recommendation was a, a copied code), `live-issues` a (file all four, start after the backgrounds) and `looks-bg` a with a note asking for more backgrounds (W8-24). `mix-bg` b against the recommendation: the game's own mixes join, filed as #179 (W8-29).
- 05.12.2026: `live-hp` a (real HP for the player's own side), `showdown-staff` a (a private note to Showdown's staff), `disc-bg` b with the note "But make it as an option", filed as #182 (W8-53).
- 06.12.2026: `champions-next` with a note in place of an option, then `champions-platform` a and `champions-when` a (W8-66); `champions-paper` a in the chat, Gen 9 as the target picture, and `sv-spike` as the roadmap's step 9 with no spike (W8-67); `tryout-live` passed with the new client (W8-67); `live-reload` b, the recommendation (W8-73).
- 07.12.2026: `disc-floor` b and `form-tear` b, both against the recommendation (W8-97); phones out of scope, #49 parked (W8-98); `tryout-black2` b with a note that led to Set style and `live-instance` (W8-99); `check-58` a and `live-instance` c (W8-100). `check-56` and `check-57` passed on the PC, and #56, #57 and #58 closed with #186.
- 10.12.2026: `issue-trap` a, the recommendation: the module trap became #189 and ran in stage 9 beside #169 (W8-148).

Criteria that stand other than as written:

- #159: the Natural Cure frame shows the box leaving and the Pokémon back, since the game changes the icon off screen; the issue's text says so since 04.12.2026 (W8-3 D12).
- #166, criterion 3: a page 10 % slow fails while the wait taken out stays under about 5 % of the window; a spec pins the edge (W8-57 W3).
- #165, "Leaves out": the game's own fallback text changes with the page's words (W8-57 U2).
- #168: two other test replays than the issue named (W8-50 D5).
- #175: an open menu closes from outside, but a battle's first menu (W8-43).
- #177, criterion 5: by a Node probe, with new marks (W8-63).
- #170, criterion 1: met for every row the backend writes; 14 dropped rows of the shared script keep developer words (W8-89).
- #182: its browser test runs at 1280 px, as phones left the scope (W8-98).
- #146: the far side pays a hidden frame where no tear was seen, the price of the user's rule (W8-101).
- #178: the practice criterion on a phone falls with phones out of scope (`close-178`).

On the review page at the gate, in its order (W8-156):

1. `borrowed-slots`: #169's options from `docs/gen5-newer.md`. (a) borrowed slots through the emulator's copy of the cartridge in memory, with Smogon's Gen 5-style sprites after Smogon's permission, which asks whether that still counts as ADR 0007's "Black 2/White 2 runs unmodified", (b) borrowed slots in main RAM alone, (c) newer formats stay with Emerald, and a Gen 5 expansion (milestone 8) comes later. Recommended: c.
2. `wave9-cut`: what wave 9 takes. (a) live play in Emerald, Gen 9 OU in the game's own menus, with the fixes in the second lane, (b) Viewer v2, milestone 5, (c) a wave of fixes alone. Recommended: a.
3. `w9-fixes`: the 53 rests as issues in four bundles: Emerald and the battle script, 19 (R1 to R15 and R17 to R20, R12 and R13 for doubles); the pages and the checks, 6 (R21, R23, R24 and R53 to R55); Black 2, 19 (R25 to R43); live play, 9 (R45 to R52 and R16). (a) file all four bundles, each as one to three issues, (b) file only the parts the user's note names, (c) file none now. Recommended: a. The spike's seven notes stay outside the bundles.
4. `check-185`: your own battle in the served client, old and new, played to its end in Black 2. It is #185's last criterion, and #185 stays open at Gate until it passes (W8-144).
5. `tryout-public`: your Gen 5 OU battle against a friend on Showdown's public server through the add-on, reinstalled first. It is #178's last criterion; #178 closes once it passes (`close-178`).

The user's answers of 11.12.2026 to the first three, each the recommendation, with no notes (W8-160):

- `borrowed-slots` c: newer formats stay with Emerald, and Black 2 refuses them until a Gen 5 expansion (milestone 8) holds newer content. `docs/gen5-newer.md` and the spike's seven points stay as notes, and the ADR 0007 question of the cartridge copy falls away.
- `wave9-cut` a: wave 9 builds live play in Emerald, Gen 9 OU singles through the same add-on, with the approved fixes in the second lane. Milestone 7 took #191 to #194 (W8-163).
- `w9-fixes` a: all four bundles filed, as ten issues (W8-163). Emerald and the battle script: #197, #198 and #203. The pages and the checks: #200 and #201. Black 2: #195, #202 and #204. Live play: #196 and #199. "Rests" names each issue's rests.

`check-185` and `tryout-public` stay open on the review page, and #185 and #178 with them.

## The next wave

Wave 9 builds live play in Emerald: Gen 9 OU singles against a friend on Showdown, picked in Emerald's own battle menus and carried through the same add-on as Black 2's (`wave9-cut` a). Live play starts in lane b and the fixes in lane a. The worktree follows the work: `-wb` holds the ROM's pinned tree and its build, so live play stays there while it changes C, in stages 1 and 2, and moves to `-wa` for the page and the practice battle, in stages 3 and 4, while the Emerald fixes take `-wb`.

| Stage | Lane a (`-wa`)                                                        | Lane b (`-wb`)                                                           |
| ----- | --------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| S1    | #195, Black 2 plays more of what the server sends                     | #191, Emerald's own battle menus give a choice                           |
| S2    | #196, live play's practice tools and loose ends                       | #192, the stream grows while Emerald plays                               |
| S3    | #193, the Emerald viewer plays a Showdown battle live                 | #197, Gen 3 lines and battle script cases                                |
| S4    | #194, a Gen 9 OU practice battle in Emerald                           | #198, Gen 3 pauses and animations                                        |
| S5    | #199, live play in Black 2 beyond level 100 singles                   | #200, the Gen 3 page after a stop; #201, checks under load               |
| S6    | #202, Black 2's condition counts, multi-hit faints and doubles        | #203, Gen 3 doubles' last lines, a spread move's order, Primal Reversion |
| S7    | #204, more grounds, avatar names and a cleaner list on the Gen 5 page |                                                                          |

- Stage 1: lane b runs #191 with its time-boxed probe first, which opens each menu once in the module, and ends with a ROM build and the ROM tests; lane a runs #195, the guards that read by name first, since they protect the public log.
- #193 widens the add-on's relay once, for a Tera pick and a double's choice, so the player reinstalls the add-on once in the wave, and #199 builds on the same rule.
- #194 closes on the user's check: one Gen 9 OU battle against a friend on Showdown, played in Emerald.
- Out of wave 9: Emerald doubles live, formats other than Gen 9 OU singles, Mega Evolution, Z-Moves and Dynamax as choices, the emulator page, phones, the public site, and joining after turn 1.

No scout looked at milestone 8's candidate while wave 9 was planned, so a scout looks again, read only, at its source and licence before wave 10 (`m8-candidate`).

## Rests

Each rest names its class, its area, its scene and its source. The question `w9-fixes` bundles the open ones into issue proposals with the same numbers. R16 keeps its number under live play. R22 and R44 were settled in stage 9 and left the list; the other numbers stay as the review page shows them, and R53 to R55 are new. After `w9-fixes` a the integrator filed all four bundles, and each bundle's heading names the issues that took its rests (W8-163).

Gen 3 and the battle script, filed as #197 (R1, R4, R5, R6, R11, R14, R15, R18, R19, R20), #198 (R2, R3, R7 to R10) and #203 (R12, R13 with its written diagnosis first, R17). #197 names #147 and leaves #147's bullet on Quark Drive's end there (W8-162 U4):

- R1, small fix, `area: gen3`: Gravity grounding a Sky Drop lift or a Fly shows nobody, a gap since #65 (s5b R61, R69).
- R2, small fix, `area: gen3`, `area: rom`: the game's short pause before a block line (the terrains' blocks, the crash) has no op (s5b R64).
- R3, small fix, `area: gen3`, `area: rom`: the fatigue line and "is confused!" play no confusion animation; one ANIM value would serve both (s5b R65).
- R4, small fix, `area: gen3`: Destiny Knot plays no pop-up, item animation, line or hearts, and G-Max Cuddle no hearts (s5b R38; whether 171-4 took G-Max Cuddle is unchecked).
- R5, small fix, `area: gen3`: Protean's and Libero's pop-up plays after the move, where the game plays it first (W8-76).
- R6, small fix, `area: gen3`: Grassy Terrain's heal prints the generic heal line in place of the game's own (W8-82).
- R7, small fix, `area: gen3`, `area: rom`: an "m" before the gender sign in a health box reads as "n"; one look in mGBA. Muddy Water's animation after Water Absorb's pop-up, likely the game's order, rides along (W8-82).
- R8, small fix, `area: tooling`, `area: gen3`: the outro shot on the three streams that end with a terrain up checks the winner's trainer alone (review of S5 lane b, R92).
- R9, small fix, `area: gen3`: Disguise's PAUSE lead of 0 is not measured (review of S5 lane b, ledger 171-6).
- R10, small fix, `area: rom`: the redraw-while-shown watcher test for MEGA_EVOLVE, DYNAMAX, DYNAMAX_END and ILLUSION_OFF's end (s6b2 ledger, W8-101).
- R11, small fix, `area: gen3`: Stockpile's and a raised stat's own lines (Quark Drive, Protosynthesis) from the pinned expansion, in place of our fallbacks (W8-54).
- R12, feature, `area: gen3`, `area: rom`: the doubles logs' remaining "Not shown" lines (Booster Energy, the Gems, Yawn's end, Quick Guard) and the shield animation on each Protect and Wide Guard block, which changes singles streams (W8-4, W8-15, `docs/plan.md` milestone 4).
- R13, larger bug, `area: gen3`, `area: script`: in Reg I's last turn a spread move prints "fainted" before "It's super effective on Calyrex!", and the lines of targets not hit keep the log's order; a diagnosis against the expansion's order first (W8-62, W8-14).
- R14, small fix, `area: gen3`: the bench branch of `heal` (`hp.ts`) keys on "stands nowhere" in place of its cause (review of #163 and #164).
- R15, small fix, `area: script`: a hidden Zoroark's Wish (12 of 798 builds, 399 games from both sides) or Revival Blessing, and `|replace|` after a disguised Zoroark faints under Gastro Acid (1 of 399 games) still throw (s3b ledger).
- R17, feature, `area: gen3`, `area: rom`: Primal Reversion, Ultra Burst and other lasting changes the stream does not play show the first species and list under "Not shown" (W8-59).
- R18, small fix, `area: script`: 14 dropped rows of the census keep developer words from the shared script (`keywordDetail` and two rule files) (W8-89).
- R19, small fix, `area: script`: a closing `|player|` line lists as "a message to the battle room" (W8-88).
- R20, small fix, `area: docs`: `docs/plan.md`'s #134 bullet could name Focus Band, and no milestone bullet names the new lines of Mold Breaker, Teravolt, Turboblaze and Trace (review of #163 and #164).

The pages and the checks, filed as #201 (R21, R23, R54) and #200 (R24, R53, R55):

- R21, small fix, `area: web`, `area: tooling`: checks under load, third round: the pace gate's 5 % edge (W8-57 W3), `wasm-play.spec.ts:161` at 2x under shared load (W8-80), and the late-dump sound check, which loses sound frames on a back-to-back run (W8-130).
- R23, small fix, `area: tooling`: `wasm:run` takes no `--stream`, the trap's stack does not reach `outcome.json`, and the two expansion script lines go upstream as a report (W8-104's diagnosis).
- R24, small fix, `area: web`: after a stop the Gen 3 page keeps Pause enabled, and Details keep the old run's counts after a new pick until Start; Playwright's headless shell crashes the whole tab at a trap where full Chromium shows the line (the trap's tester); after END the page's sound counters climb while a tester takes screenshots (W8-155).
- R53, small fix, `area: rom`: patch 0012 names its case in its header alone; the diagnosis's plan asked for a comment in the C at the guards, as 0010 has (review of #189).
- R54, small fix, `area: tooling`: `two-turn` plays only when named, and the lane-end run in `docs/wasm-spike.md` leaves it out; name it there, or let `--all` play our own streams. `e2e/page-text.ts` builds its own path where `REPLAY_DIR` serves (review of #189).
- R55, small fix, `area: tooling`, `area: gen3`: the `two-turn` spec "shows each hit on its target" counts ops; it should assert each hit's side (review of #189).

Black 2, filed as #195 (R25 to R29, R32 to R34, R38), #202 (R30, R31, R37) and #204 (R35, R36, R39 to R43). R40 went into #204 with its own criterion, and #145 keeps its broader criterion for the visitor's page (W8-162 U3):

- R25, small fix, `area: gen5`: Solar Power's damage in sun stays unplayed (W8-7).
- R26, small fix, `area: gen5`: a charge turn itself, U-turn under Pursuit, Transform's types at a doll and Sky Drop's end line (W8-10, D10 and D11 of plan p9-p7).
- R27, small fix, `area: gen5`: a Zoroark that faints without showing itself in a log without Team Preview is refused (W8-12).
- R28, small fix, `area: gen5`: Perish Song's faint keeps the log's order after Leftovers, where Black 2 faints at once; a trapper's condition is not cleared when it faints or leaves (W8-110).
- R29, small fix, `area: gen5`: a heal that Sleep Talk calls stays unplayed, and `revealed.ts` leaves a called move out of the known moves (W8-115).
- R30, feature, `area: gen5`: the backend sends no condition turn check, so the game's counts of Encore, Taunt and Bind never run down; the other binding moves, Taunt blocking a move, Encore ending on PP and Leech Seed removed by Rapid Spin; whether a live menu reads those copies (W8-117, W8-120).
- R31, feature, `area: gen5`: a multi-hit knock-out whose log puts the faint before the count (205 of 212 in the corpus), Bullet Seed in the double among them, waits whole; with the latent double faint (W8-123 U2, W8-128).
- R32, small fix, `area: gen5`, `area: tooling`: the trapping moves and the other hand-listed move IDs of plan 162's J2 come from the pinned sources (W8-123 U1).
- R33, small fix, `area: tooling`, `area: gen5`: `scripts/gen5-fixtures-real.test.ts` reads enum constants, defines and table cells by name, read or not; the clients spec's inline C moves to a fixtures module (W8-125, W8-127).
- R34, small fix, `area: gen5`: an `unplayed` row names every log line its event folds in, such as Bullet Seed's effectiveness and critical hit (W8-131).
- R35, feature, `area: gen5`: ripple and splash water, puddles, ice and fallen leaves as grounds, 59 more looks (W8-85 J2).
- R36, small fix, `area: gen5`, `area: script`: names for numeric avatars through @pkmn/img (W8-35).
- R37, feature, `area: gen5`: doubles in Black 2, second round: Ally Switch and a disguised Zoroark beside its copy, refused by name, and the census's 937 unplayed events by cause (W8-94 J3, W8-111, S7 lane b).
- R38, small fix, `area: gen5`: confusion after Outrage (`[fatigue]`) was unsupported in Black 2 at #176's plan; unchecked since (W8-33).
- R39, small fix, `area: web`, `area: gen5`: the Gen 5 page's list holds hundreds of empty lines, time stamps and end-of-turn marks around its rows (W8-88).
- R40, small fix, `area: web`: EmulatorJS's "Fast-Forward." banner covers part of the far Pokémon while the speed cap is off (W8-106, W8-131).
- R41, small fix, `area: gen5`: the list says a long name shows cut, while the win line prints it whole (W8-106).
- R42, small fix, `area: gen5`: "Wattson Model" as a trainer class from #143; check it against the game's class words (W8-106).
- R43, small fix, `area: web`: the picker's singles are not sorted by generation (W8-131).

Live play, filed as #199 (R16, R45, R46) and #196 (R47 to R52):

- R16, feature, `area: script`, `area: gen5`: two alike Pokémon without the Species Clause are refused by name in replays and stop live play, though the near side's requests could tell them apart (W8-61 D14, W8-68).
- R45, feature, `area: gen5`: live play beyond Gen 5 OU singles at level 100: a team below level 100 (the growth rate from the generator), a Zoroark in the player's own team, and doubles now that #167 plays them (W8-56 D4, D5, D12).
- R46, small fix, `area: gen5`: W8-41's doubles scene, both Pokémon of a side fainting in one turn, the first a disguised Zoroark, gives the move the second Pokémon's index; Black 2 places a move at its target (review of #163 and #164).
- R47, small fix, `area: tooling`: no practice run showed Set style's missing switch offer after a foe's faint, or a film set with the disc box ticked; a room option for the run (W8-105).
- R48, small fix, `area: tooling`: two taps after the crash scene give the page no pick in the old client's practice runs (W8-144).
- R49, small fix, `area: tooling`: the licences page prints today's edit list, not a record of the build's; `scripts/live-serve.ts` stands at 294 of 300 lines; whether the browser guard sees a worker's HTTP requests is unread (W8-142).
- R50, small fix, `area: tooling`: after a reload the login stand-in shows the player's name as its ID; prefer the old client's name cookie, if the user minds (W8-134).
- R51, small fix, `area: web`: the page's line "Reload your Showdown tab." for an add-on older than 185-8c can go once players have reinstalled (W8-140).
- R52, small fix, `area: tooling`, `area: gen5`: no emulator frame shows a foe's ability pop-up after turn 1, and no browser run held two real Showdown tabs of one battle (S4's review rounds).

The spike's notes (#169), in "Rests" of `docs/gen5-newer.md`. `borrowed-slots` took c, so they stay notes of the spike:

- Route R's move line: each line of the move message file that names the borrowed move, renamed. Not tried.
- Route M's colours: the palette's place. Not found.
- Which of the two copies of the cartridge in the heap melonDS reads; the probe wrote both.
- The pop-up's stripe did not show, while the name drawn with the font did.
- The count leaves out types, terrains and snow as field effects, Primal Reversion, Ultra Burst and VGC formats.
- The counter reads species from the teams, Team Preview and the sheets alone: a forme change into a newer forme and a name in a dropped line stay out, and its output does not list what it leaves out.
- The command line's branches have no spec: a JSON that holds a list, and a folder with no replay.

Covered by an open issue:

- The Gen 5 page prints a .gba's header bytes raw in its status line (W8-106, W8-131): #145's text since wave 7's gate.
- The user's battle against a friend, and the reload race on Showdown's public site (S8 lane a): #178 and `tryout-public`.

Settled within the wave:

- A disguise beside its copy mixing team indices (S1, 157-R, W8-7); Heal Bell on a benched Zoroark, a target named after it fainted in disguise, and Transform into a species the generation lacks (S3, #163); Healing Wish and Lunar Dance leaving the icon (S3, #164).
- A berry's cure line and the Sitrus Berry taken by Pluck (S2, 162-1 and the review's fix); `|-cureteam|` and the Gen 2 and 3 status corrections (S7, #162).
- The left foe's aim, `-anim` spreads and Attract without `[of]` in doubles (S2, 160-6, W8-15); Trick Room in doubles (S5, #171).
- The shared word table (S4, #165); the phrase scenes Black 2 needs (S6, W8-87 J2).
- The log before its request (S4, W8-64); the stale menu at a pick step and a team no spread fits (S4, round C, W8-72); the menu spike's first menu, pointer lock and wait limit (S4, #177 D6, D8, D14).
- The Leftovers pop-up with an empty box in a Champions log: the game prints no line there either (S5, 172-1).
- The reload per battle (S5, `live-reload` b); the later start and the Black 2 practice run with the real clients (S8).
- The torn form change box (S6, `form-tear` b); `mixesOf`'s review point, reverted (S6, W8-102); the film looks' other combinations, replaced by the game's own mixes (S6, #179).
- The lint spec's limit under load (S7, W8-115).
- The ladder host's refusal during the client's build (S8, W8-135).
- The module trap on Phantom Force's and Shadow Force's hit, formerly R22 (S9, #189).
- One census helper for both counts, formerly R44 (S9, 169-4 and 169-5): `scripts/replay-metadata.ts`.

Dropped, each with its reason:

- The picker's width at 390 px (W8-88): phones are out of scope (W8-98).
- EmulatorJS's version check on localhost (W8-106): it runs on localhost alone, not on the address a viewer opens.
- Fetched logs that stay refused: CAP Pokémon, parties over six and free-for-alls, 41 of 1,796 (W8-46). Neither game holds them.
- Two alike in a Gen 5 or later custom game with Team Preview off share an index (W8-8): no public log has one.

Older rests keep their place: #147 (cases no test replay holds), #145 (the visitor's Gen 5 page) and #29 stay parked; #49 waits for phones.

## Notes

- The build machine ran out of memory several times. Its swap stood full for days, and earlyoom ends the largest process, mostly Chromium, once available memory falls under about 5 %. earlyoom ended Gen 2's whole run twice (W8-121, W8-122), the double's run and one look in lane b's lane end (W8-124), the tester's renderer twice (W8-131) and two practice runs (W8-136). Gen 2's third try passed with a start bar of 6.5 GB and a memory log (W8-126), and later heavy runs waited for that bar. One run froze at turn 31 with swap full (W8-141).
- Another project's checks and its nightly job shared the machine. Its locks grew a newer round that the run scripts did not take, so they now take its newest lock beside the older one (W8-131); a run waited 1:41 behind them (W8-139). In stage 9 two checks of lane a gave up unrun behind those locks, one after an hour and one after 7,000 s, and ran on their second start (W8-151, W8-154). Each project keeps its own locks, and a machine-wide lock waits on the user's word (`machine-lock`).
- Specs ran into vitest's 5 s limit under loads of 7 to 12: the lint spec got a 30 s limit (W8-113, W8-115), and the live case of 177-2 got 60 s.
- The integrator's checkout held stale copies: an old Emerald build for the preview (W8-40), a stale numbers file in stage 3's merge check, a version 9 build in stage 5's first browser run (W8-83), and a pokebw2 copy without a file #182 reads in stage 6's (W8-107). Stage 6's merged check ran in `-wa` at the merge commit. The hand-back script now regenerates `bw2.json` and compares it (W8-102, W8-105).
- GitHub's API limit held the filing of #185 and a CI watch for about an hour on 07.12.2026 (W8-100), and GitHub started no Actions run for one push (W8-119).
- On 09.12.2026 at about 21:10 the probe's step paused overnight; it went on on 10.12.2026 at 19:57 with its probe intact (W8-147).
- The disk reached 91 % on 07.12.2026. With the user's okay the integrator deleted eight folders of old baselines and runs, and the user's rule since then removes a merged lane's baselines and run outputs with the user's okay. On 11.12.2026 the disk stood at 79 % with 21 GB free, so the integrator deferred the ask: the merged lanes' runs and baselines stay until the disk needs the room, and the integrator asks before it deletes (`baselines-w8`).
- The user's try-out ran from a lane worktree, then from the main checkout (W8-86), and moved to each merged stage through planned restarts behind the locks. Each change to the add-on asked for a reinstall.
- Lefthook's ESLint refused a merge commit whose files passed 300 lines on the merged tree, so stage 7's merge split three files (W8-128); lefthook's Prettier pass once grew a function past the ceiling after ESLint ran, and builders now lint the committed files (W8-134).
- No run of the wave connected to the public Showdown server, and nobody held an account there. The local server and the served client run on loopback behind a guard that refuses every host off the machine; the guard refused the server's two known hosts, and once a ladder host the client's build asks for (W8-51, W8-135).
- Champions offers no offline battle and no replay. Champions is parked, and Scarlet/Violet stays the target picture with no spike (W8-66, W8-67).
- Two fixtures held numbers of pokebw2 the guards did not compare: a derived value in wave 7 and the gauge fixture's ordinals here (W8-125). The integrator's scan reads enum constants and table cells by name since then.
- The review page holds every open question; ids that moved with the stages kept their stored answers (W8-132, W8-146).
- Nine stage pull requests merged without a question under W6-70. AGENTS.md still says a merge into `master` needs the user's okay, since the user gave the ruling "for now".
