import { signalAt } from '../../src/signals.ts';
import { written } from './hologramSignals.mjs';

const SAMPLES = 41;
const GOLDEN = 0.618034;
const SETTLED = 30;
const SPAN = 600;
const MATCH = 0.9995;
const STEADY = 1e-9;
const NUDGE = 1 / 64;
const DRIFT = 0.01;
const MOST_PAIRED = 24;
const LISTS = ['layers', 'flares', 'halos', 'turned'];

export const SAMPLE_TIMES = Array.from(
  { length: SAMPLES },
  (_, i) => SETTLED + SPAN * ((i * GOLDEN) % 1)
);

const centred = (values) => {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const from = values.map((value) => value - mean);
  return { mean, from, power: Math.hypot(...from) };
};

const signalRows = new Map();

export function signalRow(signal) {
  const key = JSON.stringify(signal);
  let row = signalRows.get(key);
  if (!row) {
    const at = signalAt(signal);
    const values = SAMPLE_TIMES.map((time) => at(time));
    row = { signal, values, ...centred(values) };
    signalRows.set(key, row);
  }
  return row;
}

export const tabled = (signals) =>
  [...new Set(signals.map(signalRow))].filter((row) => row.power > STEADY);

const likeness = (a, b) =>
  Math.abs(a.from.reduce((sum, value, i) => sum + value * b.from[i], 0)) / (a.power * b.power);

function scaledTo(row, wanted) {
  const scale =
    row.from.reduce((sum, value, i) => sum + value * wanted.from[i], 0) / row.power ** 2;
  return { signal: row.signal, scale, offset: wanted.mean - scale * row.mean };
}

const joined = (a, b) => {
  const values = a.values.map((value, i) => value * b.values[i]);
  return { signal: ['*', a.signal, b.signal], values, ...centred(values) };
};

export function fitted(values, table) {
  const wanted = centred(values);
  const ranked = table
    .map((row) => ({ row, alike: likeness(row, wanted) }))
    .toSorted((a, b) => b.alike - a.alike);
  if (ranked[0]?.alike >= MATCH) return scaledTo(ranked[0].row, wanted);
  const near = ranked.slice(0, MOST_PAIRED).map(({ row }) => row);
  for (const [i, a] of near.entries())
    for (const b of near.slice(i)) {
      const both = joined(a, b);
      if (both.power > STEADY && likeness(both, wanted) >= MATCH) return scaledTo(both, wanted);
    }
  return null;
}

const whole = (value) => Math.abs(value - Math.round(value));

export function steadyRate({ signal, scale, offset }) {
  const read = signalAt(signal);
  const at = (time) => offset + scale * read(time);
  const start = at(SETTLED);
  const nudged = at(SETTLED + NUDGE);
  const rate = (nudged - start) / NUDGE;
  const slides = SAMPLE_TIMES.every(
    (time) => whole(at(time) - start - rate * (time - SETTLED)) <= DRIFT
  );
  return slides ? { rate, rest: start - rate * SETTLED } : null;
}

const heldBy = (live) =>
  live.map(({ target, name }) => ({ target, name, value: target[name] }));

export function setAt(live, time) {
  for (const { target, name, axis, at } of live) {
    if (axis === null) target[name] = at(time);
    else {
      target[name] = [...target[name]];
      target[name][axis] = at(time);
    }
  }
}

function itemsOf(drawn) {
  const ids = new Map();
  const items = new Map();
  drawn.visits.forEach(([node, ...starts], i) => {
    const next = drawn.visits[i + 1]?.slice(1);
    LISTS.forEach((list, at) => {
      const own = drawn[list].slice(starts[at], next?.[at]);
      if (own.length === 0) return;
      if (!ids.has(node)) ids.set(node, new Map());
      const seen = ids.get(node);
      seen.set(list, [...(seen.get(list) ?? []), ...own]);
    });
  });
  for (const [node, lists] of ids)
    for (const [list, own] of lists)
      own.forEach((item, nth) => {
        if (!items.has(node)) items.set(node, new Map());
        items.get(node).set(`${list}.${nth}`, item);
      });
  return items;
}

