export interface PuffRun {
  first: number;
  count: number;
}

export function createPuffRing(capacity: number, lasts: number) {
  let marks: { count: number; born: number }[] = [];
  let next = 0;
  const alive = (now: number) => {
    marks = marks.filter(({ born }) => now - born < lasts);
    return Math.min(
      capacity,
      marks.reduce((sum, { count }) => sum + count, 0)
    );
  };
  const runsOf = (from: number, count: number): PuffRun[] => {
    const first = ((from % capacity) + capacity) % capacity;
    const whole = Math.min(count, capacity - first);
    return [
      { first, count: whole },
      { first: 0, count: count - whole },
    ].filter((run) => run.count > 0);
  };
  return {
    add(count: number, now: number): PuffRun[] {
      const held = Math.min(count, capacity);
      if (held === 0) return [];
      marks.push({ count: held, born: now });
      const runs = runsOf(next, held);
      next = (next + held) % capacity;
      return runs;
    },
    live(now: number): PuffRun[] {
      const count = alive(now);
      return count > 0 ? runsOf(next - count, count) : [];
    },
    clear() {
      marks = [];
    },
  };
}
