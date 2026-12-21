# Wave 9: live play in Emerald, doubles and levels in Black 2's live play, and the rests of wave 8

Issues of five milestones: M2 (#200, #201), M3 (#197, #198), M4 (#203), M6 (#195, #202, #204) and M7 (#191, #192, #193, #194, #196, #199). Wave 8's gate of 11.12.2026 set the course: live play in Emerald (`wave9-cut` a), every rest of wave 8 as an issue (`w9-fixes` a) and newer formats staying with Emerald (`borrowed-slots` c) (W9-1). The plan and its review made #191 to #204. Seven pull requests to `master`, one per stage, each from the wave branch frozen at the stage's end:

- #207 (S1, lanes a and b, head 5a28bc6, merge 0f814ca, 11.12.2026, closes #191 and #195)
- #208 (S2, lanes a and b, head 090099e, merge 1996acc, 12.12.2026, closes #192; #196 stays open for one frame)
- #209 (S3, lanes a and b, head 5347070, merge a3cd143, 13.12.2026, closes #193, #197 and #196)
- #210 (S4, one lane, head 8cf184e, merge a8850d1, 13.12.2026, part of #194)
- #211 (S5, lanes a and b, head 40b3a41, merge c5165b3, 14.12.2026, closes #198 and #199)
- #212 (S6, lanes s6a, s6b and s7b, head 3161255, merge 21117ff, 14.12.2026, closes #200, #202 and #203; #201 stays open)
- #213 (S7, one lane, head d4e35ce, merge 299f1a5, 14.12.2026, closes #204)

Wave 8's booking reached `master` as #205 (merge 143494c, 11.12.2026) before the wave began. The process change #206 (head a919846, merge 6975df1, 11.12.2026) merged during stage 1 and is part of the story below (W9-11, W9-12).

`wave/09` started from `master` at 143494c on 11.12.2026. Lane a ran in the worktree `-wa`, lane b in `-wb`; the worktree followed the work, so the roles of the two lanes changed from stage to stage (W8-161). Each lane branched from `wave/09` as `wave/09-s<k>a` or `wave/09-s<k>b`, and the integrator froze `wave/09` as `wave/09-s<k>` at each stage's end. Lanes merged with `git merge-tree`, so no worktree changed under a running step. Departures:

- Stage 1: lane b held #191 and lane a #195. Lane b's merge into `wave/09` was e50f507 and lane a's 5a28bc6 (W9-23, W9-29). GitHub's merge endpoint answered 500 twice on #207; a retry with backoff merged it (W9-31).
- Stage 2: `wave/09` was fast-forwarded to `master` after #207, and both lanes branched from 0f814ca (W9-32). Lane b merged as 63e1179 and lane a as 090099e (W9-48, W9-53).
- Stage 3: lane b merged into `wave/09` as 58c1382 before lane a's steps 3 to 5, and `wave/09` went into lane a (43854c4), so those steps built on the new Gen 3 code (W9-76). The stage's merge commit was 5347070 (W9-88).
- Stage 4 held one lane, #194, on `wave/09-s4a` from 5347070. Its step 2, a C change, ran in `-wb` on the sub-branch `wave/09-s4a-c` and merged back (W9-93); step 5 also ran in `-wb`, beside step 4 (W9-98). #198 should have run beside #194 and did not: the lane stood free from 02:45 on 13.12.2026 (W9-108).
- The review page called stage 4 "wave 9's last stage" from v109 to v110. No decision said so: the gate chose the booked plan of seven stages, and #198 to #204 stayed approved and open (W9-108).
- Stage 5: #199 ran in `-wa` on `wave/09-s5a` and #198 in `-wb` on `wave/09-s5b`. The last step of #199 worked in a worktree of its own, since the emulator runs served their pages from `-wa` (W9-132). Lane a merged as 37e9c0c; after a fix its merge was made again as 40b3a41 (W9-151).
- Stage 6 held three branches. Lane s6b ran #200 and #201 in `-wb` on `wave/09-s6b`; its planner started early, in the free worktree, while stage 5's runs went on (W9-123), and the lane merged into `wave/09` as b7d2315 (W9-154). Lane s6a ran #202 in `-wa` on `wave/09-s6a` from 8cf184e. #203 ran in `-wb` on `wave/09-s7b` from 9846f7f (W9-143) and merged into `wave/09` early, so stage 6 closes it (W9-164, W9-168).
- The cut of stages 6 and 7 changed once. #203 was booked for stage 7 beside #204; step 6 of #202 needs the script's Gem mark of #203 and both lanes ended the same night, so #203's branch went into #202's lane (W9-164, W9-172). Stage 7 holds #204 alone.
- #202's emulator runs C and D ran in a frozen tree (`s6a/tree`) on 739bb1c with a picked fix, since the live checkout was busy (W9-162). #204's runs R1 to R3 ran in a frozen tree (`s7a/tree`) (W9-171). Stage 7's step 4 started on #202's document commit, merged into `wave/09-s7a` as e6540e8, rather than after #202's whole merge (W9-175, W9-178).

From 11.12.2026 11:56 UTC the lane steps ran under #206's rules: builders at a medium effort, hard steps on a stronger builder, the lane's check in CI with devbox keeping the specs and runs CI cannot make, a one-hour cache, and a follow-up of a step within 50 minutes sent to the same builder (W9-12). The brief gained these rules for the next step of each lane.

The working files sit under `.waves/09/` (gitignored); this booking keeps what lasts.

## Goal

Wave 8's gate set cut A (`wave9-cut` a): live play in Emerald first, then the rests. Stage 1 gives Emerald its own battle menus (#191), stage 2 lets the stream grow while the game plays (#192), the page plays a Showdown battle (#193) and a whole Gen 9 OU battle runs through Showdown's own client (#194). Beside it run the rests of wave 8 as issues (`w9-fixes` a): Black 2's backend (#195), live play's practice tools (#196), Gen 3's lines and script cases (#197), its pauses and animations (#198), Black 2's live play beyond level 100 singles (#199), the Gen 3 page after a stop and the checks under load (#200, #201), Black 2's condition counts and doubles (#202), Gen 3 doubles' last lines (#203) and more grounds, avatar names and a cleaner list on the Gen 5 page (#204). Newer formats stay with Emerald (`borrowed-slots` c).

The user answered in the chat while the wave ran. On 11.12.2026 the admin session relayed the user's wish to carry ps-dashboard-2's cheaper-wave change over, and the user's "Apply all" to the admin session merged #206 (W9-11, W9-12). On 11.12.2026 the user freed memory for stage 1's runs by ending an idle editor process of the integrator's session (W9-22). On 12.12.2026 the user okayed the disk cleanup (`disk-cleanup` a, W9-73). The user's rule of 25.11.2026 held for the whole wave: stage pull requests merge without a question once review, fixes, the check and CI are done (W6-70). On 14.12.2026 the user okayed in the chat the deletion of 6.9 GB of old outputs and baselines (the integrator's state file; no note entry). The question `upstream-report` stayed open (W9-124).

## Delivered

### S1, lane b: Emerald's own battle menus give a choice (#191)

- The new op CHOOSE (stream version 11) opens the near battler's action menu, its move menu with Tera's trigger, or the party list through the expansion's own controller calls. Its operands carry the moves with their PP, a Tera type, a mark for a trapped Pokémon and the list's order (W9-13).
- A live block of ours (`replay_live.c`) keeps the pick: the menu's number, the page's close word, the state, and the end with its slot and Tera mark. A menu ends as a move, a switch, Bag, Run or closed. A close word takes an open menu down once it has been open 8 frames. 17 ROM tests read it through a key script (W9-17).
- The module exports the block (`IrvWasm_Live`), and `src/web/wasm/live.ts` reads its layout from the header. A shared define reader sits in `src/web/wasm/defines.ts`.
- The party list hung in the module. A debug build showed the wait for the DMA3 queue, which only the VBlank handler empties. Overlay patch 0013 (`bg.c`) runs one VBlank after a thousand busy answers in a row. A trapped Pokémon's refused pick and the way back out with B work in the module (W9-19).
- `rom/gen3/README.md`, `docs/wasm-spike.md` and `docs/plan.md` (roadmap 7) say what CHOOSE does (W9-20).

### S1, lane a: Black 2's backend rests and the guards (#195)

- The fixtures check reads enum constants, defines and table cells by name against pokebw2's, with 0 and -1 skipped (`scripts/gen5-bw2-c-names.ts`); AGENTS.md names the skip. The clients spec's C text sits in a fixtures module (W9-5, W9-26).
- The generator reads the trapping moves from the pinned handlers. `scripts/gen5-bw2-move-ids.ts` finds every hand list of move IDs in the backend, and each is generated or named with its reason (W9-6).
- An unplayed row names every line its event folds in, and a held row names its move (W9-10).
- Perish Song's faint plays at the count of 0. A trapper that faints or leaves while its hold stands clears it with the game's pair of commands, after a multi-hit too (`src/gen5/backend/traps.ts`). A Zoroark that never shows itself in a log with a Team Preview count refuses in words (W9-14, W9-26).
- Solar Power's damage in sun, a heal that Sleep Talk calls and the `[fatigue]` confusion play. U-turn and Volt Switch put their went-back line at Pursuit's activation, and Transform's types reach a doll (W9-15, W9-16).
- `scripts/gen5-moment-plays.ts` adds the plays scene; `docs/gen5-backend.md` records the runs (W9-24, W9-28).

### S2, lane b: the stream grows while Emerald plays (#192)

- Stream version 12 gives the battle type a byte of its own and a flags byte with the live flag. A live stream may end with CHOOSE, and the ROM waits at the held length for the next part. Order rule 9 checks a part against the facts of the parts before it. A part that breaks a rule stops the battle on the refusal screen with a named error (W9-37, W9-39).
- A fix of #191's: a faint of the near Pokémon after a turn's CHOOSE waited for ever, because nothing ended the action menu's bounce (W9-39).
- `src/live/party.ts` holds Showdown's send-in swap and the party order, for both games. `src/gen3/live-pick.ts` maps the game's list row to the request's slot by base species and stops with a sentence that names both Pokémon on a mismatch (W9-40).
- `src/gen3/live.ts` builds the stream at each request; each part starts with the instructions already played, and a changed or dropped instruction stops the battle with its number and op. The start refuses a double, a late start and a generation Emerald cannot play (W9-41).
- `src/web/wasm/keys.ts`, `CONTROL.keys` and `live-channel.ts` carry the key word to KEYINPUT and the parts into the module. `scripts/wasm-run-choose.ts` plays a live battle in Node with keys, parts and the close word. A live stream shows the near box's HP numbers, a replay keeps them hidden (W9-42, W9-44).

### S2, lane a: live play's practice tools (#196)

- `scripts/live-serve.ts` splits into routes and stand-in modules below the ceiling (W9-35).
- The client fetch writes an edit record, which the licences page prints. Two edit rules keep the old client's typed name after a reload. An add-on of wave 8 that writes `reload` now reads "Install the add-on again", and ADR 0011 has a dated note for it (W9-36, W9-52).
- `e2e/live-guard-worker.spec.ts` shows that the guard lists and aborts a dedicated worker's request and a service worker's. `e2e/live-client-tabs.spec.ts` plays two tabs of the served client, old and new, in one battle: the second tab takes the claim, sends the next pick alone and forfeits (W9-38).
- The practice run takes `--room <n>|film` and `--hide-disc`, waits for the touch screen after the crash scene and reads the chance scenes (W9-43).
- The practice run closes EmulatorJS's control bar before each tap, presses only where the canvas lies under the point and stops with the reason when the emulator stands still. The cause of H4's stop was this bar: at 512 px wide the player draws its small-screen bar over the lower screen, and a press raced it (W9-46, W9-49).

### S3, lane a: Emerald plays a Showdown battle live (#193, and #196's last frame)

- The page `/live/emerald/` (`src/web/live/`): the player picks the dump, joins from the Showdown tab and plays with the arrows, X, Z, Enter and Backspace. It follows the battle part by part, prints a refused pick's reason in the game's text box, opens the menu again and takes a menu down when the Showdown tab chose (W9-79, W9-82).
- The relay widens once, for a Tera pick and a double's two choices. An add-on from before it refuses both, and the page asks for a reinstall; Black 2 has a line for a refused Tera (W9-66).
- When the tab that writes closes, another open tab of the battle takes over at once (`src/web/addon/showdown.ts`). The two-tab e2e passes in both clients (W9-77).
- Revival Blessing's pick stays in the Showdown tab, since the game's list takes no fainted Pokémon; the status line says so (W9-79, W9-80).
- The live page stays out of the public build, and `scripts/live-site.test.ts` holds that (W9-83). The link and the join move to `src/web/live/` and serve both games.
- Stage 2's last frame of #196 came from a practice run: Intimidate's pop-up at turn 9, with the foe's Sand Stream at turn 7 (W9-60, W9-65).

### S3, lane b: Gen 3 lines and script cases (#197)

- The battle script: a `|player|` line after the start drops as `chat`; dropped lines' details read as words; a Wish credits the right team member, and a Revival Blessing of an unseen Pokémon or a late `|replace|` drops as `state` (W9-59).
- Emerald prints Grassy Terrain's heal, Stockpile, Quark Drive's and Protosynthesis's pop-ups with the field line, and Booster Energy's pop-up and animation with the game's own text. `heal` takes its bench branch for a fainted Pokémon or Revival Blessing alone (W9-63).
- Protean and Libero play inside the pop-up before the move. Destiny Knot plays its pop-up, item animation, line and hearts, and G-Max Cuddle its hearts (W9-68).
- Gravity brings back a Pokémon that Sky Drop, Fly or Bounce hid, and an interrupted Sky Drop shows the target (W9-70).
- `docs/plan.md` names Focus Band, the lines of Mold Breaker, Teravolt, Turboblaze and Trace, and milestone 4's sentence (W9-72, W9-75).

### S4: whole Gen 9 OU battles live in Emerald (#194)

- `scripts/live-teams-gen9.ts` holds two invented Gen 9 OU teams that pass the server's validator and @pkmn/sim's. Practice Foe takes a team of the challenge's format, declines one it has no team for and terastallizes (W9-93).
- `npm run wasm:live` plays a whole battle in the module with the page's player and keys and compares all twelve Pokémon with the request at every menu. The module answers two reads, a Pokémon's species, HP and status and the battle's outcome (`src/web/wasm/reads.ts`), with the status bits generated from the pinned source (W9-93, W9-96).
- `npm run live:emerald` plays a whole battle with Showdown's own client, the served add-on and the built Emerald page. It fails on winners that differ between Showdown's log, the page and the module, on a request off the machine, a page error, a hang or a pick other than the keys chose (W9-102).
- The live server builds `/live/emerald/` for production beside Black 2's page. `--also <origin>` lists further addresses, so one installed add-on serves both games. No public build holds the page (W9-100).
- The winner's line and Join wait for the game's last turn, the two lines above the game keep their space, C opens a move's description and a menu's close takes it down. A part that the game refuses ends the run on the page with a line that sends the player to the Showdown tab (W9-99, W9-103).
- `docs/gen3-live.md` is new: steps, keys, what works, what stops, the pace and the runs (W9-105).

### S5, lane a: doubles, levels and Zoroark in Black 2's live play (#199)

- One menu asks for both Pokémon of a double and the page sends both picks as one choice. The page reads the target the game's screen chose (`src/gen5/live-targets.ts`); after two faints one party list fills both places (W9-125).
- The first close works from any screen, in a double through both menus, and picks a move that does not aim at the ally alone (`src/gen5/live-first.ts`). The turn after a recharge move takes any move pick, in a single and a double (W9-114, W9-125, W9-133).
- A team member below level 100 plays at the request's level; the generator writes each species' growth rate (version 18) and `scripts/gen5-growth-real.test.ts` checks every species (W9-116).
- A Zoroark in the player's own team shows its disguise, the break and its end in the game. `src/live/truth.ts` and `src/live/true-log.ts` join the log's names with the request's real party; a disguise that the game shows another way than Showdown has a row of its own (W9-118).
- Two Pokémon alike play as two members in a replay and in live play, where Team Preview shows the whole team, the format has no Species Clause and no member can have Illusion. A move at an empty side aims at its first empty place, left before right (W9-117).
- The practice page offers Gen 5 Doubles OU with two sample teams, and the run scripts play a double, a single with two alike and a Zoroark, and a practice battle by format (W9-130). The solver of the party's IVs, EVs and nature weighs a spread's cost before its tables (W9-151).
- Still refused by name at the stage's end: Ally Switch, triples and a battle joined after turn 1. Stage 6 plays Ally Switch.

### S5, lane b: Emerald's small looks (#198)

- "is confused!" and the fatigue line play the game's confusion animation (stream version 13). The terrains' block lines wait as the pinned script does (W9-113).
- The health box of a Mega, a Dynamax, its end and an ended Illusion redraws while hidden, and Dynamax leaves its second redraw out. The module keeps each frame it had (W9-115).
- The outro check of a replay that ends under a terrain finds the trainer itself, and a double without a winner is shot before its fade. The README records the gender sign beside an "m" and Water Absorb's order against a spread move as the pinned game's own looks (W9-120).
- High Jump Kick's crash keeps no pause: the pinned script prints it with none, and a spec holds that (W9-121).
- The fatigue animation plays for a Pokémon that faints of the turn's end damage (W9-122).

### S6, lane s6b: the Emerald page after a stop, and the checks under load (#200, #201)

- After a stop the page disables Pause and Space does nothing; a new pick shows its own counts and an empty progress line. `e2e/wasm-stop.spec.ts` makes a real trap through a small module of ours in full Chromium (W9-127, W9-137).
- `docs/sound-skip.md` names why the sound counters climb after END: a fast run writes no sound, and a screenshot holds the page's frames for about half a second (W9-127).
- `wasm:run` takes `--stream` and `--scenes`, `outcome.json` keeps a trap's stack, `--all` plays our own streams too, the `two-turn` spec holds each hit's, HP change's and faint's side, and patch 0012 names its case. The rebuilt module has the same bytes (W9-128).
- The pace gate adds up the page's own grants, which no wait excuses, and judges the game apart. The sound check compares ten pairs of runs with and without a wrong pick, with one coin toss per pair for the dry spells. The limits stand in `docs/wasm-spike.md` (W9-129, W9-142).

### S6, lane s7b: Emerald's doubles' last lines, the shield and the lasting changes (#203)

- The issue's premise was wrong: in Reg I's last turn the game prints the second target's effectiveness line after the first target's faint, as the stream did. The criterion closes as a record with an engine test (W9-143).
- A spread move's targets that are not hit (Protect, an absorbing ability, no effect, a miss) come in the game's steps; a disguised target's end of Illusion and its faint stay with its own lines. Two further findings joined the issue's criteria: 62 moves in 45 logs from Gen 3 to 6 with two or more targets not hit, and 4 moves of a disguised Zoroark hit by a spread move (W9-143, W9-147).
- A Gem plays its pop-up, animation and line before the move; Quick Guard, Mat Block and Crafty Shield take Wide Guard's set line and Protect's block line; Yawn's silent end lists no gap (W9-148).
- Stream version 14: a move into Protect, Max Guard, Wide Guard, Quick Guard, Mat Block or Crafty Shield plays the short pause and the game's shield before "protected itself!". FORM_CHANGE takes three looks (W9-155).
- Primal Reversion, Ultra Burst and Power Construct play the game's scripts with their texts, and a Tera forme changes with the Terastallization's scene (W9-157).

### S6, lane s6a: Black 2's condition counts, multi-hit faints and doubles (#202)

- The backend sends the client's condition turn check, so a menu after Taunt, Encore or a bind has ended takes the move again; the generator reads two more files and goes to version 19 (W9-156).
- The seven binding moves say their own start line and play their own effect; Taunt's block names the move and Rapid Spin cures Leech Seed (W9-158).
- A multi-hit's knock-out plays in both log orders by one rule, and the battle state records whose faint went out, so no sequence faints a Pokémon twice; before this, the user of Destiny Bond fainted twice in every Gen 5 log with such a KO. A Sitrus Berry and an Air Balloon play between two hits (W9-159).
- Ally Switch plays in replays and in live play; the party's two orders and the disguises' aliases swap with it, and `src/live/party.ts` follows it for both games. `smogtours-gen5doublesou-980479` builds now; a disguised Zoroark beside its copy stays refused by name (W9-160).
- Trick Room, Gravity, Wonder Room and Magic Room with their ends, Tailwind, Light Screen, Wide Guard's start, Follow Me, Rage Powder, and the raises of Download, Speed Boost, Defiant, Justified and Rattled play; the generator goes to version 20 (W9-163).
- Gems, the weakening berries, Focus Sash, Focus Band, Sturdy, Endure, Flame Orb, the berries that cure a status, Oran Berry, Berry Juice and the five pinch berries play in the server's order around a hit (W9-172).
- Two run scenes, `gen5-moment.ts --scene doubles` and `gen5-live.ts --conditions`, record the runs; `docs/gen5-backend.md` says what plays now (W9-176, W9-177).
- Over 156 public doubles, 155 build (154 before), 80 hold an unplayed event (142 before) and the events fall from 806 to 231; no cause is held by more than one replay in ten (W9-176).
- A fault of #199's came to light: `src/live/party.ts` named an import without its file ending, so Node could not start four scripts, on `master` too. Vite, vitest and tsc resolve such an import. The fix adds the three endings and `scripts/node-scripts.test.ts`, which walks the imports of the 36 scripts Node starts (W9-162).

### S7: more grounds, avatar names and a cleaner list on the Gen 5 page (#204)

- The walk takes ripples, shore, earth, ice and leaves as grounds: 179 looks and 98 mixes in 32 places, 22 left out of 120 (generator version 21; the 121 old backgrounds keep their numbers). `smogtours-gen3ou-994128` plays plain `undella_bay` again and `gen9vgc2026regf-2630713962` plays `lostlorn_forest_leaves` (W9-171, W9-179).
- An avatar that is a number takes the name Showdown's client gives it (`src/script/avatar-names.ts`, through @pkmn/img), in both games and in live play: of the numbers 0 to 399 the library names 294, Black 2 has a class for 181 and Emerald a front picture for 107. Emerald's row says the name, so 13 avatar rows in 11 snapshots moved and no instruction did (W9-173).
- The Gen 5 page puts the empty lines, time stamps and end-of-turn marks in a closed list under the rows, so every log line is still on the page. The picker stands by generation, the double last. One line of RetroArch's config turns the fast-forward notice off (W9-175, W9-185).
- The cut-name row names its places, and a spec holds each class that a number finds to the number's own trainer (W9-173, W9-180).

### Streams that #203 changed

- Test replays whose stream the shield changed, nine singles: `gen3randombattle-2717609379`, `gen4ou-2719079523`, `gen5ou-2718717830`, `gen7ou-2720097353`, `smogtours-gen2ou-993907`, `smogtours-gen3ou-994086`, `smogtours-gen3ou-994128`, `smogtours-gen3ou-994141` and `smogtours-gen9ou-886489`; and four doubles: `gen5vgc2013-2715845058`, `gen9championsvgc2026regmcbo3-2724414270`, `gen9vgc2026regf-2630713962` and `gen9vgc2026regi-2630412269` (W9-165). Every singles log with a Protect block changes in the pool, 103 in the plan's census, and no other test replay's stream moved but its version.
- The pool's 49 logs of the lasting changes, from the step's own comparison: Gen 9 singles 19 (`gen9ou-2719602614`, `gen9ou-2719606499`, `gen9ou-2719609317`, `gen9ou-2719612465`, `gen9ou-2719617174`, `gen9ou-2719629082`, `gen9ou-2719638352`, `gen9anythinggoes-2724114891`, `gen9anythinggoes-2724169154`, `gen9anythinggoes-2724264348`, `gen9monotype-2724288707`, `gen9monotype-2724294789`, `gen9ubers-2724230053`, `gen9ubers-2724236452`, `gen9nationaldex-2724239889`, `gen9nationaldex-2724242490`, `gen9nationaldex-2724246598`, `gen9nationaldex-2724251571`, `gen9nationaldex-2724282996`), Gen 8 singles 1 (`gen8randombattle-2721274985`), Gen 6 doubles 2 (`gen6vgc2016-2723239100`, `gen6vgc2016-2723713048`), Gen 9 doubles 5 (`gen9vgc2026regi-2630857198`, `gen9vgc2026regf-2630279596`, `gen9vgc2026regf-2630476074`, `gen9vgc2026regi-2630682230`, `gen9vgc2026regi-2630685175`) and Gen 7 doubles 22 (`gen7vgc2019ultraseries-1056087785` and 21 more of that series). No test replay's stream holds Primal Reversion, Ultra Burst or Power Construct; the 49 are pool logs (W9-157, W9-165).

### Issues that stay open

- #194 (a Gen 9 OU practice battle in Emerald): every step is built and merged. Open: criterion 5, the user's own Gen 9 OU battle against a friend (O10, W9-92). The question `tryout-swap` asks when the try-out may restart with Emerald and the add-on's reinstall (W9-104). #194 closes once that battle passes.
- #201 (checks under load, third round): every criterion but the fourth is met. Criterion 4, the note to the expansion about two script lines of the trap's diagnosis, waits for the user's answer to `upstream-report`; the recommendation is not to send it, for reasons on the review page (W9-124, W9-139). #201 stays open after the pull request of stage 6.
- #178 and #185 stay as wave 8 left them, their questions `tryout-public` and `check-185` open on the review page (STATE.md of 13.12.2026; no entry of the notes).
- #49, #145, #147 and #29 stay parked.

## Evidence

The checks of stages 1 to 3 ran in `-wb`, which holds the pinned expansion tree, so the specs that read it ran; stages 4 and 5 ran in `-wa`, where they skip. Every step ran its red specs before its code but a few booked cases: s2b's steps 1 and 4 for part of their specs, s2a's step 1 (a pure move), s3a's step 4 and s4a's steps 4 and 5 (W9-35, W9-37, W9-41, W9-82, W9-99, W9-100). From 11.12.2026 11:56 UTC a lane step ran its check in CI, and only a lane's last step ran `npm run check` on devbox. CI ran green on every push of the lane branches but seven: db08af7 (a report spec still counted 85 effect lines, W9-15), e5583bd (two stale entries after `sendInSwap` moved, W9-40), 6de8d05 (a live spec expected the old reason, W9-61), 8c8526a (the site spec: the live page was an input of the public build, W9-83), a8bbaaa (a flaky spec of #192's that had sat in `master` since #208: 24 of 1,500 simulated battles ended at a critical hit, W9-94), da9b528 (a spec of #199 played four battles with a script build per act and passed 5 s, W9-140) and 34d5139 (`scripts/gen5-built.test.ts` pins the list's element ids, W9-175). A newer push cancelled one run (W9-88). The browser tests and every engine run ran on the build machine alone.

- S1, lane b: the module baseline at 143494c, 53 streams and 1,599,831 frames, every CRC equal to wave 8's (W9-4); the probe in its 3 h box ran 2 h 45 min: the party list returns in the ROM and hangs in the module (W9-8); 17 of 17 ROM tests, 377 Replay tests, `rom:build` exit 0 (W9-17); the module's A/B 53 of 53 streams frame for frame (W9-19); 32 snapshots changed on their first line alone (W9-13); its check 7,941 passed, 30 skipped (W9-13); lane end check exit 0 in 10:33 (W9-20); 36 of 36 order tests after the review (W9-22). Review: 25 Confirmed, 3 Wrong (all prose), 6 Unclear, 2 missing tests (W9-21).
- S1, lane a: the by-name check 37 fixture files, 145 cells, 0 hits (W9-7); checks 7,586, 7,598, 7,602 and 7,611 passed, 407 skipped, lines 95.71 %, branches 94.52 % at step 3 (W9-5, W9-6, W9-10, W9-14); the plays scene 21 of 21 blocks and 11 of 11 fine blocks, the conditions scene 61 of 61 and 10 of 10 (W9-24); Gen 2's first 50 blocks 50 of 50 in 18.7 min, 18,936 frames, every mark before block 45's answer equal to wave 8's run 162, 187 requests all local (W9-28). Review: 38 Confirmed, 2 Wrong, 8 Unclear (W9-25); the lane's check coverage 95.7 % lines, 94.6 % branches.
- S1, the stage: the check 550 files, 8,045 passed, 31 skipped (W9-30); CI green on the pull request.
- S2, lane b: `rom:check` Replay 383 of 383 after step 1 and 393 of 393 after step 2, 398 of 398 after the review; the menus stream 6 of 6 picks to END at frame 2,733; `gen9ou-2719598518` as a live battle 43 of 43 picks with 1 Tera and 10 forced lists, END at frame 53,546 in 138 s; the A/B 53 of 53 streams, the 52 with a baseline equal on every frame; its check 8,097 passed (W9-37, W9-39, W9-44, W9-47). Review: 26 Confirmed, 2 Wrong, 13 Unclear (W9-45).
- S2, lane a: the e2e of the tabs 6 passed (W9-38) and 4 of 4 after the review (W9-52); H4 `s2a-4-practice-old-1b` exit 1 after 24 of 24 menus (the control bar's pause, W9-46), `-1c` exit 0 in 59 min, H5 exit 0 in 94 min with both chance scenes (W9-49); its check 7,699 passed (W9-49). Review: 27 Confirmed, 5 Wrong, 4 Unclear (W9-51).
- S2, the stage: the check 569 files, 8,138 passed, 31 skipped, in 11 min (W9-54).
- S3, lane a: `src/live`, `src/web` and the add-on's specs 1,229 passed (W9-66); the tabs e2e three times in a row in both clients and 16 of 16 for the add-on and practice (W9-77); 173 specs and twelve faults that each fail one (W9-79); `e2e/live-emerald.spec.ts` 11 passed, the battle 4 of 4 repeats, the check 7,949 passed, 417 skipped; the Ogerpon replay 52 of 52 menus to END at frame 64,681 with a higher limit (W9-85); step 6 467 specs and 13 faults, each red (W9-87); H7 31 turns, 36 menus, 84 min, 189 requests all local (W9-65). Review: 5 defects that can wait, 4 missing tests, 3 Unclear, 0 Wrong (W9-86).
- S3, lane b: the census over 1,796 public and 144 simulated logs after each step: 41 public logs throw as before, 216 change after S2, 78 after S3, 1,791 streams equal after S4 (W9-59, W9-63, W9-68, W9-70); three ROM runs reach END, 37 of 37, 25 of 25 and 21 of 21 ops, with 17 frames looked at (W9-75); its check 8,271 passed (W9-72). Review: 19 Confirmed, 3 Wrong, 5 Unclear, no code defect (W9-74).
- S3, the stage: the check 584 files, 8,363 passed, 31 skipped, in 10:33 (W9-89).
- S4: the module's A/B over 53 streams in 1:11:47, 50 equal on every frame, two moved by #197 (W9-95); the whole battles of `wasm:live`: seed 86 (34 turns, 41 menus, 492 Pokémon equal to the requests, END at frame 61,097) and seed 35 (24 turns, 33 menus, 396 equal, END at frame 40,602) (W9-97); `live:emerald` seed 7 (35 turns, 43 menus, 17.8 min), seed 5 (69 turns, 76 menus, 33.9 min), and seed 5 again on the final code (70 turns, 76 menus, 32.1 min, END at frame 110,493), each with one winner in the client's log, the page and the module and no request off the machine in 398, 762 and 734 requests (W9-102, W9-110); the lane's check 8,477 passed, 32 skipped, lines 95.21 %, branches 94.16 % (W9-105); both Emerald e2e files 12 passed (W9-105); ROM tests 399 of 399. Reviews: steps 1 to 5 merge with nine findings that can wait and no claim wrong (W9-101); steps 4b, 6 and 7 the code holds, nine sentences to fix, eight findings that can wait (W9-106).
- S4, the stage: the check on the merged stage 592 files, 8,084 passed, 417 skipped; three CI runs green (W9-112).
- S5, lane a: three probe runs in Black 2 of 36, 13 and 15.5 min (W9-114); 20 simulated battles each with two alike and with a Zoroark and 170 fuzzed battles, 10,531 builds with no mismatch, 5,730 specs, coverage 99.78 % and 96.57 % (W9-118); 240 fuzzed doubles with no error and 7 whole doubles, 6,749 specs (W9-125); the whole live double (`199-6-live-double-2`, 13 turns, 72 min, parties equal at 18 of 18 menus) and a second (`199-7-live-double-3`, 69 min, 17 of 17) with the run scripts' faults (W9-135, W9-141); the practice double (9 turns, 11 of 11 menus, 20:13 to 21:09), the single with two alike (`199-7-live-single-2`, 27 turns, 36 menus, 63 min, no miss) and the last double (`199-7-live-double-4`, 13 turns, 17 menus, 71 min, no miss, no play-on) (W9-146, W9-149, W9-150); the solver on 160 random spreads gives the old answers, 24.4 s against 7.9 s (W9-151). Reviews: 31 of 31 fresh simulated doubles whole and seven mutants, no must-fix (W9-132); no must-fix, four small fixes, five rests (W9-138); one must-fix and six should-fixes (W9-147).
- S5, lane b: 404 of 404 replay ROM tests and 1,723 specs after step 1 (W9-113); 414 of 414 after step 2, five red before and seven on a mutant without the redraw, six streams equal to the baseline (W9-115); 53 of 53 shots, 51 streams equal on every frame and `2718267553` parting at its first confusion animation and 297 frames longer, the check with the pinned tree 8,520 passed, 32 skipped (W9-120); 416 of 416 ROM tests and 1,420 `src/gen3` specs after the fix round (W9-122). Review: four criteria met and one in part (W9-121).
- S5, the stage: the check on the first merge 37e9c0c ended red on one spec of 8,785 (the solver, W9-151); on 40b3a41 in 14 min 615 files, 8,359 passed, 426 skipped, lines 95.27 %, branches 94.1 %; three CI runs green on the pull request (W9-152, W9-153).
- S6, lane s6b: the probes showed 7 of 45 windows failing under load while the page's own pace was right in 6 (W9-123); 18 live windows, quiet and loaded, page 0.998 to 1.001, where the old gate would have failed one; a clock at 0.9 and a hash on the main thread each fail quiet and loaded (15 spells to 1 and 10 to 1) (W9-129); five rounds under load, the old tests red in 3 of 5 and the new ones green in 5 of 5 and in a quiet run; 36 windows with the page at 0.998 to 1.002, of which the old verdict would have failed 4; the e2e of the Gen 3 page 45 passed; its check 8,688 passed (W9-137). Review: no must-fix, #200's five criteria met, #201's met but the fourth, two loose statements and one missing test, all fixed in step 5 (W9-139, W9-142). Merged as b7d2315; CI green.
- S6, lane s7b: engine tests four, replay tests 420 of 420 after step 1 (W9-147); the Gem and shield rows with no snapshot moved over 1,957 logs (W9-148); 439 of 439 replay ROM tests after step 3, red before in 17, 6 and 1, 4 of 4 shots, 41 shields in 13 test replays, `2718267553` equal on every frame (W9-155); 73 `detailschange` lines that Emerald could not show now play and 49 pool logs change their stream (W9-157); six private lane streams through the ROM and the module in 9 min, `rom:shots` 53 of 53 in 34 min, 54 streams against the version 13 module in 81 min: 39 equal on every frame, the 13 replays with a shield differ from that block on, two without a baseline (W9-161); the check on d39de09 exit 0, 631 files, 8,995 passed, 33 skipped, statements 94.92 %, branches 93.96 %. Review: 0 must-fix, 2 should-fix, 9 rests, 24 checked and right; all seven criteria met, two with test holes; the fixes pass 3,221 specs with 16 skipped and move no snapshot (W9-165, W9-167). Merged as 0af24e6; CI green on ee95435.
- S6, lane s6a: the Gen 5 folders' 2,994 specs with all five mutants caught after step 1 (W9-156); five mutants caught and seven of seven binding lines matching the pinned handler (W9-158); twelve mutants, 156 doubles 790 to 733 unplayed rows, "several hits" in 11 replays before and 3 after, 80 singles 216 to 195 (W9-159); a live fuzz of 32 of 32 whole battles with Ally Switch, 155 of 156 doubles build, eight mutants caught (W9-160); 18 mutants caught, doubles with an unplayed row 142 to 120, singles 60 to 54 (W9-163); 32 of 33 mutants caught, 3,537 passed, doubles 138 to 80 (W9-172); 624 specs (W9-176). Runs: C 27 of 27 blocks in 19 min, D 33 of 33 in 22 min, E1 40 of 40 in 24 min, E2 35 of 35 in 19 min, A 62 of 62 in 37 min, each with both parties right at every answer (W9-166, W9-169, W9-181, W9-182, W9-187). Review at fa323bc: 1 must-fix, 3 should-fix, 5 rests, 13 mutants, about 2,100 simulated battles built at head and base; the fixes pass 1,500 specs with 23 skipped (W9-183, W9-184). Check on 549aa88: exit 0 in 14 min, 648 files, 8,901 passed, 440 skipped, statements 94.97 %, branches 93.98 %, lines 95.42 % (W9-186). Merged as 3f781b0. Run B, the simulated conditions battle live in the game: 26 min, 14 turns, 16 menus, six of six scenes, no miss, both parties right at 13 of 13 checks (W9-190). Run F, the live double with Ally Switch: a first run played whole and failed on a counter of the run script (W9-191), the second on the fixed script met all 14 scenes in 70 min, 16 menus, both parties right at each (W9-193). The near HP numbers stay hidden after a swap in a replay, as run A shows. Run G, the moment script's conditions scene: 69 of 69 blocks in 34 min, Destiny Bond in Gen 5's order (W9-192).
- S6, the stage: the tree that CI checked on 3161255 is the one that #212 merged; its three CI runs are green (49275724622, 49275724711, 49275771542) (W9-194).
- S7: step 1 passes 1,154 and 1,562 specs with three mutants caught (W9-171); run R1 23 looks in 28 min, R2 22 in 25 min, R3 22 in 24 min, all clean in the integrator's wide view, and the openings of one look per ground clean (W9-174, W9-175, W9-178); step 3 `e2e/gen5-not-shown.spec.ts` 3 tests, `gen5-disc.spec.ts` 5 of 5, 216 specs, three mutants caught (W9-175); run R4: `smogtours-gen5ou-996006` by the page with the speed cap off, 38 of 38 blocks and 112 rows (40 above, 72 in the closed part) equal to the Node replay's, no "Fast-Forward." box on the game, in 22 min (W9-185); step 4 3,096 passed, 17 skipped (W9-179). Review at 3d9c529: merge, no finding blocks; criterion 5 in part before the fix (W9-180). run R5: `gen5ou-2718717830` whole on `route_19_ripples`, 59 of 59 blocks, both parties as the state at each answer, in 27 min (W9-188). `npm run check` on f96cb07: 657 spec files, 9,356 passed, 35 skipped, statements 94.95 %, branches 93.94 %, lines 95.4 % (W9-189). The pull request's three CI runs on d4e35ce are green (49276843790, 49276847093, 49276856576) (W9-196).

## Decided without the user

Each entry gives the scene, the choice and what a reversal costs, and the options where the choice had more than one; "by recommendation" means the planner's or reviewer's recommended option, with options and reversals in the plan or review. 53 entries hold a choice: 7 in S1, 9 in S2, 8 in S3, 4 in S4, 10 in S5, 10 in S6, 3 in S7 and 2 at the gate. Records with no choice and the user's answers sit at the end.

### S1

- W9-2 #191's plan, D1 to D18 by recommendation: two menu kinds, no per-slot party state, no disabled bit, no position byte, Bag and Run end the op with no pick. O1 widens lane b's files by 50 snapshots (32 changed), four specs, `src/web/wasm/progress.ts`, a new `src/web/wasm/defines.ts` and `docs/plan.md`; O2 four steps in place of the issue's three; O3 a close word that cannot end the party menu waits until the player leaves the list; O4 waits for the probe. Reversal: a stage-2 move of the edits; one step.
- W9-3 #195's plan, D1 to D12 by recommendation: grants for `scripts/gen5-fixtures-compared.ts`, `src/gen5/bw2-flow-numbers.ts`, `src/gen5/bw2-numbers.ts`, a new `scripts/gen5-derived-complete.test.ts`, `scripts/gen5-hand-lists.ts` and the scene files; the by-name check skips 0 and -1 and reads the checkout's listed files; the guard scans every top-level declaration; a charge turn of its own is listed by name and its play becomes a rest; the unseen Zoroark refuses in words; one row per folded line; a separate constant for Sleep Talk's caller; a new hand scene; stream bytes first, an emulator run only where blocks moved. Reversal: a step that plays the charge turn; a built disguise.
- W9-8 The probe found the module's party list hanging. (a) a new step after step 3 confirms the cause and fixes it in `rom/gen3/wasm/`, (b) our own party list in C, (c) a battle type change. Chosen (a); the step count goes to five. Reversal: (b), a larger C step.
- W9-19 The module check of #191's fix stays in `.waves/09/s1b/probe/` (`live.mts`), since `scripts/wasm-run*` has no key script and sits outside the lane. A tracked key script goes to #192 (D22). Reversal: none needed.
- W9-21 (D-W9-191-age) `Replay_LiveAtFrame` counts a menu's age from the action menu alone, so a close word that arrives in the first frames after the move menu or the list acts too early. (a) fix now with a ROM build, `rom:check` and a module rebuild, (b) carry it to #192, whose page writes the close word first, with its red test there. Chosen (b). Reversal: one ROM cycle in stage 1 in place of stage 2.
- W9-24 Gen 2's whole run: step 4 moved one of its 113 blocks, so the lane does not close without the run. The integrator queued it with a 45-minute wait. Reversal: none needed.
- W9-27 The whole run gave up a second time at the 6.5 GB memory bar (4.6 GB free). (a) wait for 6.5 GB, possibly for hours, (b) play the first 50 blocks at the Gen 5 bar of 4.7 GB, which covers block 45, the one block step 4 moved, (c) lower the whole run's bar under wave 8's crash. Chosen (b); the whole run follows when memory allows. Reversal: the whole run before the gate in place of after the stage.

### S2

- W9-33 #192's plan, six steps, by recommendation: version 12 with a flags byte, rule 9, the follower in `src/live/party.ts`, the live build cut at each request (a probe over 133 cuts of four Gen 9 replays: the tables change at 14 cuts, so they are fixed at the turn-1 request). O1 widens the lane's files by the rom-shot specs, `party-state.ts`, the testing modules, `docs/wasm-spike.md`, `docs/plan.md` and `GLOSSARY.md`; O2 reuses the module baseline of 143494c, which matched the lane's base on 52 streams (saves about 80 minutes); O3 the foe's nickname and shininess stay as Team Preview shows them, a rest; O4 six steps for the carried points. Reversal: a move of those edits; one baseline run.
- W9-34 #196's plan, four steps, by recommendation. O1 widens by `scripts/live-server.ts`, its spec and two new e2e specs; O2 R51 reverses ADR 0011's line that an old add-on works with a reload per battle, and the page asks for the reinstall; O3 the client re-fetch where the try-out runs happens only when the try-out moves to merged code, with the user's say; O4 the typed name through two client edit rules. Reversal: the old line back; one rule each.
- W9-38 (D-W9-196-takeover) When the tab that holds the claim closes at an open menu, the other tab never takes over, in both clients. (a) carry it to #193 with the test pinned as an expected failure, (b) fix it in #196, against the plan's file boundary, (c) a new issue. Chosen (a), by the plan's rule that a finding in the add-on goes to the ledger. Reversal: one small issue.
- W9-39 (D-W9-192-shotnote) `scripts/rom-shot-scenes.ts` still places `CB2_ReplayRefused` in the old file. (a) step 6 widens by that file and fixes the comment, (b) the integrator fixes it at the lane's end, (c) leave it. Chosen (a). Reversal: one line.
- W9-43 (D-W9-196-h4tmux) H4 needs 75 to 90 minutes of emulator time and a long memory wait. (a) its own tmux session with a 300-minute wait and a watcher, (b) a background task after lane b's last run, (c) wait for the user. Chosen (a). Reversal: none.
- W9-45 (D-W9-192-ac3) AC3 asks for "a spec over a replay with several switches". (a) accept `live-pick.test.ts`, a Gen 9 battle in @pkmn/sim with real requests, with `live-cuts.test.ts` over two replays holding 15 and 21 near switches, (b) add a replay-based follower spec, (c) ask. Chosen (a), since the sim checks the follower against Showdown's own requests. Reversal: one spec.
- W9-51 (D-W9-196-adrnote) ADR 0011's dated note lands in lane a's step 5, not in the booking's pull request. Reversal: none; the note is one line.
- W9-51 (D-W9-196-exports) Lane a may export the tap timings from `scripts/gen5-live-page.ts`, outside its list, so the practice modules import them. (a) one-word exports, (b) copies with a spec that compares them, (c) leave the copies. Chosen (a). Reversal: a revert of four exports.
- W9-52 (D-W9-196-popup) #196's last criterion asks for a frame of a foe's ability pop-up after turn 1, and Black 2 plays nothing for a status that an ability sets. (a) the pull request closes #192 and leaves #196 open for that frame, a practice run with another seed follows the merge, (b) hold the pull request for the run, (c) close #196 and move the frame to the gate. Chosen (a), as with #185 in wave 8. Reversal: a closing line.

### S3

- W9-57 #193's plan, five steps, by recommendation. O1 lane a widens by `src/gen3/live.ts` and the sim testing module; O2 the add-on's header names the viewer's origin; O3 the link and the join move to `src/web/live/`; O4 a refusal reason `tera` with one Black 2 line; O5 a `kind` refusal reads as the reinstall sentence and `RELAY_VERSION` stays 1; O6 #193 runs the Ogerpon replay in the module, and the hang watch and the outcome export go to #194; O7 the page's keys follow mGBA's defaults; O8 the add-on goes into `docs/gen5-backend.md` and a short live section into `docs/wasm-spike.md` for now. Reversal: one header field, a move back, one line, a version bump that forces a reinstall, a step of about 2.5 hours, a map of six keys, a move of text.
- W9-58 #197's plan, five steps, by recommendation. O1 (b) the closing `|player|` line drops as `chat`; O2 lane b widens by `scripts/gen3-phrase-samples.ts`; O3 R18's spec stays as a guard; O4 Protosynthesis's end stays with Quark Drive's at #147; O5 Gravity grounds in the log's order; O6 a hidden Zoroark's Wish names the Pokémon the log showed using it; O7 the unseen revival and the late replace drop as `state`; O8 Stockpile's end stays in the log's place; O9 Booster Energy's pop-up and animation with no line; O10 lane b updates milestone 4's sentence; O11 the module runs the two changed streams; O12 frames of the Gravity, Destiny Knot and Protean scenes for the review page. Reversal: one step's rule or sentence each.
- W9-61 (D-W9-197-livespec) `src/live/battle.test.ts` expected `room` for a player's reconnect after the start, which the script drops as `chat`. (a) lane b changes the two expected reasons, (b) lane a does it and lane b's branch stays red until the merge, (c) give the reconnect its own reason. Chosen (a). Reversal: a two-word change.
- W9-74 #197 asks for the closing `|player|` line to drop "with a reason of its own"; the lane gives it `chat` (O1 b), for the gate to name. Reversal: a word list entry and one set in `src/live/battle.ts`.
- W9-79 (D-W9-193-revival) Revival Blessing asks for a fainted team member, and Emerald's list is the send-out list, which refuses fainted members. (a) no list in Emerald for that request, and the status line sends the player to the Showdown tab, (b) the game's own revive list, by a flag in CHOOSE with C code, builds and a new stream version, (c) leave it. Chosen (a); the move is legal in Gen 9 OU, and only Pawmot and Rabsca learn it. Reversal: (b), one flag and the builds.
- W9-80 (D-W9-193-revival, second half) A part of the stream must end with CHOOSE or END, so the turn's lines before the revival wait for the next part. (a) the game stands still until the pick in the Showdown tab, and the status line says why, (b) a CHOOSE that closes at once, which shows a menu for 8 frames or more, (c) a part that may end without a menu, with C code and a module build. Chosen (a). Reversal: (c), the same C step as the revive list.
- W9-83 (D-W9-193-public) The live page was an input of the public build, and the site's spec refused it. The live page leaves the public build and stays on the dev server; the spec also keeps out `src/web/live/`. The other way, the page on the public site, is the user's: `docs/plan.md` asks for the user's okay and a question to Showdown's staff first. The integrator had missed the rule when it took over the plan. Nothing was deployed, so nothing public held the page. Reversal: the user's okay first.
- W9-86 (D-W9-193-review) The review's five findings that can wait. (a) the cheap ones now in one small step (F1 and F2 the two message orders around `[Unavailable choice]`, F3 no write of an equal battle, F4 stale comments, T1 specs for `wireKeys` and `runChannel`, U2 the doc names the stand-in), (b) all to #194, (c) merge as it is. Chosen (a); F5, T3 and T4 and the Join button's early opening go to #194. Reversal: none.

### S4

- W9-92 #194's plan, seven steps, by recommendation. O1 the module exports a read of the party and of the outcome (two functions, a module build, an A/B); O2 the page maps L and the game closes the move's description when the menu closes; O3 two invented teams; O4 the built page on the live server, one origin with Black 2 and the add-on; O5 HTTPS through `tailscale serve` inside the private network, and `--also <origin>` for the add-on; O6 the old Showdown client for the run, once; O7 the status lines above the picture with their height reserved; O8 `LiveChoice` stays in `src/gen5/hook.ts`. Reversal: a build and a run; one key and one C change; two lists; a route; one command; another run; CSS; a move.
- W9-101 (D-W9-194-review) The review of steps 1 to 5: findings 1 (a part the game refuses leaves Join closed until a reload), 2 (the description window's test cannot fail), 7a (one rule read twice) and 8 (a stale comment) are fixed in step 4b; the others go to the gate as rests. Reversal: each is a small change of its own.
- W9-102 (D-W9-194-sound) One page error is exempt in `live:emerald`: the Showdown tab's missing sound, whose client holds no sounds, with those words only and after a sound answered 404; the run prints it, and any other page error fails. Reversal: delete one rule.
- W9-106 (D-W9-194-review2) The second review: the nine sentences of the documents, the failure reported twice (F11), the short run that says "passed" with no winner (F10) and two comments (F17) are fixed now, and the whole battle of seed 5 runs once more on the final code. F14, F15 and F13 are rests. Reversal: none.

### S5

- W9-109 (D-W9-198-plan) #198's plan, three steps, by recommendation. D1 stream version 13 for the confusion animation; D2 no pause before the crash, the spec holds the script's order; D3 Dynamax drops its second redraw; D4 a Mega's box redraws hidden before the animation; D5 the outro over a terrain counts the trainer pixels it shares with the intro; D6 the module baseline from stage 4's A/B; D7 block lines one frame after the game's; D8 the cut look of an "m" becomes a record if one frame of the game agrees. Two of the issue's points rested on wrong assumptions: High Jump Kick's crash has no short pause in the pinned script, and Water Absorb's pop-up before Muddy Water's animation is what the stream plays. Reversal: 12 literals; one row; two lines; one op; one file; one 72-minute run; a format change; one patch.
- W9-111 (D-W9-199-plan) #199's plan, six steps, by recommendation. D1 growth rates from each species' file at the pin; D2 `src/live/truth.ts` rewrites the near side's names before the script is built; D3 the player's own Zoroark by the game's own Illusion; D4 the page waits for the request only where the log leaves more than one answer; D5 two alike in a replay play where Team Preview shows the whole team and no Illusion is possible; D6 the first menu closes by keys from any screen if the probe finds a safe chain; D7 every Gen 5 double with Team Preview plays, practice offers Doubles OU; D8 a target Showdown does not ask for is dropped; D9 the page learns that a tied battle has ended. Reversal: one generator module, one module, one rule, one condition, one key list, one refusal, one function each.
- W9-119 The fuzz stopped 144 times in the runs' picker, on the turn after Hyper Beam and its like, where Showdown lists the one move "Recharge" and the page's pick answers "must use its move again". The page has the gap since #177. (a) fix it in step 5, which rewrites `movePick`, (b) a new issue. Chosen (a). Reversal: that rule and its spec.
- W9-121 (D2 of plan-198) Review of #198: criterion 1's premise, that High Jump Kick's crash waits, is wrong. (a) leave the crash without a pause, as the pinned game plays it, and hold that with a spec, (b) add the pause the issue asks for and the game lacks. Chosen (a). Reversal: one row in `LINE_PAUSES`.
- W9-126 #199's last step splits in two, so no builder waits through hours of emulator runs: step 6 builds the practice double, its teams and the run scripts, the integrator queues the three runs, and step 7 writes the documents and runs the check. Reversal: none.
- W9-134 The double run `199-6-live-double-2` missed twice more at the target screen. Step 7c repairs both faults before the repeat run starts, so one run pays for all four. Reversal: none.
- W9-135 The doctored message of the live runs changed one HP within the same whole percent, so nothing the game plays changed and the page did not stop. The message now has to change the percent, checked by a spec for all three runs. Reversal: none.
- W9-141 After a menu by taps, a forced pair by keys loses the first arrow, since X does not wake the party list's cursor. (a) the double's forced lists go by touch at every pick, as the single's do, (b) double the first arrow after a touch, which keeps a rule known from two frames alone. Chosen (a). Reversal: the key walk comes back from 13acfb3.
- W9-150 The full check runs once, on the merge of lane a into `wave/09` (37e9c0c), in place of on the lane and again on the merge, since CI checks the lane's head as well. Reversal: one more check of about 15 minutes.
- W9-151 (D-W9-199-solver) The check on 37e9c0c ended red on one spec: the double's first test took 6.0 s beside lane b's module build against the 5 s limit. The profile gave 11.4 of 13 s to `solveSpread`, which built the tables of up to 4,096 combinations under each of 25 natures before comparing the cost. (a) the solver weighs a spread's cost before its tables, (b) a longer timeout for the spec, (c) the check once more when the machine is quiet. Chosen (a), since the same time held the page at a live battle's start. Reversal: one function.

### S6

- W9-124 #200 and #201's plan by recommendation. `pace-edge` a: the gate measures the page's own pacing at each grant, so a page 10 % slow fails on any machine; (b) accept the edge and write it down. D1 the trap test's file alone runs in full Chromium; D2 it stops by a real out-of-bounds read of our own small module; D3 after END a new pick keeps the ended run's counts as #129 ruled, and only a stop drops them; D4 the counters after END get a named cause in `docs/sound-skip.md`, no code; D5 `--all` plays our own streams too; D6 seven pairs and a coin toss at 1 in 100 for dry spells; D7 the stack goes into `outcome.json` alone; D8 no whole module run where the module's bytes stay equal. `upstream-report` goes to the user; the recommendation is not to send it. Reversal: one module and its specs for `pace-edge`; as in the plan for the rest.
- W9-129 Two departures from the plan, both stricter: no ask is left out of the pace gate's sum (it works out the frames the tick rule must let go), and ten pairs with one coin per pair in place of seven. Reversal: two modules and their specs.
- W9-131 #202's plan, seven steps, by recommendation. D1 the check goes out only while a counted condition stands; D2 Rapid Spin's lines in the log's order; D3 a berry, a Sash, a Balloon or Justified between two hits plays; D4 the cheap causes below one in ten come along as table rows; D5 two live runs, one for the conditions and one for Ally Switch; D6 the double faint is fixed in step 3. The plan's premises held in part: the counts matter to live play alone, the count-before-faint order splits by generation (Gen 1 to 4 count first, Gen 5 and later faint first; 2,126 logs, no mixed case), and each Destiny Bond KO sent its user's faint twice. A disguised Zoroark beside its copy keeps its refusal by name. Reversal: one condition and the kept replays' marks; an hour; a list; none; an hour saved against a failure harder to place.
- W9-144 #203's ten details by the plan's recommendations, all a. D1 the second criterion closes as a record with an engine test (b, the issue's order against the game). D2 targets not hit come in the game's steps (b, the log's order). D3 the shield comes with its short pause (b, without; c, the pause before the other failure lines too, a rest). D4 three looks of FORM_CHANGE for the Primals, Ultra Burst and Power Construct (b, the Mega op picks by species; c, an op of their own). D5 the primal weathers' words and look stay out, an issue proposal for the gate (b, inside version 14). D6 no new fixture. D7 one stale module baseline refreshed, no full run. D8 `formChange` with a scene field, no new event kind. D9 this lane admits the Gems' `[move]` mark, and #202 takes it from here. D10 the "Not shown" row for Yawn's end goes. Reversal: one module; a stream version for D4; version 15 for D5.
- W9-157 The plan built the lasting change from the `-primal` or `-burst` line and dropped `detailschange`; the step turned that round, since a line's drop is decided before later lines are known: `detailschange` builds the event, and `-primal` and `-burst` drop as state. Checked over the pool: all 45 such lines stand right after their `detailschange` line. Reversal: the two rules in `src/script/rules/lasting-forms.ts` and `drops.ts`.
- W9-158 No pairing reader for the seven binding moves' lines, which the integrator compared once with `HandlerBindTextSet` in the pinned source (seven of seven match). The real-file specs hold the labels to the handler, not the pairs. A reader would cost a generator version; a later swap of two labels would show in the backend spec on invented text. Reversal: a pairing reader.
- W9-162 Runs D (Ally Switch) and C (Bullet Seed's knock-out) of #202 go now, on 739bb1c, rather than after step 7, while the machine is free; a later step that moves their blocks runs them again. Reversal: the runs once, later.
- W9-163 The client's turn check stays at the `turn` line, so a side's or field's end stands before it, where the game has it first; nothing reads the client's counts between the two. Reversal: the place of one command.
- W9-164 #203's branch goes into #202's lane now, because step 6 needs the script's Gem mark of #203 and both lanes end the same night. Stage 6's pull request then closes #200, #202 and #203, and stage 7 holds #204 alone. Alternative: pick the script part of one commit and keep the stages as cut. Cost of the choice: one pull request to read in place of two.
- W9-183 The review of #202 found a must-fix: Magic Room's end throws once its setter has left the field. The silent end of a bind is listed as unplayed, as Taunt's and Encore's are. Alternative: the line joins the block in which the binder left. Reversal: one rule in the packer.

### S7

- W9-170 #204's plan, four steps, by recommendation. D1 a, the grass ring around bare earth joins the grounds; D2 a, Undella Bay's shore joins if its frame is clean; D3 a, the three noise reasons sit in a closed disclosure under the rows, since "no silent drops" holds on the page; D4 a, the pages import @pkmn/img (37 kB with brotli); D5 a, the near trainer's row names the one line that cuts the name; D7 a, Emerald's row says the avatar's name in place of its number. D6, the same list and picker for Emerald's pages, and a veto on the looks by picture go to the gate. Findings against the issue: 448 of 592 far numeric avatars in 1,957 logs name a trainer that Black 2 has no class for, so a class comes to 144; one reported wrong pick was a misreading (a gym leader's name in the class word and the player's own name beside it), so criterion 5 has no wrong pick to start red from and its spec is proved by mutants; RetroArch draws the banner into the canvas. After the merge every checkout needs `npm install`. Reversal: one word; a frame; a disclosure; one function; one row.
- W9-175 Step 4 starts on #202's document commit, merged into this branch, rather than after #202's whole merge. Cost: one more merge if #202's review changes a document.
- W9-178 The nine `earth` looks that the plan named leave: `desert_resort_earth`, whose base shows the same ring; the winter ones of the forest and Undella Bay, which show snow; and the summer and autumn ones of the forest, Undella Bay and Giant Chasm, which differ from spring in the ring's shade alone. 58 stay. Reversal: a name moved between two lists.

### The gate

- W9-198 (D-W9-198-scout) The user moved every role to Opus 5.6 and Sonnet 5.6, and the scout ran on Haiku 5.5, which has no 5.6. (a) the scout moves to Sonnet 5.6 at effort low, as "everything" reads, (b) it stays on Haiku 5.5. Chosen (a). Reversal: one line of its agent file.
- W9-198 (D-W9-198-effort) The efforts of the roles stay as they are: builders medium, planner, reviewer and tester high, scout low. Wave 10's figures then show the models' change alone. Reversal: one line per agent file.

### Records with no choice

- W9-1, W9-4 to W9-7, W9-9, W9-10, W9-13 to W9-18, W9-20, W9-23, W9-26, W9-28 to W9-32, W9-35 to W9-37, W9-40 to W9-42, W9-44, W9-47, W9-48, W9-53 to W9-56, W9-59, W9-60, W9-62 to W9-72, W9-75 to W9-78, W9-81, W9-82, W9-84, W9-85, W9-87 to W9-91, W9-93 to W9-100, W9-103 to W9-105, W9-107, W9-110, W9-112 to W9-118, W9-120, W9-122, W9-125, W9-130, W9-133, W9-136, W9-140, W9-145, W9-146, W9-149, W9-152, W9-153, and for stages 6 and 7 W9-123, W9-127, W9-128, W9-137, W9-142, W9-143, W9-148, W9-154 to W9-156, W9-159 to W9-161, W9-166 to W9-169, W9-171 to W9-174, W9-176, W9-177, W9-179, W9-181, W9-182, W9-184 to W9-187: steps, runs, merges, the review page's versions and fixes carried out.
- W9-11, W9-12 (the cost baseline and #206's merge), W9-22 (memory freed), W9-73 (the disk cleanup) and W9-108 (the correction of "last stage"): process and the user's calls.
- W9-25, W9-132, W9-138, W9-139, W9-147, W9-165 and W9-180 (reviews whose findings went back to the builder or into the rests; W9-180's fix closed criterion 5 of #204): rulings on evidence.
- W9-50 (Black 2 plays no status that an ability sets, a rest), W9-94 (the flaky spec of #192, found by CI and fixed in #194's step 3) and W9-72 (the service's HTTP 403 and a container restart cut off running steps, started again): findings and interruptions with no choice.
- The user's answers: W9-1 (`wave9-cut` a, `w9-fixes` a, `borrowed-slots` c), W9-12 ("Apply all" for #206), W9-22 (memory freed), W9-73 (`disk-cleanup` a). At the gate: W9-198 (`wave10-cut` a, `w10-fixes` a, `usage-meter` a, the usage meter off the page, the new models). The questions `tryout-swap`, `tryout-public` and `check-185` stayed open through the gate; so did `upstream-report`, which joined the page on 13.12.2026 (W9-124).

## Gate

State on 14.12.2026:

| Stage | Lane | Issues     | Pull request | State                                                         |
| ----- | ---- | ---------- | ------------ | ------------------------------------------------------------- |
| S1    | b    | #191       | #207         | merged, 0f814ca                                               |
| S1    | a    | #195       | #207         | merged, 0f814ca                                               |
| S2    | b    | #192       | #208         | merged, 1996acc                                               |
| S2    | a    | #196       | #208         | merged, 1996acc; its last frame came with #209                |
| S3    | a    | #193, #196 | #209         | merged, a3cd143                                               |
| S3    | b    | #197       | #209         | merged, a3cd143; one criterion not met as written             |
| S4    | a    | #194       | #210         | merged, a8850d1; open for the user's battle                   |
| S5    | a    | #199       | #211         | merged, c5165b3                                               |
| S5    | b    | #198       | #211         | merged, c5165b3; one criterion met in part, its premise wrong |
| S6    | s6a  | #202       | #212         | merged, 21117ff                                               |
| S6    | s6b  | #200, #201 | #212         | merged, 21117ff; #201 open for `upstream-report`              |
| S6    | s7b  | #203       | #212         | merged, 21117ff                                               |
| S7    | a    | #204       | #213         | merged, 299f1a5                                               |

Criteria that stand other than as written:

- #197: the closing `|player|` line drops as `chat`, with the other lines that carry no battle, and has no reason of its own (O1 of the lane's plan).
- #198: High Jump Kick's crash gets no pause, since the pinned script has none there; a spec holds it (W9-109, W9-121).
- #193: a choice in the Showdown tab closes Emerald's menu once the turn plays, since Showdown tells a client nothing of its own choice (W9-86).
- #192: the spec over a replay with several switches runs over a battle in `@pkmn/sim` with real requests (D-W9-192-ac3).
- #203: the effectiveness line before Calyrex's faint closed as a record, since the game's order is the stream's; an engine test holds it.
- #204: the challenge line's class word had no wrong pick to start red from, so mutants prove its spec (W9-170, W9-180).
- #201: the note to the expansion waits for `upstream-report`.
- #194: the user's own Gen 9 OU battle waits for `tryout-swap`.

On the review page at the gate, the first three answered on 21.12.2026 (W9-198):

1. `wave10-cut`: what wave 10 takes. (a) Viewer v2, milestone 5: jump to a turn, flip the sides, exact HP for random formats, a background per format and the rating, in both games, with the approved rests in the second lane. (b) More live play: doubles in Emerald, then Mega Evolution, Z-Moves and Dynamax as choices. (c) A wave of rests alone. Recommended: a, the roadmap's next step, while live play waits for the user's own battles. Milestone 8 is no option yet: the look of 14.12.2026 found no source and no licence for its candidate (W9-195). Answer: a.
2. `w10-fixes`: the rests as nine issues in four bundles (below). (a) file all nine, by their use to the user, (b) file only the parts the user's note names, (c) file none now. Recommended: a. Answer: a.
3. `usage-meter`: the plan's usage meter, which sets wave 10's pace. Answer: under three quarters, so wave 10 starts with two lanes. The user took the question off the page for good, and `AGENTS.md` no longer asks for the reading.
4. `tryout-swap`: when the try-out may restart with Emerald on it (#194).
5. `check-185`: the user's own battle in the served client, played to its end in Black 2 (#185).
6. `tryout-public`: the user's Gen 5 OU battle against a friend through the add-on (#178).
7. `upstream-report`: whether the expansion hears of two script lines (#201).

The bundles of `w10-fixes`, nine issue proposals:

- Emerald's viewer: the primal weathers' words and look (R47); the list of unshown lines and the picker as the Gen 5 page has them (R61); the small cases of the script, the stream and the ROM tests (R5, R42 to R46, R48 to R53).
- Black 2: statuses that an ability sets, with the ability's pop-up in Emerald (R23); doubles and conditions, third round: Yawn, confusion's end, Wide Guard's block, Sky Drop, the Eject Button and a Substitute among spread targets (R24, R33, R34, R37 to R39, R41); the reason behind each move that the menu bars (R35), with the backend's small guards, a split of two long run scripts and Gen 2's whole run (R25, R26, R31, R32, R36, R40).
- Live play: Emerald's live page lists what the game does not show, and Revival Blessing opens the game's own list, with specs for the rare switches (R2, R7, R8); the loose ends of the add-on, of both live pages and of the runs (R1, R3, R4, R6, R9, R12 to R14, R16, R17, R19 to R22, R27 to R30).
- The pages and the checks: in one issue, trainer classes for more numeric avatars (R58), the checks' blind spots, a spec that holds the clock's two leads equal, the browser test of a second pick and the size of `@pkmn/img` (R54, R55, R64).

Left outside the bundles: R10, R11, R15, R18 and R56 are notes; R57 and R62 hang on the user's own word; R59 and R60 wait for a wish; R63, one line of `AGENTS.md`, is corrected with this booking and left the list.

## The next wave

Wave 10 builds the second version of the viewer (milestone 5, `wave10-cut` a): jump to a turn, flip the sides, exact HP for random formats, a background per format and the players' rating, in Emerald first and then in Black 2. The second lane takes the nine issues of `w10-fixes`, by their use to the user: the statuses that an ability sets and the third round of doubles in Black 2 come first. The cut with its stages comes with wave 10's own booking, `docs/waves/wave-10.md`.

The user moved the agent roles to Opus 5.6 and Sonnet 5.6 on 21.12.2026 (W9-198). Wave 10 runs on them, and `docs/agent-costs.md` holds wave 9's figures for the models before.

## Rests

Each rest names its scene and its source. Numbers follow at the gate, with the question that bundles the open ones into issue proposals. The rests that a later entry closed left the list.

Emerald's live play and the module:

- R1. The foe's nickname and shininess stay as Team Preview shows them; no later request updates them (W9-33, W9-45).
- R2. Gen 9 drag-ins, Baton Pass and Revival Blessing through the follower have no spec of their own (W9-45).
- R3. `NO_TYPE` repeats `stream/choose.ts`'s number, and a request with more than four moves is cut without a word (W9-45).
- R4. Recharge shows the front's first move in the live build, and a move with no PP in the request shows 1 of 1 (W9-41).
- R5. After a ROM test timed out, the next test in the same worker stopped once with a malloc assertion (W9-17). Nobody has reproduced it.
- R6. When Showdown's new request comes more than a frame after a refusal, the old menu can open for about 8 frames (W9-79).
- R7. Revival Blessing asks for the game's own revive list: a flag in CHOOSE, C code, a build and a new stream version, beside a part that may end with no menu (W9-79, W9-80, W9-92). A proposal for the gate.
- R8. The live page has no list of what the game does not show (`fallbacks`) (W9-79, W9-92). A proposal for the gate.
- R9. With a slow foe a pick in the game replaces the pick already made in the Showdown tab (W9-86).
- R10. A turn takes about 30 seconds in Emerald, the start included, and Showdown's battle timer runs on (S4's pull request).
- R11. The `live:emerald` runs used Showdown's old client; the new client played the Gen 5 practice battle (S4's pull request).
- R12. No run compares the pick the page handed out with the one Showdown received (F14), the sound's exemption counts neither the number nor the tab of the 404 (F15) and no refusal was played in the real module (F13) (W9-106).
- R13. The start of the live server takes a page build longer, a symbolic link inside the built `assets/` would be followed (the build makes none), and a free seed of `wasm:live` passes with a scene missing (it prints which) (W9-101).
- R14. The status table of the party check has no spec against the interpreter's, and part of steps 4 and 5 of #194 has no kept red log (W9-101).
- R15. A different battle in the Showdown tab needs a new press of Join (`docs/gen3-live.md`).

The add-on and the page:

- R16. If the script manager loses the closing tab's last write, no tab takes over, and the page says after 10 s that the tab did not answer (W9-77).
- R17. With two tabs open, a reload of the writing tab passes the claim to the other tab and back; unit specs alone, no Black 2 run (W9-77).
- R18. The user's add-on needs a new install for the take-over and for F3's equal-write rule (W9-77, W9-87).
- R19. The real old add-on's regex runs in no spec (T3), and Emerald imports a shared type from a Gen 5 file (W9-82, W9-86).
- R20. `emerald-loop.ts` and `main.ts` have the e2e as their only guard (W9-87).
- R21. The page without isolation and a module that fails to load were not run (W9-82).
- R22. On a desktop a click on the Gen 5 page's lower screen brings up EmulatorJS's bar over it, where a click can pause the game; real touches do not (W9-49). A fix in `src/web/gen5/`.

Black 2's backend and live play:

- R23. Black 2 plays nothing for a status that an ability sets (Flame Body, Static, Poison Point, Effect Spore, Synchronize and the like): no pop-up, line or icon. Emerald plays the status with its animation, line and icon, and leaves out the ability's pop-up (`src/gen3/translate/status.ts`) (W9-50). An issue proposal.
- R24. A charge turn of its own, such as Sky Drop's first, is listed by name and does not play (W9-3).
- R25. The Zoroark refusal is reached only by hand-cast scripts, and the reason strings of `HAND_MOVE_IDS` are shared (W9-25).
- R26. Gen 2's whole run (113 blocks) has not run since #195 and #202 changed its blocks; the first 50 blocks match run 162's marks up to block 45 (W9-27, W9-28). It needs 6.5 GB of free memory.
- R27. In live doubles the question behind RUN and the targets of Me First and Curse were not seen (W9-114).
- R28. A foe's Zoroark sent in beside the Pokémon it poses as stops a live double by name, since no request tells the far side's truth (S5's pull request).
- R29. With Zoroark as the last member able to fight, the game shows Zoroark where Showdown's log names another Pokémon; the page lists it among the fallbacks and the play stays right (S5's pull request).
- R30. The live runs' way back out of a party list after a lost input has a spec, and no run has needed it (S5's pull request).
- R31. First moves of unseen target kinds at the first close, the disguise scenes as the backend's own claim, and the HOME, BACK and FIGHT keys written twice (W9-138).
- R32. `scripts/gen5-live-steps.ts` and `scripts/gen5-live-practice-steps.ts` stand near the line ceiling (W9-147).

Black 2's doubles and conditions (#202):

- R33. A disguised Zoroark beside its copy can still build wrong in a shape no spec pins (one fuzzed log: three faints for four lines); a pair of two alike where the one that left last comes back at another place while the near team holds a Zoroark stops by name (1 of 56 fuzzed battles) (W9-183, plan-202 rests).
- R34. Unplayed and listed, by replays of the 156 doubles: confusion's end 13, the Eject Button 13, Sky Drop 8, Wide Guard's block 7, a Substitute among spread targets 7, Yawn 4 (`docs/gen5-backend.md`). An item that Bug Bite or Pluck eats does not play either, and the game's party keeps the item (W9-172).
- R35. Torment, Disable, Heal Block, Imprison and Gravity bars list the move as unplayed and print no reason, and the menu offers a move that Showdown refuses with its reason (W9-158, W9-177).
- R36. A swap line that names a fainted Pokémon would part the two orders; Showdown's code fails the move before it logs one (W9-160).
- R37. Magic Room's item reaction at its end, a Defiant raise inside Intimidate's pop-up and Download before turn 1 (the game runs it itself with our spreads) (W9-163).
- R38. A side's or field's end stands before the client's turn check, where the game has it first (W9-163).
- R39. The confusion of a disliked pinch berry plays after the berry has left the slot, where the game confuses first (none in 156 doubles) (W9-172).
- R40. Two guards no spec reaches (the `fall` guard of `faints.ts` and the `SC_FAINT` row of the counts, both dead lines), and the generator's reader written before its spec (W9-183).
- R41. A Perish Song faint at a turn's end plays; whether its log line stands in a block needs a probe (W9-159).

Gen 3 lines, script cases and the ROM:

- R42. A hidden Zoroark's Wish in a double with two Wish users can name the wrong disguise; the client keeps one Wish user a side (W9-74).
- R43. Quark Drive's, G-Max Cuddle's and Stockpile's new lines, and the Gravity and Destiny Knot scenes of the ROM beyond three runs, were not played in the ROM (W9-75).
- R44. The closing `|player|` line drops as `chat`; its own reason costs a word list entry and one set (W9-74).
- R45. Booster Energy's clear op comes one op before the game's place, invisible on screen (W9-63).
- R46. `src/gen3/text/phrases-effects.ts` stands at 294 of 300 lines: the next effect phrase needs a new file (W9-74).
- R47. The primal weathers' words and look stay out of Emerald: a lead Primal plays the scene, then the weather ability's pop-up and "The weather changed to Harsh Sunshine!" with fallbacks (17 of the pool's 41 `-primal` lines stand at turn 0) (W9-144, W9-165). An issue proposal.
- R48. No tracked stream drives Primal Reversion, Ultra Burst, Power Construct or the Tera formes through the module; their evidence is `rom:check` and six private streams (W9-165).
- R49. A Prankster move that a Dark target blocks sorts one step late beside an absorbing ability; the Gem's pop-up flushes the text box where the game's script does not; a miss by Fly or Dig is the game's first step and the log cannot tell it from an accuracy miss; the shield for Max Guard and King's Shield was read in the source, not run (W9-147, W9-155, W9-165).
- R50. A `-supereffective` for an ally that shares a disguise's name folds into the disguised target's hit (W9-147).
- R51. Two modules decide which scene a lasting change plays (`form-scenes.ts` and `lasting-forms.ts`); two small points in `rom/gen3/test/replay_test_runner.c` (a misplaced comment, an unchecked index) wait for a C change that asks for a ROM check (W9-165, W9-167).
- R52. From #198's plan: the short pause before the miss, "But it failed!" and "doesn't affect"; the crash of Axe Kick and Supercell Slam, which says the fallback line; TERA's health box, redrawn in place while it shows; and what follows a pop-up, which starts 2 to 3 frames before the game's (W9-109).
- R53. "became confused!" in Emerald still plays without its animation (S5's pull request).

The Emerald page and the checks under load (#200, #201):

- R54. The pair check seldom sees a pick that costs one dry spell on a noisy machine, and the pace gate passes a clock within 5 % and a wrong lead on a quiet machine (W9-139). A machine that holds the worker back for over half a window, or leaves more than about a second and a half between two asks, still fails a right page (W9-129).
- R55. The clock's lead stands in two modules on purpose (`docs/wasm-spike.md`), and no spec holds the two numbers equal (W9-142).
- R56. A re-pick of the stopped run's own replay counts as another pick; harmless, no action (review of #200).
- R57. #201's note to the expansion waits for `upstream-report`.

The Gen 5 page, grounds and avatar names (#204):

- R58. 448 of 592 far numeric avatars in 1,957 logs name a trainer that Black 2 has no class for; two of those trainers alone stand for 188. Pokebw2's unnamed `PKMN_TRAINER_M_*` and `_F_*` classes may draw some of them; nobody has looked. A map by hand breaks AGENTS.md, so it needs a source or the user's word (W9-170).
- R59. The walk would find 47 more looks on grounds the issue does not name: the cave's floor (13) and three grounds of tile classes that pokebw2 has no words for (34, the gym's floor and the forest's among them). A route on a cave's or a gym's floor is a look for the user to ask for (plan-204).
- R60. The rooms of the game's own setups stay outside the walk; #145 keeps EmulatorJS's other notes for the visitor's page (plan-204).
- R61. Emerald's pages keep the long list and the picker's old order; the closed part and the picker by generation are the Gen 5 page's alone (D6, W9-170). An issue proposal.
- R62. The looks' veto: the winter earth looks of two places left while `giant_chasm_winter_snow`, a snow ring too, stays (W9-180).
- R64. No browser test picks a second replay with no apart lines, and @pkmn/img adds about 200 kB raw to the pages (W9-180).

Older rests keep their place: #147, #145 and #29 stay parked; #49 waits for phones.

## Notes

- The build machine's memory held the wave's runs back. Lane a's step 7 stood at 3.4 to 3.9 GB free against the 4.7 GB bar for two hours and ended STUCK (W9-18); Gen 2's whole run gave up twice at 6.5 GB (W9-24, W9-27); H4 waited two hours in the queue (W9-43). An idle editor process of the integrator's session (1.5 GB) was the largest freeable process, twice (W9-22, W9-44). The brief gained a wall-clock limit inside the queue for every module, ROM test and emulator run after a probe's first hang held the slot (W9-8).
- The tool's limit of two hours ended a check (W9-6) and a queued run (W9-37); the check of #191's step 2 ended on a SIGTERM during ESLint at about the time #206 merged, cause unknown (W9-13).
- The service answered HTTP 403 to two running steps on 12.12.2026, and a container restart cut off two more; they ran again with the partial diff kept (W9-72, W9-73).
- The machine rebooted at 05:03 on 13.12.2026. The try-out came back in the same version (W9-98).
- The disk cleanup of 12.12.2026 freed 1.4 GB and moved the disk from 81 % to 80 %, with the user's okay: wave 8's baseline moved aside at stage 1, three module outputs and four frame folders (W9-4, W9-73).
- Stage 4's pull request and the review page said "the wave's last stage" by a mistake of the integrator's, corrected in v111 (W9-108, W9-112).
- The review page grew to 512 files and 27 pictures that it no longer showed left it, each with an equal copy in `review-page/` (W9-153).
- #206 carried ps-dashboard-2's cheaper-wave change over: its trial's figures sit in `docs/agent-costs.md` and wave 10's comparison.
- #203 changed the stream version to 14 at the merge: every other worktree, the live pages and the try-out need a module rebuilt at version 14, or they refuse the streams (review of #203). #204's merge asks every checkout for `npm install` (W9-170).
- The stage 6 lanes ran beside the long runs of #199 and #204 and queued behind them for memory: #203 step 3 took about three hours with its queue and step 5 2 h 29 min (W9-155, W9-161).
- #199's practice doubles ran `scripts/live-run-end.ts`: `scripts/gen5-live-practice.ts` imports it.
- Run F of #202 failed at first on a counter of the run script and ran again on the fixed one, 70 minutes (W9-191, W9-193).
- The read-only look at milestone 8's candidate (`m8-candidate`) came on 14.12.2026: Boundless Black 2 stands at version 1.1.0 as a patch for the player's own file. Its developer's pages name no source, no licence and no build method, so milestone 8 cannot start in wave 10 (W9-195).