export function sampled(draw, live, drawn = draw()) {
  const rest = heldBy(live);
  const items = itemsOf(drawn);
  const taken = new Map();
  SAMPLE_TIMES.forEach((time, at) => {
    setAt(live, time);
    for (const [node, own] of itemsOf(draw()))
      for (const [key, item] of own) {
        if (!taken.has(node)) taken.set(node, new Map());
        const of = taken.get(node);
        if (!of.has(key)) of.set(key, []);
        of.get(key).push({ at, item });
      }
  });
  for (const { target, name, value } of rest) target[name] = value;
  return { items, taken };
}

const RESTS_AT = 31;
const SECOND_AT = 37;
const TIME_AT = 62;
const FRAME_AT = 7;
const FACES_BY_ROW = [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14];
const MAPS = 3;
const MASK = 2;

const listChannels = (list, at) => list.map((value, i) => [at + i, value]);
const halfChannels = ({ transforms, scrolls }, at) => [
  ...listChannels(transforms.flat(), at),
  ...scrolls.flatMap((scroll, map) => [
    [at + 12 + map * 2, scroll[2]],
    [at + 13 + map * 2, scroll[3]],
  ]),
];

export function layerChannels(layer) {
  const { color, fresnel, alpha = 0, frame, second, motion, pulse } = layer;
  return [
    ...listChannels(color, 0),
    ...(pulse ? [] : listChannels(fresnel, 3)).filter(([slot]) => !(motion?.flash && slot === 4)),
    [6, alpha],
    ...(pulse ? [] : FACES_BY_ROW.map((from, i) => [FRAME_AT + i, frame[from]])),
    ...halfChannels(layer, 19),
    ...(second
      ? [
          ...listChannels(second.color, SECOND_AT),
          ...listChannels(second.fresnel, SECOND_AT + 3),
          [SECOND_AT + 6, second.alpha],
          ...halfChannels(second, SECOND_AT + 7),
        ]
      : []),
    ...(motion && !motion.clock ? [[TIME_AT, motion.time]] : []),
  ];
}

const FLARE_CHANNELS = {
  flares: ({ at, size, light }) => [...listChannels(at, 0), ...listChannels(size, 3), ...listChannels(light, 5)],
  turned: ({ at, axes: [across, up], light }) => [
    ...listChannels(at, 0),
    ...listChannels(light, 5),
    ...listChannels(across, 8),
    ...listChannels(up, 12),
  ],
};
FLARE_CHANNELS.halos = FLARE_CHANNELS.flares;

const channelsOf = (key) =>
  key.startsWith('layers') ? layerChannels : FLARE_CHANNELS[key.split('.')[0]];

function scrollAt(slot) {
  for (const [first, half] of [[RESTS_AT, 'own'], [SECOND_AT + 7 + 12, 'second']])
    if (slot >= first && slot < first + MAPS * 2)
      return { half, map: (slot - first) >> 1, axis: (slot - first) & 1 };
  return null;
}

const FAINT = 0.03;
const TINY = 0.002;
const noticed = (values) => {
  const [least, most] = [Math.min(...values), Math.max(...values)];
  return most - least > TINY && most - least > FAINT * Math.max(Math.abs(least), Math.abs(most));
};

const seenOnly = (table, seen) =>
  table.flatMap(({ signal, values }) => {
    const kept = seen.map((at) => values[at]);
    const row = { signal, values: kept, ...centred(kept) };
    return row.power > STEADY ? [row] : [];
  });

export const fitAt = ({ signal, scale, offset }, time) => offset + scale * signalAt(signal)(time);

