# Newer formats in Black 2: the spike on borrowed slots (#169)

Black 2 plays replays of Gen 1 to 5 and refuses a newer one. The backend stops on a battle outside `PLAYED_GENS` (`src/gen5/backend/replay.ts`), on any species, move or ability that @pkmn's Gen 5 data lacks (`src/gen5/backend/names.ts`), and on an item event that names an item Gen 5 lacks. A held item that Gen 5 lacks leaves its Pokémon holding none, with an `item` fallback (`src/gen5/backend/ruled-set.ts`). A borrowed slot would show a newer Pokémon, move, ability or item in the place of one the replay does not use (`GLOSSARY.md`, "Borrowed slot"). #169 tried that in wave 8, lane a of stage 9, on 9 and 10 December 2026, in two steps: a probe in Black 2 (USA) from the user's dump, and a count over 20 public Gen 6 to 9 OU replays. This document gives the next gate the results and its options.

## Verdict

Each of the four kinds shows on one route at least. The probe tried two routes. Route R writes the emulator's copy of the cartridge in memory, and route M writes main RAM alone, as the backend does today.

| Kind              | Route R, the cartridge copy                                                                                    | Route M, main RAM alone                                              |
| ----------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Pokémon (picture) | Shows: our test pattern stands in the borrowed Pokémon's place, in our colours, moving with its idle animation | Shows the shape: the pattern stands in the borrowed species' colours |
| Pokémon (name)    | Shows: the party nickname, in the box and in every line                                                        | Shows, the same way                                                  |
| Ability           | Shows, from the renamed ability names                                                                          | Shows, drawn into the pop-up's bitmap                                |
| Move              | Does not show: the "used" line comes from a file the probe left as it was                                      | Shows, through #118's overwrite of the text box line                 |
| Item              | Shows, from the renamed item names                                                                             | Shows, through the same overwrite, with a wait of up to 900 frames   |

Gen 5 content covers 0 of the 20 replays. 14 of them hold a Mega Evolution, a Z-Move or a Terastallization, and Black 2 has no look for any of the three. No borrowed slot gives them one.

## What Black 2 reads where

Names:

- **A Pokémon's name.** The box and every line show the party nickname: `SetMonNickname` in `btl_string.c`, through `loadPokemonNicknameToStrbuf` in `wordset.c`. The direct entry writes the nickname into the sealed party today, so a newer name needs nothing new up to the nickname's room.
- **Item and ability names.** `loadItemNameToStrbuf` and `loadAbilityNameToStrbuf` call `GFL_WordSetLoadMsg`. It opens the name file, reads the one line from the cartridge, decodes it and closes the file (`wordset.c`, `msgdata.c`). No name sits in main RAM before the game formats its line.
- **A move's line.** `BtlString_FormatMoveMsg` reads a whole line per move from the battle's move message file, the move's name inside the text, and reads it from the cartridge at each use too. The move name file never reaches the "used" line.
- **The text box.** The client formats a line into the view core's string buffer and streams it into the window from the next frame on. #118's arm, wait and page put a line of ours in place of any line the client formats there (`docs/gen5-backend.md`, "Lines of ours in the text box").
- **The ability pop-up.** `BtlvScuAbilityWin_StartShow` draws the Pokémon's name and the ability's into the pop-up's bitmap in main RAM, in one call to `BtlvScuAbilityWin_DrawText` with the battle's small font (`smallFont`). The window slides in first. The game copies the bitmap to video memory at `BTLV_SCU_ABILITY_SHOW_SEQ_DRAW_TEXT`, after the slide, so the page has several frames to draw over it.

The picture:

