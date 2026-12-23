# The jump to a turn

The viewer starts a replay at any of its turns (#217): the turn field with Go or Enter, Previous turn and Next turn, a link with `?turn=` or `?t=`, and "Watch from the other side", which keeps the turn. A turn of 0 is the beginning. A turn past the end gets a line that names the last turn, and the game plays on. The emulator page has no jump, because mGBA gives the page no way to read the turn.

## How it works

The page builds a second instruction stream from the bytes of the whole replay's stream (`src/gen3/jump/`). Its trainers, parties and every instruction from turn N on are those of the whole stream. The instructions before turn N give way to a catch-up, which sets the state of the battle at that turn:

- the intro, the held items, the maximum HP of each Pokémon whose maximum has changed, and the weather, a primal one too;
- the Pokémon on the field, after the entries that benched Pokémon need for a Mega Evolution, a Terastallization or a lasting form change;
- in a double, the numbers of the two positions that share a party slot, which happens with a disguised Zoroark beside the Pokémon it copies (`shared-slots.ts`);
- statuses, the terrain, abilities, stat stages, copies by Transform, the Substitute and its doll, and a Pokémon hidden in the air or underground;
- a wait of 128 frames, in which the last cry ends, and the last line of the text box.

`catch-up.ts` holds the order and the reason for each place in it. The jump needs no C of its own.

The jump reads what the game holds from the stream's instructions, as the ROM plays them. An Ally Switch changes the two allies' places inside its animation, and their HP, maximum HP, stat stages, Substitute and hidden state go with them.

The game plays the catch-up as fast as it can. The worker hands on no frame and no sound meanwhile (`src/web/wasm/opening.ts`), and the page keeps the last picture and shows "Going to turn N" on the panel. With the first frame of the turn the clock starts at the chosen speed. A jump during a pause shows that frame and stays paused. After 7,200 frames without the turn the worker shows its frames again, so a stall in a catch-up shows.

## Maximum HP

In a replay with real HP a Pokémon's maximum can change (#218): a Dynamax doubles it, Zygarde's Complete Forme and Terapagos's Stellar Form raise it, and a Zoroark plays with its own while it wears another's picture. The catch-up writes one MAX_HP for every party slot whose maximum differs from the team table's, the benched ones included, before the entries, since an entry copies the maximum and cuts the HP at it. A Dynamax that runs comes back with its mark and its numbers.

A disguised Zoroark plays by the party slot of the Pokémon it copies. Where the two have different maxima, the catch-up writes each position's maximum and HP in turn. A position whose partner has left, while the slot still holds the partner's numbers, gets its own with a MAX_HP and an HP. A second MAX_HP, which names the side's other position, then gives the slot its numbers back.

## What does not come back, or looks different

- The HP of a benched Pokémon. Nothing on screen shows it, and its next entry brings its own.
- The Mega Evolution, the Terastallization and the lasting form of a benched Pokémon that never enters again.
- A copy by Transform whose target has left takes the colours and the gender of the Pokémon that copies. A shiny Ditto stays shiny, a shiny target copied by another Ditto shows as not shiny, and a species with a picture per gender or a spot pattern of its own can look different.
- A Pokémon that Terastallizes behind its Substitute leaves the doll white in the whole replay until its next move. The jump shows the doll in its own colours.
- The battle music starts at another place, and an animation with random parts can look slightly different.
- The low-HP beep can start again where a near Pokémon enters in the red, though the whole replay is past it.
- The cry of a long Mega Evolution can outlast the wait of 128 frames. None did in the 108 turns below.
- In `gen8randombattle-2720945002` at turns 12 and 13 the jump shows Carbink 1 pixel to the right of the whole replay, which an animation of turn 11 leaves there.
- In `gen3randombattle-2717609379` at turns 17 to 20 the near sprite, Persian or its doll, stands a pixel or two off the place the whole replay leaves it at, after an animation of turn 16.
- A Pokémon behind its Substitute that uses Ally Switch stands at its new place without its doll in the whole replay, until its next move. The game's move animation swaps the doll back for the position that used the move, where the other ally stands by then. The jump shows the doll.

## Comparing a jump with the whole replay

`npm run wasm:jump -- <battle>[:<turn>,<turn>...]...` plays a battle whole in the WebAssembly build and then, in a fresh module for each turn, the stream that opens there (`scripts/wasm-jump.ts`). It needs the outputs of `npm run wasm:build`. A battle is the ID of a test replay, or one of six hand-made battles that hold what no test replay has at the start of a turn: `hand` and `hand-double`; `hand-hp` and `hand-hp-double`, which have real HP and play on a floor other than the Frontier's; and `looks` and `looks-single`, with the primal weathers and the lasting forms. Without turns it takes every turn.

A turn passes when its first frame and the first frame of the next turn are equal to the pixel, when each instruction takes about as many frames, when the party's values that show are equal and when the catch-up leaves no cry or sound effect behind. The pictures of a turn that fails go to `build/wasm/jump/`, outside the repository.

The tool lists the differences it knows: those of the hand-made battles in `scripts/wasm-jump-hand.ts` and `scripts/wasm-jump-hand-hp.ts` and those of the test replays in `KNOWN_IN_REPLAYS` in `scripts/wasm-jump-plan.ts`. A listed turn does not fail the run while it differs, and fails it once it is equal, so the list stays true.

The unit specs compare the state of the battle instead: `every-turn.test.ts` opens every turn of every Emerald test replay from both sides.

## Measured times

On the build machine, the comparison played 266 turns of four test replays and the four hand-made battles. At the turn's first frame and at the next turn's, 254 were equal and 12 had a known difference. In an earlier run of 108 turns, a jump reached its turn after 3.2 s at the median and after 5.2 s at worst, the module's start included.

In the browser, turn 40 of `smogtours-gen3ou-994086` showed its first frame 2.0 s after the press. The last picture stayed until then, and the game wrote no sample.
