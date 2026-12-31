// The flags of the live run (gen5-live.ts) that one kind of run takes and the others do not. Pure.

/** Why a flag does nothing for the run's kind: `--random` has a seed per team, and `--team` and
 * `--late` are its own. */
export function misfit(flags: { random: boolean; seed?: string; team?: string; late?: string }) {
  if (flags.random) return flags.seed === undefined ? undefined : '--random takes no --seed'
  const own = flags.team ?? flags.late
  return own === undefined ? undefined : '--team and --late go with --random alone'
}
