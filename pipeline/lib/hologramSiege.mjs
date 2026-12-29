import { runLengths } from './hologramSkins.mjs';
import { WARP_CLIPS } from './hologramSpins.mjs';

const STILL = '';
const RIDERS = ['lights', 'cones', 'engines'];

export function expandRuns(runs) {
  const values = [];
  for (let i = 0; i < runs.length; i += 2)
    for (let left = runs[i + 1]; left > 0; left--) values.push(runs[i]);
  return values;
}

export function siegeEntry({ released, found, count, siege }) {
  const clipsOf = (part) => {
    const at = siege.bones.indexOf(part);
    if (at < 0) return STILL;
    return JSON.stringify([
      siege.riders.includes(part),
      ...WARP_CLIPS.map(({ key }) => siege[key][at]),
    ]);
  };
  const shares = new Map();
  const keyed = (kind, weight) =>
    (released[kind] ?? []).map((part, i) => {
      const clips = clipsOf(found[kind][i]);
      if (!shares.has(part)) shares.set(part, new Map());
      const share = shares.get(part).get(clips) ?? { weight: 0, siege: found[kind][i] };
      share.weight += weight;
      shares.get(part).set(clips, share);
      return { part, clips };
    });
  const items = Object.fromEntries(
    ['vertices', ...RIDERS, 'bones'].map((kind) => [kind, keyed(kind, kind === 'bones' ? 0 : 1)])
  );
  const from = [];
  const moved = [];
  const numbers = new Map();
  for (const [part, groups] of [...shares].sort(([a], [b]) => a - b)) {
    const ranked = [...groups].sort(
      ([a, one], [b, two]) => two.weight - one.weight || (a === STILL) - (b === STILL)
    );
    const keeps = part === 0 ? STILL : ranked[0][0];
    for (const [clips, share] of ranked) {
      const number = clips === keeps ? part : count + from.push(part);
      numbers.set(`${part} ${clips}`, number);
      if (clips !== STILL) moved.push({ number, at: siege.bones.indexOf(share.siege) });
    }
  }
  if (moved.length === 0) return null;
  moved.sort((a, b) => a.number - b.number);
  const numbered = (list) => list.map(({ part, clips }) => numbers.get(`${part} ${clips}`) ?? part);
  const followed = RIDERS.flatMap((kind) => {
    const parts = numbered(items[kind]);
    return parts.some((part) => part > 0) ? [[kind, runLengths(parts)]] : [];
  });
  return {
    from,
    bones: moved.map(({ number }) => number),
    riders: moved.flatMap(({ number, at }) =>
      siege.riders.includes(siege.bones[at]) ? [number] : []
    ),
    ...Object.fromEntries(
      WARP_CLIPS.map(({ key }) => [key, moved.map(({ at }) => siege[key][at])])
    ),
    vertices: runLengths(numbered(items.vertices)),
    ...Object.fromEntries(followed),
    parts: numbered(items.bones),
  };
}
