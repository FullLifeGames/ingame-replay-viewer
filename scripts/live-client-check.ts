// The change check of live play (#178, D7). The add-on hooks the `receive` of Showdown's own
// client, calls its `send` and asks it whether it is offline: the old one's `app` and the new one's
// `PS`, both read from the window. It looks at what that `send` sends for a pick among the client's
// own buttons and for its Cancel. In the battle room it finds the scene, asks whether the room is
// still open and mutes the battle's sound. It sees whether the new client draws its controls into
// the scene, in `.overlay-controls`, or under it, in `.battle-controls` with a `.whatdo` or the old
// client's `.controls`. For the larger frame it moves the chat, its field, the list of users and
// the new client's column by a style rule (src/web/addon/room-wide.ts).
//
// This script reads fourteen files of the client's public source at a ref from GitHub's raw host
// alone and looks for the names, signatures and build settings the add-on relies on. It prints each
// anchor found or missing and exits 1 on a missing one. The anchors are names, no copied code. It
// never asks Showdown's own servers.
//
//   node scripts/live-client-check.ts [--ref <ref>]      (master by default)
//
// The plans read the client at ce010f8d7c2a526368797e381a5be6b12f23a17b.
import { parseArgs } from 'node:util'

/** A name or signature the add-on relies on, and what it stands for. */
interface Anchor {
  readonly text: string
  readonly role: string
}

interface ClientFile {
  readonly path: string
  readonly anchors: readonly Anchor[]
}

const RAW_HOST = 'raw.githubusercontent.com'
const REPOSITORY = 'smogon/pokemon-showdown-client'