- `LoadMCSSGraphicsData` in `mcss.c` reads a Pokémon's picture from the cartridge, packed with LZ, and unpacks its characters and palette into main RAM. It queues `MCSS_LoadTask` as a V-blank task, which copies the characters to texture memory in the V-blank's first lines and frees them. The battle's sprite system runs no task manager of its own (`btlv_mcss.c`).
- The probe watched that load. At each of the two opening send-ins it watched, a frame boundary fell between the unpack and the copy, and at that boundary the characters sat in main RAM. A third sprite, most likely a trainer's picture, loaded twice, and its second load showed no such boundary; no run named that sprite. The page reaches main RAM and no video memory (`docs/gen5-spike.md`, "The HP numbers (#119)").
- The cells, their animation and the sprite's bin file stay the borrowed species'. A picture of ours shows inside the borrowed species' cells alone, at the screen place of each cell's quad, and sways with that species' idle animation.
- The emulator's heap holds the cartridge image beside main RAM. The page's scan meets it and leaves it out (`src/gen5/main-ram.ts`). melonDS reads the cartridge from such a copy when the game asks for a file: the game showed what the probe wrote there after the boot.

## The probe

The scene: the test replay `gen5ou-2718717830` through the direct entry, then the moment script's hand turn (Darmanitan's Grass Knot on Politoed, Focus Blast missing, Leftovers healing Politoed). The far lead Darmanitan holds the borrowed slot. The probe gave it the nickname Kingambit and the ability Intimidate, so its pop-up opens at the start. It showed four names of one Gen 9 OU set: Kingambit, Kowtow Cleave in Grass Knot's line, Supreme Overlord in Intimidate's pop-up and Heavy-Duty Boots in the Leftovers line. The picture is a test pattern of ours, a magenta and cyan checker with a yellow diagonal and a black frame at each cell's edge. The probe used no sprite of anyone.

### Route R: the cartridge copy

- **Before the run.** A Node script read the dump. It walked the cartridge's file and name tables to the archives that `NARC_PATH_LIST` in `gfl_use.c` names, painted the pattern into Darmanitan's front picture through its quads, packed the picture in the same LZ kind and renamed the entries in the ability, item and move name files. Each changed member fit its place in the archive. A renamed name file fits once the probe cut each line the scene does not show to one character; a build would rename entries the replay does not use.
- **In the run.** While the direct entry waited at its park, the probe looked through the scan's five header hits and found two copies of the cartridge. It wrote the members into both and read them back, and both held them to the run's end. Which copy melonDS reads stays open.
- **On screen.** The pattern stood where Darmanitan stands and swayed with its idle animation. The pop-up read "Kingambit's" and "Supreme Overlord", and the Leftovers line read "Politoed restored a little HP using its Heavy-Duty Boots!". The move's line read "The foe's Kingambit used Grass Knot!": it comes from the move message file, which the probe left as it was.

### Route M: main RAM alone

- **The picture.** The probe followed the far sprite's load task frame by frame after its send-in, through the battle view's `sBtlvEffect` chain. At the one boundary where the characters sat in main RAM it wrote the painted sheet over them. The pattern showed, in Darmanitan's colours. A palette write at the same boundary changed nothing on screen. The cause stays open: the sprite keeps its own palette copy (`pltt`), made at the load before the write, or the blend uses another one.
- **The ability.** During the slide the probe restored the rows of the pop-up's second line from the side's base characters, then drew "Supreme Overlord" there with the small font's glyphs, read from pokebw2's glyph sheet at run time. The pop-up showed the name. A stripe the probe drew beside it to prove the reach did not show, cause not found.
- **The move.** #118's arm, wait and page put "The foe's Kingambit used Kowtow Cleave!" in Grass Knot's line.
- **The item.** The same overwrite put Heavy-Duty Boots in the Leftovers line. The held item's animation runs about 200 frames before its line, past `TEXT_LIMIT`'s 120, so the probe waited up to 900 frames.

### The runs

The probe ran four times, two runs a route with one retry each. The first run of route R stopped before the action menu: Intimidate's and Drizzle's pop-ups and the Attack drop made the opening longer than the probe's wait. The retry waited longer and ran to the end. The first run of route M missed the Leftovers line at `TEXT_LIMIT`, and the retry waited 900 frames and added the palette write. Every request of every run went to the local server. The frames stay on the build machine and on the private review page (ADR 0002), and the probe's scripts stay outside the tree.

