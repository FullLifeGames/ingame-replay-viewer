// The kinds the count of newer content (#169) sorts by, in the order its table prints them. Its own
// module, so the table loads with plain Node while the count goes through Vite's module runner.
import type { NameKind } from '../src/gen5/backend/names.ts'

/** The kinds of name. */
export const NAME_KINDS = ['species', 'move', 'ability', 'item'] as const satisfies NameKind[]

/** The mechanics Black 2 has no look for. */
export const MECHANICS = ['mega', 'z', 'dynamax', 'tera'] as const
export type Mechanic = (typeof MECHANICS)[number]
