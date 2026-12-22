# The jump to a turn

The viewer starts a replay at any of its turns (#217): the turn field with Go or Enter, Previous turn and Next turn, a link with `?turn=` or `?t=`, and "Watch from the other side", which keeps the turn. A turn of 0 is the beginning. A turn past the end gets a line that names the last turn, and the game plays on. The emulator page has no jump, because mGBA gives the page no way to read the turn.

## How it works

The page builds a second instruction stream from the bytes of the whole replay's stream (`src/gen3/jump/`). Its trainers, parties and every instruction from turn N on are those of the whole stream. The instructions before turn N give way to a catch-up, which sets the state of the battle at that turn:

- the intro, the held items and the weather;
- the Pokémon on the field, after the entries that benched Pokémon need for a Mega Evolution, a Terastallization or a lasting form change;
- statuses, the terrain, abilities, stat stages, copies by Transform, the Substitute and its doll, and a Pokémon hidden in the air or underground;
- a wait of 128 frames, in which the last cry ends, and the last line of the text box.

`catch-up.ts` holds the order and the reason for each place in it. The stream needs no C of its own, so the format and the ROM stay as they were.

The game plays the catch-up as fast as it can. The worker hands on no frame and no sound meanwhile (`src/web/wasm/opening.ts`), and the page keeps the last picture and shows "Going to turn N" on the panel. With the first frame of the turn the clock starts at the chosen speed. A jump during a pause shows that frame and stays paused. After 7,200 frames without the turn the worker shows its frames again, so a stall in a catch-up shows.

## What does not come back, or looks different

- The HP of a benched Pokémon. Nothing on screen shows it, and its next entry brings its own.
- The Mega Evolution or Terastallization of a benched Pokémon that never enters again.
- A copy by Transform whose target has left takes the usual colours and the gender of the Pokémon that copies. A shiny target shows as not shiny, and a species with a picture per gender or a spot pattern of its own can look different.
- A Pokémon that Terastallizes behind its Substitute leaves the doll white in the whole replay until its next move. The jump shows the doll in its own colours.
- The battle music starts at another place, and an animation with random parts can look slightly different.

## Comparing a jump with the whole replay

`npm run wasm:jump -- <battle>[:<turn>,<turn>...]...` plays a battle whole in the WebAssembly build and then, in a fresh module for each turn, the stream that opens there (`scripts/wasm-jump.ts`). It needs the outputs of `npm run wasm:build`. A battle is the ID of a test replay, or `hand` or `hand-double`, two hand-made battles that hold what no test replay has at the start of a turn. Without turns it takes every turn.

A turn passes when its first frame and the first frame of the next turn are equal to the pixel, when each instruction takes about as many frames, when the party's values that show are equal and when the catch-up leaves no cry or sound effect behind. The pictures of a turn that fails go to `build/wasm/jump/`, outside the repository.

The unit specs compare the state of the battle instead: `every-turn.test.ts` opens every turn of every Emerald test replay from both sides.

## Measured times

On the build machine, a shared virtual server, the module run of 57 turns from six test replays and two hand-made battles reached its turn after 2.3 s at the median and after 6.0 s at worst, the module's start included.
