# Ingame Replay Viewer

Plays Pokémon Showdown replays back inside real Pokémon games, shown through the games' own battle presentation instead of Showdown's web client.

## Sources

**Replay**:
A saved Showdown battle: its battle log plus metadata such as the players, their avatars and the format.
_Avoid_: battle video, recording (those are the games' own format)

**Battle log**:
The ordered protocol lines of a replay (`|switch|`, `|move|`, `|-damage|`, …), describing what a spectator saw.
_Avoid_: input log, replay log

**Replay ID**:
Showdown's name for a replay, such as `smogtours-gen3ou-994052`. A private replay's ID ends in a password part, and a report leaves that part out.
_Avoid_: replay name, slug

**Saved replay**:
A replay the viewer reads from a file: Showdown's downloaded replay, a saved replay page, a battle log, or a replay's JSON file.
_Avoid_: uploaded replay (the file stays in the browser)

**Simulator**:
Showdown's battle engine, whose results the battle log records. The only source of truth for every outcome.
_Avoid_: server, engine

**Battle recording**:
A game's own saved battle (Emerald's Frontier recorded battle, Platinum's Vs. Recorder, BW's Battle Videos). It stores what the game needs to re-run the battle, not a battle log.
_Avoid_: replay

## Games

**Target game**:
A game this project renders into: pokeemerald-expansion first, then Black 2/White 2, later the 3D games Pokémon XD and a Gen 9 game.
_Avoid_: base game, host game

**Renderer**:
A target game made to show only the battle it is told about: animations, text, HP bars, switches. It decides nothing itself.
_Avoid_: player, emulator

