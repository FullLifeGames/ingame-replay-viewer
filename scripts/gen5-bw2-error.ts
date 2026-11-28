// The one way the generator (gen5-bw2.ts and its readers) builds an error (#138). CI's log is
// public and nothing of pokebw2 is committed, so a message that would quote C text or show a
// number is withheld at run time: the error says so, and its stack names the call that built it.
// A message names functions, structs, members, roles, files and lines instead.

/** The message of an error whose own message would quote C text or show a number. */
export const WITHHELD = 'an error of the generator would quote C text or a number (withheld)'

/** Characters that open a quote of C text. */
const QUOTE = /["`]/

/** A run of the characters of a name or a path: letters, digits, `_`, `.` and `/`. */
const TOKEN = /[\w./]+/g

/** A run's ends of `.` and `/`, the punctuation of a sentence or a path's ends. */
const ENDS = /^[./]+|[./]+$/g

/** A decimal, a hex with `0x`, or a hex of digits and `a` to `f` with one digit at least. A
 * commit's 40 hex digits are a name: the pin is public (src/gen5/pokebw2-pin.ts). */
const NUMBER = /^(?:\d+(?:\.\d+)?|0x[\da-f]+|(?=[a-f]*\d)[\da-f]{1,39})$/i

function quotesOrShowsNumber(message: string): boolean {
  if (QUOTE.test(message)) return true
  const tokens = message.match(TOKEN) ?? []
  return tokens.some((token) => NUMBER.test(token.replace(ENDS, '')))
}

/** An error of the generator with `message`, or with WITHHELD when `message` holds a double
 * quote, a backtick, or a number that stands alone. A number glued to a letter, an underscore, a
 * dot or a slash is part of a name or a path (`ov168`, `res/text/system/0016.txt`). */
export function bw2Error(message: string): Error {
  const error = new Error(quotesOrShowsNumber(message) ? WITHHELD : message)
  Error.captureStackTrace(error, bw2Error)
  return error
}
