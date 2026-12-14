// The rule that turns a player's Showdown avatar into one of a game's own names (#20, #143). Each
// game backend hands it the names of its game and lists none itself: an avatar finds the name it
// spells, whole or by a tail of the name's words, and a key that two names share finds none.
// Which of a player's avatars counts (#161) is the same for each game too.
import { Sprites } from '@pkmn/img'

import type { ScriptEvent } from './events'
import type { Side } from './types'

type NamedPlayer = Extract<ScriptEvent, { kind: 'player' }> & { readonly avatar: string }

const namesAvatar = (event: ScriptEvent): event is NamedPlayer =>
  event.kind === 'player' && event.avatar !== undefined

/**
 * The last `player` event in which `side` names an avatar: the line of a reconnect may name none,
 * which keeps the one before.
 */
export const lastAvatar = (events: readonly ScriptEvent[], side: Side): NamedPlayer | undefined =>
  events.filter(namesAvatar).findLast((event) => event.side === side)

/** Lowercase letters and digits only: `Deck_Hand-F` and `deckhandf` share a key. */
export const keyOf = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, '')

/** A key and its rank; the lower rank wins. */
export type RankedKey = readonly [key: string, rank: number]

/**
 * Each tail of `words` as a key at rank 2 * start, so a whole name ranks above a tail of another
 * and a backend can slot a rank of its own between two. A tail of two words or more that ends in
 * `M` also gives its key without it: `SWIMMER_M` is the swimmer an avatar means by `swimmer`.
 */
export function tailKeys(words: readonly string[]): RankedKey[] {
  return words.flatMap((_, start): RankedKey[] => {
    const tail = words.slice(start)
    const keys = [keyOf(tail.join(''))]
    if (tail.length > 1 && tail.at(-1) === 'M') keys.push(keyOf(tail.slice(0, -1).join('')))
    return keys.map((key): RankedKey => [key, 2 * start])
  })
}

interface Found<T> {
  readonly rank: number
  readonly values: ReadonlySet<T>
}

function put<T>(index: Map<string, Found<T>>, [key, rank]: RankedKey, value: T): void {
  const known = index.get(key)
  if (known === undefined || rank < known.rank) index.set(key, { rank, values: new Set([value]) })
  else if (rank === known.rank) index.set(key, { rank, values: new Set([...known.values, value]) })
}

/**
 * The value each key finds: the lowest rank wins, and two values at one rank find none. One value
 * under two names keeps its key.
 */
export function nameIndex<T>(
  named: Iterable<readonly [T, readonly RankedKey[]]>,
): (key: string) => T | undefined {
  const index = new Map<string, Found<T>>()
  for (const [value, keys] of named) for (const ranked of keys) put(index, ranked, value)
  return (key) => {
    const found = index.get(key)
    return found?.values.size === 1 ? [...found.values][0] : undefined
  }
}

/**
 * The name Showdown's client gives an avatar that is a number: `266` is `nate`. The library builds
 * a picture's address and fetches nothing; the name is its last part. A number it does not know
 * comes back as itself, a custom picture (`1001` and its like) as the number too: neither is a
 * name. Anything but digits stays as it is: a word is a name already, `#…` is custom (#20).
 */
export function avatarName(avatar: string): string {
  if (!/^\d+$/.test(avatar)) return avatar
  const address = Sprites.getAvatar(avatar)
  if (address.includes('/trainers-custom/')) return avatar
  return address.slice(address.lastIndexOf('/') + 1).replace(/\.png$/, '')
}

/**
 * What an avatar finds: none for no avatar or a custom one (`#…`), which is no name. Otherwise
 * `zorble-gen9` tries its whole key, then the part before the first `-`.
 */
export function avatarFinds<T>(
  find: (key: string) => T | undefined,
  avatar: string | undefined,
): T | undefined {
  if (avatar === undefined || avatar.startsWith('#')) return undefined
  const name = avatarName(avatar)
  return find(keyOf(name)) ?? find(keyOf(name.split('-')[0] ?? ''))
}
