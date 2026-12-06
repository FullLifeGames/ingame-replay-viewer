# The Gen 5 game backend (#106 to #111, #118, #139 to #144, #159, #175, #177, #178)

The Gen 5 backend turns a battle script into a Gen 5 replay, and the run script plays that replay in Black 2 (USA) from power-on to the last scene. Since #110 both Gen 5 OU test replays play start to finish, since #111 the Gen 5 page plays a test replay by itself, since #118 a forfeit and the winner print in the game's text box, since #139 a replay of Gen 1 to 4 plays too, one test replay of each generation from power-on to its last scene, since #140 each forme shows in its own form, since #141 a census counts what Gen 5 OU logs hold that Black 2 does not play yet, since #142 the switches, the absorbing abilities, a hit on a doll and a turn's opening follow the server's own sequences, since #143 the far trainer shows the class its avatar names, since #144 each replay plays on a battle background its ID picks, since #175 a player can pick in the game's own battle menus, since #177 Black 2 plays a battle as it arrives, the player's picks made in those menus, and since #178 the player's own battle on Showdown reaches the page through the add-on. The emulator, the direct entry and the way into a battle are the spike's record in `docs/gen5-spike.md`; this document covers the path from the battle script to the run.

The game runs unmodified (ADR 0007). The page writes into the emulator's memory; nothing patches the dump, and no state leaves the build machine (ADR 0002).

## From the battle script to a Gen 5 replay

