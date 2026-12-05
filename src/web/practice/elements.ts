// The practice pages' element lookup. It matches `element` in src/web/replay-view.ts; importing
// that module would pull the Gen 3 viewer's modules into these pages.

/** The element `#id` of `page`, which must be a `type`. */
export function element<T extends HTMLElement>(page: string, id: string, type: new () => T): T {
  const found = document.getElementById(id)
  if (!(found instanceof type)) throw new Error(`${page} lacks the ${type.name} #${id}`)
  return found
}
