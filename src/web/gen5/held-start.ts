// The start of the game from the pick of the dump (#220). The controls and the dump field are off
// at once, so nothing newer arrives and no second pick starts a second game. A link or a file on
// its way is waited for, and Black 2 does not start when it brings no replay: the line that says
// why stays. Whenever no game starts, the dump field is cleared, so that the same file can be
// picked again (#242).

export interface StartControls {
  hold: (held: boolean) => void
  /** False when the replay the visitor asked for did not arrive (own-replay.ts). */
  settled: () => Promise<boolean>
}

export interface DumpField {
  disabled: boolean
  value: string
}

async function toStart(
  controls: StartControls,
  check: () => Promise<boolean>,
  start: () => Promise<boolean>,
): Promise<boolean> {
  // Asked at the pick: a load that ends while the dump is read counts too.
  const loaded = controls.settled()
  if (!(await check())) return false
  if (!(await loaded)) return false
  return start()
}

/** Runs `check`, the dump's, then `start`, each false when the game does not start. */
export async function heldStart(
  controls: StartControls,
  field: DumpField,
  check: () => Promise<boolean>,
  start: () => Promise<boolean>,
): Promise<void> {
  controls.hold(true)
  field.disabled = true
  let starts = false
  try {
    starts = await toStart(controls, check, start)
  } finally {
    if (!starts) {
      controls.hold(false)
      field.disabled = false
      field.value = ''
    }
  }
}
