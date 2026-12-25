// Where a page error of a browser run was thrown (#252), the top frame of its stack, and the one
// error of Showdown's client that this place excuses. Pure.

/** A frame as V8 writes it, which Playwright does for Firefox too: `at fn (url:line:column)`. */
const FRAME = /^\s+at (?:(.*?) \()?(.*?):(\d+):(\d+)\)?$/

/** The top frame of a stack: the function where it has a name, and the file without its address. */
export interface Place {
  readonly fn: string | undefined
  readonly file: string
  readonly at: string
}

export function placeOf(stack: string | undefined): Place | undefined {
  const frame = (stack ?? '').split('\n').find((line) => FRAME.test(line))
  const [, fn, url = '', line = '', column = ''] = FRAME.exec(frame ?? '') ?? []
  if (url === '') return undefined
  const file = url.replace(/\?.*$/, '').replace(/^.*\//, '')
  return { fn, file, at: `${line}:${column}` }
}

/** The message with its place behind it, so that a miss names whose code threw. */
export function placed(message: string, place: Place | undefined): string {
  if (place === undefined) return message
  const fn = place.fn === undefined ? '' : `${place.fn}, `
  return `${message} (at ${fn}${place.file}:${place.at})`
}

/** Showdown's own, at Team Preview of four from six: the mouse rests on a button that asks for the
 * tooltip of a Pokémon the request lacks (`battle-tooltips.ts`, `switchpokemon`). */
const NO_POKEMON = "Cannot read properties of undefined (reading 'gender')"

/** Whether the error is that one, thrown by the client's own tooltip. */
export function isClientTooltip(message: string, place: Place | undefined): boolean {
  const fn = place?.fn?.replace(/^.*\./, '')
  return (
    message === NO_POKEMON && fn === 'showPokemonTooltip' && place?.file === 'battle-tooltips.js'
  )
}