export const CLIENT_FILES: readonly ClientFile[] = [
  {
    path: 'play.pokemonshowdown.com/src/oldclient/client.js',
    anchors: [
      { text: 'window.app = this', role: 'the old client puts its object on the window' },
      { text: 'receive: function (data)', role: 'the old client’s receive' },
      { text: 'send: function (data, room)', role: 'the old client’s send' },
      {
        text: 'self.receive(msg.data)',
        role: 'the old client’s socket hands each message to receive',
      },
      { text: 'self.isDisconnected = true', role: 'the old client says that it is offline' },
      {
        text: 'this.socket.readyState !== SockJS.OPEN',
        role: 'the old client’s send keeps a command while its socket is not open',
      },
      {
        text: 'app.send(data, this.id)',
        role: 'the old client’s rooms send through the object with their own ID',
      },
      { text: "this.el.id = 'room-' + this.id", role: 'the old client’s ID of a room’s element' },
      { text: 'delete this.rooms[id]', role: 'the old client takes a closed room out of its list' },
    ],
  },
  {
    path: 'play.pokemonshowdown.com/src/client-main.ts',
    anchors: [
      { text: 'export const PS', role: 'the new client’s object' },
      { text: 'receive(msg: string)', role: 'the new client’s receive' },
      { text: 'send(msg: string, roomid', role: 'the new client’s send' },
      {
        text: 'PS.send(msg, this.id)',
        role: 'the new client’s rooms send through the object with their own ID',
      },
      { text: 'isOffline = false', role: 'the new client says whether it is offline' },
      {
        text: 'this.connection.send(',
        role: 'the new client’s send goes through the object’s connection',
      },
      { text: 'rooms: { [roomid: string]', role: 'the new client’s list of its rooms' },
      { text: 'delete this.rooms[', role: 'the new client takes a closed room out of its list' },
    ],
  },
  {
    path: 'play.pokemonshowdown.com/src/client-connection.ts',
    anchors: [
      { text: 'PS.receive(data)', role: 'the new client’s socket hands each message to receive' },
      { text: 'PS.isOffline = true', role: 'the new client goes offline with its connection' },
      { text: 'connected = false', role: 'the new client’s connection says whether it is up' },
      {
        text: 'if (!this.connected) {',
        role: 'the new client’s connection keeps a command while it is down',
      },
    ],
  },
  {
    path: 'play.pokemonshowdown.com/src/oldclient/client-battle.js',
    anchors: [
      { text: '<div class="battle">', role: 'the scene in the old client’s battle room' },
      {
        text: 'class="battle-controls" role="complementary"',
        role: 'the old client’s controls under the scene',
      },
      {
        text: `'<div class="whatdo">' + requestTitle`,
        role: 'the words of an open request there, by which the page shows the top screen alone',
      },
      {
        text: `var buf = '<div class="controls">'`,
        role: 'the box of the old client’s wait with its Cancel, whose place tells the frame’s',
      },
      {
        text: 'name="skipTurn"',
        role: 'the old client’s Skip under the scene while a turn plays',
      },
      {
        text: 'class="battle-log-add"',
        role: 'the old client’s chat field, which makes way for the larger frame',
      },
      {
        text: 'class="battle-userlist userlist',
        role: 'the old client’s list of users, which makes way with it',
      },
      { text: "var buf = '/choose ';", role: 'the old client sends a pick as /choose' },
      { text: "this.send('/undo')", role: 'the old client takes a pick back with /undo' },
    ],
  },
  {
    path: 'play.pokemonshowdown.com/src/panel-chat.tsx',
    anchors: [
      {
        text: 'this.sendDirect(`/choose ${choices.toString()}|',
        role: 'the new client sends a pick as /choose',
      },
      { text: 'this.sendDirect(`/undo |', role: 'the new client takes a pick back with /undo' },
      {
        text: 'class="chat-log-add',
        role: 'the new client’s chat field, which makes way for the larger frame',
      },
      {
        text: "class={'userlist'",
        role: 'the new client’s list of users, which makes way with it',
      },
    ],
  },
  {
    path: 'play.pokemonshowdown.com/src/panels.tsx',
    anchors: [{ text: 'id={`room-${room.id}`}', role: 'the new client’s ID of a room’s element' }],
  },
  {
    path: 'play.pokemonshowdown.com/src/panel-battle.tsx',
    anchors: [
      { text: '<div class="battle">', role: 'the scene in the new client’s battle room' },
      {
        text: 'class="overlay-controls"',
        role: 'the new client’s controls that lie in the scene, off which the frame goes',
      },
      {
        text: 'class="battle-log hasuserlist" room={room} top={battleHeight}',
        role: 'the new client’s chat right under the scene in a narrow room, with the controls in it',
      },
      {
        text: 'class={`battle-controls',
        role: 'the new client’s controls under the scene',
      },
      {
        text: '<div class="whatdo">',
        role: 'the words of an open request there, by which the page shows the top screen alone',
      },
      {
        text: 'class="scrollable-battle-container" style={`width:${battleWidth}px`}',
        role: 'the new client’s column with the battle, as wide as the larger frame',
      },
      {
        text: 'class="battle-log hasuserlist" room={room} left={battleWidth}',
        role: 'the new client’s chat beside that column, which makes way for the larger frame',
      },
    ],
  },
  {
    path: 'play.pokemonshowdown.com/src/battle-sound.ts',
    anchors: [
      { text: 'export const BattleSound', role: 'the object that plays both clients’ sound' },
      { text: 'setMute(muted: boolean)', role: 'the add-on turns the battle’s sound off by it' },
      { text: 'muted = false', role: 'whether that sound is off' },
    ],
  },
  {
    path: 'play.pokemonshowdown.com/src/battle-dex.ts',
    anchors: [
      { text: 'export const Dex', role: 'the object that reads the player’s settings' },
      { text: 'prefs(prop: string)', role: 'the player’s sound setting in both clients' },
    ],
  },
  {
    path: 'play.pokemonshowdown.com/src/battle-tooltips.ts',
    anchors: [
      { text: 'id="tooltipwrapper"', role: 'the info box that the add-on hides over its frame' },
      {
        text: '$wrapper.html(innerHTML).appendTo(document.body)',
        role: 'the info box goes to the end of the body at each opening, behind our frame',
      },
      {
        text: "$elem.on('mouseover.battleTooltips', '.has-tooltip'",
        role: 'the elements that open the info box',
      },
      {
        text: "$('#tooltipwrapper').addClass('tooltip-locked')",
        role: 'the info box that the player locked, which the add-on leaves in sight',
      },
    ],
  },
  {
    path: 'play.pokemonshowdown.com/.htaccess',
    anchors: [
      { text: 'index-old.html', role: 'the old client’s page' },
      {
        text: 'RewriteRule ^battle-',
        role: 'a reload at a battle- address loads the client again',
      },
    ],
  },
  {
    path: 'play.pokemonshowdown.com/index-old.html',
    anchors: [
      {
        text: '/js/oldclient/client.js',
        role: 'the old client’s page loads its script, by which the add-on knows the page',
      },
    ],
  },
  {
    path: 'play.pokemonshowdown.com/index-new.html',
    anchors: [
      {
        text: '<script defer src="/js/client-main.js',
        role: 'the new client’s page loads its object as a classic script, by which the add-on knows the page',
      },
    ],
  },
  {
    path: '.babelrc',
    anchors: [
      {
        text: '"remove-import-export"',
        role: 'the build drops the export of the new client’s object',
      },
      {
        text: '"@babel/plugin-transform-block-scoping"',
        role: 'the build declares the new client’s object with var, so it lands on the window',
      },
    ],
  },
]

