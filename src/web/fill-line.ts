// How a page writes a line with `{slot}` markers (#59): a value fills its slot once, and a value
// from outside is cut to SLOT_LONGEST characters before it gets here.

/** The longest value from a replay, a link or a file that a line holds, in characters. */
export const SLOT_LONGEST = 120

const SLOT = /\{(\w+)\}/g

/** `text` with each `{slot}` filled once from `values`; a slot without a value stays as written. */
export const fillLine = (text: string, values: Readonly<Record<string, string>>): string =>
  text.replace(SLOT, (slot, name: string) => values[name] ?? slot)
