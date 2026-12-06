---
status: accepted, 04.12.2026 (wave 8, answer live-login c); its battle pages and its reload superseded by ADR 0011 (06.12.2026)
---

# Live play goes through the player's own Showdown tab

The player logs in and plays on Showdown as always, in a browser tab of their own: the Showdown tab. A user script of ours, the add-on, runs in that tab inside Violentmonkey, a script manager. It hooks the client's own `receive` and calls its `send`. It passes each message of the battle's server to our live page, and hands each pick made in the game's menus to the client, which sends it as the player's choice. Our page holds no password, no cookie and no login code, and opens no connection to Showdown.

The two tabs talk through the script manager's storage. That storage reaches across origins and past our pages' `Cross-Origin-Opener-Policy`, which the emulator's threads need. The add-on runs on Showdown's battle pages alone, so the player reloads the battle's tab once per battle, after the hook is in place. It is built for Firefox on PC and on Android.

A person makes every pick: the add-on sends no choice without a press in the game's menu. Smogon's bot policy covers autonomous bots and so does not apply (`docs/plan.md`, roadmap 7).

## Considered options

- **A login code copied into our page** (the first plan for #178): the player opens a Showdown link and pastes the one-time code it shows into our page, which then joins the battle as a second connection of the player's account. Nothing to install, but our page holds a login code for a moment and keeps a connection to Showdown of its own.
- **Showdown's official sign-in for a second connection**: the player presses "allow" once. It waits on Showdown's staff, who must approve our page through a form, for one fixed address.
- **An extension of our own**: Firefox for Android installs only extensions that Mozilla signed, which needs a Mozilla account of the user's, and Mozilla would get a copy that holds our page's address.
- **`window.open` and `postMessage`**: the Showdown tab opens our page and keeps its window. Our pages' `Cross-Origin-Opener-Policy` cuts that tie, and a reload of the Showdown tab loses the window.

## Consequences

- Each device needs two installs: Violentmonkey, then the add-on. Violentmonkey asks for access to every website.
- The Showdown tab stays open for the whole battle. While it is closed, the game holds its menu and the live page says so; once it is open again, the battle goes on (`docs/gen5-backend.md`, "Through the add-on").
- A change of Showdown's client can break the hook. The add-on says so when it finds no client 10 s after the tab's start, and `scripts/live-client-check.ts` reads the client's public source for the names the add-on relies on (`docs/gen5-backend.md`, "The change check").
- Chrome with Tampermonkey stays untested.
- ADR 0009's note that live play writes into the game's memory while it runs still holds for Emerald. This ADR settles how the battle reaches the page.
