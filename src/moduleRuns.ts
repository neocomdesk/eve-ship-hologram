export interface RunningModule {
  id: number;
  cycle: number;
}

export interface Play {
  time: number;
  strength: number;
}

export interface Moment {
  since: number;
  cycle: number;
  strength: number;
}

interface Run extends RunningModule {
  since: number;
  ended: number | null;
}

const USUAL_CYCLE = 10;
const KICK_PART = 4;
const FADE_SECONDS = 0.5;

export const kick = (along: number) =>
  along <= 0 || along >= 1 ? 0 : Math.sin(Math.PI * along ** 0.66) ** 3;

export type Runs = ReturnType<typeof createRuns>;

export function createRuns() {
  let runs: Run[] = [];
  let clock = 0;
  let still = false;
  const strengthOf = ({ ended }: Run) =>
    ended === null ? 1 : Math.max(0, 1 - (clock - ended) / FADE_SECONDS);
  const intoCycle = ({ since, cycle }: Run) => (clock - since) % cycle;
  return {
    want(next: readonly RunningModule[], moving: boolean) {
      const ids = new Set(next.map(({ id }) => id));
      still = !moving;
      for (const run of runs) if (!ids.has(run.id)) run.ended ??= clock;
      const running = new Set(runs.flatMap((run) => (run.ended === null ? [run.id] : [])));
      for (const { id, cycle } of next)
        if (!running.has(id))
          runs.push({ id, cycle: cycle > 0 ? cycle : USUAL_CYCLE, since: clock, ended: null });
      if (still) runs = runs.filter((run) => run.ended === null);
    },
    advance(elapsed: number, moving: boolean) {
      still = !moving;
      if (moving) clock += elapsed;
      runs = runs.filter((one) => one.ended === null || strengthOf(one) > 0);
    },
    get busy() {
      return runs.length > 0;
    },
    kick() {
      if (still) return runs.length > 0 ? 1 : 0;
      const latest = runs.reduce<Run | null>(
        (found, run) => (!found || intoCycle(run) <= intoCycle(found) ? run : found),
        null
      );
      return latest
        ? kick((intoCycle(latest) * KICK_PART) / latest.cycle) * strengthOf(latest)
        : 0;
    },
    moments(): Moment[] {
      return runs.map((run) => ({
        since: clock - run.since,
        cycle: run.cycle,
        strength: strengthOf(run),
      }));
    },
    plays(length: number): Play[] {
      if (still) return runs.map(() => ({ time: length / 4, strength: 1 }));
      return runs.flatMap((run) => {
        const time = intoCycle(run);
        const strength = strengthOf(run);
        return time < length && strength > 0 ? [{ time, strength }] : [];
      });
    },
  };
}