**Battle engine**:
The part of a game that computes battle outcomes. The renderer skips it.
_Avoid_: simulator (that is Showdown's)

**Controller**:
The part of a game's battle system that turns commands from the battle engine into what is on screen.
_Avoid_: UI, frontend

**Base ROM**:
The user's own copy of the unmodified retail game, which the patch is applied to.
_Avoid_: ROM, dump

**Patch**:
The distributed difference that turns a base ROM into a ROM the renderer can run in. Only target games that have to be built from source need one.
_Avoid_: hack, mod

## Presentation

**Near side**:
The replay side drawn at the bottom of the screen, with back sprites. In a replay that is player 1's side, or player 2's when the replay is watched from there, as after a link with `?p2` or the button on a page; in live play the player's own.
_Avoid_: player side, own side

**Far side**:
The other replay side, drawn at the top of the screen, with front sprites. The game's text names its Pokémon with "The opposing", as in "The opposing Skarmory used Spikes!".
_Avoid_: opponent, enemy

**Real HP**:
The HP a Pokémon has and can have at most, as the simulator counts them. A battle log carries them for a side or gives a percentage of them, and the viewer shows the numbers only where the log carries them.
_Avoid_: exact HP, raw HP

**Kind of format**:
The group a battle's format belongs to for how it looks: random, doubles, Ubers, OU or any other. Each kind has floors of its own in Emerald and places of its own in Black 2.
_Avoid_: tier (a format's own word for a ranking), category

**Intro**:
The opening of a battle before the first turn: the challenge line ("You are challenged by Bob!"), both teams shown as Poké Balls, and the first send-outs.
_Avoid_: lead-in, opening

**Position**:
Where a Pokémon stands in a double: on its own side's left or right. The first Pokémon a side sends out stands on the left. The far side faces you, so its left is on the right of the screen. A single's events name no position. The Gen 3 instruction stream names one for each Pokémon on the field: near, far, near right and far right. Near and far are the left ones, and a single has no other.
_Avoid_: slot, spot, field place

**Spread move**:
A move that can hit several Pokémon at once, such as Blizzard or, with the user's ally among them, Earthquake. In a double the battle script names each Pokémon the move hit. A Pokémon that Protect guards, that the move misses or that is immune to it has an event of its own instead. With one target left, the log writes the move as it writes a move at one Pokémon.
_Avoid_: multi-target move, area move

**Effectiveness tier**:
How effective a hit was, as Champions writes it: tier 1 for twice or half the damage, tier 2 for four times or a quarter. Emerald prints "It's extremely effective!" or "It's mostly ineffective…" for tier 2. Other formats write no tier.
_Avoid_: multiplier level

**Primal weather**:
One of the three weathers that last while a Pokémon with their ability is out: Primordial Sea's heavy rain, Desolate Land's extremely harsh sunlight and Delta Stream's strong winds. Another weather cannot take its place, a second primal weather can.
_Avoid_: strong weather, permanent weather

**Side condition**:
An effect that lasts on one side of the field, such as Spikes or Reflect.
_Avoid_: hazard (only some are), field effect

**Charge turn**:
The first turn of a two-turn move such as Solar Beam or Fly. The user plays the set-up animation, the game prints the move's own line ("absorbed light!", "flew up high!"), and the hit comes on the next turn. In sun, Solar Beam charges and hits on the same turn. Fly, Dig, Dive and Bounce hide their user until the hit. A hit turn that misses, hits nothing or never starts shows the user again after the line that says so, with no animation.
_Avoid_: prepare turn, wind-up

**Animation turn**:
The number a move's animation reads to pick one of its two scripts: the set-up or the hit of a two-turn move, Curse by a Ghost type or by any other type, Brick Break with or without a screen to break. Swallow reads the Stockpile count from it. The game backend picks the number the game's battle engine would pass.
_Avoid_: move turn; a plain "turn" names the battle's turn

## Pipeline

**Battle script**:
The game-neutral, ordered list of presentation events derived from a battle log.
_Avoid_: timeline, playback script

**Game backend**:
The per-target-game translation of a battle script into that game's instruction stream, in its own species and move numbers and its own text.
_Avoid_: driver, port

**Instruction stream**:
The compact, game-specific sequence the renderer consumes.
_Avoid_: bytecode, opcodes

**Instruction**:
One step of an instruction stream: a line of text, a move animation, an HP bar moving to a new value, a switch.
_Avoid_: command, opcode

**Line wait**:
The frames a line stays up after its text has printed, before the next instruction plays. The game's battle script sets it with `waitmessage`, in most scripts `B_WAIT_TIME_LONG`, and a script that plays its next thing with no `waitmessage` waits none. PRINT waits `B_WAIT_TIME_LONG`; the instruction PRINT_WAIT before a PRINT sets another line wait for that line alone. A spec reads each one from the pinned script.
_Avoid_: delay, hold time

**Line pause**:
The frames a PAUSE waits before a line prints, when the game's script holds `pause` right before its `printstring` and no pop-up stands between. The three terrains' block lines (Electric, Misty and Psychic Terrain) have `B_WAIT_TIME_SHORT`, written as PAUSE short with lead 0. A line wait comes after a line; a line pause comes before one. A spec reads each from the pinned script.
_Avoid_: pre-delay, line delay

**Pop-up lead**:
The frames a PAUSE waits past its wait before an ability pop-up opens. The game runs one battle script command a frame, so its pop-up opens after the pause's frames plus one frame for each command between the pause and `showabilitypopup`. The lead is that count of commands less one, since the next instruction starts on a frame of its own. A spec counts it from the pinned script.
_Avoid_: delay, offset

**Pop-up tail**:
The frames the game's script still runs between a pop-up and the next thing it shows, one for each battle script command. The stream writes them as PAUSE none where its own instructions end earlier.
_Avoid_: pop-up delay

**Catch-up**:
What opens a battle at a turn, played out of sight and without sound before that turn starts. In Emerald it is instructions, and a jump to a turn swaps everything before the turn for them. In Black 2 it is the game's server commands that change the battle's state before the turn, with the displays still standing there, played under the game's own skip of recorded battles (`docs/jump.md`). Live play uses both for a battle past turn 1 (#260): in Emerald as a jump does, in Black 2 from the first menu to the newest turn.
_Avoid_: replay prefix, fast-forward; the fallback is another thing

**Lasting form change**:
A form change that stays with the Pokémon's party slot after it leaves the field: Ash-Greninja, a busted Mimikyu, Palafin's Hero form, a Primal Groudon or Kyogre, Ultra Necrozma, Zygarde's Complete Forme, and Ogerpon's and Terapagos's Tera formes. Showdown logs it as `detailschange`; the script reads Primal Reversion (`-primal`), Ultra Burst (`-burst`) and a Tera forme as a scene of it, which names the animation the game plays. FORM_CHANGE carries it with its lasting mark, and SWITCH_IN brings the Pokémon back in that form. A form change without the mark, such as Castform's Forecast, ends when the Pokémon leaves.
_Avoid_: permanent forme change

**Team table**:
The start of an instruction stream that names both trainers and their teams, so the renderer can set up the battle before the first instruction.
_Avoid_: header, roster

**Replay slot**:
The reserved empty area of a built ROM image that holds one replay's instruction stream.
_Avoid_: buffer, mailbox

**ROM interpreter**:
Whatever inside the target game reads the instruction stream and hands each instruction to the controller. That's either the game's own code or a small piece of ours.
_Avoid_: engine, VM

**Refusal screen**:
What the game shows for an instruction stream it refuses: the reason in words and the error's number.
_Avoid_: error screen, red screen

**Live stream**:
An instruction stream whose header carries the live flag, for live play in Emerald. It grows while the battle plays: it ends with CHOOSE, PART_END or END, and after each request the page appends the instructions of the next part, which again end with one of the three. The ROM interpreter waits at the end of what it holds and checks each appended part before it plays it; a part it refuses stops the battle on the refusal screen (#192).
_Avoid_: growing replay, open stream

**CHOOSE**:
The instruction that opens one near Pokémon's own menus for the player: a turn's action menu with its move menu and party list, the party list alone after a faint, or Revival Blessing's list of the fainted (#231). It carries the moves with their PP, the gimmick on offer with its Tera type or Z-Crystal, and the list's row order from the request (#191, #252). In a double each asked place gets its own, the left one first, and it also names that place, the party slot the other one took and whether Z may go back (#251). In the right one's first menu Z goes back to the left one. In the left one's list after two faints with one Pokémon left, Z leaves that place empty (#261).
_Avoid_: prompt op, menu op

**PART_END**:
The instruction that ends a part of a live stream where the player has nothing to pick, from stream version 21 on (#265), such as the lines up to a foe's faint or its Volt Switch while the foe picks. It draws nothing, and the ROM interpreter waits there for the next part. A replay holds none.
_Avoid_: hold op, wait op

**Gimmick**:
What a turn can switch on beside its move: Mega Evolution, Ultra Burst, a Z-Move, Dynamax or Terastallization. Showdown offers a Pokémon one of them at a time, and so does the game's move menu, where Start switches it on and off.
_Avoid_: mechanic, power

**Live block**:
The twelve bytes in the game's memory (`gReplayLive`, three of them free) where CHOOSE keeps the state of the last menu and the player's pick: a move's place with or without the gimmick and the position it aims at, a party slot, Bag, Run, a closed menu or a way back: to the left Pokémon, or out of the left place's list, which leaves that place empty. The page reads the pick there.
_Avoid_: result buffer, mailbox

**Close word**:
The menu number the page writes into the live block to take an open menu down, as when the player answered in the Showdown tab. The menu ends as closed; a menu that already answered keeps its pick.
_Avoid_: cancel flag, abort

## The WebAssembly build

**WebAssembly build**:
The expansion with our C files, compiled by Emscripten into a WebAssembly module that the viewer runs in a worker, without an emulator (#35, #43, `docs/wasm-spike.md`).
_Avoid_: native build, port, recompilation

**Platform layer**:
The C code that stands in for the GBA's hardware in the WebAssembly build: the BIOS calls, DMA, the interrupts, the frame driver, the scanline renderer and the sound. Ours lives in `rom/gen3/wasm/layer/` under the repository's MIT licence (#43). It took the place of the files the spike borrowed from pokeemerald-multiplatform.
_Avoid_: emulator, HAL, backend (a game backend is ours)

**Glue**:
Our C files for the WebAssembly build only (`rom/gen3/wasm/src/`). They have the platform layer run each frame, pass each interrupt to the game, hand frames and sound to JavaScript, stub the hardware the viewer does not use, and stop a run that must not go on. Emscripten's own JavaScript runtime is "Emscripten's glue".
_Avoid_: shim, wrapper

**Stub list**:
The stubs of the glue that a replay run may call: the calls the game makes at boot to set up its wireless adapter. A call to any other stub stops the run with the stub's name (#46).
_Avoid_: allow list, whitelist

**Module patch**:
The BPS patch from the base ROM to the WebAssembly module (`irv-emerald-wasm.bps`). The page applies it to the user's dump, as it applies the patch for the ROM image.
_Avoid_: wasm patch, module download

**Sanitized module**:
A WebAssembly module built with one of clang's runtime checks, so that a replay run reports every place in the game's C that breaks the check (#44: shifts). It stays on the build machine beside the module the page loads and has no module patch.
_Avoid_: debug build, test module

**Overlay patch**:
A change to a copy of an upstream file that only the WebAssembly build compiles. The ROM build never sees it.
_Avoid_: wasm patch (that name fits the module patch too)

**Shadow header**:
Our header that the WebAssembly build finds before the upstream header of the same name. It includes upstream's and adds to it, mostly defines.
_Avoid_: override, stub header

**Key word**:
The control word in which the page holds the GBA keys the player presses, one bit per key. After each frame's wait the worker writes it into `REG_KEYINPUT`, so the next frame reads those keys; at 0 every key is up, as in a replay (#192).
_Avoid_: input buffer, joypad state

**Suspended module**:
The WebAssembly build on the page's own thread, for a page without shared memory: the browser suspends the game at each frame until the page allows the next one (`src/web/wasm/own-thread.ts`, #248). Elsewhere the module runs in a worker, which blocks at each frame.
_Avoid_: single-threaded build (the build is the same), JSPI mode

**Live channel**:
The memory a live battle's page and its game share beside the frames and the sound: the bytes of each appended part, the close word, and a copy of the live block after each frame (`src/web/wasm/live-channel.ts`, #192). The worker reads no message after the start, so everything a live battle sends the game goes through it.
_Avoid_: relay (the add-on's storage), pipe

## The pages

**Viewer**:
The page at `/`. It runs the WebAssembly build in a worker and plays the replay there, without an emulator.
_Avoid_: WebAssembly page, spike page (its names before it moved to `/`); for a person who watches, say visitor

**Emulator page**:
The page at `/emulator.html`, the fallback. It patches the base ROM with the patch and plays the replay in mGBA.
_Avoid_: old page, mGBA page

**Example replay**:
A test replay that both pages offer in their select.
_Avoid_: demo, sample

**Replay label**:
How the pages name a replay: its format, its players and the number its replay ID ends in, such as "Gen 3 OU: A Welcome Guest vs xXEricXx (994052)". The example select and every status line use it. A replay without a format leaves that part out, and one with neither format nor players goes by its replay ID.
_Avoid_: replay name, title

**Panel**:
The lines above the game on the viewer: the two players' names by side, each with the player's rating when the log's intro gives one, and the turn the game has reached.
_Avoid_: HUD, scoreboard

**Team list**:
Both teams as Team Preview names them, listed under the game on the viewer. Each side sits under the panel's words for it, the far side first. A Pokémon shows its species, its gender sign and its level when below 100. On a side that showed an open team sheet, each Pokémon also shows its set in two smaller lines: its item, ability and Tera type, then its moves. A replay without Team Preview has no team list.
_Avoid_: roster

**Open team sheet**:
The sets both players agreed to show before a VGC battle: each Pokémon's item, ability, moves and Tera type. A Champions sheet holds a nature in place of the Tera type. Showdown writes them as `|showteam|`; the team list shows them.
_Avoid_: OTS

**Pause**:
The viewer's Pause and Play button. It holds the running replay at its frame and suspends its sound until Play. The instruction PAUSE is another thing: it waits as a battle script's `pause` does.
_Avoid_: stop, freeze

**Visitor line**:
The line a page shows for a failure: what went wrong and what to do next. The failing code's own words sit under "Details".
_Avoid_: error message, toast

**Report link**:
The link under a visitor line that opens the repository's issue form "Replay problem" with the replay and the line filled in.
_Avoid_: feedback link, bug button

**Audio ring**:
The buffer the game's samples wait in until the audio worklet plays them. A worker writes each frame's samples into a ring it shares with the worklet. A game on the page's own thread sends them to a ring the worklet keeps.
_Avoid_: audio buffer, queue

**Reserve**:
The samples that must wait in the audio ring before the worklet plays, at the start and after each dry spell, so a frame that comes a little late still plays on time.
_Avoid_: pre-buffer, headroom

**Dry spell**:
A stretch in which the audio ring is empty and the worklet plays silence. The viewer counts each one once and reports it as "ran out of sound".
_Avoid_: glitch, dropout

**Latency cap**:
The most samples that may wait in the audio ring. The worklet skips what waits beyond it, so the sound stays close to the picture.
_Avoid_: buffer limit

**Tick rule**:
The rule that says how many frames the game may have played by a moment, from the speed and the time since the viewer last asked. It caps what one ask grants, so a game that fell behind goes on at its pace.
_Avoid_: frame limiter, throttle

## Scope

**Era-matched replay**:
A replay whose format's generation is no newer than the target game's, so every species, move and mechanic in it exists in that game.
_Avoid_: native replay

**Dropped line**:
A battle log line deliberately not shown in the game, such as chat or timer messages. Every line is either shown or a dropped line, never silently skipped. Each dropped line carries its reason; the reason `state` marks a line whose state a later line shows, such as the recharge turn that the next turn's "must recharge" line tells, or a one-turn state the game never shows, such as Roost's turn without the Flying type. The reason `preview` marks the Team Preview lines, since the intro's Poké Balls show each team and the viewer's team list names both teams. It also marks the open team sheets that some VGC replays log; the team list shows their sets. The reason `format` marks a line that a format writes for itself. The reason `rejoin` marks a player line after the start, which Showdown writes as someone rejoins or leaves.
_Avoid_: ignored line, skipped event

**Kind census**:
The check that walks every kind of battle log line the protocol library knows and finds each exactly one place: a rule, a drop reason or the named list.
_Avoid_: coverage list

**Named list**:
The kinds of battle log line the battle script has no rule for, in three groups, each with its reason: kinds a replay's log never holds, kinds of formats the viewer refuses, and kinds that only Gen 4 and later log, which no rule shows yet. A test replay holds no line of a kind on the list. A dropped line of a kind on the list carries that kind's reason, and the page's list "Not shown in the game" prints it.
_Avoid_: named gap list, allow list

**Content gap**:
Anything in a replay that the target game lacks: a species, move, ability, mechanic or animation. Each one needs a fallback.
_Avoid_: missing data

**Fallback**:
What the renderer shows in place of a content gap, such as a generic animation for the move's type or a text line.
_Avoid_: placeholder, substitute (a move)

**Live play**:
Using a target game's own menus to play a battle on Showdown as it runs. The battle stays in the player's own Showdown tab, and the add-on carries it to the game and the game's picks back (ADR 0010). Black 2 plays it since #178, Gen 5 singles and, since #199, doubles; Emerald since #193, with Gen 9 singles and Team Preview and, since #251, doubles and formats that bring part of the team, and since #258 and #259 the random formats. Of the random formats Black 2 plays Gen 5's Random Battle alone (#269).
_Avoid_: online mode, reverse mode

**Placeholder**:
The Pokémon that holds a hidden foe's party slot in a live Random Battle in Black 2: Unown at level 1 with no move, which never comes in. A foe that shows is written over the first one left before the command that sends it in (#269).
_Avoid_: dummy, stand-in

**Random format**:
A format in which Showdown draws both teams and which has no Team Preview. Live play holds those that `src/live/random-formats.ts` lists, for Emerald (#258, #259) and for Black 2 (#269).
_Avoid_: rand bats, random mode

**Part**:
The lines of a running battle's log that Showdown's server sends at once: the players and teams, the first send-outs, or what followed the players' last choices. In a live stream, a part is also the instructions the page appends for those lines, ending with CHOOSE, PART_END or END. The part for a double's second menu holds its CHOOSE alone.
_Avoid_: chunk, update

**Request**:
Showdown's question to one player after a part: a move or a switch, the replacement of a fainted Pokémon, or the lead at Team Preview. Its ID goes back with the answer. While the other player alone decides, the request says to wait.
_Avoid_: prompt, decision

**Place**:
Which of a side's Pokémon a request asks about, counted from the left one: a double has two, a single one. Each asked place gets a menu of its own (#251). A Position is where a Pokémon stands on the field.
_Avoid_: slot (the party's)

**Round**:
The picks the Emerald page has made so far for one request. It keeps them until each asked place has one, then sends one answer. A pick stands for its own request alone (#251).
_Avoid_: turn, batch

**Showdown tab**:
The browser tab in which the player logs in and plays on Showdown as always, beside the live page. It holds the battle's one connection to Showdown; the live page opens none.
_Avoid_: Showdown window, client tab

**Add-on**:
Our user script for Violentmonkey (`src/web/addon/`). In the Showdown tab it hooks the client's own `receive` and calls its `send`; on the live page it hands the page the battle and takes the game's picks. It also wraps that `send`, to notice a pick among Showdown's own buttons. It sends no choice without a press in the game.
_Avoid_: extension, plugin

**Battle room**:
The part of Showdown's page that holds one battle: the scene, the buttons under it and the chat. The add-on offers "Play in Black 2" over the scene of a Gen 5 battle with Team Preview or of Gen 5's Random Battle, and "Play in Emerald" over that of a Gen 9 battle with Team Preview, singles or doubles, or of a listed random format.
_Avoid_: battle page, battle tab

**Frame**:
Our live page inside the battle room, in the Showdown tab, over the scene. Where the room has the place it stands larger than the scene, and the chat and Showdown's buttons move for it, until the player picks "Smaller". Black 2 shows its top screen there and leaves Showdown's buttons free, or both screens, by the room view (`src/web/addon/room-*.ts`, ADR 0012). It talks with the tab over a message port in place of the script manager's storage. Its page keeps the picked game file in the browser for the next battle, one file for each game.
_Avoid_: overlay, embed, widget

**First request**:
The player's request at turn 1, the first one that asks for a move. Live play takes the start of the whole battle from it. After a reload of the Showdown tab the frame in the battle room has the one it kept, or the page builds it from the log (`src/web/live/first-kept.ts`, `src/live/first-request.ts`).
_Avoid_: opening request

**Late tab**:
A Showdown tab that came to a battle after turn 1, as after a reload, or that does not know the turn. The button stays in its battle room until the battle ends (`Followed.late`).
_Avoid_: rejoined tab, stale tab

**Room view**:
What Black 2 shows in the frame: its top screen alone over the scene, where you pick on Showdown's buttons, or both screens, where you pick in the game. Both screens stand side by side over the scene or one above the other down to the room's foot. The browser keeps the choice (`src/web/live/room-views.ts`, `room-memory.ts`).
_Avoid_: layout, display mode

**Relay**:
The four values the add-on keeps in the script manager's storage, through which the Showdown tab and the live page talk (`src/live/relay.ts`): the page's join, the battle's messages from the tab's last join on with the tab's state, the page's choice, and the tab's answer to it. Of two Showdown tabs of one battle, only the tab that received the last join writes the battle and answers the choices. When that tab closes or leaves the battle, a tab still in it takes over.
_Avoid_: bridge, channel

**Join**:
The live page's press "Join my battle". Until it the Showdown tab lets nothing out; from then on the add-on writes the battle for the page. A press counts for one battle and lapses with it: another battle waits for the next press.
_Avoid_: connect, attach

**Practice battle**:
A battle against Practice Foe, a random player, on a local Showdown server at a pinned commit that reaches no host off the machine. The Showdown tab is Showdown's own client at a pinned commit, served on the build machine, or a stand-in page for it that offers the sample teams and the random formats.
_Avoid_: test battle, local match

## Gen 5

**Generated numbers**:
`build/gen5/bw2.json`: pokebw2's addresses, layouts, constants and lists, which `scripts/gen5-bw2.ts` reads by name from the pinned checkout at run time. They never enter the tracked tree.
_Avoid_: table, offsets file

**Mark**:
A named point of a Gen 5 run, at which the log gives the frame and the SHA-256 of main RAM. Two equal runs compare mark by mark.
_Avoid_: checkpoint, savepoint (a mark saves no state)

**Moment**:
One move played in a Gen 5 battle while the page holds the battle's server: a block of the game's own server commands with the move's line, its animation, the HP change and an optional standard line (`src/gen5/moment.ts`).
_Avoid_: turn (a turn holds several moments)

**Direct entry**:
How the Gen 5 page starts a battle since #97: in the game's first frames it has the game run our routine in place of the boot screens, writes both sides into the battle's setup, and lets the game start its own trainer battle. It needs no title, no save and no walk.
_Avoid_: injection, boot hack

**Walk**:
The older way into a Gen 5 battle (#78): the page loads the save before a trainer, takes Continue and walks into the trainer's sight (`src/gen5/continue-route.ts`, `--entry walk`).
_Avoid_: route (the spike's route from New Game is `src/gen5/route.ts`)

**Routine**:
Our C proc in `rom/gen5/routine.c`, which the page writes into the emulator's memory for the direct entry. It holds no number of the game.
_Avoid_: payload, patch (the game stays unmodified)

**Order block**:
The 17 words the page writes beside the routine and hands to it as its param: the call addresses, the game's constants and room it needs, and the words the routine and the page trade (the stage, the go, the game data, the setup).
_Avoid_: config, parameter block

**Takeover**:
The page's write in the frame the game's boot proc queues the boot screens: it points the proc manager's next proc at the routine's table and order block.
_Avoid_: hook (the page's frame hook is another thing)

**Park**:
The routine's stage once its init has built the battle's setup: it waits frame after frame while the page writes the names, the far trainer's class, the parties, the style, the track, the battle background and the text speed into the setup. Those are the park writes.
_Avoid_: pause (a control of the viewer)

**Go**:
The order block's word the page sets after the park writes. On it the routine switches both displays on, starts the track and hands over to the battle's proc.
_Avoid_: start, trigger

**Kept state**:
A state of the emulator that the Gen 5 page holds in its memory, with a copy of main memory to check its load by: the parked game, and each side's start of turn 1. A jump or a change of side loads one (`src/web/gen5/kept-state.ts`).
_Avoid_: savestate (those are files), checkpoint

**Cover**:
The picture, or the plain box with the turn, that lies over the Gen 5 game while a jump is on its way, without sound and without the speed cap (`src/web/gen5/cover.ts`). Live play lays the plain box over the boot, and over the way to the turn of a battle past turn 1.
_Avoid_: overlay, loading screen

**Sealed Pokémon**:
A party Pokémon's bytes as Black 2 keeps them: checksummed, its blocks placed by its personality and ciphered. `sealPkm` makes one from the plain bytes, and `openPkm` gives them back.
_Avoid_: encrypted mon, PKM file

**Fixtures' guard**:
`scripts/gen5-fixtures-real.test.ts`: it fails by name when a fixture's field sits at its real place or another number of a fixture equals the generated one under the same name, so a fixture under pokebw2's names, the C texts for the generator's readers among them, holds invented numbers in an order of its own.
_Avoid_: leak test

**Scenery**:
The backdrop, the ground and the light that a Black 2 battle stands in, one of its battle backgrounds. The battle's format and ID give it one, and in live play the player can choose another, before the battle or during it. The page names one by its place and its look.
_Avoid_: field, stage, map, theme

**Pose**:
The frames of a change of the scenery in which our routine hides the Pokémon, their shadows, the HP boxes and the text and puts the camera at rest, so that the page can take a picture of the scenery alone.
_Avoid_: freeze frame, photo mode

**Picture walk**:
The pass through the places that the player starts to get a small picture of each. The game's picture stands still while the page changes to one place after another, takes each picture in a pose and brings the battle's own scenery back.
_Avoid_: tour, screenshot run

**Shelf**:
Where the picture walk puts its pictures and the panel of the sceneries finds them: at most one for each place. The player's browser keeps the shelf beside the game file, and a game file that goes takes its shelf along.
_Avoid_: gallery, cache, album

**Film set**:
A backdrop of Pokéstar Studios, which Black 2 shows in a film alone and our set of battle backgrounds plays a replay on.
_Avoid_: movie background, studio field

**Disc**:
The ground that Black 2's battle view draws under each Pokémon. In a film set it is the gym's pale floor, and the Gen 5 page has an option to hide it.
_Avoid_: platform, shadow

**Mix**:
A zone's background of our set on another of Black 2's grounds under the Pokémon: grass, sand, water, snow, ripples, shore, earth, ice or leaves, where the game's background table shows the zone's own backdrop on that ground. A mix is one more look of its place.
_Avoid_: blend, terrain variant

**Gen 5 replay**:
What the Gen 5 game backend makes of a battle script: the pokebw2 pin its numbers come from, both trainers' names, the far trainer's class, the battle background by its name in our set (a place and one of its looks), both parties as written, the blocks of the game's server commands, the Gen 5 fallbacks and the dropped lines. It starts with its format's version.
_Avoid_: Gen 5 stream, Gen 5 script

**Revealed set**:
What the battle log shows of a team member's own moves, item and ability. A move, item or ability the log never shows, or shows only after it changed hands, falls back to a default. In a Gen 5 replay the ruled set gives that default.
_Avoid_: known set, inferred set

**Ruled set**:
What a Gen 5 replay's party writes of a member, by one rule from its revealed set, its species and the battle's generation: the revealed moves and none past them, the revealed item if Gen 5 has it, the revealed ability or else the species' first one in that generation, and nature Hardy. Gen 1 and Gen 2 know no ability, so their Pokémon hold none, and neither does a Zoroark (#159): the log names each disguise itself.
_Avoid_: default set, filled set

**Unrevealed member**:
A team member the battle log shows no move, item or ability of. A Gen 5 replay lists it as a `set` fallback with what the ruled set gave it.
_Avoid_: unknown Pokémon, hidden member

**Party order**:
The order of a side's Pokémon in a Gen 5 replay's party: the members by the line that first shows them, their first switch-in or the end of a disguise that reveals them, then the ones never shown, in team order. The game sends the first slot out first, so the replay's lead leads. A live battle fixes its parties at the first menu (#177): the player's in the order of Showdown's request, the foe's with its lead first, then in Team Preview's order. Both orders then swap each Pokémon sent in to the front, as the game does.
_Avoid_: team order, preview order (Team Preview's order is another)

**Near truth**:
The player's real party order in a live battle, kept from the log and each request. The log can hide it: it names Illusion's disguise instead of the Zoroark, and gives two Pokémon alike one name. The request lists the real party, so the page waits for it where the log leaves two members open (#199).

**Two alike**:
Two Pokémon of one team with the same species and details, which the log calls by one name. A replay or a live battle plays them as two members where Team Preview shows the whole team, the format has no Species Clause and no member can have Illusion.

**Mon ID**:
The number Black 2's battle gives each Pokémon in it, by its side and its party slot. The game's server commands name a Pokémon by it.
_Avoid_: battle index, position

**Gen 5 block**:
The game's server commands for one action of a Gen 5 replay, for one line at a turn's end, or for one page of a printed line, with the log lines they show. The page hands a block to the player's battle client once the client has answered the block before. A block too big for the client's room splits between two commands.
_Avoid_: packet, batch, moment (a moment is the spike's block of one move)

**Gen 5 fallback**:
A Gen 5 replay's note of a content gap, with its log line: a character of a name or a printed line that the battle's font lacks and shows as "?", or a move past the four a Pokémon holds. An event that Black 2 does not play yet is one too (`unplayed`), until an issue plays it. So is a line Black 2 has no message for and the viewer does not print, which shows nothing, and a drag that plays as a plain one (`plain`): a drag by Red Card or with no move shows Roar's look in place of its own. Dragon Tail, Circle Throw and Baton Pass play as the server sends them since #142. So is what the game shows that the log does not (`game`): a lead's written ability that acts as it comes in while the log never shows it. Three name a party's gap: an unrevealed member (`set`), a side that shows fewer members than its team size and whose party holds those alone (`team`), and a revealed item that Gen 5 lacks, which the member does not hold (`item`). A trainer's or a Pokémon's name past the room the game keeps for it is one too (`name`): the game shows it cut short, and the row names it as the game shows it. The far trainer's avatar is one when it spells no trainer class of the game (`avatar`): the Youngster shows. In a live battle, so is a send-in of the player's own Zoroark that Showdown shows as another Pokémon and the game shows undisguised (`disguise`). The run lists each one.
_Avoid_: warning

**Printed line**:
A line of the battle log that Black 2 has no message for and that the viewer prints in the game's own text box, in the game's font and at its pace: a forfeit or another note of the simulator, the winner, a tie. It shows in the game and so is no Gen 5 fallback.
_Avoid_: injected line, fake message

**Borrowed slot**:
A Pokémon, move, ability or item that Black 2 holds and a replay does not use, which shows a newer one in its place: the newer one's name, and for a Pokémon a picture of its own. Its cry and stats stay the borrowed species'. #169 tried it in a spike, and no replay plays with one (`docs/gen5-newer.md`).
_Avoid_: hijacked slot, replaced species, stand-in
