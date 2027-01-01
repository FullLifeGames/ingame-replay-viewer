# The jump to a turn

The viewer starts a replay at any of its turns (#217): the turn field with Go or Enter, Previous turn and Next turn, a link with `?turn=` or `?t=`, and "Watch from the other side", which keeps the turn. A turn of 0 is the beginning. The turn field takes a whole number up to the replay's last turn, and the browser answers any other number at the field. Previous turn rests at turn 0 and Next turn at the last turn; a step that comes to rest there while it holds the focus gives it to the field. A link with a turn past the end gets a line that names the last turn, as does Start on the viewer with such a number in the field. A press of Go or Enter with a number past the end also puts that line on the status line, since the browser's answer goes away and the line stays. With a turn that is no whole number, or a negative one, in the field, Start starts nothing: the browser answers at the field, which keeps its text. A second press of Previous turn or Next turn while a press waits counts from the turn that press goes to; past the last turn it does nothing, and Next turn rests. The emulator page has no jump, because mGBA gives the page no way to read the turn.

Black 2's page jumps too (#223). The sections up to "Black 2" are Emerald's.

## How it works

The page builds a second instruction stream from the bytes of the whole replay's stream (`src/gen3/jump/`). Its trainers, parties and every instruction from turn N on are those of the whole stream. The instructions before turn N give way to a catch-up, which sets the state of the battle at that turn:

- the intro, the held items, the maximum HP of each Pokémon whose maximum has changed, and the weather, a primal one too;
- the Pokémon on the field, after the entries that benched Pokémon need for a Mega Evolution, a Terastallization or a lasting form change;
- in a double, the numbers of the two positions that share a party slot, which happens with a disguised Zoroark beside the Pokémon it copies (`shared-slots.ts`);
- statuses, the terrain, abilities, stat stages, copies by Transform, the Substitute and its doll, and a Pokémon hidden in the air or underground;
- a wait of 128 frames, in which the last cry ends, and the last line of the text box.

`catch-up.ts` holds the order and the reason for each place in it. The jump needs no C of its own.

Live play uses the same catch-up for a battle past turn 1 (#260, `src/gen3/live-late.ts`, `docs/gen3-live.md`, "A battle past turn 1"). Nobody knows the turns to come there, so it takes each Pokémon to enter again and each disguise to end. It also writes the HP of the benched ones, which the party list shows.

The jump reads what the game holds from the stream's instructions, as the ROM plays them. An Ally Switch changes the two allies' places inside its animation, and their HP, maximum HP, stat stages, Substitute and hidden state go with them.

The game plays the catch-up as fast as it can. The worker hands on no frame and no sound meanwhile (`src/web/wasm/opening.ts`), and the page keeps the last picture and shows "Going to turn N" on the panel. With the first frame of the turn the clock starts at the chosen speed. A jump during a pause shows that frame and stays paused. After 7,200 frames without the turn the worker shows its frames again, so a stall in a catch-up shows.

## Maximum HP

In a replay with real HP a Pokémon's maximum can change (#218): a Dynamax doubles it, Zygarde's Complete Forme and Terapagos's Stellar Form raise it, and a Zoroark plays with its own while it wears another's picture. The catch-up writes one MAX_HP for every party slot whose maximum differs from the team table's, the benched ones included, before the entries, since an entry copies the maximum and cuts the HP at it. A Dynamax that runs comes back with its mark and its numbers.

A disguised Zoroark plays by the party slot of the Pokémon it copies. While both are out, the catch-up writes each position's status and HP in turn, and its maximum where the two differ. Once one of them has left or lost the disguise, the ROM gives the slot to the one that stays, so the catch-up has nothing to add for it.

A Dynamax or a Tera that the disguise took goes with Zoroark when the disguise ends. A Tera stays behind if Zoroark leaves with the disguise unbroken: once it comes back and the disguise breaks, Zoroark has no Tera mark and the Pokémon it copied keeps it, in the jump as in the whole replay. Where the turn's state has one that the Pokémon at a position did not take since it entered, and a disguise of that side ends later, the catch-up plays it on an earlier entry of that Pokémon. So the end of the disguise leaves it on the slot where the whole replay has it.

## What does not come back, or looks different

- The HP of a benched Pokémon. Nothing on screen shows it, and its next entry brings its own.
- The Mega Evolution, the Terastallization and the lasting form of a benched Pokémon that never enters again.
- A copy by Transform whose target has left takes the colours and the gender of the Pokémon that copies. A shiny Ditto stays shiny, a shiny target copied by another Ditto shows as not shiny, and a species with a picture per gender or a spot pattern of its own can look different.
- A Pokémon that Terastallizes behind its Substitute leaves the doll white in the whole replay until its next move. The jump shows the doll in its own colours.
- The battle music starts at another place, and an animation with random parts can look slightly different.
- An ability's pop-up that the turn before leaves on screen. In `gen7vgc2019ultraseries-1056095123` the whole replay still shows Air Lock's at the first frame of turn 4, and the jump starts without it.
- The low-HP beep can start again where a near Pokémon enters in the red, though the whole replay is past it.
- The cry of a long Mega Evolution can outlast the wait of 128 frames. None did in the 108 turns below.
- In `gen8randombattle-2720945002` at turns 12 and 13 the jump shows Carbink 1 pixel to the right of the whole replay, which an animation of turn 11 leaves there.
- In `gen3randombattle-2717609379` at turns 17 to 20 the near sprite, Persian or its doll, stands a pixel or two off the place the whole replay leaves it at, after an animation of turn 16.

## Comparing a jump with the whole replay

`npm run wasm:jump -- <battle>[:<turn>,<turn>...]...` plays a battle whole in the WebAssembly build and then, in a fresh module for each turn, the stream that opens there (`scripts/wasm-jump.ts`). It needs the outputs of `npm run wasm:build`. A battle is the ID of a test replay, or one of seven hand-made battles that hold what no test replay has at the start of a turn: `hand` and `hand-double`; `hand-hp` and `hand-hp-double`, which have real HP and play on a floor other than the Frontier's; `hand-doll`, with Shed Tail, two dolls and a disguise that Dynamaxes and Terastallizes; and `looks` and `looks-single`, with strong winds and the lasting forms. Without turns it takes every turn.

A turn passes when its first frame and the first frame of the next turn are equal to the pixel, when each instruction takes about as many frames, when the party's values that show are equal and when the catch-up leaves no cry or sound effect behind. The pictures of a turn that fails go to `build/wasm/jump/`, outside the repository.

The tool lists the differences it knows: those of the hand-made battles in `scripts/wasm-jump-hand.ts`, `scripts/wasm-jump-hand-hp.ts` and `scripts/wasm-jump-hand-doll.ts` and those of the test replays in `KNOWN_IN_REPLAYS` in `scripts/wasm-jump-plan.ts`. A listed turn does not fail the run while it differs, and fails it once it is equal, so the list stays true.

The unit specs compare the state of the battle instead: `every-turn.test.ts` opens every turn of every Emerald test replay from both sides.

## Measured times

On the build machine, the comparison played 266 turns of four test replays and the four hand-made battles. At the turn's first frame and at the next turn's, 254 were equal and 12 had a known difference. It then played 25 turns of the Gen 7 double with the primal weathers and of the two battles with the looks: 24 were equal and one had a known difference. In an earlier run of 108 turns, a jump reached its turn after 3.2 s at the median and after 5.2 s at worst, the module's start included.

In the browser, turn 40 of `smogtours-gen3ou-994086` showed its first frame 2.0 s after the press. The last picture stayed until then, and the game wrote no sample.

## Black 2

The Gen 5 page has the turn row in the panel beside the game, and it reads a link's `?turn=` or `?t=` into the field. "Watch from the other side" keeps the turn during a run. Turn 0 plays the opening again, in sight. The field, the two steps and a link past the end follow the rules at the top. When the game starts, a turn field that holds the focus keeps it, with its text; a click or a tap into the game gives the game the focus, and so does the start when no field has it. A field that holds a turn the page cannot read, such as 1.5, when you pick the game file gets no jump: Black 2 plays from the beginning.

### How it works

The page keeps states of the emulator in its memory. It takes one once the direct entry has Black 2 parked with no battle set up, and one when turn 1 starts. A jump loads the state of turn 1 and plays a catch-up:

- Black 2 plays recorded battles and can skip ahead in them. The page switches the player's battle client to that skip by writing into the game's memory, after checking that the client runs its normal procedure. The game itself is unmodified (ADR 0007).
- The catch-up is the replay's own server commands before turn N that change the battle's state, in their order, and the displays of the Pokémon and dolls that still stand at turn N (`src/gen5/backend/jump.ts`). The displays of stays that ended are left out. Turn 1 needs no catch-up.
- The last block hides the message window and switches the skip off. The page waits 10 frames, since the first frames after a load still show the old scene or a black one, and then plays the replay's own blocks from turn N.

While the jump runs, the page lays the last picture over the game, or a plain cover that says "Going to turn N" when the core gives no picture in half a second. The browser gets another half second to decode the picture. The game stays in sight until then, and the jump starts once the cover is up (#273). Another replay's link turn gets the plain cover at once (see below). A picture that has stayed for 2 s gets the words too, since it looks like a frozen game; a jump that ends sooner shows none. The game plays without sound and without the speed cap. When the cover goes, the speed and the sound come back. With "Run without the speed cap" on, the game stays without the cap. With it off, EmulatorJS's own menu counts again: its fast-forward is on or off as you left it, at its ratio. The same holds when you turn the box off. The sound comes back at the volume you set last, under the cover too, and a sound source that the game makes under the cover gets that volume as well. A jump lets a game that EmulatorJS's pause stopped run on. A newer press while a jump is on its way takes its place, and Previous turn and Next turn count from the turn it goes to. Before turn 1 has stood, the press waits under the cover until it has. A link's turn does the same from the start of the game, after EmulatorJS's loading bar. A jump that fails takes the cover away and says at which block it stopped, and the state stays for another try. The cover lies in the emulator's own element, which full screen shows.

Where the page does not find the battle client in the game's memory, it jumps nowhere: a wished turn gives way to the whole replay, and the line says why. After a replay that stopped before turn 1, the turn row rests.

### Changing the side

A first press of "Watch from the other side" builds the replay from the other player's side, loads the parked state and plays that side's opening under the cover, then jumps to the turn the run was in or was going to. From then on the page holds the state of turn 1 for both sides, and a press back to a side that has stood is a jump. Before turn 1 has stood, the other side's opening plays in sight.

The opening is most of that first wait. The game's own skip would shorten it, but you would watch a black screen (read in pokebw2's source, #242; no run has tried it). With the skip on, the game sets all Pokémon and HP boxes up at once and leaves the opening before the step that fades the screen in from black. In a recorded battle the game fades in when the skip ends, and a replay of ours is no recorded battle. pokebw2 gives the fade no layout by name, so the page has no field to start one by a write. The page plays the whole opening.

A state is 7 MB, and the page keeps a copy of the game's 4 MB of main memory beside it, by which it checks each load. So each side that has stood costs about 11 MB of the visitor's memory, and so does the parked state. None of it goes into the browser's storage, and it goes with the page.

### Restart

EmulatorJS's Restart button plays the replay from its beginning (#242). It goes the way of turn 0: the page loads the parked state and plays the opening again, in sight, and a jump on its way ends there. While an opening plays, a press lets it run on; a turn you had asked for is dropped, and its cover goes. After a replay that stopped, the parked state plays it again; a replay that stopped before the page held that state stays as it is. A game without a replay, started with "None" or with `?save=`, keeps EmulatorJS's reset, and the live page shows no Restart.

### Another replay

You can play another replay without a reload (#242). Once the page holds the parked state, the picker, the link form, the file field and its drop box open again, and a pick plays at once. The page builds the new replay, loads the parked state and plays the new opening in sight. The parked state holds nothing of the replay before, since the page writes the parties, the names and the background after it. A link's turn goes under a plain cover that says "Going to turn N", with no picture of the replay before, also when a jump's cover was up.

- Until the new replay is built, the old one runs on, with its panel, its list and its side button. Of two picks the newer one plays.
- A link or a file that brings no replay changes nothing, and the status line says why. The picker names the replay that runs.
- The states of turn 1 belong to the old replay, so the page drops both sides at the pick. The first change of side in the new replay plays an opening again.
- A side you pressed stays for the next replay. A link's `?p2` holds for that link alone.

A game that you started with "None" or with `?save=` has no parked state. There the choice stays closed, and a line asks you to reload the page. The same line stands after a replay that failed before the page held that state.

### What does not come back, or looks different

- The text box is empty on arrival, until the turn's first line.
- The Pokémon start their idle movement anew, and the music starts from another place.
- The clock at the edge of the lower screen counts emulated frames, so it shows an earlier time than in the whole replay.

In a trial run, at four turns of a Gen 5 OU replay, the Pokémon, the party slots, the field and the start of the battle client's memory equalled the whole replay's, and the HP boxes were equal to the pixel.

### `scripts/gen5-jump.ts`

`GEN5_DUMP=<path> node scripts/gen5-jump.ts --replay <id> --turns <n,…> [--play 2] [--near p1|p2] [--minutes 30]` jumps to each turn of a test replay in turn, from power-on, and plays `--play` blocks after each arrival. At each arrival and after each block it holds both parties' order and HP to the replay's, and it checks each load of the state against the copy kept with it. It exits 1 on a difference or on a run that fails. `--settle <frames>` changes the wait of every jump and pictures a jump to turn 1 while it waits. Pictures go under `build/gen5/frames/`, outside the repository. The script plays no change of side.

### Measured times

On the build machine, a jump took about 1 to 6 s. In the trial run, the jump to turn 126 of `smogtours-gen3ou-994176`, the longest replay tried, took 156 frames and 8 s. The first change of side took about 48 s in a single and 80 to 89 s in a double, through the other side's opening under the cover. In a single, each later change took 3 to 4 s, and 0.8 s at turn 1. A turn typed before the dump's pick stood 95 s after it.
