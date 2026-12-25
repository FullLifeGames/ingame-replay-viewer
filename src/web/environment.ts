// What the page needs from the browser before the emulator can run: mGBA's threads need
// SharedArrayBuffer, which a browser grants only to a secure, cross-origin isolated page. The
// viewer needs the same for its worker and names the game instead. It runs the game in a module worker, which
// an older browser cannot start: the page would load, and Start would show nothing (#49). A
// missing audio worklet is no such case: the game plays without sound and says why (run.ts). A
// game that runs on a framed page's own thread needs neither shared memory nor a secure context
// (#248): over http it has no worklet, and sha1.ts hashes by itself.
import type { wayHere } from './wasm/module-way'
import { FIRST_SUSPENDING } from './wasm/suspending'

/** The flags of the page's global scope that decide it. */
export interface PageEnvironment {
  readonly isSecureContext: boolean
  readonly crossOriginIsolated: boolean
  /** Whether the browser starts module workers (startsModuleWorkers); the emulator page leaves it out. */
  readonly moduleWorkers?: boolean
  /**
   * How a page in a frame of another page runs the module (module-way.ts, #248); a page in a tab of
   * its own leaves it out and needs the isolation.
   */
  readonly way?: ReturnType<typeof wayHere> | undefined
}

/** What keeps `runner` from running, and the words for whoever runs the dev server. */
export interface EnvironmentProblem {
  readonly kind: 'insecure' | 'isolation' | 'workers' | 'suspension'
  readonly detail: string
}

/**
 * What the page shows instead of its controls, or undefined when `runner` can run: the
 * emulator on the emulator page, the game in the viewer. visitor.ts gives each kind its line.
 */
export function environmentProblem(
  environment: PageEnvironment,
  runner = 'the emulator',
): EnvironmentProblem | undefined {
  if (environment.way === 'page') return undefined
  if (environment.way === 'no-suspension') {
    const { firefox, chrome } = FIRST_SUSPENDING
    const detail =
      `This browser cannot run ${runner} in a frame of another page. ${firefox}, ${chrome} ` +
      'and their later versions can.'
    return { kind: 'suspension', detail }
  }
  if (!environment.isSecureContext) {
    const detail = `This page is not a secure context, so ${runner} cannot run. The page needs HTTPS.`
    return { kind: 'insecure', detail }
  }
  if (!environment.crossOriginIsolated) {
    const detail =
      `This page is not cross-origin isolated, so ${runner} cannot run: serve it with ` +
      'Cross-Origin-Opener-Policy: same-origin and Cross-Origin-Embedder-Policy: require-corp, ' +
      'as npm run dev does.'
    return { kind: 'isolation', detail }
  }
  if (environment.moduleWorkers === false) {
    const detail =
      `This browser cannot start a module worker, so ${runner} cannot run. Firefox 114, ` +
      'Chrome 80, Safari 15 and their later versions can.'
    return { kind: 'workers', detail }
  }
  return undefined
}

/** How the check starts a worker: `new Worker(url, options)` with a probe script. */
export type StartWorker = (options: WorkerOptions) => { terminate(): void }

/**
 * Whether the browser starts module workers: undefined when it has no `Worker`. Only a browser
 * that knows module workers reads the `type` option, and it reads the options before it loads the
 * script, so the probe ends at once and a probe that throws has still answered.
 */
export function startsModuleWorkers(start: StartWorker | undefined): boolean {
  if (start === undefined) return false
  let asked = false
  const options: WorkerOptions = {
    get type(): WorkerType {
      asked = true
      return 'module'
    },
  }
  try {
    start(options).terminate()
  } catch {
    // The answer is in `asked`: a browser that refuses the probe script read the options first.
  }
  return asked
}
