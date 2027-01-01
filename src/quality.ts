const STEPS = [1.5, 1];

export function createQuality() {
  let most = Infinity;
  return {
    supersample: (wanted: number) => Math.min(wanted, most),
    lower(used: number): boolean {
      const next = STEPS.find((step) => step < used);
      if (next === undefined) return false;
      most = next;
      return true;
    },
  };
}

export type Quality = ReturnType<typeof createQuality>;
