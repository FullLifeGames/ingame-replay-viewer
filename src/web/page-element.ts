// The lookup of a page's element, on its own so that the turn row (turn-row.ts) brings nothing else
// of the Gen 3 pages with it into the Black 2 page.

/** The element `#id` of `page`, which must be a `type`. */
export function element<T extends HTMLElement>(page: string, id: string, type: new () => T): T {
  const found = document.getElementById(id)
  if (!(found instanceof type)) throw new Error(`${page} lacks the ${type.name} #${id}`)
  return found
}
