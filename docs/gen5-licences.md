# The Gen 5 page's licences and sources

The Gen 5 page runs Black 2 in EmulatorJS 4.2.3, its melonDS core and RetroArch (#79). Since #266 it runs a build of that core that we compile ourselves ("Our own build of the core"). All three are under the GNU General Public License, version 3 (GPL-3.0). This file records how we read that licence, where the parts that carry it live, and what a public page still needs. It is our reading, not legal advice.

## The reading

The viewer's code drives the emulator in the same browser tab. We treat the page and the emulator as one program, so the page as a whole goes to each visitor under GPL-3.0. That is reading (a) of #79, which the user chose on 24.11.2026.

The repository's own code stays under the MIT licence in `LICENSE`. GPL-3.0 lets MIT code join a GPL whole, the same reasoning ADR 0007 gives. A spec holds `LICENSE` as it is.

So the page owes each visitor:

- a notice before the file input that names GPL-3.0, says there is no warranty and links the licence (GPL-3.0, section 5(d));
- the GPL's full text and every copyright notice the parts ship (section 4);
- the build's date and commit, and what the build combined (section 5(a));
- the source of every file it sends, at the exact version sent, on the same host (section 6(d)).

The licence ids follow the notices at the pins. Every GPL notice there, in melonDS, RetroArch, EmulatorJS and its build scripts, says "either version 3 of the License, or (at your option) any later version", so the manifest names each `GPL-3.0-or-later`. The page as a whole goes out under version 3.

The save the page serves is not code. The game wrote its bytes during our play from New Game on the build machine (`docs/gen5-save.md`), and the page offers it under the repository's MIT licence as far as it is ours.

## What the page shows

The notice stands in `src/web/gen5/index.html` as `#licence-notice`, above the file input. It links `licences.html`.

The licences page holds, in this order:

1. what the page runs and how it is licensed, and that the viewer unpacks the core with its own code;
2. the build's date and commit, with a link to the repository at that commit, and a sentence when the build machine had changes the commit lacks;
3. where the build machine holds our own build of the core: the day we built it, the commit and the script, the sources it comes from and the flags we add;
4. a table of every file the page sends, with its component, version, licence and source, and the viewer's own files by rule: the page, its unpacker of the core and the saves;
5. one line per source archive: its commit and how we know that commit, its size, the SHA-256 of its tar, a link to the archive and one to the upstream repository at that commit;
6. the copyright notices, each quoted whole from its file at the pin;
7. the licence texts: the GPL, the MIT texts and the licences of the parts the core compiles in.

## Where it lives

- `scripts/gen5-manifest.ts` lists every file the page serves from EmulatorJS's packages. Each file names its components; each component names its version, licence, source by commit and notice files. The servers answer no other file of the site.
- `scripts/gen5-notices.ts` names, for each component, the files at its pin that hold its notices and those of the parts its build compiles in, and the folders whose files each carry their own notice. It quotes nothing. The list comes from the build files at the pins: RetroArch's `Makefile.emulatorjs` and `Makefile.common`, melonDS's `Makefile.common`. Emscripten's parts follow the link flags in `Makefile.emulatorjs`.
- `scripts/gen5-sources.ts` fetches each source's commit into a bare repository under `.cache/gen5/sources/git/`. It keeps a ref under `refs/pins/` on that commit, writes the archive with `git archive` and checks the tar's SHA-256 against the pin before it places the file.
- `scripts/gen5-licences-read.ts` reads each notice and the GPL's text from the bare repositories with `git show <commit>:<path>`, and every file of such a folder in one `git cat-file --batch`. `scripts/gen5-notice-groups.ts` groups those files by their opening comment. `scripts/gen5-licences.ts` turns them into the page and escapes every string it got from a file.
- `scripts/gen5-core-build.ts` builds our core, and `scripts/gen5-own-core.ts` reads the stamp in it and puts it into the built page.
- `scripts/gen5-built.ts` writes `licences.html` beside the built page. The dev server (`scripts/gen5-serve.ts`) makes it on each request. Both answer `/source/<archive>` for the manifest's archives alone.
- `src/gen5/unpacker.ts` names the page's unpacker and its path, which the page, the build, the manifest and both servers read (see "The core's unpacker").
- `scripts/gen5-licences-shot.ts` checks it all in a browser: the notice above the file input at 360 px, the licences page, and a `HEAD` to every source link.

Run `node scripts/gen5-sources.ts` once before you build. Without the archives the build stops and says so.

Nothing fetched is committed: not the archives, not the bare repositories, not the built page. The GPL's text comes from melonDS's `LICENSE` at its pin, the same text the core ships as `license.txt`.

## Our own build of the core

EmulatorJS publishes the core with Emscripten's Asyncify on 5,028 of its 8,215 functions, so that the core can sleep while it waits for the sound. Those checks cost time in every frame. `node scripts/gen5-core-build.ts` builds the core from the same commits and leaves the checks on 795 functions: the ones seen on the stack at such a wait, and every function that reaches the sleep by direct calls. The linker finds no way through calls by pointer. For those we rely on the runs: the core slept on one path alone in a battle (`docs/gen5-spike.md`, "Our own build of the core"), and a whole replay and whole battles in Showdown's room played through on it.

The script needs `make`, `python3` and `7z` on Linux x86-64, and the repositories that `node scripts/gen5-sources.ts` fetches. It fetches the compiler itself.

- **The sources.** The script checks out melonDS and RetroArch at the pins of `scripts/gen5-pins.ts`, from the bare repositories that the archives come from. It refuses a checkout at another commit or with a changed file, and removes what an earlier build left there. So the archives under `/source/` are the source of both cores, ours and the published one.
- **The build.** It calls the make files with the arguments of EmulatorJS's build scripts and compiles with Emscripten 4.0.8, whose release archive it pins by its SHA-256. `scripts/gen5-core-flags.ts` holds the flags we add.
- **The stamp.** The script writes the build's name, those flags, the viewer's commit and the day into the core's archive as `viewer.json`. EmulatorJS passes over the file. The licences page reads it from the core the page sends. Commit before you build: a stamp from a tree with changes makes the page say so.
- **The components.** Our core's row names the five components of the published one, Emscripten's runtime and zlib among them, with the same licences, notices and sources.
- **The snapshot.** The build of the page copies the core into `build/gen5/page/`, beside the licences page that describes it. A core you build later reaches the visitor with the next build of the page. The dev server takes the newest core and writes its licences page at each request.
- **Without it.** Where nobody has built our core, the page runs the published one from our own server. The speed line says so, and on a replay the status line does too. The licences page does not name ours. A core without a stamp stops the build of the page with the script's name.

CI builds no core. `scripts/gen5-core-commits.test.ts` finds the commits of melonDS and RetroArch, the compiler's LLVM commit and zlib's version in our core's bytes too, on a machine that holds it.

EmulatorJS asks its public CDN for a core that its own request does not get. So the page fetches the core from its own server first (`src/web/gen5/core-fetch.ts`) and hands it to EmulatorJS as a Blob URL. Without a core the game does not start and the page says why.

EmulatorJS would also pick among its cores by itself: by WebGL 2, by its menu's settings of an earlier visit and by a report it fetches. `src/web/gen5/one-core.ts` writes the settings that pick the core at each start and takes them out of the menu, so EmulatorJS asks for the core the page has fetched. The address picks the thread core. A browser without WebGL 2 gets the legacy core that EmulatorJS publishes, from our own server. We build the plain core alone. `scripts/gen5-one-core-real.test.ts` runs the pinned `emulator.js` on each of these states.

## The commits behind the core

The published core's package names no commit of melonDS or RetroArch. The core's own bytes do: its wasm holds melonDS's version string `0.9.3 18a057d` and RetroArch's git hash `6dd4353`. Both resolve in EmulatorJS's forks.

The build scripts' commit is an inference from dates. Each core's `build.json` names the scripts' version 2.0.2, and `b24e5b5` was the head of EmulatorJS/build's main branch around the core's build day. Nothing in the core's bytes names that commit.

`scripts/gen5-pins.ts` records each commit with its basis in a few words, and the licences page prints that basis beside the archive: the registry's `gitHead` for EmulatorJS, the commit named in the core's own bytes for melonDS and RetroArch, the inference from dates for the build scripts, the tag of the version the served file equals or names for nipplejs and Socket.IO, and for Emscripten and zlib the chain in the next section.

## The compiler's runtime and zlib

Emscripten compiled and linked both builds of the core, and RetroArch's web build links zlib through Emscripten's port (`-s USE_ZLIB=1` in `Makefile.emulatorjs`); RetroArch's copy in `deps/libz` is not compiled in. Both are components of the core with a pinned source of their own, so the licences page quotes their notices from their own trees.

Which Emscripten:

- The published core's wasm names its compiler as `21.0.0git (https:/github.com/llvm/llvm-project 23e3cbb2e82b62586266116c8ab77ce68e412cf8)`. A spec finds that commit in all four cores, and in ours, which we compile with 4.0.8.
- Each Emscripten release pins its LLVM commit in the `DEPS` file of emscripten-releases. Of the tagged releases, only 4.0.8 and 4.0.8-asserts name `23e3cbb`, and both name the emscripten commit `70404ef`, the tag 4.0.8.
- The build scripts' `build_env.sh` names emsdk 3.1.74 for a local build, and their CI took the version from a setting the pin does not hold. So the release is an inference, and the licences page says so beside the archive.
- The repository emscripten-releases held that LLVM commit for 13 days, across 47 emscripten commits. None of them changed `LICENSE`, the library notices below or the zlib port, so the notices are the same whichever of those commits built the core.

Which zlib:

- Emscripten's `tools/ports/zlib.py` at `70404ef` names version 1.3.1 and fetches GitHub's archive of zlib's tag `v1.3.1`; the port's SHA-512 is that archive's. The tag points at commit `51b7f2a`. The core's wasm holds the string `1.3.1`, and a spec finds it in all four cores.
- zlib's notice stands in `zlib.h`, lines 1 to 23. Its `LICENSE` at the tag still names the years 1995-2022, so the page quotes `zlib.h`.

What of Emscripten the core holds, from the link flags and the strings in the wasm:

- the JavaScript runtime, which is the core's glue `melonds_libretro.js`, with Node.js's `path` code: Emscripten's `LICENSE`, MIT or NCSA, with Node's MIT notice;
- musl, the C library: `system/lib/libc/musl/COPYRIGHT`, MIT;
- libc++, libc++abi and compiler-rt: each its `LICENSE.TXT`, Apache-2.0 with the LLVM exception and the older NCSA and MIT texts;
- dlmalloc, the default allocator, which no flag changes: `system/lib/dlmalloc.c`, lines 52 to 55, public domain.

Left out: libunwind, mimalloc, emmalloc and SDL, which no flag links in, and the tools of LLVM and Binaryen, which made the output but put none of their code in it.

GPL-3.0 leaves a work's System Libraries out of its Corresponding Source, and section 1 counts the compiler that produced the work as a Major Component. A System Library is a part that "serves only to enable use of the work with that Major Component, or to implement a Standard Interface for which an implementation is available to the public in source code form." Emscripten's runtime and libraries fit that reading, so their source may not be owed, while their MIT notices are owed all the same. zlib is in doubt: Emscripten ships the recipe of its port, not zlib itself. The page offers both sources anyway, so no reading changes what it serves.

## libretro-common's notices

The files of libretro-common carry notices of their own, and they differ. Two files the build compiles, `encodings/encoding_base64.c` and `utils/md5.c`, state other terms than the MIT notice most files carry, and some files carry no notice at all. So no notice is typed for the folder. The page takes the opening comment of every `.c` and `.h` file under `libretro-common/` at RetroArch's pin, which is more than the build compiles, and groups the files by that text. Each distinct text stands once, with how many files carry it and, for ten files or fewer, their paths. Where a comment names its own file, the page reads `<this file>` in its place, so the MIT notices that differ only in that name form one group. Files that open with no comment stand by path under "No notice in the file".

## What a public page still needs

The page now runs on the build machine alone. Before it goes public:

- The host serves an archive of our own repository at the build's commit beside the other archives, and one at the commit in our core's stamp where that is another: the script and the flags that built the core are part of its source. Today the page links the repository at both commits.
- The host keeps every archive for as long as it serves the build that needs it.
- The deploy copies exactly the manifest's files, the built page and the archives, and refuses a tree with local changes.
- A request log of the live page shows each archive answering 200.

The public Gen 5 page's own issue takes these, next to #62.

## The core's unpacker

EmulatorJS packs each core as a 7z archive and unpacks it with `data/compression/extract7z.js`. That file ships with no licence. It came from another website in 2021 and has not changed since, and nobody names its author or its source. So the page no longer sends it: on 25.11.2026 the user chose that the viewer unpacks the core with its own code.

The page sets `window.EJS_paths` so that EmulatorJS fetches `/extract7z.js` instead: a worker of the viewer's own, under the repository's MIT licence. It speaks the messages EmulatorJS's `compression.js` waits for: progress, one message per file, then done. On a broken archive it posts done and throws the decoder's sentence, so EmulatorJS stops with its own error instead of waiting. The manifest no longer lists EmulatorJS's file, both servers answer it with a 404, and a run whose page asks for it fails on its request log.

The code:

- `src/gen5/range-decoder.ts` and `src/gen5/lzma.ts` decode LZMA, `src/gen5/lzma2.ts` LZMA2's chunks, and `src/gen5/seven-zip.ts` with its header, files and reader modules the 7z container. It reads LZMA2 and LZMA, the two methods the cores use, checks every CRC the archive carries and refuses any other method by name. Before it allocates, it refuses a header that names more items than its bytes can hold, and folders that unpack to more than 64 MiB; the largest core unpacks to about 6 MB.
- `src/gen5/core-unpack.ts` holds the worker's logic, and `src/gen5/unpacker.ts` the script's name and its path.
- `src/web/gen5/extract7z.ts` is the worker's shell. EmulatorJS starts it from a Blob URL, where a module could not load its imports, so `scripts/gen5-built.ts` bundles it into one classic script, for the build and for the dev server.

We wrote the decoder from these texts:

- `lzma-specification.txt` by Igor Pavlov (2015), from the LZMA SDK, which is in the public domain: the range coder and LZMA's symbols.
- `7zFormat.txt` from the LZMA SDK: the 7z container.
- "The .xz File Format" by Lasse Collin and Igor Pavlov, in the public domain, section 5.3.1: LZMA2's dictionary property.
- The section "LZMA2 format" of the English Wikipedia article "Lempel-Ziv-Markov chain algorithm": LZMA2's chunk layout. We took the layout's facts from it, and no code or text.

The builders of the decoder did not open `extract7z.js`, the LZMA SDK's code, any npm package of a 7z or LZMA decoder, or the planner's probe script, which they only ran. They checked the decoder against that probe: for all four fetched cores, every unpacked file had the same SHA-256. A spec unpacks the four cores with our decoder and finds the commits of melonDS and RetroArch in them; CI runs it on the fetched packages.

## Showdown's own client

Since #185 the build machine serves Showdown's own client for live play, on a server and a port of its own (`scripts/live-client-serve.ts`; `docs/gen5-backend.md`, "Showdown's own client"). It is another program than the Gen 5 page, so it has a licences page of its own instead of rows in the Gen 5 page's manifest.

The client is under the GNU Affero General Public License, version 3 (AGPL-3.0): its `LICENSE`, its `package.json` and its README say so. Its build compiles two modules of Showdown's server and builds its data files from the server's data, and the server is under the MIT licence. We read the licences this way:

- We send the client's built code to each browser, so the client server offers the Corresponding Source itself (AGPL-3.0, section 6).
- We change the client before its build, so the changed client offers its source to everyone who uses it over the network (section 13).
- The server's parts in the build ask for the server's MIT notice.

The client server answers `/licences.html`, and edit rule E6 links it from the footers of both clients. The page holds, in this order:

1. what the server sends, under which licences, and the offer of the source;
2. the viewer's commit the server runs from, and the viewer's commit the build ran from (the record's), each with a link to the repository at that commit or the reason it names none: a tree with changes, or no git;
3. the edit list as the build applied it, from the record: each rule's id, its words, what it finds and what it puts, and each file with its count of places;
4. one line per source archive, the client's and the server's: its commit and how we know that commit, a link to the archive under `/source/`, its size, the SHA-256 of its tar and a link to the upstream repository at that commit;
5. the leading comment of each file of `js/lib/` and `style/fonts/` the two pages load, and of each style sheet that loads a font, or a sentence for a file that opens with none;
6. the licence texts: the AGPL from the client's `LICENSE` and the MIT text from the server's.

Where it lives:

- `scripts/live-client.ts` pins both sources by commit and tar hash. Its fetch places both archives in `.cache/showdown/sources/` through `placeArchive` of `scripts/gen5-sources.ts`, which checks each tar's SHA-256 against the pin.
- `scripts/live-client-edits.ts` holds the edit list, which the fetch applies. `scripts/live-client-record.ts` writes what it applied, with the viewer's commit, into `irv-edit-record.json` in the client's checkout, and reads it back; the page prints that record.
- `scripts/live-client-licences-read.ts` reads the inputs, and `scripts/live-client-licences.ts` builds the page and escapes every string it got from a file.
- The client server builds the page once at its start. A build without the record counts as not built: live play says to fetch again and goes on with the stand-in. The server does not start when an archive or a licence text is missing or the record has another version or shape. That stops live play with an error that names the missing file, the stand-in included, so the client never runs without its source. It answers `/source/<archive>` for the two archives alone.

Nothing fetched is committed: not the archives, not the client's checkout, not its build.
