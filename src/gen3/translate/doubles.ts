// The events of the lines that only a double logs (#157). The backend refuses a double
// (src/gen3/backend.ts), so none reaches a handler until doubles play.
import { Gen3Error } from '../errors'
import type { EventOf } from './context'

export function doublesOnly({ kind }: EventOf<'swap' | 'waiting' | 'combine'>): never {
  throw new Gen3Error(`the stream plays no doubles, so it has no "${kind}"`)
}
