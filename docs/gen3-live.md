# Live play in Emerald

Live play in Emerald lets a player play their own Pokémon Showdown battle inside Pokémon Emerald while it runs. The battle stays in the player's Showdown tab. A page at `/live/emerald/` builds the game from the player's own US Emerald dump, shows each turn in the game, and opens the game's own menus for the player's picks. The add-on carries the battle's messages from the Showdown tab to the page and each pick back (ADR 0010). The add-on, the link and the join are the ones Black 2 uses; the page is Emerald's own and adds the game, the keys and the module. The module's own design is in `docs/wasm-spike.md`, and the C side of the menus in `rom/gen3/README.md`.

This document says how a player plays, what works, what stops and why, how to try it on one machine, and which runs show it.

## How a player plays

Once on each device: install Violentmonkey in the browser, then the add-on from the page server (`/live/addon.user.js`), and reload any open Showdown tab. An add-on from before #258 offers no button for a Random Battle, and one from before #259 none for Gen 8's, so install it again for those. One from before #269 shows no button in a Gen 5 Random Battle: install it again for Black 2 there. An add-on from before #252 has to be installed again: it offers no button for a Champions battle, and at a Mega Evolution, a Z-Move or an Ultra Burst picked in the game the page says "This page and your add-on differ. Install the add-on again."

1. Start a battle in the Showdown tab. Answer Team Preview there too: the lead, in a double both leads, and in a format that brings part of the team also which Pokémon come. The add-on carries no Team Preview choice, and Emerald starts at turn 1, or at the newest turn of a battle that is past it ("A battle past turn 1"). A Random Battle has no Team Preview, so there is nothing to answer.
2. Open the Emerald page, pick the dump and press Join my battle. The page says "Waiting for your battle to reach turn 1." until the battle gets there. Either order works: dump first, or battle first. If the battle went on before the game is built, Emerald goes to the newest turn.
3. Play with the keys. Each turn Emerald shows its own action menu, in a double one for each of your two Pokémon ("How a double plays"). A pick in the game goes to the Showdown tab, which sends it. While a menu is open the status line says "Pick in the game.", or "Pick your next Pokémon in the game." where a Pokémon has to come in, unless the menu has a line of its own. After your pick it says "Sent to Showdown. Waiting for the other player." until the game goes on, and the turn then plays in the game. To change a pick made in the game, click another move or Pokémon on Showdown's buttons while the other player has not picked, in a double one for each of your two Pokémon. The turn plays the new pick. Showdown shows Cancel only where its client knows the pick, after a pick on its buttons or after a reload. If you take the game's pick back with that Cancel, the line says "You took your pick back. Pick again in your Showdown tab.", since the game's menu stays closed. In the battle room it says "Pick again on Showdown's buttons." Showdown refuses a change in the rare cases where it refuses a Cancel, such as with a Pokémon that may be trapped.
4. At the win, the tie or a forfeit, the page names the result, the game plays its last lines, and Join my battle opens again for the next battle on the same page.

The keys, as the page's own table lists them:

| Key        | Game button | What it does                                                                                                                                                 |
| ---------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Arrow keys | Arrows      | Move the cursor.                                                                                                                                             |
| X          | A           | Confirms a pick.                                                                                                                                             |
| Z          | B           | Goes back.                                                                                                                                                   |
| Enter      | Start       | In the move menu, switches Mega Evolution, a Z-Move, Dynamax or Terastallization on or off. In a double's action menu, switches between HP bars and numbers. |
| C          | L           | In the move menu, shows what a move does.                                                                                                                    |
| Backspace  | Select      | Does nothing in a battle.                                                                                                                                    |

Enter switches Ultra Burst too, which the page's table does not name. In a double, Enter in the action menu is the game's own Start there: it turns your two boxes between HP bars and HP numbers.

Under the keys the page lists what this battle does not show in the game, in the words and the two parts of the viewer's "Not shown in the game" list: the open rows, and a closed part for the lines that leave nothing out of the battle: empty lines, time stamps, the server's end-of-turn marks, the format with its settings and rules, and Team Preview. The list grows each time the game gets a part of the battle, so it names nothing the game has yet to receive. Chat, the battle timer and people who join or leave stay in the Showdown tab, so the list has no rows for them, unlike the viewer's list for a replay. The closed part stays open while the list grows. The list stays after the battle's end, and Join my battle empties it.

A press holds its button for four game frames at least, so a short tap reaches the game. Space does nothing, since Showdown's clock runs on. Ctrl, Alt and Meta combinations stay with the browser. C stands for L because mGBA's L sits on the A key; the other keys follow mGBA's default layout.

Two lines stand above the picture, each with room for two lines of text, so the picture does not move when text appears. The first line is about the add-on and the battle: no add-on, with the link to install it; no battle yet; the tab is closed or offline; the tab left the battle; a pick the Showdown tab did not take; and at the end the result ("Alice won."). The second line says what Emerald does now: ready for a dump, built, waiting, playing, or why it stopped.

A pick that cannot go through prints its reason in the game's text box and opens the menu again:

- Bag: "A Showdown battle has no Bag. Pick a move or a Pokémon."
- Run: "To give up, forfeit in your Showdown tab."
- A move or switch the request does not allow, such as a locked move: "You can't use that move this turn." or the matching reason.
- A Mega Evolution, Z-Move, Ultra Burst or Terastallization that the turn does not allow: "Your Pokémon can't do that this turn. Pick again."
- A pick Showdown refuses (its own `[Unavailable choice]` text, such as "Can't switch: The active Pokémon is trapped"): Showdown's words.
- A pick the Showdown tab lost: "Your Showdown tab missed that pick. Pick again in the game."
- A pick while the Showdown tab is offline: the add-on does not send it, and the page says "Your Showdown tab is offline. Reconnect there, then pick again."

If the player picks in the Showdown tab first, the game's menu stays open until Showdown closes the request or sends a new one. The status line says "You picked in your Showdown tab. Waiting for the other player. A pick here replaces it." In turn 1, before the game's first menu, it says "You picked on Showdown. Emerald is starting." The add-on notices that the client sent a pick for this battle, never which (ADR 0011), and the line goes with Cancel on Showdown (`docs/gen5-backend.md`, "A pick among Showdown's own buttons"). The lines of a played turn close it. Timer, chat and join lines leave the menu open. While the other player has not chosen, a pick in the open menu replaces the one made in the Showdown tab, as in Black 2 (`docs/gen5-backend.md`). When the menu closes, the page sends nothing for it, and a status line that asked for something in it goes back to "Emerald plays your battle.", or to the wait where the battle waits for the other player ("While the other player picks"). A pick in the game that comes too late says "Your Showdown tab chose first.", and Emerald opens no menu until Showdown asks again. An open move description closes with it, so the next move menu takes its first A as a pick.

## Mega Evolution, Z-Moves, Ultra Burst and Terastallization

Emerald's move menu offers what Showdown offers your Pokémon, with the game's own trigger beside the health box. Showdown offers one kind at a time, so one key serves all: Enter in the move menu switches the kind on and off, and X picks the move with it.

| Formats                                                                                       | Mega Evolution | Z-Move | Ultra Burst | Terastallization |
| --------------------------------------------------------------------------------------------- | -------------- | ------ | ----------- | ---------------- |
| Scarlet and Violet: OU, Doubles OU, Ubers, VGC and most others                                | no             | no     | no          | yes              |
| Scarlet and Violet: Monotype, 1v1, 2v2 Doubles, NFE, STABmons and others with Terastal Clause | no             | no     | no          | no               |
| Champions, its National Dex among them                                                        | yes            | no     | no          | no               |
| National Dex, its UU, RU and Monotype                                                         | yes            | yes    | no          | no               |
| National Dex Doubles, National Dex Ubers UU                                                   | yes            | yes    | no          | yes              |
| National Dex Ubers, National Dex Doubles Ubers                                                | yes            | yes    | yes         | yes              |