`buildGen5Replay` (`src/gen5/backend/replay.ts`) gives a `Gen5Replay`: its format version (6 since #161 gave the background its season and variant, 5 came with #144, which added the background, 4 with #143), the pokebw2 pin its numbers come from, both trainers' names, the far trainer's class, the background by name, both parties, the blocks of server commands, and the fallbacks.

- **The rules.** `src/gen5/backend/rules.ts` gives every kind of battle script event one rule, in a table that tsc holds complete: `park` (the direct entry writes it, such as the trainers and the teams), `game` (the game plays it by itself: each event before the first turn that would play, such as the leads' send-outs and Drizzle), `boundary` (it parts the blocks), `play` (the writer plays it), `unplayed` (Black 2 does not play it yet), `print` (Black 2 has no line for it, and the page prints the log's text in the game's text box) and `line` (Black 2 has no line for it, and nothing shows). A new kind in the battle script fails the build until it has a rule.
- **The parties.** `teams.ts` writes each side's members in party order (`GLOSSARY.md`, "Party order") with the set one rule gives each (`ruled-set.ts`, `GLOSSARY.md`, "Ruled set") from what the log reveals of it (`revealed.ts`): the revealed moves and none past them, the revealed item if Gen 5 has it and else none, the revealed ability and else the first one of its species or forme in the battle's generation, and nature Hardy. Gen 1 and Gen 2 know no ability, so their Pokémon write `ABILITY_NONE`. A Zoroark writes it too (#159): the log names each disguise itself, and Illusion would put one of the game's own on a Zoroark that comes in by name. A side holds the members the log shows and no stand-in for the rest. Each Pokémon writes the form its species name carries (#140): `bw2.json` gives each forme of @pkmn's Gen 5 data its form, and the party takes the forme's base stats. The build stops with the forme's name if the file lacks it. `names.ts` maps Showdown's names to the game's numbers through @pkmn's Gen 5 data, natures by name from the generated list. `font.ts` writes "?" for a character the battle's font lacks. Every Pokémon has 100 HP, as the user's interim answer on `gen5-hp-numbers` asks.
- **Actions and blocks.** `blocks.ts` cuts the battle script into actions: a move, a `cant` or a switch-in after the leads opens one, and the next one or the turn closes it. Between a turn's last spacer line and its `|upkeep|` line each event is an action of its own, and so is each event that prints, one block per page. An event that prints amid an open action, such as a note between a move and its hit, prints after that action, so the move plays whole. Each action's commands pack into blocks named `b1`, `b2` and so on, each at most the room of the adapter's `sendCmd.data` and the client's queue (`blockRoom`).
- **The sequences.** Each event that plays gives the server commands that pokebw2's server puts for it, in the server's order, and each module names the server function it copies: `moves.ts` (the move's line and look), `hits.ts` (hit, miss, failure, immunity, Leftovers), `switches.ts` (switch, drag, send-in) with `switch-out.ts` and `self-switch.ts` (U-turn, Volt Switch and Baton Pass), `faints.ts`, `effects.ts` with `status.ts`, `stats.ts`, `field.ts`, `items.ts`, `abilities.ts`, `substitute.ts` and `move-effects.ts`, `absorb.ts` (a move that an ability takes in), `charge.ts` (Solar Beam in sun, which charges and fires in one turn) and `turn-open.ts` (a turn whose first commands hold no line). `battle-state.ts` and `party-state.ts` keep which Pokémon stand in front, their mon IDs and the HP the game shows.
- **The lines.** `lines.ts` and `effect-lines.ts` name each line of the game's text banks by its label and the C that puts it. The generator holds each label to the message IDs its function puts, so a pin that moves a line fails by the line's label.
- **The fallbacks.** `fallbacks.ts` lists what the game cannot show as the log has it, each with its log line (`GLOSSARY.md`, "Gen 5 fallback"): the party's `character` (a name's or a printed line's), `moves`, `game`, `set` (a member the log reveals no move, item or ability of, with what the rule gave it), `team` (a side whose team size exceeds the members the log shows), `item` (a revealed item Gen 5 lacks, which the member does not hold) and `name` (a trainer's or a Pokémon's name past its room, at the trainer's `|player|` line or the member's first switch-in), the far trainer's `avatar` that spells no class, and the events' `unplayed`, `line` and `plain`. `name-cuts.ts` takes the rooms from the rules the writes use (`trainerNameRooms`, `nameRoom`) and lets `nameUnits` decide the cut; the OT name repeats the trainer's name and adds no row. `not-shown.ts` counts them by kind and by event kind, and a printed line's `character` under `printed`. It names the four kinds the game shows a stand-in for: `character` as "?", `name` as the name cut short, `plain` as a plain drag and `avatar` as the Youngster. The run's log, the replay spec and the page's list beside the game read the same list.
- **The numbers.** No number of pokebw2 sits in the tree. `scripts/gen5-bw2.ts` generates `build/gen5/bw2.json` from the pinned checkout at run time, and the backend takes every command, message ID, constant and layout from it. The file names the version of its shape (`BW2_NUMBERS_VERSION` in `src/gen5/bw2-numbers.ts`, 11 since #175 added the player's action and the place of the client's `cmdLimitTime`, as 10 did the action alone; 9 came with #162, which added the values of Rest's sleep and of confusion and Thief's look; 8 came with #161, which gave each battle background its season and variant; 7 came with #144, which added the backgrounds; 6 came with #143, which added the trainer classes by name; 5 came with #142, which added the effects of U-turn, Volt Switch and the drags, Baton Pass's and Flash Fire's flags, the abilities that take a move in, the moves whose type the server sets in battle, the moves Sticky Hold takes out, and the client's rule for a move's line). The page and the run scripts refuse a file of another version or of none with a sentence that names both versions and asks to run the generator again, as they refuse a file of another pin. CI generates the file too, and `scripts/gen5-replay-real.test.ts` builds the six run replays on it (both Gen 5 OU ones and one of each of Gen 1 to 4): their not-shown lists equal the replay spec's, every block fits the real room, every printed page fits the real window and sends the carrier alone, the plan builds with the text box, each far trainer gets the class its avatar names, and each replay gets the background its ID gives. The same spec finds every zone of the set in the file.

## From a Gen 5 replay to the game

`src/gen5/replay-plan.ts` turns a replay into the page's frame steps in two plans. Both refuse a replay of another version or another pin before any step.

- **The entry.** `replayEntry` seals both parties and writes them with both trainers' names and the far trainer's class through the direct entry (`src/gen5/direct-entry.ts`), from power-on to the first action menu.
- **The far trainer** (#143). `src/gen5/trainer-class.ts` takes the class from the last avatar that the far side names before the battle starts (`avatar.ts`), so a reconnect's `|player|` line with no avatar keeps the one before (#161). It runs the name rule that Gen 3 uses for its trainer pics (`src/script/avatar-names.ts`) over the names of pokebw2's trainer classes (`generated/trainer_classes.txt`): the avatar spells a class whole or a tail of its words. Before it reads a class name, it drops a word of digits, which pokebw2 uses to tell two classes of one name apart, and reads `PKMN` as Showdown's `pokemon`. So `wattson-gen3` gives `TRAINER_CLASS_WATTSON` and `hoopster` gives `TRAINER_CLASS_HOOPSTER`. An avatar that names no class or two at one rank, a number and a custom avatar (`#…`) keep `TRAINER_CLASS_YOUNGSTER`, the class of the trainer the setup loads, and the list gains an `avatar` row. A side with no avatar keeps the Youngster too and gets no row. The park writes the class's number from the generated list and reads it back. In the game the class alone picks the far trainer's front sprite (`GetTrSpriteBaseDatID` reads it from the class's resources) and the class word in "You are challenged by …", "… sent out …" and "… withdrew …" (`SetTrainerClassName`). The trainer ID, the AI flags and the win music stay those of the loaded trainer; the win music never plays, since the plan never ends the battle.
- **The background** (#144, #161). `src/gen5/background.ts` holds the set: the game's battle backgrounds that play whole in a singles replay and look like no other of the set. The set goes by place, and a place has one look or more: its seasons, the colours of its lights, the weather of a film set. The CRC-32 of a replay's ID picks the place first and then one of its looks, so each place takes the same share of the replays and the page and the run script give one replay the same background every time. A test replay's ID is its JSON's `id`. The Gen 5 page plays test replays alone; once it takes a saved replay, that replay's ID comes from `src/script/saved-replay.ts`. The moment scripts' hand team has no replay and takes `route_19`.
  - By pokebw2's file names of the zones whose battles show them (`battle_bg` in `res/field/zones/<zone>.json`): `route_19`, `castelia_city`, `lostlorn_forest`, `clay_tunnel`, `giant_chasm`, `undella_bay`, `desert_resort`, `castelia_city_gym`, `mistralton_cave`, `ns_castle_5`, `dragonspiral_tower_9`, and the rooms of the Elite Four and the Champion, `pokemon_league_5` to `pokemon_league_9`.
  - The same with a season, on grass: `route_19` and `aspertia_city` in `_summer`, `_autumn` and `_winter`.
  - By words of ours, from the game's own setups of special battles (`scripts/gen5-bw2-battle-rooms.ts`): `tournament`, `tournament_final` and `competition` (`WbtBattle_SetupBattle`), `ghetsis` (`TR_CLASS_BATTLE_BG_OVERRIDES`), `black_tower_1` to `_4` and `white_treehollow_1` to `_4` (`SetupInfinityDungeonBattle`), and `brush`, grey brush strokes on a terrain that no battle of the game uses.
  - The film sets of Pokéstar Studios, as `studio_<set>_<look>`. Both numbers are our own count in the order of `res/battle/backgrounds/fields.json`, which names no film. 46 of the 54 looks are in the set, in ten places:
    - the amusement park: in the evening with visitors, empty, with a crowd, with hearts, with roses (`studio_2_1` to `_5`); at night under a sky of spirals, with visitors, wrecked in red fog, wrecked in the dark (`studio_7_1` to `_4`)
    - the street: by day with a bus, empty, with roses, with hearts, under a sky of spirals (`studio_3_1` to `_5`); at night with a bus, empty, with a police line (`studio_12_1` to `_3`)
    - the city of the future, with its visitors in two groupings (`studio_4_1`, `_2`)
    - the beach: under the moon, the same with hearts, at sunset with a wreck (`studio_5_1` to `_3`)
    - the harbour at night: with a ship, without it, with people who run, destroyed (`studio_6_1` to `_4`)
    - the dungeon cell: in purple light, in purple light and broken, in green light, in green light and broken (`studio_8_1` to `_4`)
    - the graveyard: at night, at dawn, with green flames, with coloured waves, in red fog (`studio_9_1` to `_5`)
    - the laboratory in the dark: with a black puddle, plain, with a flickering light (`studio_10_3` to `_5`)
    - the living room: tidy, wrecked, dark with red fog, dark, dark with floating furniture (`studio_11_1` to `_5`)
    - above the clouds, in space, and in space beside a black hole (`studio_13_1` to `_3`)
  - The game shows a film set in a film alone (`studioMode`), without HP boxes. `scripts/gen5-bw2-studio.ts` finds another way in. `BtlvEffect_Init` indexes the background table by row and terrain with no bound, so a terrain past the end of a row's lists reads a later byte of the same table as the backdrop, and the byte one list further as the ground. The generator looks for the place whose two bytes show the wanted set on the floor of `castelia_city_gym`. Where no place does so in the first variant, it takes a season past the fourth as well, on a row number whose product with the row's width wraps to a place that reads as a row with seasons and no light. The widths come from the JSON's lists. `studioMode` stays off, so the battle keeps its HP boxes, its text and its rules. One replay played whole on the amusement park.
  - Film sets left out, by what their frames showed on 5 December 2026: the rooftop (`studio_1_1` to `_5`), where the roof's edge cuts through the disc under the near Pokémon and the far one hovers over the street; the beach with a black puddle (`studio_5_4`), which tears the far disc into a star; and the laboratory in full light, whole and wrecked (`studio_10_1`, `_2`), whose floor ends in a black corner in the wide view.
  - Left in with a smaller fault: `studio_13_1`, `studio_6_2` and `studio_6_4` show a black corner for at most 16 frames while the opening fades in, and in `studio_8_3`, `studio_9_4` and `studio_10_3` a few specks of the set's floor show through a disc.
  - Other pictures left out: the studio's green screen and its unfinished picture; the plain route of zones such as `pinwheel_forest`, which shows the textures of `route_19_summer`; the towns in spring, which show the backdrop of `castelia_city`; and the second terrain that no battle uses, whose floor shows a black hole with jagged edges while the near Pokémon enters.
  - Some pairs share a part: the four `white_treehollow` backgrounds differ in the colour of the lights in their backdrop, `ns_castle_5` and `dragonspiral_tower_9` in their ground.
  - `scripts/gen5-bw2-backgrounds.ts` reads each background's row of the background table (`res/battle/backgrounds/types.json`). It stops by the background's name when the table lacks the row, when the row shows no backdrop or no ground at the terrain, when a season meets a row without seasons, when no place shows a film set, or when two backgrounds of the set show one backdrop on one ground in one season and variant.
  - After the music the park writes five members of the setup's `fieldSituation.env` and reads them back: `bgType` (the row), `terrain`, `zoneId`, `season` and `hour`. It also writes the setup's flag `alternateFieldVariant`, which the tournament's final sets and the others clear. A zone's terrain is a path's (`TILE_CLASS_NORMAL` in `TILE_CLASS_BATTLE_TERRAINS`, `src/field/map/map_attr.c`), where a trainer spots the player, or the grass's for a season. A lit background takes its light from the zone and the hour (`FieldLightStatus_Get`). The park writes the zone's own ID and noon, so a lit background shows its area's light at noon. The reset had left Black City's light at midnight, a dim blue. The weather and the minute stay as the reset leaves them. The battle view reads the env once, at the battle's start (`BtlvEffect_Create`), after the park. Reversal: drop these writes, and the reset's indoor background comes back.
- **The HP numbers.** After the mark `battle-start`, the entry waits until the gauges exist and hides the near box's HP numbers with two bit writes (`src/gen5/hp-numbers.ts`, #137). A replay's near box shows the name, the level, the HP bar, the EXP bar and the status icon, with no numbers, as on Showdown. The run's log says "HP numbers: hidden in the near box".
- **The read.** At the action menu the run script reads main RAM once: the player's adapter and both parties as the game holds them. The second plan starts 600 frames after the mark `battle`, at a fixed frame, so the read costs no frame and two runs start alike.
- **The hold and the menu.** `replayPlan` first writes the hold: the adapter's state stays idle, which the server never counts as a reply, so it waits for the player's action for good and sends nothing of its own. The player answers the first action menu by A, and the mark `hp-before` follows.
- **The blocks.** For each block the plan writes the block into the adapter, waits until the client has answered it (`returned`), at most 3,000 frames, and marks `<block>-answered`. A frame of the screen is taken every few frames while a block waits (30 in the run script). No write after the hold asks for the player's action, so the client shows no menu and no trainer's hint line until the end. A block wider than the client's queue fails by its name and its script lines before any step. A printed block takes two more waits and a write of its page (the next section).
- **The end.** After the last block the plan marks `end`, writes nothing more, holds the scene for 300 frames and marks `last-scene`. The game keeps showing the last block's scene, as the user's interim answer on `gen5-battle-end` asks. `src/gen5/backend/end.ts` gives the winner or a tie and the simulator's messages after the last turn, such as a forfeit. The game prints the messages and the winner in blocks of their own before the end, the run's log names them, and the page says them above its list at the play's end.

## Lines of ours in the text box

Black 2 has no line for a forfeit, a note of the simulator or a replay's winner, and no server command prints a text of its own. Since #118 the page prints these lines in the game's own window, in its font and at its pace, with no code of ours in the game. A probe run tried the way first.

- **The way.** The client formats a line into the battle view's string buffer (`BtlvCore.strbuf`) and streams it into the window from there, character by character, starting no earlier than the next frame. A printed block sends one `SC_MSG_STD` with a neutral line of the game, "But nothing happened!" (the carrier, `Bank0019_Text_ButNothingHappened`). Once the client has formatted the carrier, the page writes our page over it in the same buffer, before the stream reads its first character. The window then streams our text and waits after it as after any line of the game, and no letter of the carrier shows.
- **The arm.** Before the block the page empties the buffer: length 0 and the terminator first. The page's write waits until the buffer's first character is no longer the terminator, which marks the frame the client formatted the carrier. It waits at most 120 frames (`TEXT_LIMIT`), and a miss fails by the block's name.
- **The guard.** The buffer sits behind a chain of pointers from `btl_string.c`'s `sWork` through the main module and the view core. Before the arm, and again before the page's write, a wait holds that every hop points into main RAM, that the buffer carries StrBuf's magic and that its size is the core's. A wrong layout fails there by name, and nothing is written.
- **The pages.** `src/gen5/backend/printed.ts` breaks a text into lines by font 0's advances within the window's width, and the lines into pages of the window's lines. Each page is a block of its own, so each waits for its own answer and the window clears between two pages. A character the font lacks shows as "?" and counts as a `character` fallback. `src/gen5/text-box.ts` holds the buffer, the guard, the arm and the page's writes, and the generator reads every place and size from pokebw2 by name into the key `textBox`.
- **What prints.** A message of the simulator (`|-message|`, such as "isolatedstar forfeited."), the winner as "<name> won the battle!" and a tie as "The battle ended in a tie!", in the words the Gen 3 viewer prints (`src/script/end-words.ts`). A win under a name neither player has stays `line`, and so does a message with no words, since it would print no page. A weather's turn stays on the list: at a weather's turn end Black 2 itself prints nothing.
- **The cost.** Per page one block of one command, two waits and two writes, and no frame beyond the format's own: in the probe the client formatted the carrier within two frames of the block's write, and the page's write landed in the next frame. The replay's format went from version 2 to 3, and the generator gained the key `textBox` from five more files of the pin.

## The run script

`GEN5_DUMP=<path> node scripts/gen5-replay.ts --replay <id>` plays a test replay in headless Chromium through the page and EmulatorJS's melonDS. Options: `--run <n>` names the run (label `nosave-direct-<id>-replay-r<n>`), `--every <frames>` sets the frames between two pictures of a waiting block (30), `--blocks <n>` plays the first n blocks for a smoke run, `--against <marks file>` compares the marks with an earlier run's, `--background <name>` plays the replay on a background of the set in place of the one its ID gives, and `--minutes <n>` sets the deadline (90). The option shows a background that no played test replay reaches by the rule; the page offers no such choice.

`GEN5_DUMP=<path> node scripts/gen5-backgrounds.ts` shows the whole set (#161): it boots the game once to the park and plays the battle's opening on each background from the state there, in one browser session. The pictures go to `build/gen5/frames/background-<name>-*.png`. `--background <name>` plays that background alone and can repeat; `--replay <id>` takes the Pokémon of another test replay.

The script builds both runs with the page's functions, `entryRun` and `playRun` in `src/gen5/replay-run.ts`. On top it watches the server and both front Pokémon's HP, and reads both parties' slots at every mark.

The log holds:

- the fallbacks of the team and the commands of every block, with each line's label; a move's line goes by the client's rule (`scripts/gen5-move-lines.ts`, #142): `BtlString_FormatMoveMsg` loads the move's row of the move bank and the variant of the player's or the foe's Pokémon, so a label that the bank cuts short or spells apart from @pkmn's name resolves too, and a move outside the bank's rows logs "no line label for" the move;
- the far trainer's class, as `far trainer: <class>`, and the background, as `background: <name>`, with `(forced by --background)` after a name the option gave;
- every mark with its emulated frame and the SHA-256 of main RAM there;
- one line per block: its answer frame, its frames against the limit, the battle log lines it showed, counted from 1 as on the page, and for a printed block its page as the replay holds it;
- both parties' order at every answer, read from the game's memory and compared with the backend's;
- the winner and the messages after the last turn, which print in the text box;
- the not-shown list;
- a summary: blocks answered, the longest block against its limit, the frames from `hp-before` to `last-scene` and the wall time.

The marks go to `build/gen5/runs/<label>.json`, the pictures to `build/gen5/frames/<label>-*.png`; both stay out of the tracked tree. The run exits 1 on any of six causes: a failed or unfinished run, a party that differs from the backend's, a hash still pending after its polls, a mark that differs from the earlier run's, a request the page must not make, or storage left behind in the browser.

## Equal runs

The emulator's clock follows its emulated frames, input lands on exact frames, and the play starts at a fixed frame after the entry. So two runs of the same replay agree mark by mark: `--against` compares every mark of both runs by name, its frame and its hash of main RAM. The pictures follow wall time and stay out of the comparison.

## The page plays a replay

Since #111 the Gen 5 page plays a test replay by itself, with no plan from outside.

- **The picker.** Above the file input the page offers the test replays of Gen 1 to 5 by label (#139), with "None: start the game only" first, so a run script that queues its own plan still gets the bare game. A replay plays from power-on with no save: the page refuses one with `?save=` in the address, and a run queued from outside wins over the picker.
- **The build files.** On the pick the page fetches the generated numbers and the built routine from its own server under `/gen5-build/` (`src/web/gen5/build-load.ts`). Both servers answer `bw2.json` and `routine.json` there from `build/gen5/` and nothing else, and the page's build output holds neither file. The page refuses a numbers file of another pokebw2 pin or of another version with a sentence that names both (`src/gen5/build-files.ts`), and for a file the server lacks it names the script that makes it.
- **The two runs.** The page builds the battle script, the Gen 5 replay and the direct entry in the browser, and queues the entry before the emulator starts (`src/web/gen5/replay-player.ts`, `src/gen5/replay-run.ts`). At the action menu it reads the player's adapter and queues the play 600 frames after the mark `battle`, the frame the run script uses, so the marks of both compare. A waiting block marks its first frame alone, and `?every=<n>` asks for a frame every n frames.
- **The list and the end.** The page lists every dropped line and every fallback in a bulleted list, each by its log line counted from 1, with the counts above, as the Gen 3 page does. Each row and count names its reason or kind in the words of `NOT_SHOWN_WORDS` (`src/web/not-shown-list.ts`), and a row says when a stand-in shows. From 56rem wide up the list stands beside the game, and on a narrower screen under it. At the play's end the line above the list names the winner and the messages after the last turn, and says that Black 2 holds the last scene.
- **The shot scene.** `GEN5_DUMP=<path> node scripts/gen5-shot.ts --scene replay --replay <id> --against <marks file>` checks the picker's options in Chromium against the page's own `replayOptions()`, picks the replay in the page and follows it; `--built` runs the production build that `scripts/gen5-built.ts` serves. The scene asks the page for a frame every 30 frames, as the run script does, and lifts the speed cap once the play begins. Its log names every mark and block, the end, the page's end line and list against the rows of the Node replay, and the summary. It exits 1 on a picker that offers other options, a play that failed or did not end, a row that differs from the Node replay's, a hash still pending or a mark that differs from the earlier run's, beside the shot's own causes: a request the page must not make or storage left behind.

## Replays of Gen 1 to 4

Since #139 the backend builds a battle of Gen 1 to 5 and refuses any other generation by name (`PLAYED_GENS` in `src/gen5/backend/replay.ts`): "Black 2 plays Gen 1 to 5 battles; this one is Gen 9". The page's picker offers the test replays of the same generations.

- **No ability.** Gen 1 and Gen 2 know no ability, so their Pokémon write `ABILITY_NONE`, the format's own none, as no item writes `ITEM_NONE`. Black 2's server gives a battle Pokémon's ability a handler from a table, and `ABILITY_NONE` has no entry there (`AbilityEvent_AddItem` in pokebw2's `src/battle/handler/ability_handlers.c`), so such a Pokémon never acts by an ability. Gen 1's Zapdos comes in with no Pressure line, and no lead of Gen 1 or 2 lists `game`.
- **No move.** A member the log shows no move of holds none. At the first action menu Black 2's client then picks Struggle by itself and shows no move menu (`CheckForSelectableMove` in `src/battle/btl_client.c`), so the player's A answers it. Gen 2's near lead Gengar meets that menu and the run goes on.
- **No item.** A Gen 1 log reveals no item, so a Gen 1 Pokémon holds none. A Gen 2 item that Gen 5 lacks, such as Miracle Berry, writes none and lists `item`; a Knock Off of it shows no line of the item.
- **Lines only an older generation logs.** `src/gen5/backend/older.ts` names each by its shape, which no Gen 5 log has, and the writer reshapes the events once before anything reads them, so the blocks, the orders and the run's party checks see the same events:
  - a miss with no target takes the target of the move that plays and plays as the game's miss line;
  - a sleep or another status caused by the move that plays, where the Gen 5 move gives that status, plays as the move's own status line (Sing, Lovely Kiss). Rest's sleep plays by its own sequence (#162);
  - Gen 1's Reflect, Light Screen and Mist on one Pokémon, which Gen 5 holds as a side's condition, list `line`: "Gen 1’s Reflect guards one Pokémon, and Black 2 has no line for that";
  - Gen 1's partial trapping, a `cant` for `partiallytrapped`, lists `line`: "Gen 1’s partial trapping stops the move, and Black 2 has no line for that".
- **Gen 1's Special.** Psychic's drop of Gen 1's Special shows in the log as two lines, `spa` and `spd`, and both play.

## Forms

Since #140 the party writes each Pokémon in the form its species name carries, with that forme's base stats, and the list of what the game does not show names no form. A forme the log never shows an ability of holds its forme's first ability in the battle's generation, as `ruled-set.ts` rules: Gen 5's Thundurus-Therian holds Volt Absorb, not Thundurus's Prankster.

- **Which formes.** Every forme of @pkmn's Gen 5 data has a form in `bw2.json`: the Therian formes, Rotom's five, Keldeo-Resolute, Giratina-Origin, Shaymin-Sky, Deoxys's three, Wormadam's two, Basculin-Blue-Striped, Kyurem's two, Arceus's types, Genesect's Drives, and the formes that change only the look (Burmy, Shellos, Gastrodon, Deerling, Sawsbuck, Unown). Arceus's types in battle follow its plate, as in the game.
- **Where a form comes from.** pokebw2 counts each species' forms and lists the forms with records of their own (`res/pokemon/forms.json`, `res/pokemon/<species>/data.json`), but names none. @pkmn names them, and a forme's place in its base species' `formeOrder` is its form in the game. `scripts/gen5-bw2-forms.ts` checks each species' count of forms, that each forme with data of its own has a record at its place, and that each record has a forme, and stops by name where they disagree. `scripts/gen5-bw2-form-records.ts` compares the types, abilities and stats of each record (`res/pokemon/<species>/form_<n>.json`) with the forme at its place, so a reorder at a new pin or a new @pkmn version stops the generator by the forme's name (#158). The game's record of a forme that only a battle brings, such as Darmanitan's Zen Mode, repeats its species' abilities, so the check compares it with those. A reorder among formes without a record passes.
- **Forme changes in battle.** Castform's, Cherrim's, Darmanitan's and Meloetta's other formes come only in battle. A change in battle stays `unplayed` (`|-formechange|`) or a dropped line (`|detailschange|`), and no run replay holds one.

## What plays, and what is listed

Each run replay's not-shown list names what Black 2 does not show of it, by kind:

| Replay                    | `unplayed`                              | `line`           | `set`   | `team`  | `name`  |
| ------------------------- | --------------------------------------- | ---------------- | ------- | ------- | ------- |
| `smogtours-gen1ou-995161` |                                         | 2 Reflects       |         |         | 1 party |
| `gen2ou-2718267553`       | 7: Perish Song, Mean Look, Destiny Bond |                  | 1 party | 1 party |         |
| `gen3ou-2717564545`       | 4: Rock Blast's hits and count          | 4 weather turns  |         | 1 party | 4 party |
| `gen4ou-2719079523`       |                                         | 6 weather turns  | 2 party |         | 1 party |
| `gen5ou-2718717830`       |                                         | 10 weather turns | 1 party |         | 1 party |
| `smogtours-gen5ou-862240` |                                         | 15 weather turns | 1 party |         | 1 party |

The table holds what the backend lists since #162. No whole run has played #162's sequences yet, such as Rest's sleep, confusion, Trace and the Lum Berry: the runs of Gen 1 to 4 in "The record" came before them.

The weather turns are lines such as "The sunlight is strong.", for which the game's server puts no line. Each run replay but Gen 3's and Gen 4's also lists one `avatar` row for its far trainer (#161). The forfeit and the winner's line print in the text box since #118 and left the list. Thundurus-Therian, Landorus-Therian and Rotom-Heat show in their own forms since #140. The `set` rows name Gen 2's Gengar, Gen 4's Aerodactyl and Latias, and the Gen 5 OU replays' Tentacruel and Latias: the log reveals no move, item or ability of each. The far sides of Gen 2 and Gen 3 bring 6 and show 5 and 3, so each party holds those alone. Every `unplayed` row of Gen 1 to 4 is a gap of the Gen 5 backend itself: a Gen 5 log with the same line would list it too. Gen 2's two Baton Passes left the `plain` column with #142, and no run replay lists a `plain` drag now. The `name` rows count the names that the game's rooms cut short (#142): the near trainer's in each replay but Gen 2's, and in Gen 3 also the far trainer's and the nicknames Jumbo Shrimp and Come on and Slam. The replay spec's invented rooms hold fewer characters and cut more, so the real spec compares the lists without them and holds isolatedstar's row on its own.

Since #142 these sequences play as pokebw2's server sends them, each module naming its function:

- **U-turn and Volt Switch** (`HandlerUturn`): the "went back" line, the recall, the clear, the move's own effect at the empty place, then the send-in with its line.
- **Baton Pass** (`HandlerBatonPass`, `HandlerPosBatonPass`): the condition flag, the recall with no line, the send-in, then the pass of the stages and conditions; a doll passes to the new Pokémon at its place.
- **The drags.** Roar and Whirlwind keep the drag's effect, Dragon Tail and Circle Throw take their own (`HandlerCircleThrow`), and Red Card's drag takes Dragon Tail's, after the card's own line (`HandlerRedCard`, #159). A drag that neither a move nor a Red Card forces shows Roar's look in place of its own, listed under `plain`. Roar's look plays before the recall, and a faint's line shows before the fall (`ServerControl_CheckFainted`).
- **Heal Bell and Aromatherapy** (`CommonCureAllyMonStatus`, #159): the move's line, then each cure with the line of its status. `ServerControl_CureCondition` clears the icon of a Pokémon in place; one on the bench has none. A `|-cureteam|` line of an older log names no Pokémon it cures, so the backend cures each one with a status, in the party's order (#162).
- **Natural Cure** cures its Pokémon after the recall, in the switch's block, as `ServerControl_SwitchOutConfirm` runs it. The health box leaves with the status icon on it, and the Pokémon comes back without one; Black 2 changes the icon once the box is off the screen, so no frame shows the change.
- **The absorbing abilities** (`absorb.ts`), such as Water Absorb, Volt Absorb, Storm Drain and Flash Fire: the server takes the target out at `BTL_EVENT_CHECK_NO_EFFECT_3`, so the move plays its line with no animation, then the ability's pop-up with the heal, the raise or the line that the move does not affect it. Sticky Hold shows its pop-up against Trick and after Knock Off's hit. Telepathy acts on an ally alone, so a single battle never shows it.
- **A hit on a doll** takes its degree from the Gen 5 type chart over the move's type and the holder's types, so a quadruple or a quarter hit plays as such. The types are those the holder has at the hit (`types-now.ts`, #159): a type that Soak or Reflect Type gave it counts until it leaves, and Flying is gone in the turn of its Roost. A move whose type the server sets in battle, such as Hidden Power, keeps the log's degree. The generator finds those moves by the handlers at `BTL_EVENT_GET_MOVE_PARAM` that rewrite the move's type, and Sticky Hold's moves by what `HandlerStickyHoldNoEffect` compares.
- **A faint under Illusion's disguise** (`party-state.ts`, #159): the game holds the Pokémon that the Zoroark poses as, so that one faints there. When it comes in later, `SC_OP_ADD_HP` gives it the log's HP before the send-in. It can also come in next, in the place where it fainted. After a `|replace|` line the log names the Zoroark's faint itself. A faint without a hit, as by Stealth Rock, ends no disguise in the log. The faint then counts for the one Pokémon of the side that can have Illusion and has not fainted. If there is none, or more than one, the build refuses the Pokémon by name. A foe's move in the same turn names the Zoroark as its target in the log, and the game plays it at the Pokémon that fainted in place. A log without Team Preview, such as a random battle's, lists a Zoroark once it has shown itself, so one that never does leads to the same refusal.
- **A disguised Pokémon that leaves alive** (`party-state.ts`, `switch-out.ts`, #159): when the Pokémon it posed as comes in next, the game recalls that Pokémon and sends it in again from the same place. The clear between the two takes the stat stages, and `SC_OP_ADD_HP` or `SC_OP_SUBTRACT_HP` gives the log's HP. A status stays with the game's Pokémon, so the send-in cures a status the log does not name and sets the one it names. On a side with a Pokémon that can have Illusion, each send-in does so: the paralysis that a Zoroark got as Toxicroak goes with the Zoroark. A Zoroark that the log sends in under its own name shows as Zoroark. The recall line names the disguise's Pokémon where the log names the Zoroark, since Black 2 shows the disguise throughout.
- **The turn's opening.** A turn whose first commands hold no line, such as Custap Berry's turn or the silent bar of an action that waits whole, opens with `SC_HIDE_MSG_WINDOW` and the turn check's argument, so the line of the turn before goes first (`turn-open.ts`).

Other kinds that no run replay holds stay `unplayed` until an issue plays them: a one-hit KO, a move with no target, an HP set by a move, Transform, a forme change and Terastallization. The causes inside a kind that plays: a move that another move calls, such as Copycat's; a hit on the move's own user; a failure or a miss outside a move; a miss or an immunity of a Pokémon other than the move's target; a charge turn spent on its own, a charge skip of a move with no generated charge line, and a charge skip whose release misses; a look alone; and an effect that no module writes, such as Frisk's item and Mummy's ability.

Since #141 the eleven causes above one replay in ten of the census below play as the game's server plays them, each with the lines its function puts: a status move's heal of its user, such as Recover, Soft-Boiled, Roost and Synthesis; Spikes, set, hit at a switch-in and cleared by Rapid Spin; Rocky Helmet's hit; Black Sludge's heal; Pursuit on a switch; Mold Breaker, Teravolt and Turboblaze as their Pokémon comes in; recoil; Rain Dish; Trick; a locked move's next turn, such as Outrage's; and Pressure as its Pokémon comes in. Ice Body, Switcheroo and Rough Skin play with them, since each shares its function with one of the eleven. Black Sludge's damage to a holder that is no Poison type and Toxic Spikes still wait. Since #159 Dry Skin's heal in rain and its damage in sun play too (`HandlerDrySkinWeather`). Pursuit on a switch shows the recall line first (`ServerControl_ChangePokemon`), then the Pursuit, then the recall if the Pokémon still stands; a Pokémon that its own U-turn takes out under Pursuit shows no recall line. The release of a two-turn move such as Dig, a turn after its charge turn, plays with the release's look (`ServerControl_CheckChargeTurn`); the charge turn itself still waits.

## The census of Gen 5 OU logs

On 29 November 2026 the planner of #141 counted what 60 public Gen 5 OU replays hold that Black 2 does not play yet. The sample holds the 30 newest tournament replays (`smogtours-gen5ou-*`) and the 30 newest ladder replays (`gen5ou-*`) of Showdown's replay search, uploaded 24 to 29 November 2026, and leaves out the two test replays.

To count again, fetch the replay JSON files into a folder of your own and run `node scripts/gen5-census.ts <folder>`. The script builds each replay to its Gen 5 replay on `build/gen5/bw2.json` with no emulator and prints the table by effect as Markdown, then the messages, the refusals and each replay with its upload day. It fetches nothing, keeps no replay and prints counts, ids, days, names and texts alone. Each `unplayed` fallback names its cause (`src/gen5/backend/fallbacks.ts`): a kind Black 2 does not play, several hits, a called move, a charge turn, a look alone, or no sequence, for an event that no module writes where it stands.

59 of the 60 replays built that day, and 58 of those held at least one `unplayed` event, 995 lines in all. `smogtours-gen5ou-996395` stopped on "the log sends in Terrakion, which fainted". It builds since #159 ("A faint under Illusion's disguise" above), and the repository holds it in `test/fixtures/gen5-census/` for `scripts/gen5-census-disguise.test.ts`.

Grouped by the server function of pokebw2 that would play them, eleven causes pass one replay in ten, more than 6 of 60:

| Replays | Lines | Cause                                                                                                                  | Server function                                                     |
| ------: | ----: | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
|      27 |   103 | A status move's heal of its user: Recover in 12 replays, Soft-Boiled 7, Roost 7, Synthesis 4, Moonlight 1, Slack Off 1 | `ServerControl_SimpleRecover`                                       |
|      20 |   170 | Spikes: set, hit at a switch-in, and Rapid Spin's clearing                                                             | `HandlerSpikes`, `HandlerSideSpikes`, `ServerDisplay_SideEffectEnd` |
|      19 |    45 | Rocky Helmet's hit                                                                                                     | `HandlerRockyHelmet`                                                |
|      17 |   138 | Black Sludge's heal                                                                                                    | `HandlerBlackSludge`                                                |
|      15 |    55 | Pursuit on a switch: its `-activate` and the move `[from] Pursuit`                                                     | `HandlerPursuitStart`, `ServerControl_SwitchOut`                    |
|      13 |    25 | Mold Breaker in 7 replays and Teravolt in 7, as the Pokémon comes in                                                   | `HandlerMoldBreakerMemberIn`                                        |
|      13 |    19 | Recoil                                                                                                                 | `ServerControl_CalcRecoil`                                          |
|       8 |   105 | Rain Dish                                                                                                              | `HandlerRainDish`                                                   |
|       7 |    27 | Trick: its `-activate` and both `-item` lines                                                                          | `HandlerTrick`, `BattleHandler_SwapItem`                            |
|       7 |    22 | A locked move's next turn, `[from] lockedmove`, such as Outrage's                                                      | `ServerControl_Fight`                                               |
|       7 |    17 | Pressure as the Pokémon comes in                                                                                       | `HandlerPressureMemberIn`                                           |

All eleven play since #141. Counted again by the script on the same 60 replays after its last step, 53 of the 59 that build hold an `unplayed` event, against 58 at the first count, and the script's `unplayed` lines fell from 995 to 269. These rows of the script's table left, with their replays and lines at the first count:

| Replays | Lines | Effect                                          |
| ------: | ----: | ----------------------------------------------- |
|      20 |   170 | Spikes                                          |
|      19 |    45 | Rocky Helmet                                    |
|      17 |   138 | Black Sludge                                    |
|      15 |    55 | Pursuit                                         |
|      13 |    19 | Recoil                                          |
|      12 |    41 | Recover                                         |
|       8 |   105 | Rain Dish                                       |
|       7 |    15 | Mold Breaker                                    |
|       7 |    10 | Teravolt                                        |
|       7 |    17 | Pressure                                        |
|       7 |    26 | Soft-Boiled                                     |
|       7 |    19 | Roost                                           |
|       7 |    27 | Trick                                           |
|       7 |    22 | A locked move's next turn, `[from] lockedmove`  |
|       5 |     7 | Rough Skin, which plays by Iron Barbs' function |
|       4 |    13 | Synthesis                                       |
|       1 |     3 | Moonlight                                       |
|       1 |     1 | Slack Off                                       |

Two rows moved without a new gap: Focus Sash went from 5 replays to 6, and Colbur Berry joined with 3 replays and 6 lines. Their lines sat inside Pursuit's actions, which waited whole before, and the script keyed them under Pursuit.

Below the cut at the first count, by effect as the script counts them, with each effect's lines:

| Replays | Effects                                                                                                                                                                                                                                                                                                             |
| ------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|       6 | Flame Orb (6); several hits (31): Gear Grind in 4 replays, Bullet Seed in 1 and Icicle Spear in 1, each with its `-hitcount` line                                                                                                                                                                                   |
|       5 | Leech Seed (42), Pain Split (14), Reflect (12), Toxic Spikes (8), Rough Skin (7), Healing Wish (6), Focus Sash (5)                                                                                                                                                                                                  |
|       4 | Chople Berry (10), Thief (8), Taunt (7), Encore (6)                                                                                                                                                                                                                                                                 |
|       3 | Rest (10), Light Screen (7), confusion (6), Moxie (6), Wish (4), Eject Button, Frisk, Lum Berry and Water Absorb (3 each)                                                                                                                                                                                           |
|       2 | Heal Bell (4), Chesto Berry (2)                                                                                                                                                                                                                                                                                     |
|       1 | Starf Berry (12), Harvest (6), Solar Power (6), Power Split (5), a burn's cure (3), Absorb Bulb, Copycat, Endure, Justified, Liechi Berry, Magic Bounce and Yache Berry (2 each), Attract, Belly Drum, Cute Charm, Download, Embargo, a freeze's cure, Intimidate, Smack Down, Storm Drain and Volt Absorb (1 each) |

The census holds one message of the simulator, `<player> forfeited.`, once in each of 13 replays, and it prints in the text box. Showdown's simulator can add these others to a Gen 5 single battle (`data/rulesets.ts` and `sim/battle.ts` at its master, read on 29 November 2026): "Sleep Clause Mod activated." when the clause refuses a sleep, the tiebreak and Endless Battle Clause lines, and the loss for cycling berries. Natural Cure's count needs two Pokémon in front, and Freeze Clause and No Freeze belong to Gen 1 and 2. Showdown's server adds a forfeit and a loss by inactivity. Black 2 shows none of these lines from a command we send, so each prints once; `src/gen5/backend/printed.test.ts` holds the forfeit and Sleep Clause's note to that.

The 60 replays by upload day:

- 24 November, tournament: `smogtours-gen5ou-995627`, `smogtours-gen5ou-995628`, `smogtours-gen5ou-995629`, `smogtours-gen5ou-995639`, `smogtours-gen5ou-995640`.
- 25 November, tournament: `smogtours-gen5ou-995700`, `smogtours-gen5ou-995703`.
- 26 November, tournament: `smogtours-gen5ou-995783`, `smogtours-gen5ou-995784`.
- 27 November, tournament: `smogtours-gen5ou-995899`, `smogtours-gen5ou-995934`, `smogtours-gen5ou-995937`, `smogtours-gen5ou-995942`, `smogtours-gen5ou-995953`, `smogtours-gen5ou-995954`, `smogtours-gen5ou-995958`, `smogtours-gen5ou-995963`; ladder: `gen5ou-2720398728`, `gen5ou-2720451296`.
- 28 November, tournament: `smogtours-gen5ou-996002`, `smogtours-gen5ou-996003`, `smogtours-gen5ou-996006`, `smogtours-gen5ou-996008`, `smogtours-gen5ou-996013`, `smogtours-gen5ou-996161`, `smogtours-gen5ou-996249`, `smogtours-gen5ou-996290`; ladder: `gen5ou-2720572915`, `gen5ou-2720591116`, `gen5ou-2720593126`, `gen5ou-2720593485`, `gen5ou-2720638001`, `gen5ou-2720643518`, `gen5ou-2720645967`, `gen5ou-2720647202`, `gen5ou-2720649257`, `gen5ou-2720650952`, `gen5ou-2720653901`, `gen5ou-2720655400`, `gen5ou-2720657960`, `gen5ou-2720659523`, `gen5ou-2720670677`, `gen5ou-2720833267`, `gen5ou-2720867414`, `gen5ou-2720870256`, `gen5ou-2720880832`, `gen5ou-2720883914`, `gen5ou-2720893786`, `gen5ou-2720929555`, `gen5ou-2720930332`, `gen5ou-2720963701`.
- 29 November, tournament: `smogtours-gen5ou-996394`, `smogtours-gen5ou-996395`, `smogtours-gen5ou-996399`, `smogtours-gen5ou-996448`, `smogtours-gen5ou-996449`; ladder: `gen5ou-2721015089`, `gen5ou-2721084192`, `gen5ou-2721141446`, `gen5ou-2721150493`.

## Live play in Black 2

Since #177 the Gen 5 page plays a running Showdown battle as it arrives, and since #178 it plays the player's own battle through the add-on (ADR 0010). The page plays live at `/live/` on the page server, or with `?live=1` on the dev server. Each message of the battle's server goes to the live player (`src/web/gen5/live-player.ts`: `receive`, `progress`, `choices` and `answered`, which the runs reach through `window.gen5.live`). The player picks in Black 2's own battle menus, and the page hands the pick to the add-on as Showdown's choice with the request's ID.

### What works

- **The start.** The page waits until the log reaches turn 1, the player is known and the open request asks for a move. It then fixes the start for the whole battle (`liveStart` in `src/gen5/backend/live-replay.ts`) and starts the game once the dump is picked. The player's party comes from Showdown's request in its order: species, forme, item, ability, four moves with PP Ups that give the request's maximum PP, level 100 by experience, and IVs, EVs and a nature solved so that the game's own formula gives the request's stats and Hidden Power's type (`live-spread.ts`). So the party list shows "Lv. 100" and the real HP. The foe's party comes from Team Preview, its lead first; its Pokémon hold no move, no item and no ability until the log shows one. An ability the log shows after turn 1 reaches the Pokémon in the game before its first pop-up, which draws the ability the Pokémon holds (`live-abilities.ts`). The player's HP plays on its real scale, the foe's on 100.
- **The rounds.** Whenever the log changes, the page builds the battle again and plays the new blocks, then opens the menu the request asks for: the turn's menu, the party list after a faint, or the party list after U-turn (`src/gen5/live-round.ts`, `src/gen5/live-plan.ts`, `src/web/gen5/live-player.ts`). Before a turn's menu one block per move sets the front's PP to the request's. The wait for the pick has no limit: Showdown's clock decides. The page reads the pick from main RAM, maps it to the request, and hands out the choice.
- **The game's own menus.** The page opens each menu with an adapter command, as for a block, and reads the client's answer: a move by its number, a switch by its slot in the party order of now. A turn's menu, the list after a faint and the list after U-turn each have their own command, in the order the game's server asks.
- **A refused pick.** A pick Showdown would not take, such as a move other than the one Outrage locks, prints its reason in the game's text box and opens the same menu again. So does the bag or Run.
- **The other tab chose first.** When the Showdown tab answers while the game's menu stands open, the menu stays open until the turn plays: Showdown sends the tab nothing new before both players chose, so the page cannot tell. A pick in the game before then goes out with the same request ID and replaces the tab's choice, as Showdown takes a player's last choice. Once the turn plays, the page closes the menu and hands out nothing. The battle's first menu belongs to the game, and the page knows no way to its client yet, so it closes that one by keys. When turn 1 plays or the battle ends while Black 2 starts, the page closes that first menu as soon as the entry reaches it. A later menu whose turn played or whose battle ended while the game played the blocks before it closes as soon as it opens. Later menus close through `cmdLimitTime`: the client then answers with the first move it can use, and the page leaves that answer unread and writes `cmdLimitTime` back to 0. When the add-on says the page's choice came too late, the game prints "Your Showdown tab chose first." before the next blocks, and the status line says the same.
- **Showdown's own refusal.** When Showdown refuses a choice, as a switch out of Shadow Tag that only the try reveals, the game prints Showdown's words and opens the menu again for Showdown's new request. Each refusal prints, the same text twice included.
- **Keys and touch.** The player picks with the keys or on the touch screen. The page sets melonDS's touch mode to Touch and turns off EmulatorJS's pointer lock (`src/gen5/pacing.ts`), so each tap lands at the pointer's point.

### What stops

The page refuses a battle before the game starts, with a sentence in the status line and a pointer to the Showdown tab: a battle of another generation, one without Team Preview, a double, a member of the player's below level 100 (its experience needs a growth rate that @pkmn lacks), a player's Zoroark or Zorua, whose Illusion hides it in the log, and since #178 a battle the page first meets past turn 1: "Black 2 joins a battle at its first turn only, and this one is at turn <n>. Play it in your Showdown tab."

Once the game plays, the blocks it played never change. Every build after a message must start with the blocks already played, by name, commands and printed page (`newBlocks`). When a message changes an earlier line, or a build fails, the page stops: "Black 2 stopped following this battle: <why>. Finish it in your Showdown tab." So does a run of the page's that fails. Two stops come from the player's own side, each in words of its own: a move picked in the game that the front on Showdown does not know, as after a Transform the game did not play, and a party slot that holds another Pokémon in the game than on Showdown. At the start, a move of the player's team that Gen 5 lacks refuses the battle, and so does a member whose stats no IVs, EVs and nature give, such as a custom game's team over 510 EVs.

### The simulated run

`GEN5_DUMP=<path> node scripts/gen5-live.ts --frames <dir>` plays a whole simulated battle in headless Chromium. `scripts/gen5-live-battle.ts` plays a Gen 5 battle with Team Preview in @pkmn/sim inside the process, and the script passes the player's messages to the page as the add-on would. At each of the player's decisions (`scripts/gen5-live-acts.ts`) it picks in the game's menus by keys or by touch (`scripts/gen5-live-keys.ts`), the party lists always by touch and a turn's menu one time in three, and the page's choice goes back to the simulator. The far player picks by the seed. At every menu the run reads both parties from main RAM and compares the player's with the request and both with the backend's order. After the end one doctored message changes an earlier line, and the page must stop with its sentence. `--seed <n>` plays another battle, and `--minutes <n>` sets the deadline (90). The frames go to the folder `--frames` names, outside the tracked tree. The run exits 1 on any miss: a menu that does not come, a choice other than the pick, a party in another order, a scene the battle lacks, a page that does not stop, a request the page must not make, or storage left behind.

The battle's seed holds every scene the run checks, and the dry mode's spec (`scripts/gen5-live-battle.test.ts`) plays the same battle without the emulator to hold it so: the first menu closed by keys, a later one through `cmdLimitTime`, a refused pick, a late answer, Showdown's refusal, a move, a switch, Hidden Power, both party lists, a foe's member that moves with no move written, and a winner.

On 6 December 2026 the run played its battle whole on the build machine, alone, in 55 minutes: 24 turns, 31 menus, 125 keys and 26 taps. Both parties matched the request and the backend at all 29 checks, every scene came, and after the doctored message the page stopped with its sentence. Three earlier runs found faults that the page and the run now handle:

- The far player's forced switch never reached the page, so the next menu never came. The run now passes every message on before it waits for a menu.
- The close through `cmdLimitTime` wrote at the wrong place after a round of blocks alone. A block's answer points at another word of the client than a menu's answer, so the page now reads the client's actions only from the answers to its menus.
- Without Showdown's HP percentage rule the foe's HP comes in 48ths, so the doctored line now takes any scale.

### Through the add-on

The player logs in and plays on Showdown in a tab of their own, the Showdown tab. The add-on, a user script of ours for Violentmonkey (`src/web/addon/`), runs on Showdown's battle pages and on the live page. In the Showdown tab it hooks the client's own `receive` and calls its `send`: the old client's `app` or the new client's `PS`, read from the window. The two tabs talk through the relay, four values in the script manager's storage (`src/live/relay.ts`). The page server answers `/live/addon.user.js` with a header for the address it was asked under, and the header asks the manager for its storage and the page's window alone.

- **The steps.** Once on each device the player installs Violentmonkey, then the add-on. For each battle the player opens it in the Showdown tab and reloads that tab once, so that the hook sees the battle's join. On the live page the player picks the dump and presses Join my battle. Until that press the Showdown tab lets nothing out. A press counts for one battle, through its end or the close of its tabs; another battle waits for the next press.
- **The link** (`src/web/gen5/live-link.ts`, `live-join.ts`). Each new value of the battle feeds the game the messages it has not seen, one by one, so each of Showdown's refusals prints. Each pick of the game goes to the Showdown tab as the choice with the request's ID, and the tab's answer comes back to the game: a late one prints "Your Showdown tab chose first.", and any other refusal opens the menu again.
- **Two lines.** `#status` belongs to Black 2, as in #177. `#link` belongs to the Showdown tab and says: no add-on, with the link to install it; no battle; reload the tab; the tab is closed; the add-on found no client it knows; the battle is over on Showdown; the tabs disagree on the battle; a refused pick; no answer after 10 s; and the result at the end. Its words live in `src/web/practice/live-said.ts`.
- **Two Showdown tabs.** Of two tabs of the same battle, the one that received the battle's last join writes the battle and sends the picks, and the other stays silent. A reloaded or reopened tab takes the battle over with its join. A tab whose battle ended writes nothing at the next press.
- **A reload of the Showdown tab.** The reloaded tab writes the battle anew from its join on. When the new log goes on from the one the game played, the game takes what the new log adds and nothing else. A reload that adds nothing changes no log, and an open menu stays open. A log that does not go on stops the game with the sentence above.
- **A lost pick.** A pick made while the Showdown tab was closed never left the page. When the reopened tab gets the same request again and the server holds no choice for it, `#link` says "Your Showdown tab missed that pick. Pick again in the game.", and the game opens the menu again.
- **The end.** At the win or the tie `#link` names the result ("Practice Foe won."), the game plays its last blocks with the winner's line, and the page lets the battle go: the relay's values are deleted.

### The practice battle

The practice battle lets the player try live play with no account and no host off the build machine. `node scripts/live-server.ts --fetch` fetches Showdown's server at its pinned commit, then installs and builds it into `.cache/showdown/server/`, out of the tracked tree. `node scripts/gen5-serve.ts --built --live` then builds the Gen 5 page and serves:

| Port | What answers                                                                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------- |
| 5184 | The page server: the Gen 5 page at `/live/`, the bare live page at `/live/text.html`, the add-on at `/live/addon.user.js` |
| 5185 | The stand-in for Showdown's client, at `/` and `/battle-*`                                                                |
| 5190 | The local Showdown server, on loopback alone, with its random player Practice Foe                                         |

`--host` lets the first two answer on the network too, for a phone. Ctrl-C ends them all.

- **The format.** Gen 5 OU, the format of the user's own check. Black 2 needs Team Preview and level 100, and random battles have neither. Two sample teams of six pass the pinned server's validator (`scripts/live-teams.ts`): the player picks one on the stand-in, and Practice Foe takes the other.
- **The stand-in.** It plays the Showdown tab's part: pick a team, press Find a battle, pick the lead, reload the tab. It puts either client's object on the window, `app` or `PS`, so both hooks of the add-on get tried.
- **The guard.** The server lets guests in with no login server. It and every process it starts load `scripts/live-guard.ts`, which refuses any host off the machine, DNS queries included, and logs each refusal. The pinned server asks two hosts by itself, the list of Tor exit nodes and the ladder tops of Showdown's site; the guard refuses both, and the e2e and the practice run fail on any other refusal.
- **Folders of their own.** Each user of the live pages builds them into a folder of its own: `build/live/` for `gen5-serve.ts`, `build/live-e2e/` for the e2e, `build/live-run/` for the practice run. A server on any port but 5190 runs from a copy of the checkout, `.cache/showdown/server-<port>/`, since every start writes its port into the config. So no run rewrites the config of the server the player uses.
- **The e2e.** `e2e/live-practice.spec.ts` plays a whole practice battle on the bare live page, without the emulator, in about 40 s.

### The practice run

`GEN5_DUMP=<path> node scripts/gen5-live-practice.ts --frames <dir>` plays a whole practice battle in Black 2 in headless Chromium, through the built add-on. One browser context holds the Showdown tab at the stand-in and the Gen 5 page at `?live=1` on its dev server, and a stand-in for the script manager runs the add-on in both. Showdown runs on port 5191 from its own copy and the pages build into `build/live-run/`, so the run leaves the player's servers alone. The Showdown tab picks the first sample team, finds the battle, picks the lead and reloads. The Gen 5 page joins, and the game plays every turn, the player's picks made in its menus by keys or taps from a seed. `--seed <n>` plays another battle (7 by default), and `--minutes <n>` sets the deadline (120).

The Showdown tab acts four times, each at the first turn menu from turn 2, 4, 6 and 8 on:

1. It reloads while the game's menu stands open: the menu stays open, and the battle goes on.
2. It closes while the menu stands open, and the run picks in the game: `#link` says the tab is closed. The run opens the battle's address in a new tab: the pick counts as lost, the menu opens again, and a new pick goes through.
3. It ends with no warning, as Android may end a background tab, and the run picks: after 10 s `#link` asks the player to open the tab once. Opened again, the battle goes on with a second lost pick.
4. It answers first with its own `send` while the game's menu stands open: the menu closes, and the game plays on.

At every menu the run reads both parties from main RAM and compares the player's with the request and both with the backend's order. At the end it checks the winner's line in the game and in `#link`, and that the relay's values are gone. It also checks that the guard refused the two hosts above and no other, that the browser aborted nothing, that every request of the Gen 5 page went to its own origin, that no storage was left, and that the fetched checkout's config kept its hash. Each menu's pick gets 10 minutes, the wait for a menu 16 and the end 10, and a watchdog stops live play 5 minutes past the deadline. The run exits 1 on any miss and takes about an hour.

On 6 December 2026 the run played its battle whole on the build machine in 52 minutes: 26 menus, 127 keys and 25 taps, and 21 turns in the last log it read. Both parties matched the request and the backend at all 26 menus, every scene came, and Practice Foe won: "Practice Foe won the battle!" in the game and "Practice Foe won." in `#link`. The Gen 5 page made 175 requests, all to its own origin. Earlier runs found three faults that the page and the run now handle:

- A reload of the Showdown tab closed the game's open menu and opened it again. The server sends the join and the request as two messages, and the page rejoined on the join alone. A reload that adds nothing now leaves the game's battle as it is.
- Chromium's call that ends a tab never answered, and the run hung. The run now waits for the tab's crash event.
- The page let the battle go before the run read the winner's line from the storage. The run now ends at the page's own word as well.

### The change check

The add-on relies on names in Showdown's client. In the Showdown tab it gives up when neither `app` nor `PS` shows within 10 s, and `#link` says "Showdown changed its page. Play on in the Showdown tab." To catch such a change before a battle, `node scripts/live-client-check.ts [--ref <ref>]` reads the client's public source (smogon/pokemon-showdown-client, `master` by default) and looks for thirteen anchors, names, signatures and build settings the add-on relies on:

- in the old client (`play.pokemonshowdown.com/src/oldclient/client.js`): the object it puts on the window, its `receive`, its `send`, and its socket that hands each message to `receive`;
- in the new client (`play.pokemonshowdown.com/src/client-main.ts` and `client-connection.ts`): its object, its `receive`, its `send`, and its socket that hands each message to `receive`;
- in the site's rewrite rules (`play.pokemonshowdown.com/.htaccess`): the old client's page and the rule for `battle-` addresses;
- in the new client's page (`play.pokemonshowdown.com/index-new.html`) and its build settings (`.babelrc`): the page loads the built `client-main.js` as a classic script, and the build drops `export` and turns `const` into `var`. So `export const PS` becomes a top-level `var`, a property of the window, where the add-on reads it.

It prints each anchor as found or missing, with its file and its role, and exits 1 on a missing anchor or on a file it cannot read. It reads from GitHub's raw host alone: it refuses any other address before it asks and follows no redirect, so it never asks Showdown's own servers. CI does not run it, since a change in another project would turn our check red; it runs by hand, before a battle or once `#link` reports a changed page.

On 6 December 2026 it found 13 of 13 anchors on `master` and at the commit the add-on was written against, and master's rewrite rules matched that commit's byte for byte. The anchor for `battle-` addresses tells only that such a rule exists: a new rule that sends today's battle addresses elsewhere would pass it.

## The record

Three runs on the build machine on 27 November 2026, each from power-on, each alone:

| Run                              | Blocks answered | Longest block       | Frames from `hp-before` to `last-scene` | Wall time |
| -------------------------------- | --------------- | ------------------- | --------------------------------------- | --------- |
| `gen5ou-2718717830`, run 1       | 58 of 58        | 875 of 3,000 frames | 25,606                                  | 22.6 min  |
| `gen5ou-2718717830`, run 2       | 58 of 58        | 875 of 3,000 frames | 25,606                                  | 23.9 min  |
| `smogtours-gen5ou-862240`, run 1 | 76 of 76        | 948 of 3,000 frames | 31,454                                  | 29.1 min  |

- Run 2 compared its marks with run 1's: all 968, from the takeover to `last-scene`, agree by frame and by the hash of main RAM.
- In every run both parties held the backend's order at every block's answer, no hash stayed pending, and the not-shown lists equal the replay spec's.
- `gen5ou-2718717830` ends on Tentacruel hurt by Stealth Rock, with "isolatedstar forfeited." and abc2158's win in the log. `smogtours-gen5ou-862240` ends on Jirachi's faint, with "Monai forfeited." and tizio potente ao's win.
- The frames (the intro, a switch, a faint, the weather and the last scene of each replay, and Solar Beam's charge) stay on the build machine.

Two shot runs of the page's own replay on 28 November 2026, each from power-on, each alone:

| Run                                         | Blocks answered | Longest block       | Frames from `hp-before` to `last-scene` | Wall time |
| ------------------------------------------- | --------------- | ------------------- | --------------------------------------- | --------- |
| `gen5ou-2718717830`, page on the dev server | 58 of 58        | 875 of 3,000 frames | 25,606                                  | 23.6 min  |
| `gen5ou-2718717830`, production build       | 58 of 58        | 875 of 3,000 frames | 25,606                                  | 21.7 min  |

- Both runs compared their marks with run 1's: all 968 agree by frame and by the hash of main RAM. The page plays what the run script played.
- The page listed 137 rows, 124 dropped lines and 13 fallbacks, each equal to the row the page's modules give for the replay built in Node. Its end line read "abc2158 won. isolatedstar forfeited. Black 2 holds the last scene."
- The production build fetched both build files from `/gen5-build/` and holds neither in its output. Neither run made a request off the machine or left storage behind.

Three runs with the printed lines on 28 November 2026, each from power-on, each alone:

| Run                                         | Blocks answered | Longest block       | Frames from `hp-before` to `last-scene` | Wall time |
| ------------------------------------------- | --------------- | ------------------- | --------------------------------------- | --------- |
| `gen5ou-2718717830`, run 3                  | 60 of 60        | 875 of 3,000 frames | 25,804                                  | 24.4 min  |
| `smogtours-gen5ou-862240`, run 3            | 78 of 78        | 948 of 3,000 frames | 31,652                                  | 32.4 min  |
| `gen5ou-2718717830`, page on the dev server | 60 of 60        | 875 of 3,000 frames | 25,804                                  | 23.5 min  |

- Each replay gained two printed blocks after its last turn: "isolatedstar forfeited." and "abc2158 won the battle!", and "Monai forfeited." and "tizio potente ao won the battle!". Each is one page of one line, answered within 103 frames, and the window streamed our text with no letter of the carrier.
- The not-shown lists hold the weather's turns and the forms alone and equal the replay spec's. Both parties held the backend's order at every answer, and no hash stayed pending.
- The page run compared its marks with run 3's: all 978 agree by frame and by the hash of main RAM. The page listed 135 rows, two fewer than before, with no row for the forfeit or the win, each equal to the row the page's modules give for the replay built in Node.
- The frames (each forfeit and each winner's line in the box, each last scene, and the page at the last scene with its list) stay on the build machine.

Three runs with the HP numbers hidden on 28 November 2026, each from power-on, each alone:

| Run                                                 | Blocks answered | Frames from `hp-before` to `last-scene` | Wall time |
| --------------------------------------------------- | --------------- | --------------------------------------- | --------- |
| `gen5ou-2718717830`, the moment script's hits scene | 3 of 3          | 1,302                                   | 4.4 min   |
| `gen5ou-2718717830`, run 11, the first 30 blocks    | 30 of 30        | 11,832                                  | 15.2 min  |
| `smogtours-gen5ou-862240`, run 11, the first 36     | 36 of 36        | 15,233                                  | 17.2 min  |

- In every frame that shows the near box, the box holds no HP numbers and no slash, and keeps the name, the sex sign, the level, the HP bar, the EXP bar and the status icon. That holds through the opening's ability pop-up, a critical hit, the heals by Leftovers, three send-ins, Ferrothorn's burn icon, Starmie's faint at an empty bar and Tyranitar's send-in after it. The far box looks as before.
- Both parties held the backend's order at every block's answer.
- The frames stay on the build machine.

Four runs of the Gen 1 to 4 test replays and one shot run of the page on 28 and 29 November 2026, each from power-on, each alone:

| Run                                         | Blocks answered | Longest block         | Frames from `hp-before` to `last-scene` | Wall time |
| ------------------------------------------- | --------------- | --------------------- | --------------------------------------- | --------- |
| `gen4ou-2719079523`, run 1                  | 52 of 52        | 1,004 of 3,000 frames | 23,685                                  | 25.4 min  |
| `gen3ou-2717564545`, run 1                  | 68 of 68        | 715 of 3,000 frames   | 24,235                                  | 24.9 min  |
| `smogtours-gen1ou-995161`, run 1            | 92 of 92        | 768 of 3,000 frames   | 36,089                                  | 34.5 min  |
| `gen2ou-2718267553`, run 1                  | 108 of 108      | 962 of 3,000 frames   | 38,144                                  | 39.6 min  |
| `gen4ou-2719079523`, page on the dev server | 52 of 52        | 1,004 of 3,000 frames | 23,685                                  | 22.6 min  |

- These runs predate #141, which changed the blocks of all four replays, and the not-shown table above holds today's lists.
- In every run both parties held the backend's order at every block's answer, and the not-shown lists equal the replay spec's. Each Gen 1 and Gen 2 Pokémon showed in the run's log with no item and no ability.
- Gen 1's Zapdos came in with no Pressure line. Its Thunder at Chansey, logged as a miss with no target, showed "The foe's Chansey avoided the attack!", and Chansey's Sing put Zapdos to sleep with the game's own lines.
- Gen 2's near lead Gengar, which holds no move, met the first action menu, and the run went on. Gen 3's far party held the 3 members its log shows.
- The page run checked the picker first: all 16 options in Chromium agree with `replayOptions()`. Its marks agree with run 1's, all 893 by frame and by the hash of main RAM, and the page listed 137 rows, 124 dropped lines and 13 fallbacks, each equal to the row the page's modules give for the replay built in Node. Among them, the `set` rows name Aerodactyl and Latias. Its end line read "Model Magneton won. Black 2 holds the last scene."
- No run made a request off the machine or left storage behind. The frames, among them a move's line in the box for each replay, stay on the build machine.

Two runs of `smogtours-gen5ou-862240` with its forms on 29 November 2026, each from power-on, each alone:

| Run                                               | Blocks answered | Longest block       | Frames from `hp-before` to `last-scene` | Wall time |
| ------------------------------------------------- | --------------- | ------------------- | --------------------------------------- | --------- |
| `smogtours-gen5ou-862240`, run 40                 | 78 of 78        | 948 of 3,000 frames | 31,506                                  | 32.1 min  |
| `smogtours-gen5ou-862240`, page on the dev server | 78 of 78        | 948 of 3,000 frames | 31,506                                  | 32.0 min  |

- Both Landorus-Therian show in the Therian forme, a four-legged beast: the far one's front sprite in the intro, and the near one's back sprite at its switch-in on log line 106.
- Both parties held the backend's order at every block's answer, no hash stayed pending, and the not-shown list holds the 15 weather turns and Latias's `set` row alone, as the replay spec's does.
- The run's frames differ from run 3's from the intro on, where the far Landorus-Therian comes out: the parties' bytes changed, so the marks of earlier runs do not compare.
- The page run checked the picker first: all 16 options agree with `replayOptions()`. Its marks agree with run 40's, all 1,192 by frame and by the hash of main RAM. The page listed 200 rows, 184 dropped lines and 16 fallbacks, with no `form` row, each equal to the row the page's modules give for the replay built in Node. Its end line read "tizio potente ao won. Monai forfeited. Black 2 holds the last scene."
- Neither run made a request off the machine or left storage behind. The frames stay on the build machine.

Two runs for #141 on 29 November 2026, each from power-on, each alone, at a frame every 10 frames:

| Run                                                   | Blocks answered | Longest block       | Frames from `hp-before` to `last-scene` | Wall time |
| ----------------------------------------------------- | --------------- | ------------------- | --------------------------------------- | --------- |
| `gen5ou-2718717830`, the moment script's census scene | 33 of 33        | 764 of 3,000 frames | 13,221                                  | 18.2 min  |
| `gen5ou-2718717830`, run 50                           | 60 of 60        | 875 of 3,000 frames | 25,844                                  | 30.6 min  |

- The census scene (`scripts/gen5-moment-census.ts`) plays fifteen hand turns after the replay's start with that team's own Pokémon. Its frames show each new sequence with the game's own line: Politoed's Protect blocks Flare Blitz, Darmanitan tightens its focus and its Focus Punch hits Ferrothorn, Iron Barbs' pop-up and Rocky Helmet's line follow, Spikes land around the foe's team, Giga Drain drains Starmie and Ferrothorn's bar rises, Trick swaps the items with its three lines and the Leftovers then heal Starmie, Pursuit hits Starmie before it withdraws, Blissey and Darmanitan are hurt by the spikes as they come in, Soft-Boiled and Recover restore HP, Flare Blitz's recoil, Rain Dish's pop-up and Black Sludge's heal, Rapid Spin clears the spikes, and Thrash's locked turn plays as a first use.
- Run 50 plays the whole replay. Its frames show Protect's block, Ferrothorn's Iron Barbs after Starmie's Rapid Spin and Volcarona's drain from Scizor. Its marks do not compare with run 3's, which came before #137 hid the HP numbers and #140 gave Thundurus-Therian its form.
- In both runs both parties held the backend's order at every block's answer. The run's not-shown list holds the 10 weather turns and Tentacruel's `set` row alone, as the replay spec's does, and the scene lists nothing for its hand turns but the rain's turns.
- Neither run made a request off the machine or left storage behind. The frames stay on the build machine.

Two runs for #142 on 30 November 2026, each from power-on, each alone, at a frame every 10 frames:

| Run                               | Blocks answered | Longest block       | Frames from `hp-before` to `last-scene` | Wall time |
| --------------------------------- | --------------- | ------------------- | --------------------------------------- | --------- |
| `gen5ou-2718717830`, run 60       | 59 of 59        | 868 of 3,000 frames | 25,938                                  | 33.2 min  |
| `smogtours-gen5ou-862240`, run 60 | 78 of 78        | 952 of 3,000 frames | 31,687                                  | 41.0 min  |

- Darmanitan's U-turn on turn 2 of `gen5ou-2718717830` plays in the server's order: "The foe's Darmanitan went back to abc2158!", the recall, the far box gone, U-turn's effect at the empty place, then the send-out line for Blissey.
- On turn 4 Blissey's withdraw line comes first, and its poison icon stays on the box through the recall until the box goes. No frame shows the box without the icon: the cure and the clear fall between two frames, and Blissey never comes back.
- Turn 20 of `smogtours-gen5ou-862240` opens with Tyranitar's Custap Berry. The window hides, the item's effect plays on Tyranitar with no line, then "The foe's Tyranitar's Custap Berry let it move first!" shows.
- In both runs both parties held the backend's order at every block's answer, and no hash stayed pending. Without the `name` rows, each not-shown list equals the replay spec's: the weather turns, 10 and 15, and the `set` row of Tentacruel and of Latias. Each `name` list holds the near trainer's name alone, and isolatedstar's matches the real spec's row.
- #142 changed the blocks, so these marks do not compare with run 50's or run 40's.
- Neither run made a request off the machine or left storage behind. The frames stay on the build machine.

Five runs for #159 on 4 December 2026, each from power-on, each alone:

| Run                                                           | Blocks answered | Frames from `hp-before` to `last-scene` | Wall time |
| ------------------------------------------------------------- | --------------- | --------------------------------------- | --------- |
| `smogtours-gen5ou-996395`, the moment script's disguise scene | 32 of 32        | 13,806                                  | 18.3 min  |
| `gen5ou-2718717830`, its sequences scene                      | 65 of 65        | 25,721                                  | 34.2 min  |
| `gen5ou-2718717830`, its census scene                         | 34 of 34        | 13,219                                  | 20.0 min  |
| `smogtours-gen5ou-996395`, run 800                            | 159 of 159      | 62,769                                  | 68.0 min  |
| `gen5ou-2718717830`, run 800                                  | 59 of 59        | 25,937                                  | 27.5 min  |

- The disguise scene shows Dry Skin's pop-up with the heal in rain and with the damage in sun. A revealed Zoroark leaves as Terrakion, and the real Terrakion comes in with a full bar. A poisoned Zoroark faints as Terrakion, and the real one comes in next with the log's HP and no poison. An earlier run of the scene showed Jirachi, the last Pokémon of the side, where the log sends in Zoroark by name. The party holds no Illusion since, and Zoroark shows there.
- Ice Beam breaks Gliscor's doll in the turn of its Roost as a double hit.
- The sequences scene shows Dig's release, "The foe's Blissey held up its Red Card against Keldeo!" with Tentacruel dragged out, and "A bell chimed!" with the line that Darmanitan was cured of its poisoning, on the bench. Darmanitan comes back with no icon. Blissey's box leaves with the poison icon on it, and Blissey comes back without one.
- The census scene shows "Youngster abc2158 withdrew Starmie!", then Scizor's Pursuit, then the recall.
- Run 800 of `smogtours-gen5ou-996395` plays the replay to its last scene. Whirlwind drags the disguised Zoroark in as a paralyzed Terrakion, and Stealth Rock knocks it out. The real Terrakion comes in 82 blocks later with a full bar, uses Stone Edge and faints to Earthquake. The real Toxicroak comes in without the paralysis that the Zoroark got as Toxicroak. The not-shown list holds nine `unplayed` events: four HP sets, two Wish heals, Flame Orb's burn, Fling's item and the disguise's end.
- Run 800 of `gen5ou-2718717830` compared its marks with those of wave 7's last whole run: all 981 agree by frame and by the hash of main RAM.
- In each run both parties held the backend's order at every block's answer. No run made a request off the machine or left storage behind. The frames stay on the build machine.
