// Where the ROM build lives (plan §14): the pinned tree and its stamp under <repo>/.cache/rom, the
// outputs under <repo>/build/rom. The guard here is the one place that decides whether the build
// may delete a path; every recursive delete and worktree removal in scripts/rom-* goes through it.
import { lstatSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO_DIR = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '')

export interface RomRoots {
  cache: string
  out: string
}

export interface BuildPaths {
  roots: RomRoots
  outDir: string
  tree: string
  stampPath: string
}

// The repo's real path, so a checkout reached through a link still finds its own folders.
export function romRoots(repoDir: string): RomRoots {
  const repo = realpathSync(repoDir)
  return { cache: join(repo, '.cache', 'rom'), out: join(repo, 'build', 'rom') }
}

export function buildPaths(repoDir: string = REPO_DIR): BuildPaths {
  const roots = romRoots(repoDir)
  return {
    roots,
    outDir: roots.out,
    tree: join(roots.cache, 'expansion'),
    stampPath: join(roots.cache, 'applied.json'),
  }
}

// For scripts that only read the pinned tree, such as a table generator in another worktree:
// IRV_EXPANSION_TREE names that tree. Nothing that resets, cleans or deletes calls this; the build
// keeps its fixed paths behind the guard.
export function readerTree(env: NodeJS.ProcessEnv = process.env): string {
  const named = env.IRV_EXPANSION_TREE
  if (named === undefined) return join(REPO_DIR, '.cache', 'rom', 'expansion')
  if (named === '' || !isAbsolute(named)) {
    throw new Error(`IRV_EXPANSION_TREE must be an absolute path, not "${named}"`)
  }
  return named
}

/** Whether the path lies inside the root, and is not the root itself. */
export function strictlyInside(root: string, path: string): boolean {
  const rel = relative(root, path)
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

const exists = (path: string) => lstatSync(path, { throwIfNoEntry: false }) !== undefined

// The real path of a missing file is that of its nearest existing folder plus the rest. A link that
// leads nowhere has none.
function realPath(path: string): string | undefined {
  let head = path
  const rest: string[] = []
  while (!exists(head)) {
    rest.unshift(basename(head))
    head = dirname(head)
  }
  try {
    return join(realpathSync(head), ...rest)
  } catch {
    return undefined
  }
}

// The path, as written and with every link resolved, lies strictly inside a root; the roots
// themselves stay.
function removable(roots: RomRoots, path: string): boolean {
  const inside = (candidate: string | undefined) =>
    candidate !== undefined &&
    (strictlyInside(roots.cache, candidate) || strictlyInside(roots.out, candidate))
  return isAbsolute(path) && inside(resolve(path)) && inside(realPath(path))
}

export function checkRemovable(roots: RomRoots, path: string): void {
  if (!removable(roots, path)) {
    throw new Error(`may not delete "${path}": only paths inside ${roots.cache} or ${roots.out}`)
  }
}

export function removeInside(roots: RomRoots, path: string): void {
  checkRemovable(roots, path)
  rmSync(path, { recursive: true, force: true })
}

// Removes what the folder holds and keeps the folder, so a root can be emptied too.
export function emptyInside(roots: RomRoots, dir: string): void {
  if (!exists(dir)) return
  const real = realpathSync(dir)
  if (real !== roots.cache && real !== roots.out) checkRemovable(roots, dir)
  for (const name of readdirSync(dir)) removeInside(roots, join(dir, name))
}

// rom:shots writes each run's frames into <shots>/<name>/ and a ROM of its own into
// <shots>/<name>.gba; a run empties those two and leaves the frames of runs it does not make.
export function emptyRuns(
  roots: RomRoots,
  shotsDir: string,
  runs: readonly { name: string }[],
): void {
  const names = runs.map((run) => run.name)
  for (const name of names) {
    if (name === '' || name === '.' || name === '..' || basename(name) !== name) {
      throw new Error(`"${name}" is not a run name: a run's frames go into a folder of that name`)
    }
  }
  for (const name of names) {
    removeInside(roots, join(shotsDir, name))
    removeInside(roots, join(shotsDir, `${name}.gba`))
  }
}