The team decides what a turn offers: a Mega Stone, a Z-Crystal or Necrozma with its own crystal. No Gen 9 format has Dynamax. Gen 8's Random Battle has it ("Dynamax").

- **Mega Evolution, Ultra Burst, Terastallization.** The trigger stands in the move menu. Press Enter, then X on the move.
- **Z-Moves.** The trigger comes only at a move that your crystal fits and that has PP. Enter shows the Z-Move in place of the four moves, X picks it, and Z brings the four moves back. A Z-Move may use a move that Taunt or Encore disables, as on Showdown.
- **A Z-Move's target.** In a double a Z-Move that does damage asks for one target with the game's cursor, also where its base move hits both foes. A status Z-Move aims as its base move does. Z in the target pick brings the plain moves back with the trigger off.

Where Showdown offers a kind that the menu lacks, the status line says so: "To Mega Evolve, pick this turn on Showdown's own buttons.", or the same for a Z-Move or Ultra Burst. That happens with a Z-Crystal that the game lacks. Pick that turn on Showdown, and the game plays it.

A Champions battle plays as any other Gen 9 battle, at level 50 and by Champions' own rules. Its VGC brings four of your six, and Team Preview stays in the Showdown tab.

## Dynamax

Gen 8's Random Battle is the one live format with Dynamax. The move menu offers it as it offers the other kinds: Enter switches it on, and X picks the move.

- **Max Moves.** The menu names them, and the G-Max Move where your Pokémon can Gigantamax.
- **PP.** Gen 8 gives moves such as Recover and Roost more PP than the game's own numbers. The move menu and the summary of each of your Pokémon show Showdown's.
- **HP.** A Dynamaxed Pokémon's HP doubles, as Showdown's request has it. The foe's stays on the scale of 100.
- **Gigantamax.** The Pokémon takes its Gigantamax form and returns to its usual one when the Dynamax ends, in a replay too. A species that has no such form keeps its picture, and "Not shown in the game" lists the Gigantamax. A copy of a Gigantamax, by Transform or by Imposter, takes its usual form.
- **A blocked move** prints the game's line for a move that Dynamax blocks.
- One limit: Hyper Voice of a Sylveon with Pixilate stands in the menu as Max Strike, as Showdown's request names it, and plays as Max Starfall.

## Random Battles

In a Random Battle Showdown draws both teams and sends the leads in at once. Emerald plays these five (`src/live/random-formats.ts`):

- [Gen 9] Random Battle, with its unrated and blitz forms
- [Gen 9] Random Doubles Battle
- [Gen 8] Random Battle

You know your own team from the start. A foe's Pokémon enters the game when Showdown shows it. The list names what plays, so a format that the server adds stays out until it stands there. The other random formats stay out:

- Free-For-All and Multi have four players.
- 9 for 9 has nine Pokémon, and a party holds six.
- Champions, Shared Power, Mayhem, Touhoumons, Pet Mods, Mix and Mega, Random Roulette, ChatBats and Super Staff Bros have a mod or rules of their own.
- Hackmons Cup, Challenge Cup, Draft Factory, Broken Cup and Gen 8's Battle Factory and BSS Factory draw teams that no spec checks.
- Monotype, Baby and Brilliant Diamond and Shining Pearl's Random Battle have never played in the module.

## How a double plays

Emerald asks your left Pokémon first and then your right one, as the game does in its own doubles, and the page sends one answer for both after the second pick. Until then your Showdown tab has nothing from the game. The status line names who is asked: "Pick for X." in the first menu, and "Pick for Y. Z goes back to X." in the second.

- **Aiming.** A move for one target opens the game's target cursor after you pick it. The arrow keys move it over the foes and your other Pokémon, X aims there and Z goes back to the moves. The cursor skips fainted Pokémon, and it reaches the user for a move that may aim there, such as Acupressure.
- **Spread and field moves.** The game blinks each Pokémon the move hits. X confirms, and Z goes back to the moves.
- **Moves without a choice**, such as Swords Dance or Helping Hand, end the menu at once.
- **A target Showdown refuses**, such as Doodle at your own ally, prints "That move cannot aim there. Pick again." and opens that Pokémon's menu again.
- **Mega Evolution, Z-Moves, Ultra Burst, Terastallization.** Each move menu offers what the request offers that Pokémon. A kind that your left Pokémon took is not offered to the right one, which may take another, such as a Z-Move beside a Mega Evolution.
- **Switching.** The game's party list refuses the Pokémon your left one already picked, with its own line. Press X or Z to close the line and pick another.
- **Going back.** Z in the right Pokémon's action menu returns to the left one and drops its pick, with the kind it took. The page offers no way back when the left one has no menu.
- **Who is not asked.** A place whose Pokémon fainted with nothing left to send in gets no menu, and neither does a Tatsugiri inside Dondozo. The page passes for it.
- **Forced switches.** After one faint, or a U-turn, the party list opens for that place alone. After two faints the game opens a list for the left place and then one for the right, and Z in the second goes back to the first. The status line says "Pick who comes in for X.", and in the second list "Pick who comes in for Y. Z goes back to the left place." With one Pokémon left for two empty places, you choose its place. The list for the left one has a way back, and the status line says "Pick who comes in on the left. Z leaves the left place empty." X sends the Pokémon in on the left. Z leaves that place empty and opens the list for the right one, where Z leads back to the left.

A line that refuses one pick, such as the Bag or a locked move, opens that menu again and keeps the pick before it. When Showdown refuses the whole answer, the page prints its reason and asks both again, with both offers back. If the request closes while a menu is open, as after the other player's forfeit or the clock, the menu closes and the page drops the kept pick. A rejoin asks both again.

You can still pick on Showdown's own buttons between the game's menus. The status line then says "You picked in your Showdown tab. Waiting for the other player. A pick here replaces it." once your tab has sent the answer. While the other player has not chosen, a pick in the game replaces it: the page sends its own answer after the last menu, with any pick you already made in the game.

A format that brings part of the team, such as VGC's four of six, shows the brought Pokémon alone in the party list, in the order Showdown lists them.

## While the other player picks

Your move knocks out the foe's Pokémon, or the foe's U-turn or Volt Switch sends it back. Showdown shows you the turn up to that point and asks the other player whom to send in. Emerald plays those lines right away. Once it has played them, the status line says "Waiting for the other player to pick a Pokémon." Until then it reads "Emerald plays your battle.", so it gives no knock-out away while the move still plays. The game then stands with its last line in the text box and the music on. After a pivot move the user still stands there until the new Pokémon comes in. Once the other player has picked, the turn goes on from there.

The same holds after Baton Pass, Shed Tail, Parting Shot, Chilly Reception, Teleport and Healing Wish, after the foe's Eject Button, Eject Pack and Emergency Exit, while the foe picks whom to revive with Revival Blessing, and in a double with one or two knocked-out foes. When your own Pokémon leaves or faints, the game opens your party list and asks you instead.

