// The HTML of the two windows' start page (#247, scripts/live-start.ts), our own and plain. A page
// asks nothing of another host: its style and scripts stand in it, and its addresses are this
// server's, its twin's and the page server's. Every value in a page is ours or comes through a
// check: the host name through `plainHost`, the teams from scripts/live-teams.ts.
import { escapeHtml } from './gen5-html.ts'
import { TEAMS_KEY } from './live-team-line.ts'

/** The name of each window while it has none. */
export const SEAT_NAMES = { own: 'Red', friend: 'Blue' } as const

const STYLE = `body { font-family: system-ui, sans-serif; margin: 1rem; max-width: 60rem; }
.windows { display: flex; gap: 2rem; }
.windows a { font-size: 1.3rem; }
li { margin: 0.4rem 0; }`

/** Opens a link's window at half the screen's width, on its side of it; a blocked window leaves
 * the click to the link. */
const OPEN_BESIDE = `for (const link of document.querySelectorAll('a[data-side]')) {
  link.addEventListener('click', (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return
    const width = Math.floor(screen.availWidth / 2)
    const left = (screen.availLeft || 0) + (link.dataset.side === 'right' ? width : 0)
    const size = 'width=' + width + ',height=' + screen.availHeight
    const place = 'left=' + left + ',top=' + (screen.availTop || 0)
    if (window.open(link.href, link.target, 'popup,' + size + ',' + place)) event.preventDefault()
  })
}`

const document = (title: string, body: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${title}</title>
<style>
${STYLE}
</style>
</head>
<body>
${body}
</body>
</html>
`

export interface StartPageLinks {
  /** The way into your friend's window, an address of the second server. */
  readonly friend: string
  /** The way into your window, a path of this server. */
  readonly own: string
  /** The add-on on the page server. */
  readonly addon: string
  /** The page server serves Emerald's page too, so the add-on offers it in a Gen 9 battle. */
  readonly emerald: boolean
}

const windowLink = (side: 'left' | 'right', href: string, target: string, words: string) =>
  `<a href="${escapeHtml(href)}" target="${target}" data-side="${side}">${words}</a>`

function windows({ own, friend }: StartPageLinks): string {
  return `<div class="windows">
<p>${windowLink('left', own, 'irv-you', 'Your window')}<br />You play here, as ${SEAT_NAMES.own}.</p>
<p>${windowLink('right', friend, 'irv-friend', 'Your friend’s window')}<br />Your friend plays here, as ${SEAT_NAMES.friend}.</p>
</div>`
}

/** What the page says of the games: the ones to play in, the format of each and its button. */
const LEAD =
  'With a team, click in both windows the Pokémon that leads. A Random Battle has no lead to pick.'
const BLACK2_ALONE = {
  games: 'Black 2',
  format: 'Choose the format [Gen 5] OU and one of your teams',
  random: ' You can also choose [Gen 5] Random Battle, which needs no team.',
  button: '“Play in Black 2”',
}
const BOTH_GAMES = {
  games: 'Black 2 or in Emerald',
  format:
    'Choose the format [Gen 5] OU for Black 2 or [Gen 9] OU for Emerald, and one of your teams',
  random:
    ' You can also choose a format that needs no team: [Gen 5] Random Battle for Black 2, or [Gen 9] Random Battle, [Gen 9] Random Doubles Battle or [Gen 8] Random Battle for Emerald.',
  button: '“Play in Black 2” (or “Play in Emerald”)',
}

/** The steps, in the words of the buttons of Showdown's clients at the pin. */
function steps({ addon, emerald }: StartPageLinks): string {
  const [you, friend] = [SEAT_NAMES.own, SEAT_NAMES.friend]
  const { format, random, button } = emerald ? BOTH_GAMES : BLACK2_ALONE
  return `<h2>Steps</h2>
<ol>
<li>Install <a href="${escapeHtml(addon)}">the add-on</a>, also if you have one from an earlier day. You need a userscript manager such as Violentmonkey.</li>
<li>Open both windows with the two links above. If one was open already, reload it. A larger window shows the battle larger, so make yours as large as you like. Your friend’s window plays on Showdown as always.</li>
<li>In your window, press “Find a user” and type ${friend}, or the name your friend’s window shows. Press “Open” (in the new client, “Look up”), then “Challenge”.</li>
<li>${format}, and press “Challenge”.${random}</li>
<li>In your friend’s window, press “Accept”. It shows a challenge of ${you}.</li>
<li>${LEAD} Press ${button} over the scene in your window. The page asks for your game file the first time.</li>
<li>Pick your moves in the game or on Showdown’s buttons, whichever you see.</li>
</ol>`
}

/** The start page: the two windows and the steps. */
export function startPageHtml(links: StartPageLinks): string {
  return document(
    'Two players on one PC',
    `<h1>Two players on one PC</h1>
<p>You play your battle in ${(links.emerald ? BOTH_GAMES : BLACK2_ALONE).games}. Your friend plays it on Showdown.</p>
${windows(links)}
${steps(links)}
<script>
${OPEN_BESIDE}
</script>`,
  )
}

/** JSON that may stand inside a `<script>`. */
const inScript = (value: string): string => JSON.stringify(value).replaceAll('<', '\\u003c')

/** The page on a window's way into the client: it writes the sample teams where the storage holds
 * none and opens the client. */
export function seatPageHtml(teamLines: readonly string[]): string {
  return document(
    'Opening Showdown',
    `<p><a href="/">Open Showdown</a></p>
<script>
try {
  const storage = window.localStorage
  if (!storage.getItem(${inScript(TEAMS_KEY)})) storage.setItem(${inScript(TEAMS_KEY)}, ${inScript(teamLines.join('\n'))})
} catch {
  // A browser that refuses its storage still opens the client, without the sample teams.
}
location.replace('/')
</script>`,
  )
}
