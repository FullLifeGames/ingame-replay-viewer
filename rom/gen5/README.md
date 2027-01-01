# rom/gen5: our routines in Black 2

Two C files of ours, each built into code that the page writes into the game's memory: `routine.c` starts a battle, and `scenery.c` changes the scenery of a running one. Neither holds a number of the game.

## The direct entry's routine

`routine.c` is a small routine of our own for Black 2's direct battle start (#97). The page writes it into the game's memory while the game runs and queues it as one of the game's procs, in place of the boot screens (`docs/gen5-spike.md`, "Into a battle"). It has three functions, which the game's proc manager calls through a table:

- init sets its stage to started, calls `GameData_Create` and `BtlSetup_Create` on the heap the block names, resets the field status in the block's room with `ResetBtlFieldStatus`, and builds a one-on-one trainer battle with no trainer of the game's own list through `BtlSetup_SetTrainer1v1Single`. It leaves the game data and the setup in the block and sets its stage to parked. A create call that gives no pointer sets the stage to no game data or no setup instead.
- main waits frame after frame until the stage is parked and the page has set the go word. Then it calls `GFL_BGSysEnableEngines`, which switches both displays on, reads the setup's track at `fieldSituation.bgm` and starts it with `GFL_SndBGMPlay`, replaces itself by the battle's proc through `GCTX_ProcMgrReplaceProc`, and sets its stage to gone. On a normal boot the boot screens switch the displays on, and the battle never does; the routine runs in their place, so it makes that call of the game's own.
- exit frees nothing, since the battle keeps the game data and the setup.

### The order block

The page writes the order block beside the code and hands it to each function as the proc's param. It holds 17 words, in this order:

| Members                                                                                                               | Who writes them | What they hold                                                                        |
| --------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------- |
| `stage`                                                                                                               | the routine     | none, started, parked, gone, no game data or no setup                                 |
| `go`                                                                                                                  | the page        | nonzero once every write of the park is done                                          |
| `gameData`, `setup`                                                                                                   | the routine     | what the two create calls gave back, for the page's writes                            |
| `gameDataCreate`, `setupCreate`, `resetFieldStatus`, `setTrainer1v1Single`, `enableEngines`, `bgmPlay`, `replaceProc` | the page        | the seven functions' addresses, each with the Thumb bit                               |
| `heapId`, `battleOverlayId`, `battleProcFunctions`, `channelMask`                                                     | the page        | `HEAPID_USER`, `OVERLAY_BATTLE_MAIN`, `BATTLE_PROC_FUNCTIONS`, `SND_CHANNEL_MASK_ALL` |
| `bgmOffset`, `fieldStatus`                                                                                            | the page        | the place of `fieldSituation.bgm` in `BtlSetup`, and room for one `BtlFieldStatus`    |

`src/gen5/routine-order.ts` lists the same members in the same order, and `scripts/gen5-routine-source.test.ts` holds the two lists equal, the stages equal to `ROUTINE_STAGES`, and the file free of any `#include`.

## The scenery's routine

