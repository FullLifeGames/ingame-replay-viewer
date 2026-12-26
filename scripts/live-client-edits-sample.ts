// Invented sites of each edit rule (scripts/live-client-edits.ts) for the specs of the edit list and
// of the fetch: files that hold every rule's sites as often as the table counts them, and the same
// files as the rules should leave them. Nothing of the client's real files.
import { EDITS } from './live-client-edits.ts'
import type { EditRule } from './live-client-edits.ts'

export const PLAY = 'play.pokemonshowdown.com'
export const LINK = ' | <a href="/licences.html" target="_blank">Licences and source</a>'

/** The invented site of each rule whose site looks the same in every file. */
const PLAIN_SITES: Readonly<Record<string, [string, string]>> = {
  E1: [
    'a(`https://${Config.routes.client}/x`);',
    'a(`${location.protocol}//${Config.routes.client}/x`);',
  ],
  E1b: [
    "a('https://' + Config.routes.client);",
    "a(location.protocol + '//' + Config.routes.client);",
  ],
  E8: [
    "a({ act: 'getassertion',\n\tuserid: u });",
    "a({ act: 'getassertion', name: name,\n\tuserid: u });",
  ],
  E8b: [
    "q('getassertion', { userid, challstr: c });",
    "q('getassertion', { userid, name, challstr: c });",
  ],
  E9: [
    "p = i.protocol; q = serverInfo.protocol === 'https' ? '' : `:${serverInfo.port}`;",
    'p = i.protocol; q = `:${serverInfo.port}`;',
  ],
  E10: [
    "p = server.protocol === 'https' ? `:${server.port}` : `:${server.httpport!}`;",
    'p = `:${server.port}`;',
  ],
  E11: [
    "var url = 'ws://' + Config.server.host + ':' + port;",
    "var url = location.protocol.replace('http', 'ws') + '//' + Config.server.host + ':' + port;",
  ],
  E7: [
    'if (!res) {\n\tPS.user.initializing = false;\n\treturn;\n}',
    'if (!res) {\n\tPS.user.initializing = false; PS.user.update(null);\n\treturn;\n}',
  ],
}

/** An invented site of each rule in each of its files, and what the rule makes of it. */
export function siteOf(rule: string, file: string, site = 0): [string, string] {
  const plain = PLAIN_SITES[rule]
  if (plain !== undefined) return plain
  switch (rule) {
    case 'E2':
      return file.endsWith('.js')
        ? [
            "s(location.protocol + '//' + location.hostname === Storage.origin);",
            "s(location.protocol + '//' + location.host === Storage.origin);",
          ]
        : [
            's(`${location.protocol}//${location.hostname}` === PSStorage.origin);',
            's(`${location.protocol}//${location.host}` === PSStorage.origin);',
          ]
    case 'E6':
      return file.endsWith('.tsx')
        ? ['<small><a>{TL`Privacy`}</a></small>', `<small><a>{TL\`Privacy\`}</a>${LINK}</small>`]
        : ['<small>Privacy</a></small>', `<small>Privacy</a>${LINK}</small>`]
    default:
      if (file.endsWith('.css'))
        return [
          'b { background: url(https://play.pokemonshowdown.com/fx/x.png) }',
          'b { background: url(/fx/x.png) }',
        ]
      return site % 2 === 0
        ? ['<img src="//play.pokemonshowdown.com/x.png" />', '<img src="/x.png" />']
        : ['<a href="https://play.pokemonshowdown.com/y">', '<a href="/y">']
  }
}

/** Invented files that hold each rule's sites as often as the table counts them, between lines of
 * their own, and the same files as the rules should leave them. */
export function invented(rules: readonly EditRule[] = EDITS) {
  const before = new Map<string, string>()
  const after = new Map<string, string>()
  const add = (map: Map<string, string>, file: string, line: string) => {
    map.set(file, `${map.get(file) ?? '// invented line\n'}${line}\n// invented line\n`)
  }
  for (const rule of rules) {
    for (const [file, count] of Object.entries(rule.files)) {
      for (let site = 0; site < count; site += 1) {
        const [from, to] = siteOf(rule.id, file, site)
        add(before, file, from)
        add(after, file, to)
      }
    }
  }
  return { before, after }
}
