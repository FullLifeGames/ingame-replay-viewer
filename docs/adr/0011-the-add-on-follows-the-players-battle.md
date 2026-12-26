---
status: accepted, 06.12.2026 (wave 8, answer live-reload b); supersedes ADR 0010's battle pages and its reload per battle
---

# The add-on follows the player's battle on every page of Showdown

The add-on runs on every page of Showdown's client and on our live page. Once a page has loaded, our page's mark starts the page half, and any other web page of Showdown starts the Showdown half. In the Showdown tab the add-on hooks the client's `receive` and follows the battle in which the server asks the player for a choice: a battle room whose join the tab received, followed by a `|request|` line in a message to the player. It keeps that battle's messages from its join on. A battle room it joins without such a request yet, one the player may only watch, stays in the tab until a request proves it the player's or another join replaces it. Every other text it drops at once. Of what the client sends, it looks for the player's pick and Cancel in the followed battle's room, to tell our page that the player picked on Showdown, never which move. Nothing reaches our page but that battle, and only after a press of Join my battle. The transport, the relay and the claim stay as ADR 0010 and `src/live/claim.ts` hold them.

The server sends a request to the player alone, never to a spectator. A battle the player only watches therefore never reaches our page. The first battle of the player's stays followed until it ends or goes; a battle of theirs that opens meanwhile waits.

## Considered options

- **Showdown's battle pages alone, one reload per battle** (ADR 0010). The battle's start reaches the client while the tab is still at `/`, and the client changes the address only after it built the room. A hook that the script manager injects at a battle page always comes after the join, so the player reloads the tab. The second try-out showed what that costs.
- **Every page, following the room the client shows** (the old client's `app.curRoom`, the new client's focused room). It follows a battle the player watches, loses the battle when the player opens another panel, and adds names of the client for the change check to watch.
- **Every page, following the battle that asks the player for a choice.** Chosen.
- **Every page, with the hook set only once a battle opens.** The join comes before the room opens, so the hook would miss it again.

## Consequences

- The add-on sees every message the client gets on every Showdown page: chat rooms, private messages, the global room and battles the player watches. It holds a battle room's messages from its join only until it knows whether the player plays there. It keeps them in the tab, writes none of them and passes none of them on.
- The server joins every connection of the player to a new battle, so every open Showdown tab of the player hears it. The claim lets one tab write and send. When that tab closes, another tab of the same battle takes over.
- After installing the add-on, the player reloads any Showdown tab that was already open, once.
- A second battle of the player in the same tab waits until the first ends, and then asks for a reload.
- A tab opened at a battle's address still works: the client joins the battle, and the server sends the open request after the join.
- The rule rests on Showdown's protocol, which the practice battle tries against the pinned server. The change check reads the client alone. It gains one anchor, the script that loads the old client on its page: by that script or the new client's, the add-on knows a page of the client, and only such a page says that Showdown changed its client. A directory listing or the 404 page of Showdown's site says nothing. The anchor for `battle-` addresses now stands for a reload at a battle's address, which loads the client again.
- Violentmonkey's install page lists Showdown's whole site. The relay's values keep their shape and version, so an add-on installed before this change goes on working with its reload per battle.
- Note of 24.12.2026 (#247): the add-on also wraps the client's `send`, so that the game hears of a pick made among Showdown's own buttons. All the player types goes through that function, chat, private messages and the login among them. The wrapper runs the client's function first and changes nothing. It drops at once whatever is not for the followed battle's room, and in that room it looks for `/choose` with a move or a switch and for `/undo` (`src/web/addon/client.ts`). It keeps and tells one thing, the ID of the open request while a pick of the player's own answers it (`src/live/own-pick.ts`), under the same press of Join my battle as the messages. No part of a command enters a store or a log. The add-on's own picks do not count. The user allowed this on 24.12.2026.
- Note of 12.12.2026 (#196): the page now asks an add-on that writes `reload` to be installed again, since a reload no longer helps it. This reverses the end of the line above, "goes on working with its reload per battle", for that add-on.
- Note of 26.12.2026 (#260): the add-on now tells a second thing, the ID of the open request whose pick the player took back with Cancel, so that the game can say "pick again". The tab keeps with that ID which join it belongs to, which pick it took back, and whether the player pressed Cancel twice. Showdown answers a refused Cancel with a text and an accepted one with none, so the relay needs the three to put the pick back after a refusal. None of it counts once another request is open. The sentence "It keeps and tells one thing" in the note of 24.12.2026 ends here; the rest of that note holds: two commands of the followed battle's room, nothing changed on the way, no move and no part of a command kept or told.
