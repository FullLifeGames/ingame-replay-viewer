# AGENTS.md

Rules for agents working on the Ingame Replay Viewer. Claude Code reads this file through `CLAUDE.md`.

- `GLOSSARY.md` names every concept.
- `docs/adr/` holds the decisions, and `docs/plan.md` holds the other decisions and the roadmap.
- Every task is a GitHub issue. The milestones are the roadmap steps, and the board "Ingame Replay Viewer" (project 3) carries the wave in hand.

## The project

The viewer plays Pokémon Showdown replays back inside real Pokémon games. A game backend turns each replay into an instruction stream that the target game plays: pokeemerald-expansion first, then Black 2/White 2.

- `src/script/`: battle log to battle script (game-neutral), plain TypeScript.
- `src/live/`: a running battle, kept from the messages Showdown's server sends to one player, and the answers to its requests (#176), plain TypeScript for both games. Its specs, the specs' helpers and the live runs play battles in `@pkmn/sim`, which no page imports.
- Live play's other parts (#178, ADR 0010): `src/web/addon/`, the add-on, a user script for Violentmonkey that `scripts/live-addon.ts` builds; `src/web/live/`, the Emerald live page at `/live/emerald/` with its keys, the link and the join that both games use (#193) and the page in Showdown's battle room that both games share (`room-*.ts`, #248), and `docs/gen3-live.md` for how it plays; the built Emerald page, which the page server serves (`scripts/live-emerald-build.ts`, `scripts/live-emerald-files.ts`), and the runs `scripts/live-emerald-practice*.ts` (through the add-on), `scripts/live-emerald-room*.ts` (the same command with `--room`, in Showdown's battle room) and `scripts/wasm-live*.ts` (in the module); `src/web/practice/`, the bare live page, the stand-in for Showdown's client and the words of live play; `scripts/live-*`, the local Showdown server at its pin with its guard, the random player, the sample teams, the live pages' servers and the change check; `scripts/gen5-live-*` and `scripts/gen5-room-*`, the runs in Black 2 (among them `--random` and the whole Random Battle in the room, #269), and `scripts/live-room-*`, what the runs of both games in the battle room share; `e2e/live-*`, the browser tests. The server's checkouts (`.cache/showdown/`) and the built live pages (`build/live*/`) stay out of the tracked tree.
- `src/gen3/`: the Gen 3 game backend (battle script to instruction stream), plain TypeScript. `src/gen3/jump/` opens a stream at a turn (#217, `docs/jump.md`), and `npm run wasm:jump` compares a jump with the whole replay in the module.
- `src/web/`: the pages and the emulator.
- `rom/gen3/`: our C files and the list of changes against the pinned pokeemerald-expansion. The build scripts are `scripts/rom-*`. The upstream checkout (`.cache/rom/`) and the build outputs (`build/rom/`) stay out of the tracked tree.
- `rom/gen3/wasm/`: the WebAssembly build (#35, #43, `docs/wasm-spike.md`): its config, glue C files, shadow headers, our platform layer in `layer/` with its native test harness in `layer/host/`, and the patches against copies of upstream files. The build scripts are `scripts/wasm-*`. The outputs (`build/wasm/`) stay out of the tracked tree.
- `src/patch/`: the BPS codec that the build and the page share, plain TypeScript.
- `src/gen5/`, `src/web/gen5/`, `scripts/gen5-*`: the Gen 5 spike (#72, `docs/gen5-spike.md`), and beside it in `src/gen5/backend/` the Gen 5 game backend (#106, battle script to Gen 5 replay). `src/gen5/` is plain TypeScript with no DOM and no Node; the page in `src/web/gen5/` runs Black 2 in EmulatorJS's melonDS and plays a test replay by itself (#111). The spike's checkouts and outputs (`.cache/gen5/`, `build/gen5/`) stay out of the tracked tree.
- `scripts/gen5-fetch.ts` fetches EmulatorJS's packages at their pins, and `scripts/gen5-manifest.ts` beside it lists every file the Gen 5 page serves from them, with its components, licence and source by commit (#79). Both Gen 5 servers answer 404 for any other file of the site, and a run fails on a request for one.
- `scripts/gen5-sources.ts` fetches each component's source by commit into `.cache/gen5/sources/` and pins its tar by hash; `scripts/gen5-licences-read.ts` reads the notices there and `scripts/gen5-licences.ts` builds the licences page from them (`docs/gen5-licences.md`). Both Gen 5 servers answer the page and the archives.
- `scripts/gen5-core-*.ts` build our own core for Black 2 (#266, `docs/gen5-licences.md`) into `build/gen5/core/`, out of the tracked tree, and `scripts/gen5-own-core.ts` reads its stamp; both Gen 5 servers answer it at `/gen5-core/`, and the page runs EmulatorJS's published core where there is none.
- `rom/gen5/`: our two routines in C, the direct entry's (#97) and the change of the scenery's (#273). Neither holds a number of the game: each takes them from its order block at run time. `scripts/gen5-routine.ts` builds both with the ARM compiler into `build/gen5/routine.json`, out of the tracked tree; CI builds nothing.
- The direct entry's other parts: `src/gen5/direct-*.ts` plan it from power-on to the action menu, `src/gen5/pkm-*.ts` seal and open a party Pokémon, `scripts/gen5-bw2-pkm.ts` reads that format from pokebw2 by name, and `scripts/gen5-moment-team.ts` holds the moment script's team of twelve.
- `scripts/gen5-replay.ts`: a test replay played whole in Black 2 from power-on, with its block report, its marks file and the comparison of two runs (#110, `docs/gen5-backend.md`).
- `scripts/gen5-newer*.ts`: the count of what a Gen 6 to 9 replay holds that Gen 5 lacks (#169). `docs/gen5-newer.md` records it with the spike on borrowed slots.
- `src/web/gen5/saves/`: the saves we made from New Game, the one kind of game file the tree may hold (ADR 0002, #78). `docs/gen5-save.md` records each one.
- `test/fixtures/replays/`: the test replays as Showdown's replay JSON. Unit specs sit next to their source as `*.test.ts`.
- `docs/waves/`: one booking per wave.

## Working with the user

- The user writes in English and often dictates, so a word can arrive misheard. Confirm an odd name or an answer that reads two ways before acting on it.
- Code, comments, docs, commit messages, issues and pull requests are in English.
- Gates: numbered questions, a short scene per question, options a/b/c in one or two sentences each, the recommendation marked, answer format "1a 2a 3a".
- Gate questions reach the user as a review page (user, 21.11.2026, as in ps-dashboard-2): a private Artifact with only the open questions, one card per question with its scene, the options, the recommendation marked and a note field. The page stores each answer with the `db` capability, one document per question under `answers/<id>` with `choice`, `note` and `at`, and shows the answer line with a copy button as a fallback. One free-text field after the last question stores `answers/_free` with `note` and `at`, for feedback that fits no question. The chat carries the link and one line on what is open. Once the user says the page is filled, the integrator reads the answers from its store and records them in the booking.
- Every gate and every decision put to the user comes as a review page with things to show (user, 24.11.2026): links the user opens on their own devices over Tailscale, such as a gallery of frames, a preview of the page or a running spike. Each question whose subject shows on screen carries pictures of it on the page, for the user to approve what they see, and names what else to look at. The pictures go on the private page alone, never into the repository (ADR 0002). The links stay in the chat and out of tracked files.
- All open questions sit on one review page (user, 25.11.2026: "give me only one"). The integrator keeps that page: it republishes it in place, adds each new question and takes each answered one off. Every question has a word id in the store, such as `merge-81-82`, so an answer survives a renumbering.
- Detail questions do not stop a wave. The integrator decides them by the recommendation and records each in the booking's section "Decided without the user": the scene, the options, the choice and what a reversal costs. A blocker that no recommendation settles goes to the user.
- Tracked documents and every user-facing string go through the `stop-slop` skill. Exceptions: technical invariants with "never" or "always", and quotes of program output.
- Commits: English, imperative, no attribution lines (no Co-Authored-By, no "Generated with"). The same holds for issues, pull requests and comments. Write messages with quotes to a file and use `git commit -F <file>`.
- The repository is public. Pushing wave and lane branches and opening their pull requests is part of this workflow (user, 20.11.2026). A merge into `master` needs the user's okay, and an okay covers the named state only. Deleting branches or files you did not create, and any release or deploy, each need an okay of their own.
- Never commit a ROM, a savestate, a built ROM, a patch, or anything extracted from a ROM (ADR 0002). The user's dumps live in `~/roms/`.

## Rules for the code

- Species, moves, abilities, items and rules come from the @pkmn libraries (`@pkmn/protocol`, `@pkmn/client`, `@pkmn/dex`, `@pkmn/data`). Our code reads library data and never lists names by hand. A mapping to a target game's own numbers is generated from that game's pinned sources and checked by a spec.
- `src/script/`, `src/live/`, `src/gen3/`, `src/gen5/` and `src/patch/` import no DOM, no browser API and no emulator. `src/live/`, `src/gen5/` and `src/patch/` import nothing from Node, and `src/live/` nothing from a game backend, its specs aside; the import zones in `eslint.config.js` hold it.
- No silent drops: every battle log line becomes events or a dropped line, and an unknown line fails the specs.
- Formats that cross into the game carry a version: the instruction stream starts with one, and the ROM interpreter refuses a version it does not know.
- One rule lives in one module; every other place imports it.
- Ceilings for TypeScript: 300 lines per file, 60 per function, complexity 10, depth 3, 4 parameters. Split a file instead of exempting it. Specs keep the file ceiling and drop the function ceiling.
- C code in `rom/gen3/` follows the expansion's own style. Changes to upstream files stay as few and small as the work allows; new behaviour goes into our own files.
- Dependencies track their latest registry versions. Exception: TypeScript stays on 6.0 until typescript-eslint admits 7.x. A package joins `package.json` with the first code that uses it, because knip rejects unused ones.

## Checks before commit and push

- `npm run check` runs lint, `tsc -b`, the Prettier check, knip and the unit specs with coverage. CI runs it on every push to a `wave/**` branch and on every pull request. Run it on devbox before the push of a lane's last step and before a stage's pull request.
- A lane step runs on devbox only its touched specs, `npx tsc -b` and ESLint on its files, and what CI cannot run: the specs that skip without the pinned expansion tree (`.cache/rom/`) or the fetched Gen 5 sources, cores and site, and the module, ROM and emulator runs the step names. The integrator pushes the lane branch after each step, and a red CI run goes back to the step's builder.
- Coverage of `src/script/`, `src/live/`, `src/gen3/`, `src/gen5/` and `src/patch/` stays at 90 % of lines and branches or more.
- CI fetches pokebw2 at its pin (depth 1, partial and sparse: the files in `POKEBW2_FILES` and the folder of the class words), generates `build/gen5/bw2.json` with `node scripts/gen5-bw2.ts --quiet` and runs the Gen 5 code on it in `scripts/gen5-bw2-real.test.ts`. Without the file that spec skips on your machine and fails under CI. `scripts/gen5-bw2-battle-real.test.ts`, `scripts/gen5-bw2-text-real.test.ts`, `scripts/gen5-bw2-effects-real.test.ts`, `scripts/gen5-bars-real.test.ts`, `scripts/gen5-names-real.test.ts`, `scripts/gen5-growth-real.test.ts`, `scripts/gen5-pkm-real.test.ts`, `scripts/gen5-replay-real.test.ts`, `scripts/gen5-fixtures-real.test.ts`, `scripts/gen5-literals-real.test.ts`, `scripts/gen5-derived-real.test.ts`, `scripts/gen5-hand-lists-real.test.ts` and `scripts/gen5-turn-check-real.test.ts` run there too, and each fails under CI without the file. CI's log is public, so the quiet report and the specs' assertions show no number of pokebw2. The fallback, a committed table, goes to a gate when CI cannot fetch the pin on two runs at least a day apart, or when the fetch and the generator add more than 30 s to the check job (the median of five runs against the five before).
- A fixture under pokebw2's names holds invented numbers, its members in an order and widths of its own: in pokebw2's order with natural widths it ends up with the real offsets, sizes and bit places. `scripts/gen5-fixtures-real.test.ts` fails by name on a field at its real offset and bit whatever its size, on a first member at offset 0 in its real width, and on any other number equal to the generated one but a struct's alignment, 0 and -1 (every enum and table shares those by chance). Every `*.fixtures.ts` in `src/gen5/` and `scripts/` goes under it, and the C texts that specs hand to the generator's readers live in such modules, compared by what the readers compute from them. A spec's literal of a `src/gen5/bw2-numbers.ts` type passes `scripts/gen5-literals-real.test.ts`, which compares it with the generated file by the same rules. `scripts/gen5-derived-real.test.ts` runs each function that derives a hop, mask or value from the numbers on its fixture and on the generated file, and fails on an equal result; a new derive function joins its table or `scripts/gen5-derived-complete.ts` with its reason.
- Test first: a red test that fails for the right reason, then the code.
- lefthook runs Prettier and ESLint on staged files before each commit.
- devbox: one heavy check at a time (the full suite, a ROM build, the expansion's `make check`, e2e, a dev server for a tester). Vitest runs with at most 4 workers. Long runs go to the background. Another session may share the machine: read `free -g` before a heavy run.

## Change classes

Every change gets a class before work starts: the integrator proposes it, and the user can move it.

| Class      | What it is                                             | Process                                                             |
| ---------- | ------------------------------------------------------ | ------------------------------------------------------------------- |
| Small fix  | A bug or small task with a known cause and a local fix | Red test, fix, green; collected in a batch wave                     |
| Larger bug | The cause is unclear or spans modules                  | A written diagnosis first, then its issue, then the fix, test first |
| Feature    | New behaviour for the viewer                           | An issue inside a wave                                              |

## Issues and the board

- Every task is an issue with acceptance criteria. Its labels give its status (`approved`; `parked` with its trigger in the text; `needs triage`), its class (`small fix`, `larger bug`, `feature`) and its area (`area: script`, `area: gen3`, `area: rom`, `area: web`, `area: gen5`, `area: tooling`, `area: docs`). Its milestone names the roadmap step.
- The board gives each issue its Status (Approved, In wave, Gate, Done), its Wave and its Lane.
- A new issue needs the user's approval at a gate. A report from elsewhere stays at `needs triage` until a gate rules on it.

## Waves

- A wave runs as stages with no gate between them. A stage holds at most two lanes side by side; a stage that the rest depends on holds one. Each lane owns one issue or a few, its own branch, worktree and files, and runs planner, builders, reviewer and fixes before it merges.
- Branches: `wave/NN` from `master`. A stage's lanes branch from it as `wave/NN-s<k>a` and `wave/NN-s<k>b`, in the worktrees `~/code/ingame-replay-viewer-wa` and `-wb`, each with its own `node_modules`.
- A lane merges into the wave branch after its review. Each stage reaches `master` through a pull request that closes the stage's issues (`Closes #N`); CI runs on it. Its head is the wave branch frozen at the stage's end as `wave/NN-s<k>` (a one-lane stage uses its lane branch), so later stages stay out of a pull request that waits for its okay.
- The integrator queues heavy checks and runs one at a time.
- A wave ends with one gate: a table over its stages and lanes, the decisions taken without the user, and, once there is a page, a preview link on devbox over Tailscale (`tailscale ip -4`).
- Booking: `docs/waves/wave-NN.md` (goal, delivered, evidence, decided without the user, gate, rests). Documentation moves with the change in the same pull request.
- Rests become issue proposals at the gate; only approved ones become issues.
- A wave runs on the plan's weekly allowance, which every project of the account shares (user, 11.12.2026). No gate asks for a reading of the usage meter (user, 21.12.2026). When the user says the allowance runs short, one builder lane runs and planners and testers wait.

## Agents

- Roles in `.claude/agents/`:
  - `wave-planner`: plans a step that needs judgment; no commit.
  - `wave-builder`: builds one step, test first.
  - `wave-builder-opus`: builds a hard step on Opus: one a `wave-builder` ended STUCK, or one the planner marks hard.
  - `wave-reviewer`: checks claims against the code.
  - `wave-scout`: finds and counts.
  - `wave-tester`: tries a page in a real browser.
- `wave-builder` runs at effort medium, hard steps go to `wave-builder-opus`, and the builders and the tester keep their prompt cache for an hour (`experimental.cacheTtl`). It began as a trial on 11.12.2026, as in ps-dashboard-2, and the user kept it at wave 10's gate on 24.12.2026; `docs/agent-costs.md` holds the figures.
- Each agent file names its model by its full ID: Opus 5.6 for the planner, the hard-step builder and the tester, Sonnet 5.6 for the builder, the reviewer and the scout (user, 21.12.2026; the scout's model by the integrator, W9-198). A change of model gets a dated entry in `docs/agent-costs.md`.
- One fresh agent per step. It starts from the wave's brief, the lane's plan and ledger, and `git log`, and writes its step into the ledger before it stops. A follow-up of the same step within 50 minutes (a red CI run, a reviewer's finding) goes to the same agent with SendMessage, whose cache still holds its context.
- Briefs, plans and ledgers live in `.waves/NN/`, which is gitignored; the booking in `docs/waves/` keeps what lasts.
- Never sleep or poll for a result; a background task or a monitor reports the end.
