// The licences page of Showdown's own client on the build machine (#185, D3): what the client
// server sends and under which licence, the viewer's commit that builds and changes the client,
// each rule of the edit list (scripts/live-client-edits.ts) with its files and counts, both
// source archives, the notices of the files of js/lib/ and style/fonts/ the pages load, and both
// licence texts. Pure: scripts/live-client-licences-read.ts reads the inputs, and every string
// from a file goes in escaped. Both clients' footers link it (edit rule E6).
import { archiveName, type Source, VIEWER_REPOSITORY } from './gen5-manifest.ts'
import { archiveHref } from './gen5-files.ts'
import { escapeHtml, link, pre, short } from './gen5-html.ts'
import { CLIENT_SOURCE, SERVER_SOURCE } from './live-client.ts'
import { type EditRule, literalText } from './live-client-edits.ts'
import type { ClientLicencesInput, LoadedFile } from './live-client-licences-read.ts'
import type { ViewerCommit } from './live-client-record.ts'

const treeOf = (repository: string, commit: string) => `${repository}/tree/${commit}`

/** Where the viewer's commit stands, or why the page names none. */
function viewerLine(viewer: ViewerCommit): string {
  const where =
    'scripts/live-client.ts fetches and builds the client there, and scripts/live-client-edits.ts holds the edit list.'
  if ('commit' in viewer) {
    const at = link(
      treeOf(VIEWER_REPOSITORY, viewer.commit),
      "The viewer's repository at that commit",
    )
    return `<p>This server runs from commit ${escapeHtml(viewer.commit)} of the viewer's repository; ${where} ${at}.</p>`
  }
  const why =
    viewer.unknown === 'changes'
      ? 'This server runs from a tree with changes that no commit holds, so this page names no commit.'
      : "This server could not read the viewer's commit with git, so this page names no commit."
  return `<p>${why} ${where} ${link(VIEWER_REPOSITORY, "The viewer's repository")}.</p>`
}

/** The commit the build's fetch ran from, or why the record names none. */
function buildLine(build: ViewerCommit): string {
  if ('commit' in build) {
    const at = link(
      treeOf(VIEWER_REPOSITORY, build.commit),
      "The viewer's repository at that commit",
    )
    return `<p>The build applied the rules below at commit ${escapeHtml(build.commit)} of the viewer's repository. ${at}.</p>`
  }
  const why =
    build.unknown === 'changes'
      ? 'The build ran from a tree with changes that no commit holds, so this page names no commit for it.'
      : "The build could not read the viewer's commit with git, so this page names no commit for it."
  return `<p>${why}</p>`
}

function intro(input: ClientLicencesInput): string {
  return `<h1>Licences and source code</h1>
<p>This server sends Pokémon Showdown's client, changed by the edit list below, for live play on the build machine. The client is under the GNU Affero General Public License, version 3 (AGPL-3.0). Its build compiles two modules of Pokémon Showdown's server and builds its data files from the server's data; the server is under the MIT licence. Anyone who uses this changed client may download its source here: the two archives below hold the client and the server at the commits the build used, and the edit list says what the build changed.</p>
${viewerLine(input.viewer)}
${buildLine(input.build)}
<p>${link('/', 'Back to the client')}</p>`
}

const places = (count: number) => `${String(count)} ${count === 1 ? 'place' : 'places'}`

/** What a rule finds: the text itself when it finds one string as it is, else its pattern. */
function findsWhat(find: RegExp): string {
  const text = literalText(find)
  return text === undefined
    ? `the pattern <code>${escapeHtml(find.source)}</code>`
    : `the text <code>${escapeHtml(text)}</code>`
}

function editItem(rule: EditRule): string {
  const files = Object.entries(rule.files).map(
    ([file, count]) => `<li><code>${escapeHtml(file)}</code>: ${places(count)}</li>`,
  )
  return `<li id="edit-${escapeHtml(rule.id)}"><b>${escapeHtml(rule.id)}</b>: ${escapeHtml(rule.words)}. It finds ${findsWhat(rule.find)} and puts <code>${escapeHtml(rule.put)}</code> in:
<ul>
${files.join('\n')}
</ul></li>`
}

function editsSection(input: ClientLicencesInput): string {
  return `<h2 id="edits">Changes to the client</h2>
<p>The fetch applies these rules to the client's source before the build, in this order. It stops before writing any file when a rule finds another number of places in a file than listed here.</p>
<ol>
${input.edits.map(editItem).join('\n')}
</ol>`
}

function archiveItem(source: Source, bytes: number): string {
  const size = bytes.toLocaleString('en-US')
  const upstream = link(treeOf(source.repository, source.commit), 'The repository at that commit')
  return `<li>${escapeHtml(source.name)} at commit ${escapeHtml(source.commit)} (${escapeHtml(source.basis)}): ${link(archiveHref(source), archiveName(source))} (${size} bytes). SHA-256 of the unpacked tar: <code>${escapeHtml(source.tar)}</code>. ${upstream}.</li>`
}

function sourcesSection(input: ClientLicencesInput): string {
  return `<h2 id="sources">Source code</h2>
<ul>
${input.archives.map(({ source, bytes }) => archiveItem(source, bytes)).join('\n')}
</ul>`
}

function loadedItem(file: LoadedFile): string {
  const notice =
    file.notice === undefined ? '<p>It carries no leading comment.</p>' : pre(file.notice)
  return `<h3><code>/${escapeHtml(file.path)}</code></h3>
<p class="from">Loaded by ${file.by.map((by) => escapeHtml(by)).join(', ')}</p>
${notice}`
}

function loadedSection(input: ClientLicencesInput): string {
  return `<h2 id="notices">Notices of the files the pages load</h2>
<p>The files of <code>js/lib/</code> the two pages load, the fonts of <code>style/fonts/</code> their style sheets load, and each style sheet that loads a font, each with the comment it opens with.</p>
${input.loaded.map(loadedItem).join('\n')}`
}

function licenceTexts(input: ClientLicencesInput): string {
  return `<h2 id="licence-texts">Licence texts</h2>
<h3>GNU Affero General Public License, version 3</h3>
<p class="from">LICENSE of the client, at commit ${short(CLIENT_SOURCE.commit)}</p>
${pre(input.agpl)}
<h3>MIT licence</h3>
<p class="from">LICENSE of the server, at commit ${short(SERVER_SOURCE.commit)}</p>
${pre(input.mit)}`
}

const STYLE = `body { font-family: system-ui, sans-serif; margin: 1rem; max-width: 60rem; }
body { overflow-wrap: anywhere; }
pre { white-space: pre-wrap; font-size: 0.8rem; }
.from { font-size: 0.85rem; color: #555; }`

/** The licences page for `input`. */
export function clientLicencesHtml(input: ClientLicencesInput): string {
  const sections = [
    intro(input),
    editsSection(input),
    sourcesSection(input),
    loadedSection(input),
    licenceTexts(input),
  ]
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Showdown's client: licences and source code</title>
<style>
${STYLE}
</style>
</head>
<body>
${sections.join('\n')}
</body>
</html>
`
}
