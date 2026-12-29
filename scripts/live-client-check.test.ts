import { describe, expect, it } from 'vitest'

import { CLIENT_SCRIPTS } from '../src/web/addon/client.ts'
import { CLIENT_FILES, rawOnly, runCheck } from './live-client-check.ts'
import type { Fetch } from './live-client-check.ts'

const REF = 'invented-ref'

/** An invented file that holds each of its anchors between lines of its own. */
const textOf = (path: string): string => {
  const file = CLIENT_FILES.find((each) => each.path === path)
  return (file?.anchors ?? [])
    .map(({ text }) => `// invented line\n${text} /* invented */`)
    .join('\n')
}

/** A fetch stand-in that answers each file's invented text and keeps every address it was asked. */
function standIn(change: (path: string, text: string) => string = (_path, text) => text) {
  const asked: string[] = []
  const fetch: Fetch = (url) => {
    asked.push(url)
    const path = CLIENT_FILES.find((file) => url.endsWith(`/${REF}/${file.path}`))?.path
    const text = path === undefined ? '' : change(path, textOf(path))
    return Promise.resolve({
      ok: path !== undefined,
      status: path === undefined ? 404 : 200,
      text: () => Promise.resolve(text),
    })
  }
  return { asked, fetch }
}

const run = async (fetch: Fetch) => {
  const lines: string[] = []
  const code = await runCheck(REF, fetch, (line) => lines.push(line))
  return { code, lines }
}

