// The config of Showdown's own client on the build machine (#185): the client's example verbatim,
// the block the client's build fills, then our lines, which point the client at the server that
// serves it. The fetch (scripts/live-client.ts) writes it before the build and checks it after.

/** The markers between which the client's build writes its own configuration, in place. */
export const AUTOCONFIG_MARKERS = [
  '/*** Begin automatically generated configuration ***/',
  '/*** End automatically generated configuration ***/',
] as const

/** The local server's ID in the client's config; the client posts its login acts to
 * `/~~<ID>/action.php`. */
export const CLIENT_SERVER_ID = 'local'

/** The cookie by which Showdown's site serves the new client at any room's address; both clients
 * set it from their options, and the practice run sets it for a run in the new client. */
export const NEW_CLIENT_COOKIE = { name: 'preactalpha', value: '1' } as const

/** Our lines: the same file serves every address, so the client talks to the server it came from,
 * under the scheme and the port of the address it was opened at. Without `httpport` the new client
 * keeps to plain HTTP; over https it takes `httpport` for its scheme and dials `port`, and the old
 * client reads `https`. Not registered, so the old client joins none of Showdown's rooms. */
const OUR_CONFIG = [
  '// Written by scripts/live-client.ts: the client talks to the server that serves it.',
  'Config.routes.client = location.host;',
  `Config.defaultserver = { id: '${CLIENT_SERVER_ID}', host: location.hostname, port: Number(location.port) || 80, registered: false };`,
  `if (location.protocol === 'https:') Object.assign(Config.defaultserver, { port: Number(location.port) || 443, httpport: Number(location.port) || 443, https: true });`,
] as const

/** The client's config: its example verbatim, the empty autoconfig block, then our lines, which
 * come after the block so that they win over what the build writes into it. */
export function clientConfig(example: string): string {
  const head = example.endsWith('\n') ? example : `${example}\n`
  return `${head}${[...AUTOCONFIG_MARKERS, ...OUR_CONFIG].join('\n')}\n`
}

/** Whether a built config holds our lines after a block the build filled. */
export function configHolds(text: string): boolean {
  const [begin, end] = AUTOCONFIG_MARKERS.map((marker) => text.indexOf(marker))
  if (begin === undefined || end === undefined || begin < 0 || end < begin) return false
  const block = text.slice(begin + AUTOCONFIG_MARKERS[0].length, end)
  return block.trim() !== '' && text.indexOf(OUR_CONFIG.join('\n'), end) > end
}
