---
status: accepted, 24.12.2026 (wave 11 gate, `wave11-cut` b, #247); extends ADR 0010 and 0011, which hold for the live page in a tab of its own
---

# The game stands in the battle room, in a frame of our live page

The add-on puts our live page into a frame over the scene of the battle the player plays, in the same tab, after the player's press of "Play in Black 2" in that room. The frame hangs on the page's body and follows the scene's place. The add-on reads Showdown's own nodes and never changes them. The Showdown tab and the frame talk through a message port, which the add-on hands to our page's origin alone. The port carries the relay's values with their version and rules. The press in the room stands for the press of "Join my battle": nothing of the battle reaches the frame before it. The live page in a second tab stays, and keeps the script manager's storage.

The add-on calls one more function of Showdown's client: it turns the client's own battle sound off while the game shows, and gives it back as the player's setting has it.

## Considered options

- **A frame inside Showdown's scene.** The new client moves the scene when its layout changes, and a frame that moves loads anew, which ends the game. Measured in both clients on 24.12.2026.
- **The manager's storage for both ways.** Two players of one browser share it, so the game of one could show the other's side.
- **A canvas fed from the second tab.** Our pages' opener policy leaves no channel for the frames.
- **An extension of our own that adds isolation headers to Showdown's pages.** It changes another site's page, and ADR 0010's reasons against an extension hold.
- **A frame of our page on the body, with a port.** Chosen.

## Consequences

- A frame in a page without the isolation headers gets no shared memory in Firefox. Black 2 runs there on its core without threads. Emerald needs a way of its own before it can stand in the room.
- The page takes a port from its parent window of any origin. A foreign page that frames it can feed it a battle, read the picks and, on the site you kept the game file for, start the game with that file, but it cannot read the file.
- A reload of the Showdown tab ends the game, since Black 2 joins a battle at turn 1 alone. The battle goes on in Showdown's view.
- The button shows up to turn 1. A tab that joined late or as a guest does not know the turn, so it shows the button, and our page says why it cannot play.
- The frame keeps the player's game file in the browser (IndexedDB), so a battle after the first starts at the press. The file stays on the player's device, as ADR 0002 has it. The browser keeps it per site around the frame, so each address of Showdown asks once, and "Forget the game file" deletes it. The live page in a tab of its own and the replay pages keep nothing.
- The frame belongs to one room. It hides in any other room while the game runs on, and it goes when that room closes or the player presses the button in another battle. A frame whose page has not joined also goes once the tab follows another battle, since its join would take that one.
- The page server writes the live page's addresses into the add-on, so the player installs the add-on from the server whose page it frames.
- Showdown has to allow frames in its page, which its client's source does today.
- The change check watches the names of the room, the scene, the new client's controls in it, the list of rooms and the sound.

## Note of 25.12.2026 (#248)

Emerald now has a way of its own: in the frame its module runs on the page's thread, without shared memory, in a browser that can suspend a WebAssembly call (`docs/wasm-spike.md`, "Without shared memory"). The add-on offers it as "Play in Emerald". The decision above stands.

## Note of 26.12.2026 (#257)

Where Showdown's buttons stand below the scene, the frame now shows Black 2's top screen alone and leaves them free, and you pick on them. A button in the frame's bar shows both screens, where you pick in the game as before, side by side or one above the other. Where Showdown draws its buttons into the scene, the frame shows both. The port carries where the buttons stand and which screens the page shows, besides the relay's values. The browser keeps your choice of view and stand in the frame's `localStorage`, under `irv-room-view`, per site around the frame as it keeps the game file. The decision above stands.

## Note of 26.12.2026 (#260)

This note reverses two of the consequences above: "A reload of the Showdown tab ends the game, since Black 2 joins a battle at turn 1 alone" and "The button shows up to turn 1". A reload still ends the game. In a tab that came to the battle later the button now stands until the battle ends, you press it again, and Black 2 goes to the battle's newest turn. Nothing reaches the frame before that press. Emerald's page still refuses a battle past turn 1, and a tab that joined late or as a guest still shows its button.

The game needs the party as it stood at turn 1, and after a reload Showdown sends the request of now alone. So the frame keeps the battle's Team Preview request and first request in its `sessionStorage`, under `irv-room-first`, for one battle, as long as the tab lives. The battle's end or the next battle takes them away. Without them the page builds the start from the log, and where the log leaves a doubt it refuses and names the Pokémon. The port also carries the add-on's word `ended`, which closes the frame of a game that never started. The decision above stands.
