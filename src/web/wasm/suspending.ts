// The browser's suspending API for WebAssembly (JSPI, #248): a module's call to an import wrapped with
// `Suspending` waits for the import's promise while the thread goes on, and an export wrapped with
// `promising` returns a promise. The game waits this way for its next frame on the page's own thread
// (own-thread.ts). TypeScript's DOM library does not know the two names yet. DOM-free.

/** The import through which the module hands over a frame (irv_wasm_frame.c). */
export const FRAME_IMPORT = 'IrvWasm_HandOverFrame'
const MAIN_EXPORT = 'AgbMain'

/** The first versions of Firefox and Chrome that can, for the sentences that send a player there. */
export const FIRST_SUSPENDING = { firefox: 'Firefox 153', chrome: 'Chrome 137' } as const

interface SuspendingApi {
  readonly Suspending: new (wait: (pixels: number) => Promise<void>) => WebAssembly.ImportValue
  readonly promising: (main: WebAssembly.ExportValue) => () => Promise<void>
}

/** The API, or undefined for a browser without it. */
export function suspendingApi(): SuspendingApi | undefined {
  const { Suspending, promising } = WebAssembly as Partial<SuspendingApi>
  return Suspending === undefined || promising === undefined ? undefined : { Suspending, promising }
}

/** An instance whose frame import waits on `wait`, and its AgbMain as a call with a promise. */
export async function instantiateSuspending(
  module: WebAssembly.Module,
  imports: WebAssembly.Imports,
  wait: (pixels: number) => Promise<void>,
): Promise<{ instance: WebAssembly.Instance; main: () => Promise<void> }> {
  const api = suspendingApi()
  if (api === undefined) throw new Error('this browser cannot suspend a WebAssembly module')
  if (imports.env?.[FRAME_IMPORT] === undefined) {
    throw new Error(
      `the module has no import env.${FRAME_IMPORT}, so the page cannot hold its frames`,
    )
  }
  const env = { ...imports.env, [FRAME_IMPORT]: new api.Suspending(wait) }
  const instance = await WebAssembly.instantiate(module, { ...imports, env })
  const main = instance.exports[MAIN_EXPORT]
  if (main === undefined) throw new Error(`the module has no export ${MAIN_EXPORT}`)
  return { instance, main: api.promising(main) }
}