## The count

`node scripts/gen5-newer.ts <folder>` reads every replay JSON in a folder and prints Markdown. For each replay it counts the newer species, moves, abilities and items and the newer species whose shown name passes the nickname room, and names the mechanics. Below that it lists each name by kind with the replays that hold it. The shown name is the one the log gives a Pokémon: its nickname, or its base species where the player gave none, so a forme such as Urshifu-Rapid-Strike shows as Urshifu. A Pokémon never sent in goes by its base species, as the backend's party writes it. It takes the names from @pkmn's Gen 5 data, needs `build/gen5/bw2.json` for the nickname room, fetches nothing and prints no number of pokebw2.

- **The pick.** The 5 newest public replays of each of `gen6ou`, `gen7ou`, `gen8ou` and `gen9ou` on the first page of Showdown's replay search, fetched on 9 December 2026 at one request a second, private and password replays and the repository's test replays skipped. Showdown dates each of the 20 to 9 December 2026, and each builds a battle script.
  - Gen 6 OU: `gen6ou-2726700031`, `gen6ou-2726708751`, `gen6ou-2726712036`, `gen6ou-2726714817`, `gen6ou-2726718183`.
  - Gen 7 OU: `gen7ou-2726740866`, `gen7ou-2726748234`, `gen7ou-2726750575`, `gen7ou-2726751766`, `gen7ou-2726756542`.
  - Gen 8 OU: `gen8ou-2726499883`, `gen8ou-2726644959`, `gen8ou-2726650976`, `gen8ou-2726750859`, `gen8ou-2726751115`.
  - Gen 9 OU: `gen9ou-2726739946`, `gen9ou-2726744198`, `gen9ou-2726744952`, `gen9ou-2726745592`, `gen9ou-2726751025`.
- **The share.** 0 of 20 replays hold Gen 5 content alone.

Replays of each format, of 5, that hold at least one newer name of a kind:

| Format   | Species | Moves | Abilities | Items | Mechanics           | Past the nickname room |
| -------- | ------- | ----- | --------- | ----- | ------------------- | ---------------------- |
| Gen 6 OU | 3       | 3     | 0         | 5     | 5 (Mega)            | 0                      |
| Gen 7 OU | 5       | 3     | 3         | 5     | 5 (Mega, one Z)     | 0                      |
| Gen 8 OU | 5       | 5     | 4         | 4     | 0 (OU bans Dynamax) | 3                      |
| Gen 9 OU | 5       | 5     | 4         | 4     | 4 (Tera)            | 5                      |

What the replays need most often:

- **Species.** Corviknight, Gholdengo, Great Tusk, Kartana, Magearna and Rillaboom, in 4 replays each; 44 newer species in all.
- **Moves.** Moonblast in 7 replays, Grassy Terrain in 4, Triple Axel in 3; 26 newer moves in all.
- **Abilities.** Beast Boost and Grassy Surge in 4 replays each, Supreme Overlord in 3; 9 newer abilities in all.
- **Items.** Heavy-Duty Boots and Metagrossite in 4 replays each, Booster Energy and Latiasite in 3. Mega Stones make 11 of the 15 newer items.
- **Mechanics.** Mega Evolution in 10 replays, Terastallization in 4, a Z-Move in 1.
- **Past the nickname room.** 7 newer species in 8 replays, Corviknight in 4 of them and Raging Bolt in 3. Two of the seven pass it under a nickname alone. The game shows each name cut short. A forme such as Slowking-Galar or Urshifu-Rapid-Strike shows under its base name, which fits.
- **Beyond the count.** The counter leaves out types (the Fairy type and Tera types), field effects (5 replays start a terrain and 2 a snow), Primal Reversion and Ultra Burst. Black 2 has neither field effect.

One replay, `gen8ou-2726644959`, holds nothing but newer names that fit their rooms.

## What a newer format needs

