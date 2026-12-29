# Wave 12: Random Battles in the battle room, and the top screen alone

Wave 11's gate set the course: Random Battles in the battle room, Gen 9's first, then Gen 8's with Dynamax (`wave12-cut` a), all three bundles of leftovers as issues (`w12-fixes` a), and the room's log and the kept game file as built (`room-log` a, `keep-file` a). `room-place` got no choice and this note: "Can't we have it window size dependent? I like the widescreen option. I would also maybe just show the top screen and keep the other options from Showdown, that might be the best option actually". The user also named the Gen 5 display the most influential point, so the wave began there (W12-1). It ran from 25. to 27.12.2026. Stages 1 to 3 reach `master` by one pull request (#263), #262 by its own:

| Stage | Lane | Issue      | Pull request | Head     | Merge    | Merged            |
| ----- | ---- | ---------- | ------------ | -------- | -------- | ----------------- |
| S1    | a    | #257       | #263         | 3c8f6de1 | 3aa20263 | 27.12.2026, 11:16 |
| S1    | b    | #258       | (the same)   |          |          |                   |
| S2    | a    | #260       | (the same)   |          |          |                   |
| S2    | b    | #259, #261 | (the same)   |          |          |                   |
| S3    | b    | #260       | (the same)   |          |          |                   |
| S4    | a    | #262       | #264         | 99b07da5 | 67cc5604 | 27.12.2026, 13:47 |

Departures from the plan:

- AGENTS.md has a pull request for each stage. Stages 1 and 2 share one, since the documents of #258 were written with #259's and one round of checks and one add-on install covers both (W12-68).
- #261 was built on #259's branch and goes to `master` with it (W12-27).
- Stage 1 took all of Black 2's part of #260 (W12-51). Emerald's catch-up, #260's last step, followed on a branch of its own and into the same pull request (W12-71, W12-78).

The working files sit under `.waves/12/` (gitignored); this booking keeps what lasts.

## Goal

Live play in the battle room for the formats most people play there, and a Black 2 that fits Showdown's page. Beside them, the leftovers of wave 11: the reload of the tab and its neighbours (#260), Emerald's live play (#261) and Black 2's (#262).

## Delivered

### Black 2's top screen over Showdown's scene (#257)

- In the battle room Black 2 opens with its top screen alone, as large as Showdown's scene, and you pick on Showdown's own buttons below.
- One button brings both screens and the touch menu back, beside each other or stacked, by the window's shape or your choice. The browser remembers it. Where Showdown draws its buttons into the scene, both screens open first.
- The full screen button works. The emulator had asked the browser to leave full screen at each change of its layout (W12-36).

### Gen 9 Random Battles in Emerald (#258)

- Random Battle, Unrated Random Battle, Random Battle (Blitz) and Random Doubles Battle get "Play in Emerald".
- With no Team Preview, the game meets the other team one Pokémon at a time, as you do.
- Your own Zoroark plays with its disguise. Stream version 20.

### Gen 8 Random Battle with Dynamax (#259)

- The move menu offers Dynamax when Showdown does, names the Max Moves and shows the doubled HP. PP follow Showdown's numbers for Gen 8.
- Gigantamax forms show, in replays too.
- A Pokémon that changed its forme in battle stands on the bench in its own forme again.

### A reload, a Cancel and the start (#260)

- After a reload of the Showdown tab you press the button again and the game catches up: Black 2 under a cover, Emerald out of sight and in silence. You pick on Showdown's buttons meanwhile. Where the log leaves open how your team started, the page names the Pokémon that is the reason and stops.
- After a Cancel the page says where to pick again. A click on another move replaces a pick made in the game.
- The lead's buttons stay free until the game has something to show. A renamed room keeps its game, and a forfeit at Team Preview leaves "Close the game".

### The bench, the last places and the balls (#261)

- The party list shows the HP and status of a benched Pokémon that healed with no line in the log.
- With two places to fill and one Pokémon left, Z leaves the left place empty, so you choose the place.
- A replay of a battle with four of six shows four balls a side at the start.

### Black 2's live play (#262)

- Transform and Imposter play by the game's own command, so the Pokémon takes its target's picture, in live play and in replays.
- A Choice lock holds after Magic Room, and a Pokémon with no PP left gets Struggle. A late tab keeps a copied Ditto's Transform.
- The first menu closes by time, not by keys. A message the page cannot read ends the game's part with a sentence.

The add-on needs one new install: an older one offers no button for Random Battles and none after a reload.

## Issues that stay open

- #247 and #248: the user's own battle in the room, in Black 2 and in Emerald. Nobody has played this wave's views against a person. #248 also waits for the sound over https on the user's computer.
- #178, #185 and #194: the user's own battle, as at wave 11's gate.

The checks `try-room-black2`, `try-room-emerald` and `tryout-public` had no answer at the start of this wave, and none had arrived by 27.12.2026, 11:23. The user's battles of 27. and 28.12.2026 settled them (see "Gate").

## Open questions

On the review page: `reload-by-itself` and the checks `try-room-black2`, `try-room-emerald` and `tryout-public`. `wave13-cut` and `w13-fixes` join them at the gate. As built, the player presses the button again after a reload (W12-26).

The page shows pictures of a Random Battle, a Dynamax and a reload, and at the gate those of a copied Pokémon. It says that the add-on now tells the game's page which request a Cancel answered, a number: the user's yes of 24.12.2026 covered the pick and the Cancel (W12-46).

## Evidence

`npm run check` on the build machine on 820aa18a was green, CI too: 965 files, 13,614 specs passed and 37 skipped, statements 97.2 %, branches 94.27 %, lines 98.04 % (W12-96). That state lacks #262. On 1b67d02f 13,617 passed, 37 skipped and one failed by time alone, 5.35 s where Vitest gives 5 (W12-112). On 3c8f6de1, the head for #257 to #261, both were green: 965 files, 13,618 passed, 37 skipped, statements 97.2 %, branches 94.27 %, lines 98.04 % (W12-116). On 7776c52e, #262's code with this booking, both were green: 970 files, 13,196 passed, 497 skipped, statements 97.16 %, branches 94.2 %, lines 98.02 %. That worktree has no Emerald source tree, so 44 files skipped specs; run again with the tree they passed, 458 of the 497 among them, and 39 skip on the build machine either way (W12-129, W12-130). Browser tests, ROM tests, module and emulator runs ran on the build machine alone. CI does not run the browser tests, so three specs of the battle room had been red since wave 11 without notice (W12-7).

Game builds of Emerald: 691 ROM tests green for #258 (W12-15), 705 of 708 for #259: 2 expected failures and one test of ours that was wrong and was rewritten (W12-37), 711 of 713 for #261 with 2 expected failures (W12-70). Five tests fail without #259's C (W12-37) and four without #261's (W12-64). 21 streams of our own drew the same frames as the build before. Of eight frozen replays four did too; the four of battles with four of six differ in the intro's row of balls alone (W12-70).

Browser specs in Chromium and Firefox: 133, 42, 3, 3 and 1 passed with no failure on 4438defb, the merged state of #257 to #261 without the last fixes (W12-81). An https case at `localhost` that had failed passes now; its cause was never found. The full run on 820aa18a: 337 passed, 1 skipped, 1 failed in 1.7 h. The failure was a click that got lost in Showdown's own prompt for a name; the tests press Enter there now, and the test passed in both browsers since (W12-105, W12-107, W12-108). The specs of the last fixes: 52 passed, 2 failed, one new spec in each browser that waited for the wrong line (W12-108). Corrected, it and the other changed one passed twice in each browser on 3c8f6de1 (W12-115).

### #257

- The real Black 2 in the room, Chromium with the new client: 39 checks, 0 missed, both parties equal at 5 of 5 menus (W12-8). All views at a menu and in a turn, 0 missed; the first turn plays 0.7 s after the second pick (W12-17), seven seconds late before.
- A whole battle: Firefox with the old client passed 22 of 23 checks (W12-24), Chromium with the new one 22 of 23 with 7 of 7 menus' parties equal (W12-28). Both missed full screen. With the fix Chromium passed all, full screen among them (W12-48); Firefox passed full screen (W12-49) and left one check without an occasion (W12-50).
- Both screens in the room: every check, parties equal at 3 of 3 menus, the first menu 106 s after the press, a second battle that opens stacked (W12-92).
- A double in the room: every check, parties equal at 4 of 4 menus, the first menu 224 s after the press and a turn 219 and 227 s on the loaded build machine (W12-84).

### #258

- In Node: 100 singles and 100 doubles, 34,278 members compared, 118 differences, each a silent bench heal that #261 then closed (W12-5). With an own Zoroark, 320 battles and 649 fronts under a disguise, no difference but 183 bench heals (W12-10).
- All seventeen live setups passed in the module, with species, HP, status and level of each slot equal to Showdown's requests at each menu (W12-22).
- Whole Random Battles in the room: Firefox 36 turns, 39 menus (W12-29) and Chromium 25 turns, 30 menus (W12-57), every check passed. A double in Chromium passed 40 checks and missed one: the script judged four picks missing that stand in the log in the run's own pictures (W12-45). On the final state one more in Firefox: 22 turns, 29 menus, every check (W12-118).
- In a tab of its own on the final state: a Random Battle of 37 turns and a Gen 9 OU battle of 72, each to its end with every pick sent and one winner in the log, the page and the game (W12-119, W12-120).

### #259

- 290 Gen 8 Random Battles in Node: 83 bench heals and one Max Move name as the only differences (W12-21).
- Four battles in the module, parties equal at 32, 37, 27 and 34 menus, with a Dynamax and Gigantamax of each side (W12-54).
- In the room: Firefox, old client, 18 turns and 23 menus, every check, median 33.5 s a turn (W12-67). Chromium, new client, 33 turns and 38 menus, median 33.0 s (W12-69). That run missed one check, the parties: a changed forme stayed on the bench. Fixed, and a module run of 46 turns and 55 menus shows the forme back (W12-73, W12-85).

### #260

- The catch-up with the real Black 2: battles cut at turn 6, 5 and 8 had equal parties; the turn stood 169, 205 and 160 s after the emulator's start (W12-53).
- A reload in Black 2's room, Firefox at turn 4: the game stood at turn 5 after 124 s, parties equal at the three menus after it (W12-65). A double in Chromium at turn 3: turn 4 after 186 s, parties equal at 8 of 8 menus (W12-94). The run's one miss was its judge's, on a Zoroark under another's name.
- Emerald's catch-up in the module: a Gen 9 battle with an own Zoroark in disguise and a Gen 8 one in a Dynamax, parties equal at all 60 menus (W12-83). In 150 battles in Node the caught-up game equalled one that played along, but for the PP of a locked move at the first menu (W12-78).
- A reload in Emerald's room: Firefox 10.2 s after the press (W12-87), Chromium 5.5 s (W12-91), a double in Chromium 9.7 s (W12-99). Parties equal and picks on Showdown's buttons counted in each. The bar had no line during the catch-up in these runs; that was found after (W12-98) and fixed (W12-101). A run on 3c8f6de1 shows the line, and the game stood 7.1 s after the press (W12-117).
- A test player in Black 2 (nine turns, 134 pictures): 0 broken, 2 wrong texts; parties right at all 11 menus; five catch-ups of 95 to 111 s, once 182 s (W12-86). In Emerald (eight battles, 171 pictures): 1 broken, 1 wrong text; parties right at all 18 menus, reloads of 9.3 to 14.3 s (W12-98). The fixes are in (W12-90, W12-101).
- A second session in Emerald on the fixed state (seven battles in both clients, 202 pictures): 0 broken, 0 wrong texts, 1 looks off, 4 questions. All 19 turn checks passed and the party equalled Showdown's request at all 36 menus. It covered what the first had missed: an own Zoroark before, at and after the end of its disguise and after a reload, two empty places with one Pokémon left, a file picked two turns late, Firefox and the old client (W12-109).

### #261

- Seven live setups in the module passed, parties and positions equal at every menu, and the empty left place picked by keys (W12-75).
- The random battles of the specs need no excuse for a heal any more (W12-30). 24 of 24 custom battles with mixed levels and a foe's Zoroark reach their end; all 24 stopped before (W12-34).

### #262

- A probe in the real game: the first menu closes in 1.5 s and 2.6 s in place of about 7 s, and a reload in a double stood after 103 s (W12-88).
- An independent review found no fault that stops the merge; its two findings on PP are fixed (W12-103, W12-104).
- The browser specs of the changed parts on a82d6885: 30 passed in Chromium and Firefox (W12-122).
- The copied Pokémon in the real game on a82d6885: 35 turns, 20 scenes, 0 misses, parties, moves and copies right at 34 of 34 menus. Ditto and Mew take the target's picture, a Pokémon that leaves the field gets its own back, the Choice lock refuses after Magic Room, and a Pokémon with no PP left goes to Struggle (W12-123).
- Both screens in the room on a82d6885: every check but turn 1's start, 3.3 s against a limit of 3 s (W12-124). The repeat on e0341375 counts the game's frames and passed every check: turn 1 ran 29 frames after the second pick, 1.8 s, and a second battle opened stacked (W12-128).
- A double in the room, reloaded at turn 3, on a82d6885: every check. The first menu stood 120 s after the press, and after the reload the game stood at turn 4 120 s after the second press, with parties equal at 8 of 8 menus (W12-125). The run does not show what the shorter close saves, since the machine was about twice as fast as in the run before; the probe does (W12-88).
- A replay made for it, with six jumps over Transform and Imposter in the real game: 0 off, and the Pokémon in front looked right in the frames of each jump, copied and back again (W12-126).

Independent reviews of #257 to #262 had their findings worked in or named under Rests.

## Decided without the user

Each entry gives the scene, the choice and what a reversal costs.

### The battle room's views (#257)

- The note on `room-place` named no option. (a) The top screen over the scene with Showdown's buttons below, and one control for both screens; (b) both screens beside each other as the default; (c) as built, the layout by the window alone. Chosen a, which the user called "the best option actually". Reversal: one value (W12-2).
- With both screens, the window's shape decides: beside each other if wider than 4:3, else stacked. The plan's rule by height would have hidden the widescreen picture from the user. Reversal: one number (W12-3).
- A run whose battle gave one check no occasion was not repeated. Reversal: 30 minutes of the machine (W12-50).

### Random Battles (#258, #259)

- A foe's Pokémon enters the game by an instruction of its own when Showdown shows it. The own Zoroark stands in its own place under the game's Illusion. Four Gen 9 formats play (W12-4).
- The summary's max PP comes from Showdown by one more line of upstream code. Reversal: drop the patch. A Gigantamax shows its own form in replays too. Reversal: two calls. BDSP Random Battle stays out (W12-16). A far Gengar or Garbodor gets its shadow back after Gigantamax, which the game's own script leaves out. Reversal: one call (W12-23).
- Toxtricity (Amped) takes its Gigantamax form; the other choice was to record it as a gap. Reversal: one row (W12-43).

### Reload, Cancel and the start (#260)

- After a reload the player presses the button again, since nothing reaches the frame before a press. Reversal: one stored value, a note in ADR 0012 and an add-on install. The frame keeps the own team's first request while the tab lives. Reversal: one module, and no catch-up with an own Zoroark (W12-26).
- A click into the empty chat between the press and the page's answer loses the keys to the game. With text in the chat the chat keeps them. Reversal: one condition (W12-32).
- The add-on tells the page which request a Cancel answered. Reversal: one field (W12-38).
- A page that begins at turn 1 and gets its game file turns later goes to the newest turn, in both games. Copied moves in a rebuilt start make the page give up. Reversal: one condition each (W12-55, W12-78).
- The button stands under the turn number, where a line of weather can come under it until the press. Reversal: one place (W12-66).
- In a tab of its own, after a Cancel and a reload of the Showdown tab, the page names the wrong reason and opens the menu again. A sentence of its own costs one more state (W12-90).
- After a pick made in the game Showdown's new client draws no Cancel. No button of ours: a click on another move does it with one press less. Reversal: a button that sends `/undo` (W12-98). The line stays "Sent to Showdown. Waiting for the other player." (W12-101).
- Emerald's sound specs of the battle room hold no real audio; `live-room-emerald-play` and the module's runs do. Reversal: one spec (W12-42).

- With two places to fill the right list says "Z goes back to the left place", without the name of a fainted Pokémon, and a page in its own tab says "Pick again in your Showdown tab" after a Cancel. Reversal: two strings (W12-109).

### The bench and the last places (#261)

- The bench's HP comes from Showdown's request by two instructions the game has. Reversal: one call and one module. B at the first list sends the last Pokémon to the right place. Reversal: one condition. Two known limits of Zoroark came along (W12-27).
- The module's judge does not tell the page's correction of the bench from the translation's own numbers; the specs hold that rule. Reversal: a mark in the stream (W12-58, W12-61).
- A foe's Zoroark that leads under a disguise in a custom game with mixed levels leaves the copied member at its level. Named, not built. Reversal: one instruction (W12-61).

### Black 2 (#262)

- The first menu closes by time in every view. Reversal: one commit. A message the page cannot read ends the game's part (W12-60).
- Every battle now looks for the game's client at its first menu, and live play stops where it is not found. It was found in every run. Reversal: look only where a menu has to close (W12-95).
- Ditto's own move comes from the library's rule, not from the add-on. Struggle writes 0 PP on the last picked move alone. A lock may stand on any move picked since the send-in. In a custom game a Ditto with other moves gets Transform alone where no preview came (W12-97).
- A lead whose Imposter failed on Showdown gets no ability in the party. A foe's Pressure is not counted in a copied move's PP. Reversal: one condition each (W12-100).
- Struggle by Taunt, Gravity, Heal Block or Imprison shows the last picked move without PP. Replays of older generations whose Transform Gen 5 refuses show the target's own species. Reversal: a rule for each (W12-103).

### The checks

- One whole battle took a spec past Vitest's 5 s. (a) One limit of 30 s for every spec; (b) a limit for that file alone. Chosen a, since about twenty specs stand at 3 to 5 s on the build machine; a spec that hangs now fails 25 s later. Reversal: one line (W12-112).
- The room run's limit for turn 1's start was 3 s, and with both screens it measured 3.3 s on a loaded machine, without counting frames. (a) Count the game's frames, at most 90; (b) repeat the run until the machine is quiet. Chosen a, since the keys that closed the menu before took 426 frames and more, so the limit still catches them. A stalled emulator would pass, and only the printed seconds show it. Reversal: one constant (W12-124, W12-127).

## Gate

State on 27.12.2026: the wave's six issues are built. #257 to #261 are merged, and #262 closes with the pull request that carries this booking. #247 and #248 stay open for the user's own battles.

On the review page at the gate:

1. `wave13-cut`: what wave 13 builds. (a) Random Battles in Black 2: Gen 5's Random Battle in the battle room, against a foe whose team the game learns one Pokémon at a time. Black 2 has played a replay of one since wave 10; live play refuses the format, since it waits for Team Preview. It starts with a plan, since nobody has tried yet how the game takes a foe's Pokémon that was not there at the start. (b) The viewer goes online on a subdomain (#62, #145, #79), with live play and the add-on left out. (c) More of Emerald: Monotype Random Battle, Baby Random Battle and Gen 8's BDSP Random Battle (W12-4, W12-16), and Gen 6 and 7 with Team Preview, for challenges in those formats. (d) The leftovers alone. Recommended: a, since the user called the Gen 5 display the most influential point.
2. `w13-fixes`: the leftovers as three issues (below). (a) all three, (b) some, by the note, (c) none now. Recommended: a, in the lane beside the course.
3. `reload-by-itself`: whether the game comes back after a reload with no press. (a) the button stays, (b) both games come back by themselves, (c) Emerald alone. Recommended: a.
4. `try-room-black2`, `try-room-emerald` and `tryout-public`: the user's own battles (#247, #185, #248, #194, #178).

The bundles of `w13-fixes`, three issue proposals:

- The battle room: after a reload with a pick of your own standing the game says so; the bar shows its whole text in a narrow window, and that Black 2 catches up under 600 px; the frame lies over none of Showdown's buttons while a window grows; "Not shown in the game" starts without the lines about the format.
- Emerald: the PP of a benched Pokémon and of a locked move after a catch-up; a Pokémon that fainted in a forme of the battle; Transform onto a Gigantamax; the black picture some time after a battle's end in a tab of its own, which needs a diagnosis first; the two false misses that its runs' scripts can give.
- Black 2: a foe's Ditto that comes in a second time; the menu's words where Taunt leaves a Choice holder one move; the last picked move that shows 0 PP under Taunt and its like; a picture of Transform in a double.

The answers of 27. and 28.12.2026:

- `wave13-cut` a: Random Battles in Black 2, with a plan first.
- `w13-fixes` a: all three bundles become issues.
- `reload-by-itself` a: the button stays after a reload.
- `try-room-emerald` a: Emerald played the user's battle to its end. The note: "When I pick a move in Gen 3 ingame and it ko's something, it doesn't render. It gets put into the logs and waits for the next Pokémon to be sent out, only then the animations play. This is broken behavior. Same with Volt Switch."
- `try-room-black2` a: Black 2 played the user's battle to its end. The note: "In Gen 5 an attack gets played ko's a Pokémon and the game waits for the opponent to send something out again, a message that waiting for the opponent to pick the next switchin would be good. What I'd here want to focus on next is performance upgrades (right now it's laggy) and background switching. (+ rendering the battle bigger)"
- `tryout-public` a: Black 2 played the user's side on the public Showdown to the end.

So #247, #185, #178 and #194 close. #248 stays open, since no answer names Emerald's sound. The two notes put the late KO in Emerald and the speed of Black 2 at the front of wave 13. "Background switching" reads two ways, the scenery behind the battle or a game that runs on in a tab in the background, and goes back to the user.

## Rests

Black 2:

- A reload late in a battle takes minutes, since the game skips from turn to turn; the runs measured about 1.5 to 3 (W12-86, W12-94).
- When a low window grows, or right after the press there, the frame covers Showdown's buttons for up to half a second. In a window under about 600 px nothing says that Black 2 catches up; that needs the add-on (W12-86).
- "Not shown in the game" counts lines about the format from turn 1 (W12-86, W12-98).
- A Zoroark nicknamed like the member it copies shows undisguised, and the list says so (W12-34).
- A foe's Ditto that comes in a second time likely opens a pop-up without an ability name (W12-100).
- In a replay of Gen 1 to 4 a Transform onto a target behind a doll, and in Gen 1 onto a transformed one, shows the target's own species. "Not shown in the game" does not name it (W12-100, W12-103).
- With Struggle by Taunt, Gravity, Heal Block or Imprison the last picked move shows 0 PP (W12-103).
- A lead whose Imposter failed on Showdown shows no ability in the party (W12-100).
- Where Taunt leaves one move open that a Choice holder used before, the menu says the lock's words until the next open menu (W12-60).
- A transformed foe's Imprison keeps the game's usual words, and a Pokémon other than Ditto with Imposter in a custom game may lack its own moves after a late join (W12-60).

Emerald:

- After a catch-up the party list shows the full PP of a benched Pokémon until it comes in, and a locked move shows 1 of 1 PP at the first menu (W12-78).
- A Pokémon that fainted in a forme of the battle keeps that picture in the party list, and one revived shows it until it comes in (W12-73).
- A Morpeko that Terastallized in its Hangry forme, fainted and came back by Revival Blessing shows the wrong picture (W12-5, W12-27).
- A Zoroark's faint cry under a disguise is its own, and a forme change under a disguise is not handled (W12-9).
- The move Transform onto a Gigantamax draws the copy as the Gigantamax form at normal size (W12-43).
- A custom game with mixed levels can show a member at the level of the Zoroark that copied it (W12-61).
- Triples, multi battles and other random formats get no button.

The add-on and the page:

- A catch-up in either game can stop with a sentence: without the kept first request the log hides the start in 18 of 150 battles (W12-78), and from Gen 8 on a member without an item that a contact move met is enough (W12-63).
- A Cancel in Showdown's new client is missing after a pick made in the game (W12-98).
- After a reload with a pick of your own standing, the game asks again without saying so (W12-98, W12-109).
- In the new client's 640 px window the bar has 61 px for its text and cuts it; from 700 px up it shows whole (W12-109).
- After a chat line typed during a turn, the chat keeps the keys until a click on the game (W12-98).
- Each press after a reload writes a "left" and a "joined" line into the battle's log, which the foe sees too (W12-86).

The runs:

- No run of Emerald's live page in a tab of its own plays Gen 8; the room loads the same page (W12-43).
- A whole run that picks Sylveon's Hyper Voice with Pixilate shows a false miss (W12-43).
- A disguise that comes and goes between two menus could show as a false miss in the room run (W12-47).
- No run has a picture of a benched Pokémon that healed (W12-75), nor of Transform in a double (W12-102).
- In a tab of its own Emerald's picture is black some time after a battle's end; nobody traced it (W12-109).

## Notes

- A check that reads a hidden element passes. The runs now read only the lines a player sees (W12-98, W12-101).
- Browser tests do not run in CI, so a red spec can stand for days (W12-7). Run them when a step changes what they read.
- A run's script can fail a right game: most misses in the real runs were the script's own (W12-45, W12-72, W12-89, W12-94). Read the pictures before the code.
- After a change by hand to a frozen copy, open its page once before the queue starts. A replay laid into one without its list of examples stopped the page and cost nine tests (W12-110).
- The stream is at version 20: another checkout needs a ROM and module build.