`scenery.c` changes the backdrop, the ground and the light of a running battle (#273). The battle's client calls a function of the command it runs once a frame. The page puts `Scenery_Run` in that function's place, and the routine works through these stages:

1. none: it starts the game's own fade of the backdrop and the ground to black.
2. fading out: once black, it takes the old backdrop and ground out of the draw. The game writes textures and palettes to video memory as it loads them, over several frames in which the console draws the last picture again. Without this step the old place would show in the new one's colours.
3. cleared: it frees both, reads the background table as the game does at a battle's start, builds the new backdrop and ground, sets the light and starts the fade back.
4. swapped: the new scenery comes on the screen with this frame, so no change ends before it.
5. fading in: it waits for the fade's end.
6. posed: only where the page asked for a pose. The new scenery stands alone on the screen for the frames that the block names.
7. done: it has put the client's command, that command's step and the client's own step back.

It returns FALSE in every frame, so the client takes no command as finished. An open menu goes on where it stood, and an idle client waits for its next command.

The pose is for a picture of the scenery. In the frame of the swap the routine sets the count of the Pokémon's sprites to 0, which also takes their shadows away, leaves the 3D scene's plane alone on the upper screen, so no HP box and no text shows, and puts the camera to its place at rest. After the pose it gives all three back, in the frame in which it hands the client back. A plane that the game shows inside the pose, such as the text's while a menu opens, is hidden again in the next frame and comes back with the others. A move of the camera that runs, such as the game's own idle camera, waits through the pose and goes on where it stood. With `quick` set the routine leaves both fades out: it hides the old scenery in its first frame and swaps in the next one. A fade of the game's own that still runs ends first.

A row of the table without a light gets the game's default light back, since a lit row before it leaves its colour behind. The film sets' rows and columns lie past the ends of the table's lists. The game reads them from there, and so does the routine.

### The order block

The page writes the block behind the code, at the end of the adapter's buffer for the server's commands, and writes its address into the client's step. The game hands each command a pointer to that step, so the code holds no address. The block holds these words, in this order:

| Members                                                                                                                                                          | Who writes them | What they hold                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `stage`                                                                                                                                                          | the routine     | the stage, as listed above                                                                                                        |
| `savedCmdProc`, `savedCmdSeq`, `savedMainSeq`                                                                                                                    | the page        | what the client held, copied in the write that replaces it                                                                        |
| `cmdProcAt`, `mainSeqAt`                                                                                                                                         | the page        | where two of the three go back; the third goes back through the pointer to the step                                               |
| `effectAt`, `stageOffset`, `fieldOffset`, `heapIdOffset`, `stageModelOffset`, `fieldModelOffset`                                                                 | the page        | the effect work's pointer and the places the routine reads and writes behind it                                                   |
| `startFade`, `isFading`, `freeTexture`, `stageDelete`, `stageCreate`, `fieldDelete`, `fieldCreate`, `readFile`, `freeHeap`, `zoneLight`, `setLight`, `setVanish` | the page        | these functions' addresses, each with the Thumb bit                                                                               |
| `fadeTarget`, `heapTail`, `vanishStage`, `vanishField`, `archive`                                                                                                | the page        | `BTLV_EFFECT_FADE_STAGE_FIELD`, `HEAPID_TAIL_BIT`, `BTLV_EFFECT_VANISH_STAGE`, `BTLV_EFFECT_VANISH_FIELD`, `ARCID_BATTLE_BG_DATA` |
| `rowSize`, `lightOffset`, `seasonalOffset`, `fieldIdsOffset`, `stageIdsOffset`                                                                                   | the page        | the size of a row of the background table and the places of its members                                                           |
| `battleStyle`, `bgType`, `terrain`, `season`, `zoneId`, `hour`, `alternateFieldVariant`                                                                          | the page        | the battle's style and the new background                                                                                         |
| `defaultLightXY`, `defaultLightZColor`, `litLightXY`, `litLightZ`                                                                                                | the page        | the default light, and the direction of a lit row's light                                                                         |
| `lightColors`                                                                                                                                                    | the page        | the room for the zone's colours, behind the block                                                                                 |
| `quick`, `pose`                                                                                                                                                  | the page        | whether the change goes without its fade, and the frames of the pose, which the routine counts down                               |
| `mcssOffset`, `mcssSysOffset`, `countOffset`, `cameraOffset`, `waitOffset`, `scenePlane`                                                                         | the page        | the places that lead to the sprites' count, to the camera and to its wait, and `GX_PLANEMASK_BG0`                                 |
| `getPlanes`, `setPlanes`, `getCamera`, `defaultCamera`, `setCamera`                                                                                              | the page        | the five functions of the pose, each with the Thumb bit                                                                           |
| `savedCount`, `savedPlanes`, `savedWait`, `savedPosX` to `savedPosZ`, `savedTargetX` to `savedTargetZ`                                                           | the routine     | what the pose took away                                                                                                           |

`src/gen5/scenery-order.ts` lists the members and names the function behind each call. `scripts/gen5-routine-source.test.ts` holds this list, the stages and the calls equal to the C file's, as it does for the first routine.

## What they never hold

Each file holds no address, offset, size or constant of the game, and it includes no header of pokebw2. Every one of those values reaches the routine at run time through the order block, which the page fills from `build/gen5/bw2.json`. The spec fails on any number in a C file at or above a small bound. The build refuses a relocation, so a routine holds no global and no address of its own, and it refuses an undefined symbol and a call into the compiler's library, so every call goes through a word of the block.

## The build

`node scripts/gen5-routine.ts` compiles both files with `arm-none-eabi-gcc` for the DS's main CPU (`-mcpu=arm946e-s`) in Thumb, as the game's own procs are, with `-Os`, freestanding with no header (`-ffreestanding -nostdinc`) and position-independent (`-fPIC`). It compiles each twice and refuses a build whose two runs differ. It writes `build/gen5/routine.json`: the code's bytes, its size, each proc function's offset, the order list, the compiler's version and flags, and a hash of the bytes. The scenery's routine stands under the key `scenery` with its own bytes, size, order list and hash, and the offset of its function. The page refuses a file without that key and names this script. The page adds the Thumb bit to each function's address when it writes the proc table, and to the scenery's when it writes the client's command.

CI has no ARM compiler and builds nothing; its specs check the C files and the tools' output as text.

The built bytes stay in `build/gen5/`, out of the tracked tree. ADR 0007 keeps the game unmodified, with our code in the emulator's memory alone; ADR 0002 keeps everything built from the game out of the repository.