describe('the check of Showdown’s client', () => {
  it('finds every name in a client that keeps them', async () => {
    const { code, lines } = await run(standIn().fetch)
    const anchors = CLIENT_FILES.flatMap((file) => file.anchors)
    expect(anchors.length).toBeGreaterThanOrEqual(10)
    expect(lines.filter((line) => line.startsWith('found '))).toHaveLength(anchors.length)
    expect(lines.filter((line) => line.startsWith('missing '))).toEqual([])
    expect(code).toBe(0)
  })

  // The add-on reads `PS` from the window. The new client's page loads the built `client-main.js`
  // as a classic script, and the build turns `export const PS` into a top-level `var`.
  it('watches the build that puts the new client’s object on the window', () => {
    const anchors = (path: string) =>
      CLIENT_FILES.find((file) => file.path === path)?.anchors.map(({ text }) => text)
    expect(anchors('play.pokemonshowdown.com/index-new.html')).toEqual([
      '<script defer src="/js/client-main.js',
    ])
    expect(anchors('.babelrc')).toEqual([
      '"remove-import-export"',
      '"@babel/plugin-transform-block-scoping"',
    ])
  })

  // The add-on tells Showdown's client from the site's other pages by the script that loads it.
  it('watches each script by which the add-on knows a page of the client', () => {
    const page = (name: string) =>
      CLIENT_FILES.find(({ path }) => path === `play.pokemonshowdown.com/${name}`)?.anchors ?? []
    const [oldScript, newScript] = CLIENT_SCRIPTS
    expect(page('index-old.html').some(({ text }) => text.includes(oldScript))).toBe(true)
    expect(page('index-new.html').some(({ text }) => text.includes(newScript))).toBe(true)
  })

  // The frame makes way for the lead's buttons by it (src/web/addon/room-watch.ts).
  it('watches the element of the controls that the new client draws into the scene', () => {
    const texts = CLIENT_FILES.flatMap(({ anchors }) => anchors.map(({ text }) => text))
    expect(texts).toContain('class="overlay-controls"')
  })

  // The add-on sends no pick through a client that says it is offline (src/web/addon/client.ts).
  it('watches how each client says that it is offline', () => {
    const texts = CLIENT_FILES.flatMap(({ anchors }) => anchors.map(({ text }) => text)).join('\n')
    for (const name of [
      'isDisconnected',
      'socket.readyState',
      'isOffline',
      'connected',
      'connection',
    ]) {
      expect(texts).toContain(name)
    }
  })

  // The add-on notices a pick among Showdown's own buttons by the text on the way out
  // (src/web/addon/client.ts, #247).
  it('watches how each client sends a pick and takes it back, with the room', () => {
    const texts = (path: string) =>
      (
        CLIENT_FILES.find((file) => file.path === `play.pokemonshowdown.com/src/${path}`)
          ?.anchors ?? []
      )
        .map(({ text }) => text)
        .join('\n')
    expect(texts('oldclient/client-battle.js')).toContain("var buf = '/choose ';")
    expect(texts('oldclient/client-battle.js')).toContain("this.send('/undo')")
    expect(texts('oldclient/client.js')).toContain('app.send(data, this.id)')
    expect(texts('panel-chat.tsx')).toContain('`/choose ')
    expect(texts('panel-chat.tsx')).toContain('`/undo ')
    expect(texts('client-main.ts')).toContain('PS.send(msg, this.id)')
  })

  // The button and the frame in the battle room (src/web/addon/room-*.ts, #247).
  it('watches the room, its scene, the list of rooms and the sound in both clients', () => {
    const texts = (path: string) =>
      (
        CLIENT_FILES.find((file) => file.path === `play.pokemonshowdown.com/src/${path}`)
          ?.anchors ?? []
      )
        .map(({ text }) => text)
        .join('\n')
    expect(texts('oldclient/client.js')).toContain("'room-' + this.id")
    expect(texts('oldclient/client.js')).toContain('delete this.rooms[')
    expect(texts('panels.tsx')).toContain('room-${room.id}')
    expect(texts('client-main.ts')).toContain('delete this.rooms[')
    for (const path of ['oldclient/client-battle.js', 'panel-battle.tsx']) {
      expect(texts(path)).toContain('<div class="battle">')
    }
    expect(texts('battle-sound.ts')).toContain('setMute(muted')
    expect(texts('battle-dex.ts')).toContain('prefs(prop')
  })

  // The larger frame moves them by a style rule of ours (src/web/addon/room-wide.ts, #268).
  it('watches the parts of the room that make way for the larger frame', () => {
    const texts = (path: string) =>
      CLIENT_FILES.find((file) => file.path === `play.pokemonshowdown.com/src/${path}`)
        ?.anchors.map(({ text }) => text)
        .join('\n')
    for (const name of ['battle-log-add', 'battle-userlist']) {
      expect(texts('oldclient/client-battle.js')).toContain(name)
    }
    for (const name of ['chat-log-add', 'userlist']) expect(texts('panel-chat.tsx')).toContain(name)
    for (const name of ['scrollable-battle-container', 'battle-log', 'left={battleWidth}']) {
      expect(texts('panel-battle.tsx')).toContain(name)
    }
  })

  // The add-on hides the info box over its frame by its ID and its place on the body
  // (src/web/addon/room-info-box.ts).
  it('watches the client’s info box and where it goes into the page', () => {
    const texts = CLIENT_FILES.find(({ path }) =>
      path.endsWith('/src/battle-tooltips.ts'),
    )?.anchors.map(({ text }) => text)
    expect(texts).toEqual([
      'id="tooltipwrapper"',
      '$wrapper.html(innerHTML).appendTo(document.body)',
      "$elem.on('mouseover.battleTooltips', '.has-tooltip'",
      "$('#tooltipwrapper').addClass('tooltip-locked')",
    ])
  })

  it('names the anchor and the file when `receive` is renamed', async () => {
    const OLD = 'play.pokemonshowdown.com/src/oldclient/client.js'
    const renamed = standIn((path, text) =>
      path === OLD ? text.replace('receive: function (data)', 'take: function (data)') : text,
    )
    const { code, lines } = await run(renamed.fetch)
    const missing = lines.filter((line) => line.startsWith('missing '))
    expect(missing).toHaveLength(1)
    expect(missing[0]).toContain('receive: function (data)')
    expect(missing[0]).toContain(OLD)
    expect(code).toBe(1)
  })

  it('reads from GitHub’s raw host alone', async () => {
    const { asked, fetch } = standIn()
    await run(rawOnly(fetch))
    expect(asked).toEqual([
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/src/oldclient/client.js`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/src/client-main.ts`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/src/client-connection.ts`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/src/oldclient/client-battle.js`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/src/panel-chat.tsx`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/src/panels.tsx`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/src/panel-battle.tsx`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/src/battle-sound.ts`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/src/battle-dex.ts`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/src/battle-tooltips.ts`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/.htaccess`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/index-old.html`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/play.pokemonshowdown.com/index-new.html`,
      `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/${REF}/.babelrc`,
    ])
    await expect(rawOnly(fetch)('https://play.pokemonshowdown.com/.htaccess')).rejects.toThrow(
      /raw\.githubusercontent\.com/,
    )
    expect(asked).toHaveLength(14)
  })

  it('counts every anchor of a file it cannot read as missing, with the answer', async () => {
    const gone = standIn()
    const fetch: Fetch = (url) =>
      url.endsWith('.htaccess')
        ? Promise.resolve({ ok: false, status: 404, text: () => Promise.resolve('') })
        : gone.fetch(url)
    const { code, lines } = await run(fetch)
    const missing = lines.filter((line) => line.startsWith('missing '))
    expect(missing).toHaveLength(2)
    expect(missing.every((line) => line.includes('.htaccess') && line.includes('404'))).toBe(true)
    expect(code).toBe(1)
  })
})