/** The part of a fetch answer the check reads. */
interface Answer {
  readonly ok: boolean
  readonly status: number
  text(): Promise<string>
}

export type Fetch = (url: string) => Promise<Answer>

/** The address of a file of the client at a ref on GitHub's raw host. */
const rawUrl = (ref: string, path: string): string =>
  `https://${RAW_HOST}/${REPOSITORY}/${encodeURI(ref)}/${path}`

/** A fetch that refuses every address off GitHub's raw host before it asks. */
export const rawOnly =
  (fetch: Fetch): Fetch =>
  (url) =>
    new URL(url).host === RAW_HOST && new URL(url).protocol === 'https:'
      ? fetch(url)
      : Promise.reject(new Error(`live-client-check reads from https://${RAW_HOST} alone: ${url}`))

/** The file's text, or why there is none. */
async function read(fetch: Fetch, url: string): Promise<{ text: string } | { why: string }> {
  try {
    const answer = await fetch(url)
    if (!answer.ok) return { why: `GitHub answered ${String(answer.status)}` }
    return { text: await answer.text() }
  } catch (error) {
    return { why: error instanceof Error ? error.message : String(error) }
  }
}

/** Looks for each anchor at the ref, writes one line per anchor, and gives the exit code. */
export async function runCheck(
  ref: string,
  fetch: Fetch,
  write: (line: string) => void,
): Promise<number> {
  let missing = 0
  for (const file of CLIENT_FILES) {
    const got = await read(fetch, rawUrl(ref, file.path))
    for (const { text, role } of file.anchors) {
      const found = 'text' in got && got.text.includes(text)
      const why = 'why' in got ? ` (${got.why})` : ''
      if (!found) missing += 1
      write(`${found ? 'found' : 'missing'} ${text} in ${file.path}: ${role}${why}`)
    }
  }
  write(
    missing === 0
      ? `live-client-check: every anchor holds at ${ref}`
      : `live-client-check: ${String(missing)} missing at ${ref}`,
  )
  return missing === 0 ? 0 : 1
}

/** Node's fetch with no redirect followed, so that no answer comes from another host. */
const nodeFetch: Fetch = (url) => fetch(url, { redirect: 'error' })

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { ref: { type: 'string', default: 'master' } } })
  const write = (line: string) => process.stdout.write(`${line}\n`)
  process.exitCode = await runCheck(values.ref, rawOnly(nodeFetch), write)
}

if (import.meta.main) await main()