const LIGHT_SLOTS = { layers: [0, 1, 2, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], flares: [5, 6, 7] };
const LEAST_SEEN = 6;
const DARK = 0.02;
const SHEER = 1e-3;

function darkElsewhere(list, live, seen, item) {
  const slots = LIGHT_SLOTS[list] ?? LIGHT_SLOTS.flares;
  const most = Math.max(...slots.map((slot) => Math.abs(channelAt(list, item, slot))));
  const gone = SAMPLE_TIMES.filter((_, at) => !seen.includes(at));
  const lit = live.filter(([slot]) => slots.includes(slot));
  return (
    lit.length > 0 &&
    gone.every((time) => lit.some(([, fit]) => Math.abs(fitAt(fit, time)) <= DARK * most))
  );
}

const channelAt = (list, item, slot) =>
  channelsOf(list)(item).find(([own]) => own === slot)?.[1] ?? 0;

export function setChannel(list, item, slot, value) {
  if (list !== 'layers') {
    if (slot < 3) item.at = item.at.with(slot, value);
    else if (slot < 5) item.size = item.size.with(slot - 3, value);
    else if (slot < 8) item.light = item.light.with(slot - 5, value);
    else item.axes = item.axes.with((slot - 8) >> 2, item.axes[(slot - 8) >> 2].with((slot - 8) & 3, value));
  } else if (slot < 3) item.color = item.color.with(slot, value);
  else if (slot < 6) item.fresnel = item.fresnel.with(slot - 3, value);
  else if (slot === 6) item.alpha = Math.max(SHEER, value);
  else if (slot < 19) item.frame = item.frame.with(FACES_BY_ROW[slot - FRAME_AT], value);
}

function liveChannels(key, samples, table, item, note) {
  const list = key.split('.')[0];
  const rows = samples.map(({ item: one }) => channelsOf(key)(one));
  if (rows.some((row) => row.length !== rows[0].length)) {
    note('changes', key, samples);
    return [];
  }
  return rows[0].flatMap(([slot], i) => {
    const values = rows.map((row) => row[i][1]);
    if (!noticed(values)) return [];
    const fit = table.fit(values);
    if (!fit) {
      note('unfit', key, values, slot);
      return [];
    }
    const scroll = list === 'layers' ? scrollAt(slot) : null;
    const steady = scroll && !(scroll.map === MASK && item.clamp) ? steadyRate(fit) : null;
    if (!steady) {
      note('lives', key, fit, slot);
      return [[slot, fit]];
    }
    const half = scroll.half === 'own' ? item : item.second;
    half.drift ??= half.scrolls.map((one) => [...one]);
    half.drift[scroll.map][scroll.axis] += steady.rate;
    half.drift[scroll.map][scroll.axis + 2] = steady.rest;
    note('slides', key, steady, slot);
    return [];
  });
}

const fitting = (table) => {
  const known = new Map();
  return {
    fit(values) {
      const id = values.map((value) => value.toPrecision(6)).join();
      if (!known.has(id)) known.set(id, fitted(values, table));
      return known.get(id);
    },
  };
};

const HUES = { layers: [0, 1, 2], flares: [5, 6, 7] };

function blinks(key, samples, every) {
  const list = key.split('.')[0];
  const lit = new Map(samples.map(({ at, item }) => [at, item]));
  return (HUES[list] ?? HUES.flares).flatMap((slot) => {
    const values = SAMPLE_TIMES.map((_, at) =>
      lit.has(at) ? channelAt(list, lit.get(at), slot) : 0
    );
    const fit = noticed(values) ? every.fit(values) : null;
    return fit ? [[slot, fit]] : [];
  });
}

