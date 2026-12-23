// The states that the Gen 5 page keeps for a jump to a turn (#223), by the mark they were taken at:
// the state's bytes, a copy of main RAM to check its load by, and the emulated frame, so that the
// clock goes on from there. They live in this module's variable alone and go with the page. The
// copy stands for a hash, which the page cannot take over plain HTTP.

export interface KeptState {
  state: Uint8Array
  ram: Uint8Array
  frame: number
}

export class KeptStates {
  private readonly byMark = new Map<string, KeptState>()

  keep(mark: string, kept: KeptState): void {
    this.byMark.set(mark, kept)
  }

  of(mark: string): KeptState | undefined {
    return this.byMark.get(mark)
  }
}
