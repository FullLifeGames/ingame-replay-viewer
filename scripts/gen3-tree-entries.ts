// The entries of a C table in the pinned tree, such as `[MOVE_POUND] = { ... }` in moves_info.h,
// for the specs that read the tree in place (#127's review U6, #132).

/** The entries `[NAME] = { ... }` of a table in `source`, each as its constant and its text. */
export function entries(source: string, prefix: string): [string, string][] {
  const heads = [...source.matchAll(new RegExp(String.raw`\[(${prefix}_\w+)\]\s*=\s*\{`, 'g'))]
  return heads.map((head, at) => [
    head[1] ?? '',
    source.slice(head.index, heads[at + 1]?.index ?? source.length),
  ])
}