export function enliven({ items, taken }, table, note = () => {}) {
  const every = fitting(table);
  const born = [];
  for (const [node, own] of taken)
    for (const [key, samples] of own) {
      const held = items.get(node)?.get(key);
      const whole = samples.length === SAMPLES;
      if (whole && held) {
        const live = liveChannels(key, samples, every, held, note);
        if (live.length > 0) held.live = live;
        continue;
      }
      if (samples.length < LEAST_SEEN) {
        note('blinks', key, samples);
        continue;
      }
      const seen = samples.map(({ at }) => at);
      const list = key.split('.')[0];
      const item = held ?? { ...samples[0].item };
      const part = whole ? every : fitting(seenOnly(table, seen));
      const near = liveChannels(key, samples, part, item, note);
      const live =
        whole || darkElsewhere(list, near, seen, item)
          ? near
          : [...near, ...blinks(key, samples, every)];
      if (live.length === 0 || (!whole && !darkElsewhere(list, live, seen, item))) {
        note('blinks', key, samples);
        continue;
      }
      item.live = live;
      if (held) continue;
      for (const [slot, fit] of live) setChannel(list, item, slot, fitAt(fit, 0));
      item.spare = true;
      born.push([list, item]);
      note('born', key, item);
    }
  return born;
}

const LIKE = 2e-3;
const close = (a, b) => Math.abs(a - b) <= LIKE * Math.max(Math.abs(a), Math.abs(b), LIKE);
const five = (value) => Number(value.toPrecision(5));

function runsOf(channels) {
  const runs = [];
  for (const { slot, held, signal, scale, offset } of channels) {
    const whole = held === 0 ? null : [scale / held, offset / held];
    const last = runs.at(-1);
    const joins =
      whole &&
      last?.whole &&
      last.signal === signal &&
      last.slot + last.count === slot &&
      whole.every((value, i) => close(value, last.whole[i]));
    if (joins) last.count += 1;
    else runs.push({ signal, slot, count: 1, whole, own: [scale, offset] });
  }
  return runs.map(({ signal, slot, count, whole, own }) =>
    count > 1 ? [signal, slot, count, ...whole.map(five)] : [signal, slot, 0, ...own.map(five)]
  );
}

export function signalList() {
  const signals = [];
  const known = new Map();
  return {
    signals,
    index(signal) {
      const own = written(signal);
      const key = JSON.stringify(own);
      if (!known.has(key)) known.set(key, signals.push(own) - 1);
      return known.get(key);
    },
  };
}

const placedRuns = (live, item, key, list, place) =>
  runsOf(
    live.map(([slot, { signal, scale, offset }]) => {
      const [size, shift] = place(slot);
      const read = channelsOf(key)(item).find(([own]) => own === slot)[1];
      return {
        slot,
        signal: list.index(signal),
        held: (read - shift) / size,
        scale: scale / size,
        offset: (offset - shift) / size,
      };
    })
  );

const ORIGIN_AT = 16;
export const layerLive = (layer, list, centre, size) =>
  placedRuns(layer.live, layer, 'layers', list, (slot) =>
    slot >= ORIGIN_AT && slot < ORIGIN_AT + 3 ? [size, centre[slot - ORIGIN_AT]] : [1, 0]
  ).flat();

const placedFlare = (flare, centre, size) => (slot) => {
  if (slot < 3) return [size, centre[slot]];
  if (slot === 3 && flare.soft) return [-size, 0];
  return slot >= 5 && slot < 8 ? [1, 0] : [size, 0];
};

export function flareLive(flares, list, centre, size) {
  const runs = [];
  flares.forEach((flare, row) => {
    if (!flare.live) return;
    const place = placedFlare(flare, centre, size);
    const key = flare.axes ? 'turned' : 'flares';
    for (const [signal, slot, count, scale, offset] of placedRuns(flare.live, flare, key, list, place)) {
      const last = runs.findLast((run) => run[0] === signal && run[3] === slot);
      const joins =
        last && last[1] + last[2] === row && last[4] === count && close(last[5], scale) && close(last[6], offset);
      if (joins && count > 0) last[2] += 1;
      else runs.push([signal, row, 1, slot, count, scale, offset]);
    }
  });
  return runs.flat();
}