The end of a battle follows the same rule. The status line reads "Emerald plays your battle." until the game has played the last knock-out and its end, then "The battle is over." (#271). On the way back after a reload it says so at once. The winner's trainer and the win line stay in the picture until you leave the page, in the battle room too, and the music fades out. A replay's end still fades to black.

In the stream, a request that says to wait gives a part of the stream that ends with PART_END in place of CHOOSE, stream version 21 (#265, `rom/gen3/include/replay_stream.h`). The "Not shown in the game" list gets those lines with that part.

## A battle past turn 1

You reload the Showdown tab in turn 8 and press "Play in Emerald" again, or your game file comes when the battle is in turn 3 (#260). Emerald then goes to the battle's newest turn and opens that turn's menu. Your game file stays in the browser, so nobody asks for it.

- **On the way** the game plays without picture and without sound. In the battle room "Going to turn 8" stands in its place, and the status line says "Emerald is catching up. Pick on Showdown's buttons meanwhile." The page in a tab of its own shows the status line alone: "Emerald is catching up. Pick in your Showdown tab meanwhile." A browser that holds the sound asks for a click on the way too: "Click the game for its sound." then stands in place of the turn, over the same status line. Showdown's buttons stay free. A pick there reads "You picked on Showdown. Emerald is catching up." A pick made before the reload stands too (#270). The status line then says "Your pick stands. Emerald is catching up.", and at the turn's menu "Your pick stands. Waiting for the other player. A pick here replaces it." It names no place, since you may have made that pick in the game. Where Showdown draws its buttons into the scene, the frame stays away until the game stands, and the button over the scene reads "Back to Emerald" with "Emerald is catching up." under it. Once the battle has ended, the status line says "The battle is over.", also while the turn still stands in the game's place.
- **A turn that comes meanwhile.** Before the game starts, each new turn moves the goal on. Once it has started, the game stands at its turn first and then plays the later ones in sight.
- **While the other player picks**, as after their Pokémon fainted, the game goes to the newest turn and plays its lines up to that point ("While the other player picks"). On the way the status line says "Emerald is catching up. Waiting for the other player to pick a Pokémon." In turn 1 the lines play in sight.
- **In turn 1** the game plays from the intro, in sight, as in any battle.
- **The start** (`src/web/live/emerald-late.ts`). The game needs your party as it stood at your first request, and after a reload Showdown sends the newest one alone. The frame in the battle room keeps the first one in the tab (`first-kept.ts`). Without it the page builds the request from the log (`src/live/first-request.ts`), as Black 2's page does (`docs/gen5-backend.md`).
- **The stream** (`src/gen3/live-late.ts`). The catch-up of the jump (`docs/jump.md`) takes the place of the turns before the newest one. Each foe that the log showed comes by its MON behind the intro. The game's last part corrects your bench from the request, as at each menu.
- **What stops it.** The log can hide the first request: a Zoroark's disguise, two Pokémon with one name, a changed forme, an item it never names, copied moves other than a Ditto's. The page then says, for one, "Emerald cannot catch up with this battle, because your Zoroark's disguise hides who came in." It never guesses. With the kept request this did not happen in the battles we tried. Without it, it happens in some battles, most with random teams, and then lasts to the battle's end.
- **What looks different.** The PP stay right after a reload: your bench and a Pokémon locked into its move show what Showdown has, counted from the battle log ("What works"). The rest is in `docs/jump.md`, "What does not come back, or looks different".

## In the battle room

Emerald can also stand in Showdown's own page, over the scene of the player's battle, as Black 2 does (#248, ADR 0012). Its page then runs in a frame at `/live/emerald/?in=showdown`. The bar, the prompt, the kept file and the port are the ones of `docs/gen5-backend.md`, "In the battle room". `src/web/live/emerald-room.ts` gives them what is Emerald's own. The page in a tab of its own stays as it is.

- **The button.** The add-on offers "Play in Black 2" for Gen 5 (`docs/gen5-backend.md`, "In the battle room"), a battle with Team Preview or Gen 5's Random Battle (#269). It offers "Play in Emerald" over the scene, up to turn 1 of a Gen 9 battle with Team Preview, singles or doubles, also where you bring part of the team (VGC, Battle Stadium Singles, 1v1), and of the formats under "Random Battles". In a tab that came to the battle later, as after a reload, the button stays until the battle ends, and Emerald then goes to the battle's newest turn (#260, "A battle past turn 1"). Triples, multi battles, free-for-alls, other random formats but Black 2's, Hackmons Cup, Challenge Cup and the other formats without Team Preview that the add-on knows get no button. Champions formats with Team Preview get one. The add-on goes by the format's ID, so a format new to it can get a button, and the page then refuses it by name. Neither does a player whose add-on came from a page server that serves no Emerald page; the add-on has to be installed again from one that does. An add-on from before #251 offers no button for a double or for part of a team, so install it again for those.
- **The browser.** The game needs one that can suspend a WebAssembly module: Firefox 153 or Chrome 137, or a later version. In an older browser a sentence with those versions stands in the button's place and cannot be pressed.
- **The file.** The frame asks for the US Emerald file once, and the browser keeps it for the next battle. A kept file passes by its size, and the build then checks its hash. The page joins the battle as soon as the hash fits and builds the game meanwhile: "Building Emerald from your file. This takes a few seconds." A file of another game is deleted, and the page asks again. If the build fails for another reason, such as a patch that did not load, the file stays, and the page says what to do.
- **A low window.** Where Showdown's new client draws the lead's buttons into the scene, the frame clears them by itself from your press on until the page has something for you, and again while the game waits for turn 1, as Black 2's does (`docs/gen5-backend.md`, "In the battle room"). The old client's strip over the scene's foot counts as buttons in the scene (#270).
- **A narrow page.** Under 560 px of width the lines of the bar above the picture take a row of their own over the buttons (84 px, under 352 px 130 px), as in Black 2's room (#270).
- **The larger battle** (#268). The battle's column grows for Emerald as for Black 2 (`docs/gen5-backend.md`, "In the battle room"): the game stands larger by default, and "Smaller" in the bar brings back Showdown's own size. Larger, the picture is a whole multiple of 240x160 in the screen's own pixels where that is at least three quarters of the largest picture that fits and no narrower than at Showdown's size, and else the largest picture.
- **The picture.** At Showdown's own size it is a whole multiple of 240x160 in the screen's own pixels, from two times on, and centred. A place too small for two times gets the largest picture that fits. There the frame reaches 7 px under a scene of full width, none under a scaled one, and 2 px less where the new client puts its chat right under the scene. Where the bar above the picture leaves no whole multiple and a bar beside it does, the bar stands beside the picture.
- **The keys** are the same as in the tab. Emerald takes a key while the focus is on the game and no panel of the bar is open. Enter on a button of the bar presses that button, and Showdown's chat keeps its own keys. When the battle begins, the game takes the keys unless you are typing on Showdown's page, so a lead picked with Showdown's button needs no click on the game (`docs/gen5-backend.md`, "In the battle room"). A press of the button gives the game the keys once the page answers, also where you clicked into an empty chat meanwhile.
- **The sound.** The page opens its sound as it loads, and a sound that opened before the game's start is kept, however long it took. Once your file is built, the game starts even while the browser holds the sound, or before any sound has opened, after three seconds at most. While the browser holds it, a note at the picture's edge says "Click the game for its sound." A click on the game or a key ends it, and the key still reaches the game. Escape and a bare modifier key do not end it before the first press in the frame, because browsers do not take them as a press that lets a page play sound. On a machine without an audio device the note does not come back. A sound that opens only after such a start is closed, and the bar's sound button is off with the reason as its title.
- **Showdown over plain http.** Browsers give a page there no audio worklet, so Emerald plays without sound. It says so once at the picture's edge: "Emerald plays without sound, because this Showdown page came over http. Open it over https to hear the game." The sentence goes with a click or a key, as the note above does, or after ten seconds. The sound button is off and keeps the sentence as its title.
- **Out of sight.** After "Back to Showdown's view" the game goes on without sound. Where the browser draws the hidden frame no more, a timer takes over. In a browser tab in the background the game stands still.
- **Showdown's info box.** Showdown can open a button's info box under a resting mouse, and leave one open after its button is gone. Over the game such a box stays hidden: a box shows there while you hover its button, or once you lock it by a long press.
- **The end.** Once the game has played the battle to its end, "Close the game" takes the place of the way back. It does so too when Emerald stops, refuses the battle or cannot run in this browser, and the reason stands in the game's place. The same button comes once the battle ends and the game never started, as after a forfeit at Team Preview. It comes at once, too, when the battle ends while the game is on its way to a later turn, and it stays while the game plays the end.
- **The words** (`emerald-room-words.ts`). No line in the frame names a tab or Join my battle. One line asks for a reload: a page that got no port from the add-on says to reload, and reloading Showdown's page runs the add-on anew. A pick made on Showdown reads "You picked on Showdown. Waiting for the other player. A pick here replaces it.", and while the game starts or catches up it says that in place of the other player. After a reload of Showdown's tab the pick still stands (#270, `docs/gen5-backend.md`, "A pick among Showdown's own buttons").

### Trying the room on one machine

One person can play both sides in one browser, each in a window of its own (`docs/gen5-backend.md`, "Two players on one PC").

1. Fetch Showdown's server and its client at their pins: `node scripts/live-server.ts --fetch`, then `node scripts/live-client.ts --fetch`. The page server also builds the Gen 5 page, which needs `node scripts/gen5-fetch.ts` and `node scripts/gen5-sources.ts` once.
2. Build the module's outputs as for "The practice battle" below.
3. `node scripts/gen5-serve.ts --built --live` starts the servers.
4. Open `http://127.0.0.1:5189/start`. Install the add-on from its link, or again if yours is older than the button, then open "Your window" and "Your friend's window".
5. In your window, challenge your friend's in Gen 9 OU, Doubles OU, VGC 2025 Reg I, Champions OU or VGC, or National Dex in singles or doubles, with a sample team, and accept in the other. Gen 9's Random Battle and Random Doubles and Gen 8's Random Battle take no team. Press "Play in Emerald" over the scene and pick your game file.

At `127.0.0.1` the page is a secure context and Emerald has its sound. At another address of the machine over plain http it plays without sound; `docs/gen5-backend.md`, "Over https", says how to put a proxy in front.

## What works

Gen 9 singles and doubles with Team Preview, also where you bring part of the team, Champions and National Dex among them, and the Random Battles above:

- The Team Preview picks in the Showdown tab, and the turn-1 start.
- Moves, Mega Evolution, Z-Moves, Ultra Burst and Terastallization (Start in the move menu), switches, and the forced switch after a faint, where the game's party list opens at once with no way back. In a double the second list has one, and so has the left list when one Pokémon is left for two places.
- Refused picks with their line, as above.
- In a double, each of your Pokémon gets its own menu ("How a double plays").
- A foe's forme that Team Preview hides, such as Urshifu's, shows as it comes in, and so do a shiny foe that Team Preview showed plain and a foe's nickname. The page sends the Pokémon ahead of the part that brings it in; one that the game has already shown keeps what it had.
- Illusion in your own team. A Zoroark or Zorua plays under the game's own Illusion: the picture, the name and the lines are those of the Pokémon it copies, while the moves, the HP and the party list are Zoroark's.
- A benched Pokémon that heals with no log line (Regenerator, Natural Cure). Ahead of each menu the page writes its HP and status from Showdown's request, so the party list shows them.
- A Pokémon of yours that fainted in a forme of the battle: a Mega, an Ultra Necrozma, a Blade Forme, a Tera forme. Showdown takes the forme back at the faint, and the page writes the request's species ahead of the next menu, so the party list shows it. One that Revival Blessing brings back comes in with no Mega Evolution and no Terastallization.
- Where the battle brings part of a team, each side's row of balls at the intro shows as many as come, in live play and in a replay.
- Revival Blessing: after the turn's lines the game's own list for reviving opens, and the page says "Pick the Pokémon to revive in the game." A on a fainted Pokémon picks it. B does nothing there, and neither does A on a Pokémon that has not fainted.
- National Dex's Return and Frustration, and Eevee's Extreme Evoboost, which also plays in a replay.
- A recharge turn: Emerald says that the Pokémon must recharge and opens the menu, and any move passes the turn.
- PP as Showdown has them, also on your bench and for a move the Pokémon is locked into. Showdown's request shows them for the Pokémon in place alone, so for the others the page takes the PP it saw last, less what the battle log has spent since, with Pressure, Spite and Leppa Berry (`src/live/spent-pp.ts`). The log names a Max Move or a Z-Move and not the move behind it, which leaves two limits until a request shows both moves. Of two moves that make the same one, such as two status moves under Max Guard, the page counts the first. Where the battle changes a move's type, as rain makes Weather Ball Water, the page counts another move of that type if the Pokémon has one.
- Join my battle waits two hours for a battle. The battle it took plays to its end, however long that takes.
- A second battle on the same page, after the first one's result and with the same dump.
- The result: the page holds its line until the game has played the last turn, so Join opens only then.

The page appends each turn's part as the message comes, outside the frame loop. A hidden tab draws no frame, so the game waits there while the player looks at the Showdown tab, and no part is lost. No public build of the site holds the page; `scripts/live-site.test.ts` fails when a public page imports anything of live play.

## What stops, and why

Emerald refuses these before the game starts, with a sentence that says to play the battle in the Showdown tab. In the battle room the sentence says Showdown in place of the tab.

- **Other generations.** "Emerald plays Gen 9 battles and Gen 8's Random Battle live, and this one is Gen N. Play it in your Showdown tab." Of another Gen 8 format it says "this one is another Gen 8 format".
- **Triples, multi battles and free-for-alls.** "Emerald plays single and double battles live, and this one is of the type X. Play it in your Showdown tab."
- **A battle without Team Preview** whose format is not under "Random Battles". "Emerald plays Gen 9 battles with Team Preview, Random Battles and Random Doubles. Play it in your Showdown tab."
- **A double in which a side leads one Pokémon.** "Emerald cannot play this battle. Live play in Emerald needs two Pokémon a side at the start of a double. Finish it in your Showdown tab."

These stop or limit the battle later:

- **More than four moves** (custom games). Emerald shows the first four and says so; you pick the others in your Showdown tab.
- **Under a disguise** the level in your Pokémon's box is Zoroark's, while Showdown prints the copied one's. The cry at a faint is Zoroark's too, and the page does not handle a change of form while the disguise stands.
- **A foe's Zoroark in a custom game with mixed levels** that leads under a disguise leaves the Pokémon it copied at Zoroark's level in its box for the rest of a live battle.
- **A foe's forme of a Terastallization**, such as Ogerpon's, that fainted and came back by Revival Blessing stands in that forme again, while Showdown shows its own species. Your own Pokémon turns back at the faint.
- **The summary's nature and ability** lines are the game's own, not Showdown's.
- **Any other failed run** (the module's memory, a build that does not match, a game file that does not load, the worker) shows a sentence, such as "The game stopped during this battle. Report it with the link below.", and opens Join my battle again.
- **A part the game refuses.** If the game's own check refuses a part the page wrote, the game stops on its refusal screen. The page says: "Emerald stopped: it refused a part of your battle. Finish it in your Showdown tab." Join opens again; a new Join starts a new game, which goes to the battle's newest turn.
- **One live page at a time.** Two open live pages both follow the add-on's battle.
- **A pick in the Showdown tab** leaves the game's menu open until Showdown closes or changes the request. While the other player has not chosen, a pick in that menu replaces the tab's pick.
- **A closed Showdown tab** stops the page's link: the page says "You closed your Showdown tab. Open your battle there again." The line clears when the tab comes back from the browser's cache (the relay's and the join's specs play this), and a tab opened at the battle's address takes the battle over with its join (`docs/gen5-backend.md`). With two Showdown tabs in one battle, the other one takes over when the writing one closes or reloads. If that tab's last write is lost, as after a crash, this needs Showdown over HTTPS or at 127.0.0.1. If you close the battle's room in Showdown, the page says "Your Showdown tab left this battle. If it still runs, open it there again." Open the room again in the same tab and the page follows the battle again, with the next pick going out from that tab. A pick made in between is refused and stays unsent. An older add-on goes on playing without the offline line, the battle past two hours and that take-over after a lost write, so install it again from the page server. A different battle needs a new press of Join my battle.
- **A hidden start.** Emerald builds a battle past turn 1 from the player's first request. Where nobody can tell that request ("A battle past turn 1"), the page names the Pokémon and why, and the player goes on in the Showdown tab.

## What stays open

- Team Preview, with the leads and the four of six, stays on Showdown's own buttons.
- Gen 6 and 7, and Gen 8 outside its Random Battle. The page refuses them at its start.
- No run of the live page in a tab of its own has played Gen 8's Random Battle. The runs in the module and in the battle room have, and the room loads the same page.
- Nobody has played a Champions or a National Dex battle against a person. The runs played them on the local server. The page in a tab of its own does not check for the format.

## The pace

Emerald plays a live battle at 1x, 1,600 to 1,700 game frames a turn (1,400 to 1,500 a menu). In the runs below a turn took about 30 seconds, the start included: 17.8 minutes for 35 turns, 33.9 minutes for 69, 32.1 minutes for 70. On Showdown's own server a battle timer runs, and this pace counts against it. A long turn eats into the player's time. These figures come from singles. A double has two menus a turn and more to animate.

Inside the module, a turn of a double takes 2,700 to 3,000 game frames, about 45 to 50 seconds at full speed. In the browser runs in the battle room it took 58 to 101 seconds from one turn's first menu to the next, the picks of both Pokémon included. The longest turns held a faint and the switch after it.

## The practice battle

The practice battle needs no account and reaches no host off the machine (`docs/gen5-backend.md`, "The practice battle").

1. `node scripts/live-server.ts --fetch` fetches Showdown's server at its pin.
2. Build the module's outputs: `npm run rom:build`, `npm run wasm:build -- --compile`, `npm run wasm:convert`, `npm run wasm:build -- --link`. The module needs a US Emerald dump at `IRV_BASE_ROM`.
3. `node scripts/gen5-serve.ts --built --live [--host] [--also <origin>]` builds the Gen 5 page and Emerald's page and serves them. The Gen 5 page needs its own two fetches ("Trying the room on one machine", step 1).

Practice Foe is a random player on the local server. It plays in thirteen formats: Gen 5 OU, Gen 5 Doubles OU and Gen 5 Random Battle for Black 2, and for Emerald Gen 9 OU, Gen 9 Doubles OU, Gen 9 VGC 2025 Reg I, Champions OU, Champions VGC 2026 Reg M-D, National Dex, National Dex Doubles, Gen 9 Random Battle, Gen 9 Random Doubles and Gen 8 Random Battle (`src/web/practice/live-names.ts`). It takes a sample team of the format the player challenged in, another than the player's; in a random format Showdown draws both teams. Eighteen invented teams exist, two for each format (`scripts/live-teams.ts` and the `scripts/live-teams-*.ts` beside it). The Gen 9 OU teams are:

- Great Tusk, Gholdengo, Dragonite, Corviknight, Clodsire and a Choice Band Rillaboom.
- Kingambit, Iron Valiant, Garganacl, a Choice Specs Dragapult, Dondozo and Magnezone.

Both pass the pinned server's validator and `@pkmn/sim`'s. Neither holds Illusion, Regenerator, Natural Cure or Revival Blessing. The Choice Band gives a pick the game refuses (a locked move), and Magnezone's Magnet Pull gives one Showdown refuses. Practice Foe takes what a turn offers at random: in a single every kind, Dynamax among them, and in a double all but Terastallization.

The Doubles OU teams and the VGC teams are:

- Doubles OU, the player's: Incineroar, Clefable, Garchomp, Cresselia, Rillaboom and Rotom-Wash.
- Doubles OU, the foe's: Kingambit, Tornadus, Gholdengo, Arcanine, Gastrodon and Iron Hands.
- VGC, the player's: Flutter Mane, Rillaboom, Incineroar, Garchomp, Clefable and Cresselia.
- VGC, the foe's: Gholdengo, Tornadus, Urshifu-Rapid-Strike, Landorus-Therian, Iron Hands and Arcanine.

They hold no Illusion, Regenerator or Natural Cure either, and they hold what the runs press: a move at the ally, Follow Me, Fake Out, Ally Switch, a pivot, moves that hit both foes or the ally too, and a Choice item.

The Champions teams and the National Dex teams hold no Illusion, Regenerator or Natural Cure. Each Champions team has a Mega Stone, and each VGC team among them a move that hits both foes and one that hits the ally too. The National Dex teams bring a Mega Stone and Z-Crystals. The Champions teams pass the pinned server's validator alone, since `@pkmn/sim` has no Champions rules.

The page server's port 5184 answers `/live/emerald/`: the built page, its `assets/`, the licences page, and four runtime files by name (`rom/irv-emerald.bps`, `rom/replay-slot.json`, `wasm/irv-emerald.js`, `wasm/irv-emerald-wasm.bps`). It never serves the built module (`irv-emerald.wasm`), a `.gba`, or any other file of `build/` (ADR 0002). Each start builds Emerald's page again, so it takes a build longer. Without the module's outputs the start says what is missing and how to build it, and Black 2 plays as before.

The page needs a secure context with isolation. `http://127.0.0.1` has both. Any other address needs HTTPS in front of the server, such as a proxy that keeps the `Host` header and sends `X-Forwarded-Proto: https`. The add-on's header lists the pages of the address the request came under, with the scheme from that header. `--also <origin>` (repeatable, needs `--live`) adds an address, with its stand-in and client at the same host, so one add-on matches every address the player uses: pass the plain address and the proxy's, for example `--also https://proxy.example`. Showdown's own client behind a proxy of its own is named with `--also-client <origin>` (`docs/gen5-backend.md`, "Over https"). Host names in this document are invented.

## The runs

Each run needs the module's outputs and a US Emerald dump at `IRV_BASE_ROM`. Run one at a time; each takes 1 to 3 GB. Frames go to a folder outside the tree.

### `npm run wasm:live -- near|far|revive|doubles-near|doubles-far|vgc|doubles-last|natdex-near|natdex-far|natdex-doubles-near|natdex-doubles-far|dynamax|random-near|random-far|random-forme|random-doubles-near|random-doubles-far|random-fox|random-foe-fox|random8-near|random8-far|random8-types|random8-fox|late|late8|held|held-doubles|late-held|<seed> --out <dir> [--suspend]`

Plays a whole battle in the module in Node, by keys alone: `near`, `far`, `revive` and a bare seed in Gen 9 OU, `doubles-near`, `doubles-far` and `doubles-last` in Doubles OU, and `vgc` in VGC 2025 Reg I; the `natdex` runs in National Dex and its doubles, `dynamax` in Gen 8 (below), the `random` runs in Gen 9's Random Battles and the `random8` runs in Gen 8's. Their teams meet in `@pkmn/sim`, the page's own player writes the parts and takes the picks, and the module plays. The add-on, the browser and the worker are missing. A dry run without the module comes first: it counts the menus and the module's run must give the same choices. At each menu the run reads both parties from the game and compares species, level, HP and status with both players' requests (the far side's HP on the log's scale of 100). A foe on the bench is the exception: Showdown writes no line for a heal there, so the run compares its HP and status with what the log last showed. A foe that the log showed fainted and whose request says otherwise fell as another Pokémon's disguise: the run wants 0 HP in the game and skips the status, as for any fainted one. All seventeen setups passed on the build that brought stream version 20 (#258). At the end it compares the game's outcome with the simulator's winner.

`near` and `far` are pinned seeds that the near and the far side win; each holds every scene: a move, a Tera, a switch, a forced switch, Bag, a locked move, Showdown's refusal and a winner.

| Seed | Winner | Menus | Turns | Pokémon compared | END at frame | Time  |
| ---- | ------ | ----- | ----- | ---------------- | ------------ | ----- |
| 86   | near   | 41    | 34    | 492              | 61,097       | 148 s |
| 35   | far    | 33    | 24    | 396              | 40,602       | 94 s  |

The four runs of a double (`scripts/wasm-live-seeds.ts`):

| Run            | Seed | Winner | Turns | Menus |
| -------------- | ---- | ------ | ----- | ----- |
| `doubles-near` | 10   | near   | 21    | 52    |
| `doubles-far`  | 34   | far    | 17    | 41    |
| `vgc`          | 118  | near   | 11    | 26    |
| `doubles-last` | 99   | far    | 17    | 40    |

The dry run gives these figures, and `scripts/wasm-live-doubles.test.ts` pins them. `vgc` brings four of six and leaves the player's first member at home, so the party slots differ from the team's indexes, and the foe's Urshifu, whose forme Team Preview hides, comes in after the leads. `doubles-near`, `doubles-far` and `vgc` must each hold eleven scenes: a move aimed at a foe and one at the ally, a spread move, a switch at each place, one forced switch and two at once, Z back to the first Pokémon, Tera at the right place, the Bag and a locked move. `doubles-last` must hold two of its own, both at turn 12: with one Pokémon left for two places, Z leaves the left list, and the Pokémon goes in on the right. Each of the four compares both parties at each menu as a single's run does, and the foe's Pokémon that stayed home must stand whole as Team Preview showed them. It also compares which party slot stands at each of the four positions.

`revive` plays seed 133 with a Pawmot in the near team in Clodsire's place: Pawmot uses Revival Blessing, the keys pick a fainted Pokémon from the game's list for reviving, and the run fails when no revival came up. It holds the scenes of the other two as well, in 42 menus and 32 turns.

Five runs pick every kind of #252 by keys (`scripts/wasm-live-gimmick-setups.ts`). The `natdex` runs play the National Dex sample teams with Necrozma in the near one, which a custom rule allows, and the `dynamax` run plays Gen 8 OU without its Dynamax Clause, past the page's refusal of it. The dry run gives these figures, and `scripts/wasm-live-gimmicks.test.ts` pins them:

| Run                   | Seed | Winner | Turns | Menus | Scenes, each with its first turn                                                       |
| --------------------- | ---- | ------ | ----- | ----- | -------------------------------------------------------------------------------------- |
| `natdex-near`         | 62   | near   | 20    | 23    | Mega 2, B out of the Z view 4, damaging Z-Move 5, Ultra Burst 8                        |
| `natdex-far`          | 84   | far    | 24    | 30    | B out of the Z view 1, status Z-Move 2, Ultra Burst 4, Mega 6                          |
| `natdex-doubles-near` | 37   | near   | 9     | 23    | Tera 1, Mega 1, both places 1, B out of the Z view 2, damaging Z-Move 2, Ultra Burst 3 |
| `natdex-doubles-far`  | 42   | far    | 11    | 27    | Tera 1, Mega 1, both places 1, B out of the Z view 3, Ultra Burst 3, status Z-Move 4   |
| `dynamax`             | 4    | near   | 10    | 11    | Dynamax 1, G-Max Move 1, the second turn of the Dynamax 2, the third 3                 |

"Both places" is a turn in which both Pokémon of a double take a kind. A run without one of its scenes fails.

Six runs play Random Battles and Random Doubles with teams of Showdown's generator (`scripts/live-random-teams.ts`): `random-near`, `random-far`, `random-doubles-near` and `random-doubles-far` by the winner, `random-fox` with your own Zoroark, which hides, is hit out of its disguise and faints, and `random-foe-fox` with the foe's. A slot that held a disguise's numbers is not compared for HP and status until its Pokémon is on the field as itself. A seventh, `random-forme`, plays a Morpeko that leaves the field in its Hangry forme and faints in it.

Four runs play Gen 8's Random Battle (#259): `random8-near`, `random8-far`, `random8-types` and `random8-fox`. Each holds a Dynamax of both sides and a menu in the second and in the third turn of yours. No seed of a search held every scene, so the runs share out the rest: a Gigantamax with its G-Max Move by the menu, a health box of four digits, your Dynamax's end by the turns, by a switch and by a faint, and your own Zoroark. `scripts/wasm-live-random8.test.ts` pins them. The judge takes the Gigantamax form while the log says the Gigantamax is on, and then alone. It takes a forme that `-formechange` gave in the same way, while the Pokémon is on the field. A foe keeps it after its faint, and yours has to stand in the species that the request names (#271).

Two runs start late (#260), as after a reload of the Showdown tab: `late` in a Random Battle in which your own Zoroark stands in its disguise at that turn, and `late8` in a Gen 8 one in the turns of a Dynamax. Both sides answer at random up to the turn, and the stream's first part goes there with the catch-up. The run compares the parties at that turn's menu and at each later one.

Three runs stop where the foe picks alone (#265, `scripts/wasm-live-held.ts`). The run keeps the foe's pick back until the game has played every instruction it holds and 120 frames more. Then it compares both parties and the four positions as at a menu, keeps a frame, and lets the foe pick. For a fallen Pokémon's place it reads the party's HP, not the picture. The ROM's live-part tests (`rom/gen3/test/replay_live_parts.c`) check its sprite and healthbox. It fails when an op plays or a menu opens during the wait, when the stream has no PART_END there, and when it never stood at a moment that the run needs. Its report names each moment with its turn: a KO, two KOs at once, a pivot (the foe's Pokémon left by a move or an item and still stands) or a revival. The dry run gives these figures, and `scripts/wasm-live-held.test.ts` pins the moments:

| Run            | Seed | Battle                                        | Moments the run must stand at        |
| -------------- | ---- | --------------------------------------------- | ------------------------------------ |
| `held`         | 1    | Gen 9 OU                                      | a KO of the foe, a pivot of the foe  |
| `held-doubles` | 12   | Doubles OU                                    | one KO in a double, two KOs          |
| `late-held`    | 1    | Gen 9 OU, the tab reloads at a wait of turn 4 | a KO that the game stands at at once |

Seed 86 played 32 moves, 2 switches and 4 forced switches, one Tera, Bag, a locked move and Showdown's refusal. Both runs chose what their dry runs chose, and both parties matched at every menu. The module's run used about 630 MB.

It fails by name on another pick than expected, a wrong species, HP or status, an outcome that differs from the simulator's winner, a menu that does not end within 600 frames of its last key, 3,600 frames with no new op while no menu is open, no END within 4,000 frames and 2,000 more per menu, a refused part, a last frame of one colour 600 frames after the END (#271), a child that prints no line for 180 seconds, and a scene its battle did not hold, whatever the seed.

It does not compare the status and maximum HP of fainted Pokémon (the game keeps a status word at 0 HP where Showdown says `fnt`), the form of a foe that fainted after a Mega Evolution or an Ultra Burst, and the parties after the last menu (the requests close with the win). It prints what it left out. It compares a benched foe with the log, not with the foe's request.

`--suspend` plays the same battle without shared memory, as a frame in another site's page does (`docs/wasm-spike.md`, "Without shared memory").

### `npm run live:emerald -- --frames <dir> [--format gen9ou|gen9doublesou|gen9vgc2025regi|gen9championsvgc2026regmd|gen9nationaldex|gen9nationaldexdoubles|gen9randombattle|gen9randomdoublesbattle|gen8randombattle] [--client old|new] [--seed <n>] [--turns <n>] [--minutes 70]`

With `--room` the same command plays in the battle room, as the next section says. Without it the run is this one.

Plays a whole battle through the add-on, as a player does, in headless Chromium. Showdown's own client takes the first sample team of `--format` (Gen 9 OU without it), challenges Practice Foe and picks the lead, both leads in a double, or in VGC 2025 Reg I four of six with the first member left at home. The built Emerald page takes the dump and joins through the add-on as the server writes it, and the near side's picks go in by the page's keys. The run uses ports 5186, 5187, 5191 and 5192. `--turns` ends it early, to try the setup.

In a Champions or National Dex format the run picks a Mega Evolution or a Z-Move in the game at the first menu that offers one. It fails when it picked none, or when Showdown's log lacks what the game picked. In Champions VGC it brings four of six with the Mega's holder first. In National Dex it leads with the holder of Groundium Z, in the double beside the Mega's.

A random format takes no team and has no lead to pick. In Gen 8 the run picks a Dynamax in the game at the first menu that offers one, and fails when it picked none or when Showdown's log lacks it.

In a double the run reads the status line at each menu against the Pokémon it expects, presses that menu's keys and holds the one answer to the picks of both. In VGC it fails unless the request lists four Pokémon. It names the scenes `back` (Z to the first Pokémon) and `forced two` beside the others, and it saves each menu's frames by side. It prints the median and the longest seconds a turn.

The runs below are singles.

| Seed | Client | Turns | Menus | Time     | END at frame | Winner (Showdown's log, the page, the module) |
| ---- | ------ | ----- | ----- | -------- | ------------ | --------------------------------------------- |
| 7    | old    | 35    | 43    | 17.8 min | 59,427       | Practice Foe, Practice Foe, far side          |
| 5    | old    | 69    | 76    | 33.9 min | 115,595      | Practice Player, Practice Player, near side   |
| 5    | old    | 70    | 76    | 32.1 min | 110,493      | Practice Player, Practice Player, near side   |
| 5    | new    | 73    | 82    | 38.2 min | 131,517      | Practice Player, Practice Player, near side   |

The second run played 63 moves, one Tera, 5 switches, 6 forced switches, Bag and a locked move. It made 762 requests from both tabs, none to a host off the two pages' origins; the guard ended no tab, no other page error came, and the store was empty at the end. The third run played 62 moves, one Tera, 8 switches, 4 forced switches, Bag and a locked move, with 734 requests and none to a host off the two origins. The fourth run, with Showdown's new client (#230), played 67 moves, one Tera, 6 switches, 7 forced switches, Bag and a locked move, with 1,044 requests and none to a host off the two origins.

It fails on a winner the three places do not agree on, on any request or socket to a host off the machine (and any host the Showdown server asked for beyond the two it asks by itself, which the guard refuses), on a page error, on a game that hangs or stops, on a choice other than the keys picked, and on a Showdown tab that sent another list of picks than the page handed out (the lead, picked in the tab, aside). A scene that did not come up is printed by name and does not fail the run: the first run had no locked move and no refused pick, the others no refused pick, and Showdown's own refusal came only in `wasm:live`. A short run (`--turns`) compares no winner: it prints "short run ended after N turns; no winner compared" and exits 0, so it is no verdict for criterion 3. The seed fixes the near side's and Practice Foe's picks; the server's dice are not seeded, so a seed does not replay a battle, as the two runs of seed 5 show.

A page error with exactly these words is exempt: Showdown's client plays a sound whose file the pinned client lacks, and Chromium reports that no supported source was found. A sound that answered 404 excuses such errors in the Showdown tab. The browser's words for a sound it holds back are exempt too, at any time, in the tab and in its frames. So is one error of the client's own tooltip, "Cannot read properties of undefined (reading 'gender')" thrown in `showPokemonTooltip` of `battle-tooltips.js` in the Showdown tab: after Team Preview picks four of six, the mouse can rest on a button that asks for a Pokémon the request lacks. The run prints all three as known, and names the function, file and line of every other page error.

### `npm run live:emerald -- --room --frames <dir> [--format gen9ou|gen9doublesou|gen9championsvgc2026regmd|gen9nationaldex|gen9nationaldexdoubles|gen9randombattle|gen9randomdoublesbattle|gen8randombattle] [--browser chromium|firefox] [--https] [--client old|new] [--seed <n>] [--minutes 70] [--whole | --reload <turn> | --held]`

Plays in Showdown's battle room (`scripts/live-emerald-room.ts`), in Gen 9 OU or the format of `--format`; of VGC it plays Champions' alone: two windows from the start page, Red with the add-on and Blue without, in Showdown's own client on the local server. It needs the fetches and outputs of steps 1 and 2 in "Trying the room on one machine" and the game file, and uses ports 5186, 5187 and 5191 to 5193, with `--https` also 5194 and 5195. `--browser` defaults to Chromium, which runs without a window. Firefox needs a window, on the build machine under `xvfb-run` with `LIBGL_ALWAYS_SOFTWARE=1`. `--turns` has no use here.

- **The battles.** Red challenges Blue to the run's format, presses "Play in Emerald" at Team Preview, or at turn 1 of a random format, and picks the game file. Then come a move, a switch and a move by the game's keys. After them Red goes back to Showdown's view, picks a move on Showdown's own button and returns with "Back to Emerald". Blue forfeits and Red closes the game. A second battle starts from the kept file and goes up to its first pick. A third battle has the page in a tab of its own, whose game plays in a worker.
- **With `--reload <turn>`** (#260) the run is one battle. Red picks on Showdown's buttons up to that turn's menu, reloads the Showdown tab and presses the button again. While Emerald catches up, the run reads the status line, the turn in the game's place and the count of sound samples, and Red picks a move on Showdown's buttons. At the next two menus it compares both parties, then picks by the keys and on Showdown's buttons. The checks have the names of Black 2's run (`scripts/live-room-reload.ts`). Emerald has one screen, so the checks `showdown`, `away` and `back` stand where Black 2's has `reloadTop`. At the first menu, before the reload, it looks at the larger picture (`scripts/live-emerald-room-large.ts`, #268). `larger`: in a window of 1600 x 900 the frame is in place and covers no button, the picture stands at three of the screen's pixels for each of the game's, and each block of 3 x 3 holds one colour on a screenshot of the page. The game's canvas holds 240x160 pixels, which the browser scales, so the run reads no canvas. `smaller`: "Smaller" brings back a picture of a smaller whole multiple, and "Larger" the larger one. On 30 December 2026 the run passed both on the build machine: 720 x 480 with no block of two colours, 480 x 320 after "Smaller", and 720 x 480 again.
- **With `--held`** (#265) the run is one battle of Gen 9 OU. Blue's six Pokémon are at level 1, so Red's first move by the keys knocks one out, and Blue sends the next in only when the run says so. At that wait the run checks that the status line said the wait only once the game had played all it holds, that Blue's Pokémon fainted in Showdown's log, and that the game stands still for 120 frames with no menu. It keeps a picture of the room, lets Blue pick and compares both parties at the next menu. At the next knock-out it reloads Red's Showdown tab before Blue picks: the game has to come to the same picture and line, and to go on after the pick. A run that never stands at a knock-out, or never reloads, fails. The page keeps the game's parties as of its last menu, so the run compares them at the menus. The module's run compares them at the wait ("`npm run wasm:live`", `held`). No foe uses Volt Switch or U-turn in this run.
- **In a double** the keys play a turn in which both Pokémon aim at a foe and the right one terastallizes where the format allows it and its teams hold no Mega Stone and no Z-Crystal, then one in which the left one switches, and the turn on Showdown's buttons picks for both. Blue picks by Showdown's default with the format's other sample team, or with the team Showdown draws.
- **Mega Evolution, Z-Moves and Dynamax.** In a Champions or National Dex format, and in Gen 8's Random Battle, the keys take the first one a menu offers, and the report's check `gimmick` reads it in Showdown's log.
- **The picks** are read in Showdown's log in Blue's window. A pick that no line can show, such as that of a Pokémon that fainted first, is made again at a later menu.
- **The figures**, in the report: the time from the press to the first menu in both battles, the median and longest seconds a turn, frames a second over a minute at 1x, the longest stand-still of Showdown's page during each start, the browser's memory at its highest, and the sound's counts in the frame and, over the same time, in the tab.
- **It fails by name** on a pick the log lacks or shows otherwise, a line of the frame that names a tab, in a double a move that did not hit the foe or a Tera that did not happen, a Mega Evolution, Z-Move or Dynamax the log lacks, a second load of the frame, a page error, a request off the run's servers, Showdown's info box over the game at a menu, a game that stops, and a way back that does not show the scene. With `--https` it also fails when the frame is no secure context or has no sound.
- **The sound** fails the run on silence, an overrun of the ring, or a written rate off 1x. Dry spells are counted and fail nothing, since a loaded machine has them. A browser whose audio context does not run, after a click too, has no sound output: the check then reads OPEN. Firefox needs a sound output on the machine for the verdict.

`--https` puts the runs' proxy (`scripts/live-https-proxy.ts`) in front of Showdown's client and the page server, with a certificate made at each start. Your window and the page are then https addresses, and your friend's window stays on http.

The report names each check as passed, missed or open, and `--frames` gets it as `report.txt` beside the pictures. The pictures show the game, so they stay out of the repository.

Four whole runs on the build machine, each with two battles in the room and one in the tab. They ran before the frame learned to clear the lead's buttons in a low window. "Frames" are frames a second and "sound" is the written share of the mixer's rate, both over a minute at 1x. The runs over http used an address of the machine itself, where a page has its sound. The figures of the room in this section come from the picture at Showdown's own size: no run has measured the larger one.

| Browser, client, address | First menu, 1st and 2nd battle | Frames in the room, in the tab | Sound in the room, in the tab | Dry spells | Browser's memory | Result              |
| ------------------------ | ------------------------------ | ------------------------------ | ----------------------------- | ---------- | ---------------- | ------------------- |
| Chromium, new, https     | 40.8 s, 25.9 s                 | 59.7, 59.7                     | 1.000, 1.000                  | 21, 19     | 1674 MB          | passed              |
| Firefox, old, http       | 37.0 s, 22.3 s                 | 55.4, 59.5                     | 0.927, 0.996                  | 72, 49     | 2150 MB          | sound's rate missed |
| Firefox, old, http       | 32.8 s, 30.2 s                 | 48.1, 59.4                     | 0.806, 0.994                  | 101, 16    | 2013 MB          | sound's rate missed |
| Firefox, old, http       | 28.5 s, 20.1 s                 | 59.7, 59.8                     | 1.000, 1.000                  | 26, 39     | 2094 MB          | passed              |

In the room one thread plays, draws and takes the messages, so it needs more of one core than the tab's worker does: 0.6 to 0.8 of a core of the build machine against 0.45 to 0.5. These shares come from the last run alone. The two slow runs have no such measurement; a machine busy with other programs is their likely cause. With a core free the room holds the same pace as the tab.

Four runs of #252 on the build machine:

- Champions VGC in the battle room, Firefox, old client, http: passed. First menus after 36.6 s and 30.2 s, a median of 72.0 s a turn, a Mega Evolution by the keys.
- Champions VGC in the battle room, Chromium, new client, https: passed. First menus after 35.7 s and 30.9 s, a median of 68.5 s a turn, a Mega Evolution by the keys.
- National Dex in the battle room, Chromium, new client, http: passed. First menus after 23.3 s and 17.3 s, a median of 25.8 s a turn, a Z-Move by the keys.
- National Dex Doubles in the page's own tab, Chromium, old client: passed. 19 turns and 46 menus to the end, a median of 61.2 s a turn, a Mega Evolution, a Terastallization and a Z-Move by the keys.

The three in the room played at 59.7 frames a second over a minute at 1x, in the room and in the tab, with the sound at 1.000 of the mixer's rate.

### `node scripts/wasm-run-choose.ts <run> --out <dir>`

Plays a recorded battle live, with a stand-in request at each cut (`docs/wasm-spike.md`). It shares the frame limit and the stall watch with `wasm:live`. The Gen 9 OU replay `smogtours-gen9ou-886489` gave 52 menus and reached END at frame 64,681 of the at most 108,000 its menus allow, in 146 s.

### What the runs do not compare or cover

- The status and maximum HP of fainted Pokémon, the form of a foe that fainted after it Mega Evolved or burst, and the parties after the last menu (`wasm:live`).
- A foe's heal on the bench, which no log line tells: the runs hold the game to what the log last showed.
- The source of your benched Pokémon's HP and status: the page corrects them from the request before the module's judge reads the game, so the judge cannot tell that correction from the translation's own values. The specs of `src/gen3/` check each correction in their pinned battles.
- The parties and the four Pokémon on the field: `wasm:live` compares both parties and the four positions at every menu. `live:emerald --room --whole` compares both parties at every menu and no positions, and the other runs of `live:emerald` compare neither.
- The audio worklet's fetch: the browser's request list does not show a worklet's file.
- Showdown's own refusal of a pick, which only `wasm:live` meets.
- The silent sound above, which the run exempts.
- Violentmonkey itself: the runs use a stand-in for the script manager.

## The evidence

The first two runs of `live:emerald` were made before the stop on a refused part. The later runs and the browser tests ran after it.

| Criterion of #194                                                                 | Shown by                                                                                                                                                                                        |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. A Gen 9 OU practice battle with two sample teams; Practice Foe takes one       | Specs that run both teams through `@pkmn/sim`'s validator and the pinned server's, Practice Foe's specs, and `e2e/live-practice.spec.ts` with the old client in Gen 9 OU: 61 turns, 70 presses. |
| 2. A simulated whole battle in the module, with both parties checked at each menu | `npm run wasm:live`, seeds 86 and 35, and the dry spec that pins each scene for both seeds.                                                                                                     |
| 3. A run through the add-on that fails on any request off the machine             | `npm run live:emerald`, seed 7 once and seed 5 three times, the last with the new client, 0 requests off the pages' origins.                                                                    |
| 4. The documents                                                                  | This document, `docs/plan.md` (roadmap 7), `GLOSSARY.md`.                                                                                                                                       |
| 5. The user's check                                                               | One Gen 9 OU battle against a friend is still to be played.                                                                                                                                     |

#### `--whole`

With `--room --whole` the run plays one battle to its end, both sides picking at random: yours by the game's keys, your friend's by commands of its own window. Nobody forfeits. It takes Gen 9 OU, Doubles OU and the random formats, on either client, and has 150 minutes by default. It fails when the server's log names no winner, when the page's line or the game's outcome names another, and on a pick the log shows otherwise.

At each menu, both of a double's, the page reads both parties from the game in the frame in which the menu opens and hands them out as `irvEmeraldLive.parties()`: species, level, HP, maximum HP and status by party slot (#261). The run compares your side with the menu's request, the bench included, and the foe's side with your friend's latest request, its bench with the log, by the rule of `wasm:live`. It fails on a difference and on a menu it did not compare, and the report's check `parties` counts the menus and the Pokémon. It also holds each menu's request against the party the game got at the start, and each pick against Showdown's log. A switch under a disguise names the copied Pokémon in the log, so no line can show that pick. The run counts such picks and fails when more than half are of that kind. In Gen 8 your keys switch Dynamax on with the first move pick that has it on offer. The run fails when the game picked no Dynamax, or when the log of that turn lacks the one it picked.

The first whole Random Battle in the room, before the run compared the game's parties, in Firefox with the old client, took 36 turns and 39 menus, with 22.8 s from the press to the first menu and a median of 26.5 s a turn. The browser held at most 1,700 MB.
