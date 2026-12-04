# Wave 7: Gen 6 to 8 on Gen 3 with their gimmicks' looks, Black 2 closer to its own battles, and the "Not shown" list in plain words

Issues of three milestones: M2 (#129, #130, #133), M3 (#125 to #128, #131, #132, #134, #135, #136) and M6 (#137 to #144). Wave 6's gate of 28.11.2026 set the course; the user answered two more questions on the review page during the wave (`cut-141`, `hold-134`). Eight pull requests to `master`, one per stage: stages 1 to 7 from the wave branch frozen at the stage's end, stage 8 from its lane branch:

- #149 (S1, lanes a and b, head cae4414, merge f4d0315, 28.11.2026, closes #125 and #137)
- #150 (S2, lanes a and b, head 745716d, merge 59caac8, 28.11.2026, closes #126 and #138)
- #151 (S3, lanes a and b, head d455eb7, merge 4da0210, 29.11.2026, closes #127, #128, #129, #130 and #139)
- #152 (S4, lanes a and b, head e2466b4, merge c6f712f, 29.11.2026, closes #131 and #140)
- #153 (S5, lanes a and b, head 35dc7af, merge 59a6d83, 29.11.2026, closes #132 and #141)
- #154 (S6, lanes a and b, head 2a5fe01, merge 90d479c, 30.11.2026, closes #133 and #142)
- #155 (S7, lanes a and b, head 8016cb0, merge 01e80d2, 30.11.2026, closes #134, #135, #143 and #144)
- #156 (S8, lane b, head c4587bb, merge 742c7c2, 04.12.2026, closes #136)

Wave 6's booking reached `master` as #148 (merge ae17fa4) before the wave began.

`wave/07` started from `master` at ae17fa4 on 28.11.2026. Lane a, the Gen 5 lane (milestone 6), ran in the worktree `-wa` from stage 1 to stage 7; lane b ran in `-wb` and held Gen 3 (milestone 3) and the pages (milestone 2). Each lane branched from `wave/07` as `wave/07-s<k>a` or `wave/07-s<k>b` and merged back after its review and fix round. At the end of stages 1 to 7 the integrator froze `wave/07` as `wave/07-s<k>`, and that branch was the head of the stage's pull request; `wave/07` never took `master` back, since each merge left the trees equal. Four departures: lane a of stage 1 entered `wave/07` as one squashed commit (W7-7, W7-8); lane b of stage 7 branched from `wave/07` at f8eadd3 before stage 6 froze and merged after it (W7-61); the same lane took #135 beside #134 (W7-69); and lane a of stage 6 took `wave/07` in before its step 142-4 (W7-62). Stage 8 holds one lane, lane b with #136, from 8016cb0 (W7-86). The working files sit under `.waves/07/` (gitignored); this booking keeps what lasts.

## Goal

Wave 6's gate set cut A (`wave7-cut` a): one generation at a time on each lane. Lane b takes the six Gen 6 to 8 issues (`m3-gen6-8` a): Gen 6 OU with Mega Evolution as the game's lines (#125) and its look (#126), then a batch of small fixes (#127 to #130, from `proposals-gen3` b and `proposals-pages` a), Gen 7 and Z-Moves (#131, #132), the "Not shown" list in plain words and the pop-ups' timing (#133, #134), and Gen 8 with Dynamax (#135, #136). Lane a takes Black 2's next steps: hide the HP numbers (#137, `gen5-hp-hide` b), the Gen 5 tooling (#138), Gen 1 to 4 replays (#139), forms (#140), a census and what it finds (#141), blocks closer to the server's own (#142, all three from `proposals-gen5` a), the trainer's class (#143) and, from the user's note "+ more backgrounds" on `gen5-next`, more battle backgrounds (#144). The user's rule of 25.11.2026 held for the whole wave: stage pull requests merge without a question once review, fixes, the local check and CI are done, and the integrator asks the user on how to go on and shows results (W6-70).

## Delivered

### S1, lane b: Gen 6 OU plays, with Mega Evolution as the game's lines (#125)

- The Gen 3 backend plays Gen 1 to 6 and Gen 9; Gen 7 and 8 stay refused, with a reason that names Z-Moves and Dynamax. A `|-mega|` line becomes the event `megaEvolve`, and the translate plays it in the order of `BattleScript_MegaEvolution`: the reacting line, the form change to the Mega species from the generated table, the evolved line. Rayquaza gets its fervent wish line. The Mega's own `detailschange` and every `[silent]` one drop as state.
- The expansion names each Mega like its base species, so the health box keeps the base name while the sprite changes (#125's criterion 3, W7-4 D9). Two Gen 6 OU test replays join: `smogtours-gen6ou-995596` and `gen6ou-2719620803`.

### S1, lane a: Black 2 hides the HP numbers in its near box (#137)

- After the mark `battle-start` the direct entry waits for the battle's gauges and writes two bits that hide the near box's number sprite. The name, the level, the HP bar, the status icon and the empty EXP bar stay; a double keeps its numbers and logs a line that says so. The generator reads the gauge's layout into `bw2.json` (version 3), and `src/gen5/bits-write.ts` holds the one-byte rule the plan and the reader share. The moment script takes `--hp-numbers hidden|shown`.
- The EXP bar stays, as Black 2 draws it for a level 100 Pokémon (W7-6). Lane a entered `wave/07` as one commit (W7-7).

### S2, lane b: Mega Evolution looks as in the game (#126)

- The new op MEGA_EVOLVE (0x19, a side and the Mega species) comes between the two lines, and the stream moves to version 5. `Replay_OpMegaEvolve` sets the gimmick, plays the expansion's Mega Evolution animation and redraws the health box with the Mega mark in place of "Lv". A Mega that comes back keeps its species and mark with no second animation, as `Replay_PutMonOnField` keeps the party species while the slot's gimmick is Mega (W7-11 D4). No upstream file changed.
- Two shot scenes, `first-mega` and `first-mega-sprite`, compare the box and the sprite one frame after the op, once the box has settled (W7-13).

### S2, lane a: the Gen 5 tooling (#138)

- `scripts/gen5-literals-real.test.ts` reads every spec under `scripts/`, `src/gen5/` and `src/web/gen5/` with the TypeScript compiler and compares each literal of a `src/gen5/bw2-numbers.ts` type with the generated file. `scripts/gen5-derived-real.test.ts` runs each derive function on a fixture and on the generated file and names any equal result; a completeness case fails on a derive function missing from its table.
- Every generator error goes through `bw2Error`, which withholds C text and numbers. `checkout()` runs on a fake git in seven scenes, a spec pins CI's failed-fetch path, `scripts/gen5-replay.ts` plays through `entryRun` and `playRun`, and the 7z reader refuses the reserved coder bit. AGENTS.md names both checks beside the fixtures' guard (745716d, W7-12 D13).

### S3, lane a: Gen 1 to 4 replays play in Black 2 (#139)

- The Gen 5 page's picker offers the test replays of Gen 1 to 5, and the backend refuses any other generation by name. An unrevealed member's set comes from one rule (`src/gen5/backend/ruled-set.ts`), and the list names each guess as a `set`, `team` or `item` row. `src/gen5/backend/older.ts` reshapes the lines that older generations alone log. A cure of a Pokémon on the bench lists as unplayed (W7-19).
- The Gen 5 OU replays keep their blocks, parties and orders, so earlier runs and marks stand.

### S3, lane b: wave 6's Gen 3 and page rests in one batch (#127, #128, #129, #130)

- #127: Snatch, Guard Split, Power Split, Speed Swap and Mimicry print the expansion's lines; the third type's line follows Trick-or-Treat and Forest's Curse alone; Neutralizing Gas's end comes after the switch-out and before the faint; Mummy and Lingering Aroma print "… acquired …" inside the pop-up.
- #128: the Tera outro test fails without the op, a spec compares the type numbers with the interpreter's range, the shot streams take the intro line from the phrase module, and `rom:shots -- --stream <file.jsonl>` plays a stream a lane writes (W7-20).
- #129: a failed pick on the emulator page says "The emulator holds" and the replay's name (W7-18 D10); a refusal names what Start plays once a dump is ready (W7-28 U2); "Details" keeps the running replay's counts; a gender sign stays on its name's line at 390 px. `rowText` stays where a script reads it (W7-24).
- #130: the pace gate passes 0.95 to 1.05 of the game's rate and from a load of 1.0 per core 0.85 to 1.15, naming the load; the second Start press holds the build open; the module runner ends a stream after 180 s without a frame line.

### S4, lane a: each forme in its own form in Black 2 (#140)

- `scripts/gen5-bw2-forms.ts` gives each forme of @pkmn's Gen 5 data its place in its species' forme order, checked against pokebw2's count of forms and its list of form records, and stops by name where they disagree (`bw2.json` version 4). The party writes the form and the forme's own base stats; a forme the table lacks stops the build by name, and the Gen 5 fallback kind `form` is gone. The check leaves the order inside a species out, and the docs say so (W7-36).

### S4, lane b: Gen 7 OU plays, with Z-Moves as the game's lines (#131)

- A damaging Z-Move prints the Z-Power line, the full-force line and "used" with its own name, and the MOVE op carries the Z-Move, so the game plays its own animation (W7-32 D3). A status Z-Move prints the Z-Power line, the all-stats line and the raises, then the base move's "used" line; the pinned tree never prints the issue's `STRINGID_ZMOVESTATUP` (W7-32 D7). The four terrains print their lines, inside the Surge pop-up where an ability starts them, and Hadron Engine prints its own (W7-35).
- Two Gen 7 OU test replays join: `smogtours-gen7ou-996209` and `gen7ou-2720097353`.

### S5, lane b: the Z-Power activation as in the game (#132)

- The new op Z_POWER (0x1a, the side) sets the Z-Move state and plays `B_ANIM_ZMOVE_ACTIVATE` at the `-zpower` line; the Z-Move's MOVE ends the state. The stream moves to version 6. `scripts/gen3-move-anims.test.ts` (`gen3-zmove-anims.test.ts` until stage 8) fails on a Z-Move of @pkmn's data with no animation script of its own, and the scene `first-zpower` compares the frame before the op with the frame 130 frames into it (W7-48).

### S5, lane a: what Gen 5 OU logs hold that Black 2 did not play, by a census (#141)

- Each `unplayed` fallback names its cause, and `node scripts/gen5-census.ts <folder>` counts causes, effects and `-message` texts with no emulator. `docs/gen5-backend.md` holds the table of 60 public replays of 24 to 29 November 2026; none enters the tree.
- The eleven causes above one replay in ten play as the server plays them, each copied from its function by name (the user's `cut-141` a, W7-44): a status move's heal, Spikes with Rapid Spin, Rocky Helmet, Black Sludge, Pursuit on a switch, Mold Breaker and Teravolt, recoil, Rain Dish, Trick, a locked move's next turn and Pressure. Causes that share a function play with them (W7-39 D2, W7-46).

### S6, lane b: the "Not shown" list in plain words on both pages (#133)

- One table of words in `src/web/not-shown-list.ts` names each row's cause; no row shows a kind's code name. Each row reads "Line N, <words>: <log line>", N counted from 1 on both pages and in the run logs. A Gen 5 stand-in row says it is one, and the counts sit apart from the rows on all three pages (W7-59).

### S6, lane a: Black 2's own sequences for switches, faints and absorbed moves (#142)

- U-turn, Volt Switch, Baton Pass and a drag send the server's own sequences, each named by its function. A faint's line comes before the fall and Roar's look before the recall, in the server's order (W7-56 D2). A turn whose first commands hold no line hides the text window first. A move into an absorbing ability, Sticky Hold or Telepathy plays as its handler sends it.
- A hit on a Substitute doll takes its degree from @pkmn's Gen 5 type chart; the moves whose type the server sets in battle and Sticky Hold's moves come from pokebw2's handlers (W7-70 W2). Every move line resolves its label by the client's own rule, and a name cut to the game's room lists as the kind `name` (W7-68). `bw2.json` moves to version 5.

### S7, lane b: pop-ups as the game times them, and Gen 8 singles with Dynamax (#134, #135)

- #134: Quick Claw and Focus Sash play the item pop-up and animation before their lines. The new op PAUSE holds the scene before an ability's pop-up where the game's script waits, and a tree spec ties each row to the C that sends a Pokémon down that script; the stream moves to version 7. An ability pop-up slides out by the game's own timer, as the user chose (`hold-134` a, W7-77); #134's second criterion says so since 30.11.2026.
- #135: `PLAYED_GENS` holds 1 to 9, so every singles format of Gen 6 to 9 plays. A Dynamax prints "Time to Dynamax!" as the pinned config plays it, and the issue's `STRINGID_PKMNDYNAMAXED` does not print (W7-69 D3); its end clears the text box. Max Moves take their names from @pkmn and play their weather in the script's order, and Max Guard says Protect's lines (W7-72). Three test replays join: `gen8ou-2719665436`, `gen8ou-2720868989` and `gen8randombattle-2720945002`.

### S7, lane a: the far trainer's class and eight battle backgrounds in Black 2 (#143, #144)

- #143: the rule that reads a class from a Showdown avatar moved into `src/script/avatar-names.ts`, which both backends import. Black 2 draws the class's sprite and says its class word in the challenge line; an avatar with no class gives the Youngster.
- #144: `src/gen5/background.ts` holds eight zones of the game; the CRC-32 of the replay's ID modulo eight picks one. The park writes four members of the battle's field setting, at noon in the zone's own area (W7-80 D2), and `--background <zone>` forces one for a run. `bw2.json` moves to version 7 with 13 more small files in CI's fetch.

### S8, lane b: Dynamax looks as in the game (#136)

- A Pokémon that Dynamaxes goes back into its ball and comes out red, then grows and shrinks back in a pulse, and the Dynamax mark stands in its health box in place of "Lv". The pinned game keeps no large sprite. At the end the game's form change animation brings the usual colours and "Lv" back. Before a switch the end follows "come back!", and a Pokémon that faints Dynamaxed ends its Dynamax before it falls.
- The new ops DYNAMAX and DYNAMAX_END (a side each) play both looks in `rom/gen3/src/replay_ops_dynamax.c` and leave HP and stats alone; the stream moves to version 8. A Gigantamax plays the same look on the usual form and stays in the "Not shown" list.
- The Max Moves' own animations came with #135. `scripts/gen3-move-anims.test.ts` fails by name on any of @pkmn's 52 Max Moves with no animation script, and three shot scenes hold the mark, the tint and the tint's end.

## Evidence

The check lines of the merge checks come from the integrator's checkout, which holds no copy of the pinned expansion, so the specs that read it skipped there (W7-15); each lane's own check ran them, and an exit of 0 shows that each of `src/script/`, `src/gen3/`, `src/gen5/` and `src/patch/` stayed at 90 % or more. Every step ran its red specs before its code but one (W7-70 W3) and its check before its push, and CI ran green on every push of the lane branches. The browser tests and every engine run ran on the build machine alone.

- S1, lane b: `smogtours-gen6ou-995596` 378 of 378 ops and `gen6ou-2719620803` 385 of 385 in both engines; mGBA 42 of 42 runs, the module 42 of 42 streams with the 35 baseline streams equal frame for frame; the browser suite 35. Review: 22 Confirmed, 0 Wrong, 1 Unclear, one missing spec (W7-9).
- S1, lane a: the hits scene, 30 of 30 blocks of `gen5ou-2718717830` and 36 of 36 of `smogtours-gen5ou-862240`, each with its party lines in order and no numbers in the near box; `until gauges` took 14, 15 and 14 frames. After the fix round a probe compared 156 derived hops, masks, values and places, 0 equal (3 before). Review: 26 Confirmed, 4 Wrong, 3 Unclear (W7-7). CI's 30 s rule after #137's sparse list grew: the pokebw2 step's median of five runs 2 s against the base's 2 s, the job's 124 s against 130 s.
- S1, the stage: the check at cae4414 366 files, 4,983 passed, 11 skipped (W7-10).
- S2, lane b: `first-mega` 70 px on both picks, `first-mega-sprite` 3,068 and 1,704 px; the four Mega scene frames 0 px apart between the engines (W7-13); 42 of 42 runs in each engine, 35 of 35 baseline streams equal; the browser suite 35; its check 4,992 passed, 11 skipped. Review: 27 Confirmed, 2 Wrong, 2 Unclear.
- S2, lane a: the smoke run 30 of 30 blocks, all 471 marks equal to the run before; its check 5,069 passed, 13 skipped. Review: 19 Confirmed, 4 Wrong, 7 Unclear (W7-14). CI's job 126 to 161 s, the pokebw2 step 1 to 3 s.
- S2, the stage: the check 370 files passed and 2 skipped, 4,841 tests passed and 240 skipped (W7-15).
- S3, lane a: one test replay per generation whole in Black 2 from power-on: Gen 1 92 of 92 blocks, Gen 2 108 of 108, Gen 3 68 of 68, Gen 4 52 of 52, both parties matching at every answer; the page run checked all 16 picker options, its marks equal to the Node run's. Its check 5,147 passed, 13 skipped. Review: 20 Confirmed, 0 Wrong, 2 Unclear, two missing tests (W7-26). CI's job 123 to 174 s, the pokebw2 step 1 to 3 s.
- S3, lane b: H1 `rom:check` 231 of 231, `rom:shots` 22 runs with every scene equal to stage 2's, `first-tera` red on the lane stream (W7-22). H2 the browser suite 35 of 36 in 9:47 with every new and changed test green and six pace windows at 0.96 to 1.10 load per core; the module baseline 42 of 42 streams to END in 1:09:28, the progress watch never firing (W7-27). Its check 5,205 passed, 13 skipped. Review: 29 Confirmed, 3 Wrong, 8 Unclear (W7-28).
- S3, the stage: the check at d455eb7 378 files passed and 3 skipped, 5,027 tests passed and 250 skipped; the browser suite 33 of 36, then 35 of 36 with the viewer's 1x and 2x run failing on the sound's written ratio under another project's load (W7-29, W7-30).
- S4, lane a: the whole run of `smogtours-gen5ou-862240` 78 of 78 blocks in 32.1 minutes, both Landorus-Therian in their own look; the page's run matched all 1,192 marks. Its check after the fix round 5,052 passed. Review: 15 Confirmed, 2 Wrong, 4 Unclear (W7-36). CI's job 134 to 188 s, the pokebw2 step 1 to 3 s.
- S4, lane b: 444 of 444 and 429 of 429 ops with 15 and 14 scenes; `rom:shots` and the module on all 44 streams, the 42 older ones equal frame for frame; mGBA's frames show each Z-Move's own animation (W7-37); the browser suite 36 of 36. Its check after the fix round 5,374 passed, 13 skipped. Review: 20 Confirmed, 1 Wrong, 3 Unclear (W7-40). CI's job 139 to 157 s.
- S4, the stage: the check at e2466b4 384 files passed and 3 skipped, 5,134 tests passed and 268 skipped, after a stale numbers file failed the first run (W7-42); the browser suite 35 of 36, and the failed pace test passed alone at every speed (W7-43).
- S5, lane a: the census over 60 replays, 59 building; after the stage 53 of the 59 hold something Black 2 does not play, against 58 before, and the census's `unplayed` lines fell from 995 to 269. The hand scene 33 of 33 blocks, the whole run of `gen5ou-2718717830` 60 of 60. Its check after the fix round 5,232 passed. Review: 25 Confirmed, 5 Wrong, 3 Unclear (W7-52). CI's job 132 to 186 s.
- S5, lane b: 446 of 446 and 431 of 431 ops; Z_POWER runs 266 frames, the Z background covering the sky from frame 45 to 220 (W7-48); the 41 untouched streams equal frame for frame and no older END moved; the module 25,980,618 bytes; the browser suite 36 of 36. Its check 5,408 passed, 13 skipped. Review: 25 Confirmed, 4 Wrong, 2 Unclear (W7-51). CI's job 140 to 185 s.
- S5, the stage: the check at 35dc7af 390 files passed and 4 skipped, 5,240 tests passed and 269 skipped; the browser suite 28 of 36 on the checkout's stale ROM, then 36 of 36 with lane b's build copied in (W7-53).
- S6, lane b: the tester's run over six scenes on all three pages at 1200 and 390 px, 2,318 rows, each "Line N" equal to line N of the log (W7-59); its check after the fix round 5,528 passed, 13 skipped; `e2e/not-shown.spec.ts` 3 of 3. Review: 15 Confirmed, 3 Wrong, 5 Unclear (W7-58). Tester: the change works on all three pages; three findings stand on master too.
- S6, lane a: the scenes of 142-2 to 142-4, 30 of 30, 47 of 47 and 51 of 51 blocks; both whole runs, `gen5ou-2718717830` 59 of 59 blocks in 33.2 minutes and `smogtours-gen5ou-862240` 78 of 78 in 41.0. Its check after the fix round 5,374 passed. Review: 16 Confirmed, 3 Wrong, 3 Unclear (W7-70). CI's job 115 to 182 s on lane a's pushes and 125 to 145 s on lane b's, the pokebw2 step 1 to 4 s.
- S6, the stage: the check at 2a5fe01 399 files passed and 4 skipped, 5,374 tests passed and 269 skipped (8:34); the browser suite 36 of 36 (9:29) (W7-73).
- S7, lane b: `rom:check` 7 of 247 red, then 247 of 247 (W7-63); 135-4's three Gen 8 picks played 281, 424 and 468 ops in mGBA, 5 of 5 streams in the module. The lane end: `rom:shots` 48 of 48 twice; the Quick Claw lane stream 382 of 382 ops; against the baseline the 15 streams with a pause moved and no others, each from 10 frames after its first PAUSE, and every other stream stayed equal frame for frame; END moved 33 frames per short pause and 17 per shortest in the module; no op-frames step above 3 frames; `version-8`'s refusal equals mGBA to the pixel (W7-81). The browser suite 36 in 11:52, the check 5,639 passed, the build, and a new module baseline of 48 streams (W7-83). Reviews: #134 14 Confirmed, 4 Wrong, 2 Unclear; #135 27 Confirmed, 4 Wrong, 3 Unclear (W7-76). CI's job 110 to 188 s.
- S7, lane a: the 10-block run of `gen4ou-2719079523` shows Wattson's sprite and his class word in the challenge line (W7-78). Eight runs for #144, each exit 0: one block on each of six zones, and both Gen 5 OU test replays whole, 59 of 59 on the desert and 78 of 78 in the Champion's room. Its check after the fix round 5,447 passed. Reviews: #143 27 Confirmed, 3 Wrong, 1 Unclear (W7-79); #144 21 Confirmed, 4 Wrong, 4 Unclear (W7-84). CI's job 123 to 186 s; with 13 more files in `POKEBW2_FILES` the fetch step took 3 s, and the 30 s rule holds.
- S7, the stage: the check's five parts at 8016cb0 408 files passed and 6 skipped, 5,548 tests passed and 279 skipped, ESLint with the ignore pattern of W7-85; the browser suite 36 of 36 in 10.2 minutes (W7-86).
- S8, lane b: `rom:check` 13 of 262 red, then 262 of 262 (W7-88); `gen8randombattle-2720945002` 284 of 284 ops, `first-dynamax` 65 px, `first-dynamax-sprite` and `first-dynamax-end` 2,212 px each, 0 px apart between the engines. The lane end: `rom:shots` 48 of 48 (28:50); 47 of 48 module streams equal frame for frame to stage 7's baseline, and 2720945002 differs from 4 frames into its first DYNAMAX on; the lane stream of `gen8randombattle-2721100223`, with a Dynamax end before a switch and at a faint, 266 of 266 ops (W7-93). The ROM came out byte for byte the same after the fix round (W7-94). The browser suite 36 in 9:07, the check 5,840 passed, 13 skipped, the build, and a new module baseline of 48 streams (W7-95). Review: 27 Confirmed, 2 Wrong, 1 Unclear (W7-89). CI's job 152 to 186 s, the pokebw2 step 1 to 3 s.
- S8, the stage: the check's five parts at 58a91de 409 files passed and 6 skipped, 5,562 tests passed and 281 skipped, ESLint with the ignore pattern of W7-85; the browser suite 36 of 36 in 9.7 minutes.

## Decided without the user

Each entry gives the scene, the options, the choice and what a reversal costs. Records with no choice, and plain acceptances of a hand-back, sit at the end.

- W7-1 Where the device checks' previews run. Lane builds rewrite `bw2.json`, the Gen 5 page and `dist/`. (a) the integrator's checkout at `master` with copies of the lanes' build outputs, so no lane build changes what the user opens, (b) the lane worktrees, as in wave 6. Chosen (a). Reversal: point the preview servers back at the worktrees.
- W7-2 The review page's eight device checks (W6-174 carried out), each with a pass, a fail and "not run yet"; the beep's scene from the fixtures, `smogtours-gen3ou-994128`, Kingdra in the red from turn 61 to its faint on turn 68. The beep's issue: (a) none until the check runs, (b) one now. Chosen (a); `check-beep` passed (W7-16). Reversal: file one from the check's note.
- W7-3 #137's plan, D1 to D14, by recommendation: the hide enters through `EntrySides.hpNumbers`; a double logs a line of its own; the key `gauge` in `bw2.json` at version 3, its type in `src/gen5/bw2-gauge-numbers.ts`; the struct reader takes an enum member as an array length; `--hp-numbers hidden|shown`; the gauges' frame limit our own; no mark after the hide; the proof with the hits scene, 30 blocks and 862240's first 36 blocks for a near faint (D13 b, about 14 minutes more); the EXP probe uncommitted (D14). Reversal: one step at most each.
- W7-4 #125's plan, D1 to D14, by recommendation: the two test replays; the game's order from `BattleScript_MegaEvolution`; `[silent]` and Mega `detailschange` lines drop, any other stays unsupported by name; named gaps for the Mega's look and each comeback; Rayquaza's wish line; a Mega forme the table lacks keeps both lines with no FORM_CHANGE; Gen 8 stays the refused example; no browser test for Gen 6; every test replay in both engines at the stage's end. D3 a, a grant across the lanes: lane b adds `megaEvolve: unplayed` to `src/gen5/backend/rules.ts`, which `satisfies` makes compulsory for a new event kind. D5 a: #126 gained the criterion that a Mega that comes back shows its Mega sprite with no form change look. D9 a: the health box keeps the base name. Reversal: D3 by reusing `formChange` (one step), D5 one function.
- W7-5 The integrator's number scan flagged a limit of our own in #137. (a) keep it, (b) pick another value. Chosen (a): the rule guards pokebw2's numbers under their own names, and the guard by name passed. Reversal: one constant.
- W7-6 The empty EXP bar under the near HP bar (#137's D14). The probe showed that the same two writes on the EXP bar's actor remove the bar and leave the "EXP" label beside nothing. (a) keep the bar, which Black 2 draws empty for a level 100 Pokémon, as every OU replay sends, (b) hide it with two more writes. Chosen (a), with the frames on the review page so the user can ask for (b). Reversal: one write and one builder step.
- W7-7 Review of #137. Two wrong points broke the rule that no number of pokebw2 is committed, through derived values in specs. (a) a fix round, then lane a enters `wave/07` as one squashed commit and the remote lane branch goes once the stage merges, (b) rewrite the lane's history and force-push. Chosen (a). The guard by name misses such a derived value, and #138 took the derivations (W7-12). Reversal: none needed.
- W7-9 Review of #125: a missing spec (a forme the table lacks gets no comeback gap), and a `-mega` line with no Mega `detailschange` before it would play the form change to the base species. (a) a fix round for the spec, the unclear point a rest, (b) also take the Mega forme from the stone's `megaStone`, (c) merge as it is. Chosen (a): (b) changes a rule no log needs. Reversal: one rule and its spec.
- W7-10 The stage 1 merge check. The integrator's checkout held `bw2.json` at version 2 for the frozen preview, and the real specs refuse it. (a) run the check in lane a's worktree detached at cae4414, (b) regenerate the checkout's file, which makes the preview refuse its numbers. Chosen (a). Reversal: none needed.
- W7-11 #126's plan, D1 to D12, by recommendation: a new op MEGA_EVOLVE with FORM_CHANGE unchanged (D1); it sets the species and the gimmick alone, as TERA does (D2), in `replay_ops_state.c` (D3); the comeback rule lives in the ROM, so no stream's bytes change for it (D4); a Mega forme the table lacks keeps both lines and no op (D6); two shot scenes on the frames before and after the op (D7, D8); no comeback scene (D9); the module baseline kept (D10); no split of `src/script/events.ts`, since #126 adds no event kind (D11); the `-mega` line a rest (D12). Stream version 5. Reversal: D1 and D4 the largest, one step each.
- W7-12 #138's plan, D1 to D15, by recommendation: the check reads typed literals through the TypeScript compiler API, `as` and `satisfies` included (D1); small values count on a fixed path (D2); the literals the check fails on and the derivation inputs move into fixtures, no others (D3); a derivation table with its completeness case (D4); the walk covers `scripts/`, `src/gen5/` and `src/web/gen5/` (D5); one helper for every generator error (D6); a checkout left by a failed fetch fails with the folder to remove (D7); a spec on CI's two lines for the failed fetch, no throwaway branch (D8); the StrBuf and CHAR_EOM keys stay with a real relation (D9); the numbers in `src/gen5/` errors a rest (D12); AGENTS.md's sentence at the stage merge (D13). Reversal: one step at most each.
- W7-13 The Mega scenes' after-shot. On the first frame after MEGA_EVOLVE mGBA shows the health box mid-redraw. (a) shoot one frame later (`SETTLED`), (b) keep D8's frame and a half-drawn box. Chosen (a): the scene compares the box the viewer sees. FORM_CHANGE may show the same first frame, a rest. Reversal: one constant.
- W7-14 Review of #138: the check missed a literal behind a same-file const (W1); the zero rule let two block places through (W2); the packer's errors printed a mask and a count outside `bw2Error` (W3); the docs overstated the table's reach (W4). (a) one fix round for W1 to W4 with U3 to U7, U1 and U2 as gate rests, (b) merge and file the rest. Chosen (a): W1 and W2 break criterion 2. Reversal: none needed.
- W7-15 The stage 2 merge check skipped 240 specs against 11 to 13 in the lanes, as the integrator's checkout holds no expansion tree. (a) take it, since the skipped specs read lane b's files alone and lane b's check ran them, (b) clone the tree and run again (600 MB, about 9 minutes). Chosen (a). Reversal: one more check run.
- W7-16 Five device-check answers of 28.11.2026: `check-47` a, `check-59` a, `check-beep` a, `check-56` c ("Works on PC") and `check-57` c ("PC"). Their issues #47 and #59: (a) record the results here and close the issues at the wave's gate, (b) close them now. Chosen (a), with no comment on GitHub, since the user asks for none. Reversal: close them now.
- W7-17 #139's plan, D1 to D13, by recommendation: the shortest test replay of each generation (D1); `ABILITY_NONE` for Gen 1 and 2 (D2); an unrevealed member gets its revealed moves, no item, the species' first ability of the battle's generation and Hardy (D3); the list names a member the log reveals nothing of (D4); one `team` row for a larger team (D5); a Gen 2 item Black 2 lacks lists `item` (D6); the miss and the sleep play, Gen 1's Reflect and partial trapping list by name (D7); all 15 Gen 1 to 5 test replays in the picker (D9); generations outside 1 to 5 refused by name (D11). D8: the backend's own gaps these replays meet, (a) stay `unplayed`, listed, as rest proposals grouped by module, (b) #139 plays them, about 15 kinds. Chosen (a): #141's census covers the backend's gaps. Reversal: later issues.
- W7-18 The batch plan, D1 to D16, by recommendation: Attract without `[of]` loves the Pokémon across (D1); the third type's line for its two causes alone (D3); Mummy prints its line, Trace's missing line a rest (D4); the gas line follows WITHDRAW (D6); a lane's stream goes to `rom:shots` as JSONL (D8); the module baseline recorded again (D9); the pace gate judges by load per core (D13); the runner judges a hang by progress lines (D14). D10, the emulator page after a replay's end, which it cannot detect: (a) a line that holds before and after END, (b) progress from an mGBA savestate every few seconds, about a day, (c) the ROM writes its save at END. Chosen (a), a small fix's size. Reversal: (b) as an issue.
- W7-19 Heal Bell in `gen3randombattle-2717609379` cures three benched Pokémon, and the writer's place guard threw. (a) the guard leaves `cureStatus` out, so a cure on the field plays and a cure on the bench lists as unplayed, (b) a bench cure plays the party's status change with no line, a new sequence. Chosen (a): the list names it. Reversal: one line, and (b) as a later issue.
- W7-20 128-2's lane stream run name. (a) `lane-<base name>`, so it never shares a frames folder with a named run, (b) the bare base name. The builder took (a). Reversal: one string.
- W7-21 139-4. Scene 1: (a) a new `older.test.ts` beside `older.ts`, (b) the cases spread over three specs, one near the file ceiling; the builder took (a). Scene 2: `smogtours-gen2ou-993907` keeps 2 of its 8 target-less misses, both after a move Sleep Talk calls; (a) the spec pins them and they join D8's gaps, (b) widen 139-4. Chosen (a). Reversal: moving four cases; one rest becomes an issue.
- W7-23 129-1's refusal line before a dump is picked ends "Start plays {pick}.", while Start first asks for the dump. (a) keep it, (b) pass the dump state into `showPick`. Chosen (a); W7-28 U2 reversed it.
- W7-24 #129 asks that `rowText` leave the rendering code, but `scripts/gen5-shot-replay.ts` reads it through Vite's runner, which knip does not follow. (a) it stays with a comment naming that reader, (b) lane a moves the join into its script, then lane b moves `rowText`. Chosen (a): (b) crosses lanes for three lines. W7-28 U5 counts the criterion as ruled, not met. Reversal: two small commits.
- W7-25 The number scan flagged run figures in `docs/gen5-backend.md`. (a) keep them as measurements of our runs, (b) round or drop them. Chosen (a); the lane's reviewer checked that none is a number of pokebw2 by its role. Reversal: one table.
- W7-26 139-2 and 139-3. Scene 1: (a) a new `ruled-set.test.ts` beside its module, (b) `teams.test.ts`; the builder took (a). Scene 2: a Gen 2 Miracle Berry's cure, (a) plays as any cure with the berry's own line listed, (b) list the cure too; the builder took (a). Reversal: moving cases; one branch.
- W7-27 H2. Scene 1: `pause.spec.ts:95` failed once in the full run and passed alone; (a) a gate rest, (b) widen this lane. Chosen (a). Scene 2: the doc's END for hand-made reads 2916, H2 measured 2917; (a) the fix round updates the rows the intro line moved, (b) leave the doc. Chosen (a). Reversal: none; one row.
- W7-28 Review of the batch: the fix round takes W1 to W3, U2 to U4 and U6 to U8. U1, the pace gate at about 1.0 load per core judges most windows on the wider band: (a) keep D13 a and send the reach to the gate with D13 b as its cure, (b) raise the threshold, which fails wave 6's windows. Chosen (a). U2: (a) the page passes the pick once a dump is ready, (b) keep W7-23. Chosen (a). Reversal: one function; one argument at the call sites.
- W7-30 Stage 3's browser rerun: 35 of 36, the viewer's 1x and 2x run failing on the sound's written ratio at a load of 1.64 to 1.71 per core from another project's tests outside the shared lock. (a) open the pull request with the 35 and the reason stated, (b) wait for a quiet machine. Chosen (a). Reversal: a rerun of one test.
- W7-31 #140's plan, D1 to D8, by recommendation: a forme's form is its place in @pkmn's `formeOrder`, written where pokebw2's count and records agree and nowhere else (D1); counts and record list checked, contents left out (D2); every Gen 5 forme in the table (D3); a missing forme throws by name and the kind `form` goes (D4); an unrevealed forme takes its own first ability (D5); `gen5Form` in `names.ts` (D6); the generator's species list from @pkmn's data (D7); two heavy runs (D8). Reversal: one reader or lookup each.
- W7-32 #131's plan, D1 to D16, by recommendation. D2: the four terrains' lines play with the Surge pop-up, the background stays a named gap, and two issue proposals go to the gate. D3: the MOVE op carries the Z-Move, and #132's text changes once 131-4's runs show the animation (W7-37). D7: the pinned tree never prints the issue's `STRINGID_ZMOVESTATUP`. D8: other Z effects stay unsupported. D11: lane b's four lines at the end of `src/gen5/backend/rules.ts`. Reversal: two rules and two handlers at most.
- W7-33 `FormNumbers` stays in `src/gen5/bw2-numbers.ts`, 306 lines with comments under lint's ceiling of 300 code lines. (a) keep it there, (b) a module of its own with a row in `NUMBERS_FILES`. Chosen (a). The generator's errors say "@pkmn's gen5 data", since `bw2Error` withholds a standalone number. Reversal: one module and one row.
- W7-34 131-1 placed Z-Celebrate's all-stats line at the first raise's log line, and a `-zpower` with no Z-Move after it throws by name. (a) keep both, (b) the line at `-zpower` and a lone one a gap. Chosen (a). Reversal: one line number and one branch.
- W7-35 Since 131-2 a Gen 9 Hadron Engine terrain played the Electric Terrain line. (a) 131-3 takes it, test first, (b) a rest. Chosen (a): a known cause in the lane's own files. Reversal: one branch.
- W7-36 Review of #140. W1 (a reorder among formes of one kind passes): D2 a stays, the docs and report claim the count and record checks alone, and D2 b goes to the gate; U1 the fixture's Rotom gets invented places; U3 `gen5Formes` in the names spec stays a copy on purpose, an independent oracle. Reversal: the reader of D2 b.
- W7-38 fix-140's fixture Rotom. (a) a count of its own with records past any place the real Rotom holds, (b) a count past every species, about twenty spare formes. Chosen (a): the guard compares by name, and every value differs. Reversal: more spare formes.
- W7-39 #141's plan: D1, the cut, to the user as `cut-141` (answered a, W7-44); D2 a causes that share a function play together; D3 a `scripts/gen5-census.ts` and the cause in each fallback's detail; D4 b a hand scene and a whole run at `--every 10`; D5 a Pressure, Mold Breaker and Teravolt by specs alone; D6 a the refused replay a rest; D7 a guard specs for the double message. Reversal: as in the plan.
- W7-40 Review of #131. W1, a status Z-Move's raises after a stat at its limit played nothing: fixed in the lane, test first. U2: a spec compares `TERRAIN_SETTERS` with the pinned tree. U3: `COVERED_KINDS` gains `-fieldend`. Reversal: one commit each.
- W7-41 #132's plan, D1 to D9, by recommendation: a new op (D1) that calls `SetActiveGimmick` alone (D2); MOVE ends the gimmick (D3); the op in `replay_ops_state.c` (D4), named `Z_POWER` (D5); a `first-zpower` scene (D6); one spec over the tree with mutant trees for its red (D7); the module baseline kept (D8); the activation before a status Z-Move's all-stats line (D9). Stream version 6. Reversal: one step at most.
- W7-43 Stage 4's browser run: 35 of 36, the viewer's run at 1.065 of the game rate at 2x at a load of 0.87 per core while another project's tests held a core. (a) rerun alone once, (b) count it a fault. Chosen (a); the rerun passed at every speed. Reversal: none.
- W7-45 132-1's checks failed first on 27 real Gen 5 specs (a stale pokebw2 checkout), then on two specs of `scripts/wasm-divide-run.test.ts` at vitest's 5 s limit under a load of 10.8. (a) take the third check and book the timeout as a rest, (b) raise the limit in lane b now. Chosen (a): the spec belongs to neither lane's issue. Reversal: a timeout on two specs.
- W7-46 141-2: Ice Body plays with Rain Dish (D2 a); three files outside the plan moved; the Gen 1 test replay's Double-Edge recoils now play. (a) keep all three, (b) leave Ice Body out by name. Chosen (a). Reversal: one test each.
- W7-47 141-3's choices, taken as built: the locked turn plays; Roost plays with the other heals; the Gen 1 and Gen 3 test replays' heals play; a new spec `called-moves.test.ts`; the census spec keys Heal Pulse; one amend with `--no-verify` accepted once on a tree the hooks had passed, and later briefs say an amend runs the hooks. Reversal: one branch or check each.
- W7-48 132-4's choices, taken as built: `INSIDE` is 130, measured on the frames; an extra `rom:shots` run at the first guess; `NOT_IN_DEFAULT_RUNS` drops its type annotation to keep `rom-shot.ts` under 300; the README's scene sentence, read by stop-slop's rules. Reversal: one constant and its spec.
- W7-49 141-4's choices, taken as built: one hazard table by @pkmn condition ID; an `-ability` line with no cause alone plays the pop-up and the line, so Trace's own stays `no sequence`; a lead's line before the first turn stays the game's own; the Gen 2 test replay's Spikes play; `scripts/gen5-bw2-flow.fixtures.ts` splits in 141-5. Reversal: one branch.
- W7-50 141-5's choices (Trick in a new `swap.ts`, Switcheroo with it) and 141-6's reruns. The Gen 1 to 4 replays' blocks changed with #141, and rerunning all four costs about 2.5 hours. (a) rerun all four, (b) none, and the record says beside their rows that the runs predate #141, (c) Gen 4 alone. Chosen (b): the client answers blocks by kind, so the hand scene proves the sequences. Reversal: the four runs.
- W7-51 Review of #132. W1, a Z-Move with no MOVE op keeps its gimmick, where the game clears it: (a) a rest, a small fix, (b) fix now with a ROM build and both engines again, about 2 hours. Chosen (a): nothing drawn reads it. W3: the integrator wrapped a comment line (50cebf7). Reversal: one fix step.
- W7-52 Review of #141. W1, a two-turn move's release under `[from] lockedmove` played the plain look: (a) the exception leaves out moves with @pkmn's `charge` flag, as before #141, (b) play the release look. Chosen (a), (b) a rest. W2: `isCalledMove` moves into a module with no sequence imports. W4: drain reads its cause through `conditionCauseId`. W5: `fallbacks.ts` exports the held causes. U2, the hand lists that map @pkmn IDs to pokebw2's handlers: (a) a real spec now, (b) a rest. Chosen (b): the pin moves seldom. Reversal: the spec.
- W7-54 Stage 6's lanes. #133 names files in lane a's area, and #142's last criterion lists a cut name through the same list. (a) lane b holds the not-shown files for the stage, and lane a's cut-name step comes last, after #133 merges, (b) #142's criterion moves to a later stage, (c) #133 alone first. Chosen (a). Reversal: the step order and one merge.
- W7-55 #133's plan: D1 a the table covers the dropped reasons and the fallback kinds; D4 a(i) on the Gen 5 page `character` and `plain` rows are stand-ins; D7 a a row's detail keeps its words, rewording a rest; D2, D3, D5 and D6 waited for plan-142; D8 went to lane a's planner. Reversal: one column or set.
- W7-56 #142's plan, D1 to D12, by recommendation: U-turn and Volt Switch by `selfSwitch` (D1); the faint's line before the fall and Roar's look before the recall, as the server queues them, with the frames at the gate (D2); a turn opening with no line hides the window (D3); Baton Pass's flag op ends the switch-in (D4, D5); Red Card's drag stays `plain`, a rest (D6); the doll where `ServerControl_Substitute` puts it (D7); a hit's degree on a doll from the type chart (D8); one version step, to 5 (D10); a cut name becomes the kind `name` (D11); Pursuit against a recall line, a rest (D12). Plan-133's waiting D2, D3 and D5 a; D6 a splits `docs/gen5-backend.md` by line. Reversal: two swaps, one function or one probe.
- W7-57 133-1's two rulings, taken: the fallback column holds 14 kinds, as two kinds belong to both backends, and `team` starts lower case. Reversal: none.
- W7-58 Review of #133. W1 `blockLines` counts from 1; W2 and W3 new words for `mechanic` and `set`; U2 new words for `game` and `plain`; U3 `droppedRow` throws by name; U1, errors that still name a log line 0-based, becomes a rest; the fix round waits for the tester. Reversal: a few strings.
- W7-59 The tester's run on #133. Finding 4 (counts and rows read as one list): the fix round sets the counts apart on all three pages. Findings 1 to 3 stand on `master` too and become rests; finding 5 joins W7-55 D7's rest. Reversal: none in code.
- W7-61 #134's plan. Lane b starts stage 7 at f8eadd3 before stage 6 freezes, since #134 touches no file of #142. D1, the hold, to the user as `hold-134` (answered a, W7-77). D2 to D9 by recommendation: a new op PAUSE before the pop-up's show, its operand naming the wait, the label table under a tree spec, Focus Sash through the item pop-up, `gen7ou-2721145220` among the fixtures, the module baseline recorded again after the stage's run (D8 b), PAUSE beside FLUSH_TEXT_BOX. Reversal: none for the branch; one step each.
- W7-62 142-3's rulings. Flash Fire's condition flag gets a reader under version 5, still unreleased. The moves whose type the server sets in battle stood as a set of @pkmn IDs, each named by its handler; the review ruled (W7-70 W2). `wave/07` merged into the lane before 142-4, which edits a file lane b changed. Reversal: one key; none.
- W7-63 134-1's choices: test 3 holds Sand Stream in place of Drizzle, test 4 Cinderace with Libero, and the `Wait` type stays unexported until used. Reversal: two species; one word.
- W7-64 134-2's test replay `gen7ou-2721145220` holds a spectator's join line. (a) commit it as Showdown serves it, (b) drop the line and regenerate two snapshots, (c) another replay. Chosen (a): `gen3randombattle-2717609379` holds one already, and the rule bars chat lines, links and hosts. Reversal: one line and two snapshots.
- W7-65 142-4's choices: D3's hide reaches more shapes, so three older specs gained it; `--fine <blocks>` marks named blocks every 2 frames; stop-slop applied by hand. Volt Switch's effect showed on no frame; review-142 settled it (W7-70). Reversal: one test; one option.
- W7-66 134-3 gave 17 streams with pauses and 7 equal where the brief said 15 and 9: the probe's pattern missed Trace's six lines. (a) commit as built, (b) take Trace out, against the plan's table and the game's script. Chosen (a). The builder's rows hold Sand Spit and the primal weathers with the weather, White Smoke and Full Metal Body with Clear Body. Reversal: none needed; table rows.
- W7-67 #135's plan runs read-only while 134-4 waits for `hold-134`. Reversal: none.
- W7-68 142-5's docs give the real runs' counts of `name` rows and a sentence naming whose names the rooms cut. (a) keep both, (b) the counts alone, (c) drop both. Chosen (a): they tell which names do not fit, and no number of pokebw2. Reversal: one sentence and one column.
- W7-69 #135 joins lane b of stage 7 beside #134, so one lane end covers both. D1 a the three picks; D2 a `PLAYED_GENS` 1 to 9; D3 a "Time to Dynamax!" alone, as `B_SHOW_DYNAMAX_MESSAGE` is off; D4 a a Dynamax's end clears the box with a mechanic gap; D5 a Gigantamax's start line and a gap; D6 a a Max Move's weather plays its animation before its line; D7 a Max Guard says Protect's lines; D8 a no new script event; D10 a a Dynamax's silent heal plays its HP op; D13 a no new browser test. Reversal: none for the lane; one rule each.
- W7-70 Review of #142. W1 the `plain` detail; W2 (b) the generator reads the type-setting handlers and Sticky Hold's moves, and `TYPED_IN_BATTLE` goes; W3 one scene spec passed with no red run, booked; U1 criterion 7 in part, the unseen changes resting on their specs; U2 Volt Switch's effect moves a sprite the recall has taken off, so it draws nothing. Reversal: one key; a scene with another team, about two hours.
- W7-71 135-2's gap name "Gigantamax", for which @pkmn holds no condition. (a) a literal with its reason, (b) derive it from the species' `gmax` forme name, (c) "Dynamax" for both. Chosen (a). Reversal: one line.
- W7-72 Two choices. The integrator rewords the stale "plain switch" in `src/gen5/backend/not-shown.ts`, lane b's file of stage 6, once #133 had merged (ec02123); reversal two strings. 135-3 turns Max Guard's `-activate` into a `block` event in `src/script/rules/effects.ts`: (a) the script event, (b) a Gen 3 special case. Chosen (a): every backend gets it. Reversal: one rule and its spec.
- W7-74 The review of lane b while `hold-134` waits. (a) review #134's first three steps and #135 now, (b) wait, (c) run the lane end on the recommendation. Chosen (a). Reversal: none.
- W7-75 #143's plan, D1 to D7, by recommendation: lane a creates `src/script/avatar-names.ts` in lane b's folder (D1); `PKMN` reads as `pokemon` (D2); the Youngster as `FALLBACK_CLASS` (D3); a tie finds no class (D4); a 10-block run (D5); the far side's first `player` event (D6); no "Not shown" row for an avatar with no class, a rest (D7). Reversal: two files and three imports.
- W7-76 Reviews of #134 and #135, one fix round. `POP_UP_WAITS` gets a tree spec that fails by name on drift; the tree spec reads back to the previous visible op; the rest "a faint during a multi-hit move prints too early" drops, since the pinned game faints first; Dragon Darts' missing box flush stands as an older rest; the `weather-start` scene finds the Max weather's order. Reversal: one spec or function each.
- W7-78 The review of #143 and the plan of #144 run side by side, both read-only. (a) both now, (b) the plan after the fixes. Chosen (a). Reversal: the planner reads the fix round's diff.
- W7-79 Review of #143: three comments rewrapped; the ledger names 143-2's checks; the full report prints the trainer classes and the quiet one stays without. Reversal: one line.
- W7-80 #144's plan, D1 to D9, by recommendation. D1 b the ground of a trainer battle on a path. D2, the light: (a) the reset's, midnight and dim blue on six backgrounds, (b) noon in one area, (c) noon in the zone's own area; chosen (c), against the issue's "Leaves out" line, which assumed a plain light. D3 the eight zones by name, one frame each at the gate. D5 the replay's ID a required parameter; D7 `--background` on the run script alone. Reversal: two writes and one file; a line of the list.
- W7-81 The far Ditto of the Quick Claw lane stream vanishes while its item pop-up is up. (a) diagnose now and hold lane-end-2, (b) record the baseline and keep it as a rest. Chosen (a). Reversal: none.
- W7-82 `ditto-popup`: the far pop-up covers a short species whole, as the pinned game's own pop-up does. (a) keep the game's look, (b) raise the far pop-up for short species, a look the game never shows, (c) draw it behind the mon, which hides its text. Chosen (a); the gate shows the frame. Reversal: option (b), one step, a ROM build and a new baseline.
- W7-84 Review of #144: the full report prints the backgrounds; one JSON parser for both readers; the glossary names the background and the class; the doc says the saved replay's ID source as a future; `src/gen5/background.ts` says why the zones stand by name. The desert's green ground is D1's path terrain, and a sand ground (D1 c) goes to the gate as a look. Reversal: a few lines each.
- W7-87 #136's plan, D1 to D10, by recommendation: two ops, each with a side (D1); the start copies `BattleScript_DynamaxBegins` from the return to the ball on, as in the game, against a palette reload in place (D2); the ops leave HP and stats alone, since the game's recalculation breaks the 100-HP scale (D3); the end in the game's order, after "come back!" on a switch and before FAINT (D4); a new `replay_ops_dynamax.c` (D5); three shot scenes on lasting looks (D6); the Z-Move spec becomes `gen3-move-anims.test.ts` (D7); a Gigantamax start plays the same look (D8); the new module baseline last (D9); the lane stream outside the tree (D10). Reversal: D1 the ops, their C and one stream version; D2 two steps of one function; the rest a few lines each.
- W7-88 Steps 136-2 and 136-3 go to one builder with one check: both are TypeScript alone, in different files. Reversal: none.
- W7-89 Review of #136. One fix round between the two lane ends for both wrong wordings, the missing spec over the two `undodynamax` sites, a red for two ROM tests on their own assertion and the order masks' unsigned shift. A Zoroark that Dynamaxes under Illusion becomes a rest, and the double import in `scripts/rom-shot.ts` stays, since lint accepts it. Reversal: a few lines and one spec case.
- W7-90 Milestone 8's candidate, Boundless Black 2, is out as a patch with no source and no licence. (a) keep watching and look again at wave 8's gate, (b) a scout looks for other community work on pokebw2 now, (c) drop the candidate. Chosen (a). Reversal: one scout step.
- W7-91 The gate plan's decisions and its review (30 Confirmed, 10 Wrong, 7 Unclear; the planner revised it in place):
  - #29 (D2): (a) edit its text and keep it parked for two words, (b) close it as met. Chosen (a). Reversal: one edit.
  - Rests into parked issues (D3): #146, #147 and #145 take the rests named below, and #146 comes off parked through the gate's answer alone. Reversal: a text edit.
  - Dropped rests (D4, D10): they stand under "Rests" with their reasons, the heal's HP op before "come back!" among them. Reversal: a proposal at a later gate.
  - Doubles in the battle script (D5): (a) events gain a position beside the Pokémon's reference, so the Gen 5 backend compiles untouched, (b) change the reference, and lane a follows. Chosen (a). Reversal: one step in each backend.
  - The plain words of P5 (D6): (a) lane b holds both games' files for its stage, (b) split the proposal by files. Chosen (b), so no stage shares a file. Reversal: one issue in place of two.
  - Lane a's first stage under cut A (D7): (a) P9 and P7, (b) P8. Chosen (a): the guards protect the public log, and a replay fails today. Reversal: the order.
  - The failing Gen 7 and Gen 8 logs (D8): a written diagnosis first, then the issue, as AGENTS.md asks of a larger bug. Reversal: none.
  - The proposals' milestones (D9): M2 to M6 by their area. Reversal: a milestone edit.
  - Cut A's first stage (D11): (a) two lanes, since lane a's share builds on nothing of the doubles work, (b) one lane, and lane a waits a stage. Chosen (a). Reversal: lane a's first stage moves back by one.
- W7-95 Lane end 2 words a Max Move's animation as one "the game takes for it from a move of the same type". (a) keep it, (b) the brief's "the animation the game gives the Max Move's type", which reads wrong for Max Strike and Max Guard: both are Normal and play different animations. Chosen (a). Reversal: one clause.
- W7-96 The diagnosis of the failing Gen 7 and Gen 8 logs. (a) start it now, read-only, (b) wait for `w8-fixes-emerald`. Chosen (a): all three options of that question approve the diagnosis, and the issue and the fix wait for the gate. Reversal: drop the notes.
- W7-97 What the failing replays' issue holds. A Pokémon uses a hazard or Future Sight after its foe fainted, so its MOVE names an empty side. (a) leave the MOVE out and list the missing animation under "Not shown", (b) play it at the empty place as the game does, with a new stream version and about three steps. Chosen (a), and (b) goes into #146's text. The Gen 9 causes (Revival Blessing, Magician) join the same issue. Reversal: one branch in `playMove`, and a second issue.
- Records with no choice:
  - W7-8 (W7-7 carried out), W7-22 (H1's runs, with a rest), W7-29 (stage 3's merge check, with a rest), W7-37 (#132's text after 131-4), W7-42 (a stale numbers file), W7-53 (stage 5's merge check; a stage that steps the stream version copies the lane's build into the integrator's checkout before the browser run), W7-60 (fix-133's words), W7-73 (stage 6 merged), W7-83 (lane b of stage 7 done), W7-85 (the merge check's lint), W7-86 (stage 7 merged), W7-92 (the gate's pictures, with two findings for P3 and P5a), W7-93 (lane end 1 of #136, with a rest), W7-94 (fix-136).
  - The user's answers: W7-44 (`cut-141`), W7-77 (`hold-134` and the restart).
  - The review of #126 (28.11.2026, unnumbered): 27 Confirmed, 2 Wrong, 2 Unclear, all four into the fix round.

## Gate

State on 04.12.2026:

| Stage | Lane | Issues                 | Pull request | State                                                           |
| ----- | ---- | ---------------------- | ------------ | --------------------------------------------------------------- |
| S1    | b    | #125                   | #149         | merged, f4d0315                                                 |
| S1    | a    | #137                   | #149         | merged, f4d0315                                                 |
| S2    | b    | #126                   | #150         | merged, 59caac8                                                 |
| S2    | a    | #138                   | #150         | merged, 59caac8                                                 |
| S3    | b    | #127, #128, #129, #130 | #151         | merged, 4da0210; #129's `rowText` criterion ruled, not met      |
| S3    | a    | #139                   | #151         | merged, 4da0210                                                 |
| S4    | b    | #131                   | #152         | merged, c6f712f                                                 |
| S4    | a    | #140                   | #152         | merged, c6f712f                                                 |
| S5    | b    | #132                   | #153         | merged, 59a6d83                                                 |
| S5    | a    | #141                   | #153         | merged, 59a6d83; criterion 2 by specs alone for three abilities |
| S6    | b    | #133                   | #154         | merged, 90d479c                                                 |
| S6    | a    | #142                   | #154         | merged, 90d479c; criterion 7 met in part                        |
| S7    | b    | #134, #135             | #155         | merged, 01e80d2; #134's criterion 2 reworded                    |
| S7    | a    | #143, #144             | #155         | merged, 01e80d2                                                 |
| S8    | b    | #136                   | #156         | merged, 742c7c2                                                 |

The user's answers during the wave:

- Five device checks of 28.11.2026 (W7-16): `check-47` a, `check-59` a and `check-beep` a; `check-56` c with the note "Works on PC"; `check-57` c with the note "PC". #47 and #59 passed and close at the gate.
- `cut-141` a (29.11.2026): Black 2 plays every cause above one replay in ten, eleven in all (#141, W7-44).
- `hold-134` a (30.11.2026): an ability pop-up leaves by the game's own timer (#134, W7-77).

Criteria that stand other than as written:

- #129: `rowText` stays, since a script reads it (W7-24, W7-28 U5).
- #141, criterion 2: Mold Breaker, Teravolt and Pressure rest on their specs (W7-52 U1).
- #142, criterion 7: the doll's quarter and quadruple hits, Dragon Tail, Circle Throw, Sticky Hold, the absorbing raises and Flash Fire rest on specs (W7-70 U1).
- #134, criterion 2: reworded on 30.11.2026 after `hold-134` (W7-77).
- #79 stays parked with its two public-page criteria.

Looks on the review page, for `looks-w7`:

- Black 2's empty EXP bar (W7-6).
- "fainted" before the fall, and Roar's look before the recall (W7-56 D2).
- A Substitute doll on each side (W7-56 D7).
- U-turn's frames; Volt Switch's effect draws nothing (W7-70 U2).
- Ditto under the far pop-up in Emerald (W7-82).
- The eight backgrounds, the desert on its green ground among them (W7-80, W7-84).

The gate's seven answers of 04.12.2026, all a. Five are the recommendation; `w8-fixes-emerald` and `w8-fixes-black2` had b as the recommendation, and the user took all:

- `wave8-cut` a: doubles on both games.
- `m4-doubles` a: #157 (the battle script reads doubles), #160 (doubles play on Gen 3) and #168 (VGC and Champions formats).
- `gen5-next-8` a: #167 (doubles play in Black 2) and the spike #169 (newer formats on borrowed slots).
- `w8-fixes-emerald` a, all five: #163 (the failing replays), #164 (the small fixes), #171 (the missing lines), #146 off parked (the move looks) and #172 (the pop-ups that wait).
- `w8-fixes-pages` a: #165 (Gen 3's words and the late wrong dump), #170 (Black 2's words) and #166 (checks under load).
- `w8-fixes-black2` a, all four: #158 (the guards), #159 (Zoroark and the server's order), #162 (Gen 1 to 4) and #161 (the far trainer and the backgrounds).
- `looks-w7` a, keep all as built, with the note "There should be even more backgrounds in the game files". The note went into #161.

#47 and #59 close with this booking's pull request.

The open device checks: `check-49` (the phone runs for #49), `check-58` (#58's panel on a device), `check-gen5` (the Gen 5 page's speed on a phone), and the phone halves of `check-56` and `check-57`.

## The next wave

Wave 8 follows cut A: Gen 3 learns doubles, then VGC and Champions formats, with a batch of fixes between; Black 2 clears its fixes, plays doubles on the same groundwork and tries newer formats in a spike.

- Lane b, Gen 3: #157; #160; #163, #164, #165 and #166; #168; #146, #171 and #172.
- Lane a, Black 2: #158 and #159; #161 and #162; #167; #169 and #170.

Milestone 8's candidate, Boundless Black 2, came out as a patch for the player's own file (version 1.0.6 on 30.11.2026). Its public repository holds no source and no licence, so milestone 8 has nothing to build on, and wave 8's gate looks again (W7-90).

## Rests

The gate plan sorted the rests into proposals, P1 to P10. The issue in brackets took each proposal at the gate. The texts of #146, #147, #145 and #29 took the edits named here.

P1, Gen 3 small fixes (#164):

- A Z-Move that emits no MOVE op (a miss, no target, a failure, an immunity, a block) keeps Z-Move as its slot's gimmick, where the game clears it (W7-51 W1).
- Pop-ups with no line of their own: Trace's "traced" line, Teravolt's and Mold Breaker's "breaks the mold!" (W7-18 D4, 131-4, W7-81).
- Dragon Darts' second hit has no box flush before it; older than #135 (W7-76).
- Focus Band's hang-on plays the same script as Focus Sash's (W7-61).
- `scripts/gen3-dynamax.test.ts`'s branch for prints out of order or a third print before the switch-in has no mutant (W7-71).

P2, the Gen 7 and Gen 8 lines Gen 3 does not print yet, with a census first (#171):

- Lines of the planner's 36 Gen 7 logs that stay unsupported: Imposter's `-transform … [from]`, Battle Bond, High Jump Kick's crash, Mimikyu's Disguise, Ion Deluge, Smack Down's start, a block by Psychic or Misty Terrain and `[fatigue]` (W7-32).
- Trick Room, Gravity and Magic Room as the game's lines (W7-32 D2).
- Z effects other than stat raises stay unsupported (W7-32 D8); a Z-Curse of a non-Ghost Pokémon at +6 Attack prints its limit line after the used line, where the game raises Attack (fix-131).
- Poltergeist's `-activate` and four rarer Gen 8 lines drop as unsupported; Gen 8 lines on phrase fallbacks; field conditions but terrains; G-Max side effects (W7-69 R3 to R5, W7-87 R3).
- Hadron Engine in a terrain already up (`-activate`) has no rule; no test replay holds one (131-3).

P3, a larger bug, diagnosed on 04.12.2026 (#163):

- Of 987 replay logs, twelve throw a `Gen3Error` while the stream builds: six of Gen 7, four of Gen 8 and two of Gen 9; the test replays all build (W7-69 R1, W7-97). Nine hold a hazard or Future Sight used after the foe fainted, one a hit count after `|win|`, one Revival Blessing's heal on the bench and one Magician's pop-up, which shows on the wrong side when the foe is still out. The page's details name "move at N", the stream instruction's index, which a visitor reads as a log line (W7-92).

P4, pop-ups that wait in the game and not in the stream, which the user approved although the plan would park it (#172):

- Hadron Engine, Orichalcum Pulse, Seed Sower, Flash Fire, Water Absorb, Sturdy, Magic Bounce and the `pause 5` scripts (form changes, Anticipation, Emergency Exit); Hyper Cutter's script pauses short and has no row (W7-61 D4, W7-66).
- PAUSE may show the pop-up a frame before the game does; inferred, not measured (W7-76).

P5a and P5b, the "Not shown" details and errors in plain words, each game in its own files (#165, #170):

- A row's detail keeps developer words, such as `MOVE_TACKLE`, "no state in the stream for", and the character detail's "charset" and "they" for one character (W7-55 D7, W7-59).
- The errors that reach a visitor or a run log name a log line 0-based: `src/gen5/backend/rules.ts`, `party-state.ts`, `battle-state.ts`, `blocks.ts`, `effect-names.ts`, `printed.ts`, `src/gen5/replay-plan.ts`, and Gen 3's `zmoves.ts` and `stats.ts` (W7-58 U1).
- P5a alone: on the Gen 3 viewer a wrong dump picked about a second before the right one overwrites the right one's status with "This file is not US Emerald" while the game plays (W7-59). The late check stalls the page and the game for about 8.5 s, with gaps in the sound (W7-92).

P6, checks that hold under load, second round (#166):

- Specs that ran into vitest's 5 s limit under load and passed alone: two in `scripts/wasm-divide-run.test.ts`, and `scripts/wasm-layer-blend.test.ts`, `-window` and `-mosaic` (W7-45, W7-66, W7-77, W7-79).
- `e2e/pause.spec.ts:95` failed once in a full run on the underrun count and passed alone (W7-27).
- At about 1.0 load per core the pace gate judges most windows on the wider band, where a page 10 % slow passes; a reference measured in the same window would close it (W7-28 U1).
- The sound's written ratio in `e2e/wasm-hook.ts` stays strict under load (W7-29, W7-30).
- Each `rom:shots` run empties `build/rom/shots/` at its start, so a `--stream` run wipes the named runs' frames (W7-22, W7-81).
- An untracked copy of the tree inside a checkout doubles the lint, since `eslint.config.js` does not ignore it; one run died on ESLint's heap limit (W7-85).

P7, a failing Zoroark and the server's own order in Black 2 (#159):

- A Zoroark that faints under its disguise with no `|replace|` line makes the real Pokémon's later switch-in fail (`smogtours-gen5ou-996395`, a census replay) (W7-39 D6).
- A cure of a Pokémon on the bench lists as unplayed; it could play the party's status change (W7-19).
- A two-turn move's release under `[from] lockedmove` waits as a called move; it could play with the release look (W7-52 W1).
- Red Card's drag plays as `plain`; its handler's consume line and drag effect would play it as the server does (W7-56 D6).
- A switch by choice under Pursuit plays the Pursuit before the recall line, where `ServerControl_ChangePokemon` puts the line first (W7-56 D12).
- Dry Skin's rain heal shares Rain Dish's shape, and a type change before a hit on a doll (Soak, Roost) gives the doll's degree wrong in silence (plan-142).
- Natural Cure's icon goes between two marked frames (W7-73).

P8, Gen 1 to 4 in Black 2 (#162):

- The Gen 1 to 4 test replays' remaining `unplayed` rows, grouped by module, Sleep Talk's called move among them (W7-17 D8, W7-21).
- Rerun the Gen 1 to 4 test replays in Black 2 and write their rows in "The record" anew: their blocks changed with #141 (W7-50).
- A census replay with Mold Breaker, Teravolt or Pressure as a test replay with a whole run, and a scene for #142's criterion 7, about two hours (W7-52 U1, W7-70 U1).

P9, Gen 5 guards for the public log and the pin (#158):

- The derivation check leaves byte writes out, so a pointer or a packed command written as bytes would pass; `AdapterNumbers` carries pokebw2's roles under other names outside both checks (W7-14 U1, U2).
- Errors in `src/gen5/` print numbers that the real specs could print in CI: `text-box.ts`, `ram-write.ts`, `server-cmd.ts`, `battle-mons.ts`, `routine-order.ts` (W7-12 D12).
- The generator could check each form record's contents, so a reorder at a pin or @pkmn bump fails by name; it needs pattern support in CI's sparse fetch (W7-36, #140's D2 b).
- A real spec could hold the Gen 5 backend's hand lists (`SHOWN`, `ROUGH_SKIN`, `POPUP_HEALS`, `DAMAGE_LINES`, `SWAP_MOVES`, `HAZARDS`, and the older `ironbarbs`, `poisonheal`, `lifeorb`) to pokebw2's handler tables (W7-52 U2, W7-72).

P10, Black 2's far trainer and backgrounds, second round, which the user approved although the plan would park it (#161):

- The far trainer: a `|player|` reconnect line with a name and no avatar would erase the avatar (no test replay holds one), numeric avatars stay the Youngster, and an avatar with no class gets no "Not shown" row on either page (W7-75 D7).
- The backgrounds: the season's variants, the weather, the Elite Four rooms (D3 b), a background per format and a private replay's password part (D8 b) (W7-80).

Into #146, the move looks the stream skips. Its trigger fired with #136's merge, and it is off parked since the gate:

- A move at the side of a fainted Pokémon, such as Spikes, plays its animation at the empty place in the game (W7-97).
- PRINT waits before a line the game follows at once: a weather line before its animation, and "Time to Dynamax!" (W7-61, W7-87 R4).
- The terrain's background, which needs a ROM change (W7-32 D2).
- FORM_CHANGE may show a half-drawn health box on its first frame, as MEGA_EVOLVE did before `SETTLED`; unchecked (W7-13).

Into #147, the cases no test replay holds, which stays parked:

- A `-mega` line with no Mega `detailschange` before it plays the form change to the base species unseen; all 19 fetched Gen 6 logs write the `detailschange` first (W7-9, W7-11 D12).
- A Z-Move behind a substitute, Extreme Evoboost's full-force line (inferred) and a Z-Move after an Ultra Burst (W7-41).
- A near side's Dynamax at the win, and a Dynamax behind a substitute (W7-87 R1, R2).
- A Zoroark that Dynamaxes under Illusion; whether Showdown keeps Illusion through a Dynamax is unchecked (W7-89 U1).
- Gigantamax forms (W7-69 R5, W7-87 R3), and a Dynamaxed Calyrex, which the game tints blue (W7-93).

Into #145, the visitor's Gen 5 page, which stays parked until the deploy:

- The Gen 5 page given another game's dump prints that file's header bytes raw in its status line (W7-59).
- The Gen 5 page scrolls sideways at 390 px: the test replay picker's long label runs past the edge (W7-59).
- A first start of the Gen 5 page fetches about 4.2 MB raw and 1.8 MB with gzip; the page's script grew to 2.0 MB with the backend and the @pkmn data, the preview's proxy sends files uncompressed, the build emits a 3.2 MB learnsets chunk nothing imports, and `docs/gen5-spike.md`'s "Download size" still gives stage 2's 2.12 MB (`check-gen5`, measured 28.11.2026).

Out of #29's text: "team list", which `GLOSSARY.md` holds since #87. The issue stays parked for its two other words.

Older rests that keep their place:

- Into the doubles issue for Black 2 (`gen5-next-8`): the near boxes of a double draw their HP numbers too (W6-140), with review-118's U7 and a double's moment.
- The faint's two clearing ops (W6-131) and the revealed sets in `TeamMember` (W6-111) wait for their triggers in `wave-06.md`.

Dropped, each with its reason:

- 716 engine pairs of stage 7's diff with a timing offset (W7-81), a whole run of 41.0 minutes against 32.1 (W7-73) and marks one frame apart in #144's whole runs (W7-84): no visitor sees them. A tester who sees one on screen reopens it.
- No tool shoots the module at a chosen frame (131-4): mGBA's frames serve, and the baselines hold each module stream to its earlier frames.
- The near box's HP numbers on the 100-HP scale through a Dynamax, where the game raises HP by 1.5 plus 0.05 per Dynamax level (W7-87 R5): the stream keeps the battle log's scale on both boxes by design (W7-87 D3).
- The heal's HP op before "come back!" on a switch: 136-4's frames show the bar unmoved (W7-91).

Settled within the wave, out of the open list:

- The moment team spec's timeout under load (S2, #138's fix round gave it a named limit) and `src/gen5/backend/rules.test.ts`'s (S3, #139's first step).
- AGENTS.md's sentence on the typed-literal check (S2, 745716d); `src/script/events.ts` near its ceiling before #126 (S2, #126 added no event kind, W7-11 D11); the derived mask the guard missed (S2, #138's derivation check, W7-7).
- The README's browser test count and the END row of `docs/wasm-spike.md` (S3, fix-batch, W7-24, W7-27); W7-23's line (S3, W7-28 U2).
- Hadron Engine's terrain line (S4, 131-3, W7-35); the risk that no run had drawn a Z-Move's animation (S4, 131-4, W7-37).
- `scripts/gen5-bw2-flow.fixtures.ts` at the ceiling (S5, split in 141-5, W7-49).
- The `plain` row's stale detail (S6, fix-142, W7-68, W7-72); `TYPED_IN_BATTLE` as a hand list (S6, fix-142, W7-62, W7-70); Volt Switch's unseen effect (S6, W7-65, W7-70 U2).
- The `weather-start` scene on the Max weather (S7, fix-b, W7-74, W7-81); a faint during a multi-hit move, dropped as the game faints first (S7, W7-76); `docs/wasm-spike.md:26`'s version-8 refusal, which the lane end showed (S7, W7-76, W7-81).
- The low-HP beep's issue (`check-beep` a, W7-2, W7-16).

## Notes

- Specs ran into vitest's 5 s limit under load several times and passed alone and on the rerun: the moment team spec in stage 2, `src/gen5/backend/rules.test.ts` once, `scripts/wasm-divide-run.test.ts` (W7-45), `scripts/wasm-layer-blend.test.ts` and `-window` (W7-66), `scripts/wasm-layer-mosaic.test.ts` (W7-77, W7-79). The first two got named limits; the rest stand among the rests.
- Another project's test runs shared the build machine, at times outside the shared heavy-check lock: loads near 10 (W7-45), and three browser runs failed a pace or sound bound under that load (W7-29, W7-30, W7-43). From stage 4 the brief says such a test reruns alone once before it counts as a fault. A wrapper waits for free memory before each heavy run.
- The integrator's checkout holds no copy of the pinned expansion, so its merge checks from stage 2 on skipped 240 to 281 specs; each lane's own check ran them (W7-15). After a stage that grows `POKEBW2_FILES` or changes the generator, a checkout runs `node scripts/gen5-bw2.ts --quiet` before its first check: three checks failed on a stale sparse checkout or numbers file (W7-42, W7-45, W7-88). A stage that steps the stream version copies the lane's ROM and module builds into the integrator's checkout before the browser run (W7-53, W7-86). The previews for the user ran from that checkout at `master` (W7-1).
- On 30.11.2026 at about 11:20 a restart on the build machine ended two builders while each waited on a rerun of its check. Their commits and ledgers stood; the integrator's greps came out clean on both, and the checks ran again (W7-77).
- The first stage 7 merge check died in ESLint on the heap limit after 6:55: an untracked copy of the tree inside the checkout doubles the lint, since ESLint reads no `.gitignore`. Later merge checks pass an ignore pattern to ESLint and run the other four parts as they stand (W7-85).
- Lane a of stage 1 entered `wave/07` as one squashed commit, and its remote lane branch was deleted after the stage merged (W7-7, W7-8).
- The integrator scanned each hand-back before its push: home paths and host names, skip markers, every added number above 255 against `build/gen5/bw2.json`, and the fixture fields against the generated layouts. The integrator judged the scan's hits one by one: our own limits, measurements, log line indexes and ladder ratings. Frames went to the private review page alone.
- Two builders applied stop-slop's rules by hand, and the integrator read their sentences (W7-48, W7-65). One builder amended a commit with `--no-verify`; later briefs say an amend runs the hooks (W7-47).
- Eight stage pull requests merged without a question under W6-70. AGENTS.md still says a merge into `master` needs the user's okay, since the user gave the ruling "for now".
- Two older module baselines, stage 4's and stage 7's, stayed outside the tree and went after the gate (W7-83, W7-95).
- The gate plan names three of the gate's questions `proposals-gen3`, `proposals-pages` and `proposals-gen5`. Those ids already held the user's answers to wave 6's questions, so the review page showed the old picks from 30.11. to 04.12.2026, until the integrator renamed the questions `w8-fixes-emerald`, `w8-fixes-pages` and `w8-fixes-black2`. The old picks do not count as answers, and the integrator checks a new id against the stored answers before a publish (W7-96).