- **The backend.** It drops its generation refusal for a newer battle and looks each newer name up in a borrowed slot. A rule picks the slots for each replay: a species, move, ability or item of Gen 5 that neither party uses, and for a Pokémon a borrowed species whose cells hold the newer picture. A Mega form takes a slot of its own.
- **The pictures.** Front and back, for every newer Pokémon and every Mega form. The Gen 5-style sprites of newer Pokémon are Smogon's, and their use needs Smogon's permission; the user asks for it. Our test pattern proves the route and shows no Pokémon.
- **What stays the borrowed species'.** The cry, which plays. The stats and the types, which a replay's battle does not show. The cells and the idle animation.
- **Mechanics with no look.** Mega Evolution, Z-Moves, Dynamax, Terastallization, terrains and snow. Each would play as a printed line or go on the list "Not shown in the game".
- **Route R's work.** Code in the page that walks the cartridge's file table, unpacks and packs LZ and recodes name and message files at run time. The move message file's lines for each borrowed move. The copy melonDS reads.
- **Route M's work.** One write at one frame boundary per send-in of a borrowed Pokémon, a palette write that takes, the small font's glyphs for the pop-up, and the longer wait for an item's line.
- **The ADR question.** ADR 0007 says "Black 2/White 2 runs unmodified" and has the tool write into the game's memory. Route R writes the emulator's copy of the game image in memory. The dump on disk stays as it was, and the game reads changed files. Whether that counts as unmodified is the user's call at the gate; this spike changes no ADR.
- **Licences.** Smogon's terms govern its sprites. ADR 0002 keeps everything from the dump out of the tree. No sprite enters the tree either, so the page would fetch the pictures or build them at run time.

## Options for the gate

- **a) Borrowed slots through the cartridge copy, with Smogon's Gen 5-style sprites, after Smogon's permission.** The picture shows in its own colours, and the ability and item names show through renamed files. Cost: the move's line fails until a build renames the move message file's lines, the page needs a reader and a packer for the cartridge's files, the user rules on the ADR 0007 question, and nothing moves before Smogon answers. The 14 replays with a Mega, a Z-Move or a Tera keep those as lines or on the list, and each Mega needs a second picture.
- **b) Borrowed slots in main RAM alone.** Names show through the nickname, #118's overwrite and the pop-up's bitmap, and the picture's shape through a write at each send-in. Cost: the picture keeps the borrowed species' colours until the palette's place turns up, so without a fix the borrowed species' own picture stands in, listed as a fallback. Each send-in needs a write timed to one frame boundary. A picture of a newer Pokémon needs Smogon's permission here too. The 14 replays with a mechanic stay as in a).
- **c) Newer formats stay with Emerald, which plays them today, and a Gen 5 expansion (milestone 8) comes later.** Emerald plays Gen 6 to 9 with their Megas, Z-Moves, Dynamax and Terastallization in the game's own looks (milestone 3). Cost: Black 2 keeps refusing a newer replay until a Gen 5 expansion holds newer content, from Boundless Black 2's source once it is out or from our own work on pokebw2.

Recommendation: **c**. No borrowed slot gives the Mega, Z-Move or Tera that 14 of the 20 replays hold, while Emerald shows all three in the game's own looks today. Both routes leave a failure open, and on either a newer Pokémon's picture waits on Smogon's permission.

The gate of 11.12.2026 chose c (`borrowed-slots`). The ADR question needs no answer, and the rests below stay notes of the spike.

## Rests

- Route R's move line: rename each line of the move message file that names the borrowed move. Not tried.
- Route M's colours: the palette's place, `pltt` or the blended copy. Not found.
- Which of the two cartridge copies in the heap melonDS reads; the probe wrote both.
- The pop-up's stripe did not show, while the name drawn with the font did.
- The count leaves out types, terrains and snow as field effects, Primal Reversion, Ultra Burst and VGC formats.
- The counter reads species from the teams, Team Preview and the sheets alone. A forme change into a newer forme and a name in a dropped line stay out, and its output does not list what it leaves out.
- The command line's branches have no spec: a JSON that holds a list, and a folder with no replay.
