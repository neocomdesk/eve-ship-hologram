import { unpackMoves, type MoveEntry, type Riders } from './moves.ts';
import type { Posed } from './pose.ts';

export const STANCE_KINDS = ['defense', 'propulsion', 'sharpshooter'] as const;
export type StanceKind = (typeof STANCE_KINDS)[number];

const TURN_FIELDS = 4;
const SHIFT_FIELDS = 3;

export const WARP_KINDS = ['rest', 'warp'] as const;
export type WarpKind = (typeof WARP_KINDS)[number];

export const isStanceKind = (kind: unknown): kind is StanceKind =>
  STANCE_KINDS.includes(kind as StanceKind);

const shiftKey = (from: string, to: string) => `${from}>${to}`;
export const isShift = (clip: string) => clip.includes('>');

export const STANCE_CLIPS: readonly string[] = [
  ...STANCE_KINDS,
  ...STANCE_KINDS.flatMap((from) =>
    STANCE_KINDS.filter((to) => to !== from).map((to) => shiftKey(from, to))
  ),
];

export const WARP_CLIPS: readonly string[] = ['warp', 'rest>warp', 'warp>rest'];

export type StanceEntry = Record<string, unknown>;

export interface Stances {
  parts: number[];
  riders: number[];
  clips: ReadonlyMap<string, Posed>;
  lengths: ReadonlyMap<string, number>;
}

export function unpackClips(
  entry: StanceEntry | null | undefined,
  names: readonly string[],
  moves: MoveEntry | null | undefined,
  vertices: number,
  lights: number,
  riders: Riders
): Stances | null {
  if (!entry || !moves || !Array.isArray(entry.bones) || !Array.isArray(moves.bones)) return null;
  const parts = entry.bones as unknown[];
  const count = moves.bones.length;
  const isPart = (part: unknown): part is number =>
    Number.isInteger(part) && (part as number) >= 1 && (part as number) <= count;
  if (parts.length === 0 || !parts.every(isPart) || new Set(parts).size !== parts.length)
    return null;
  const ridden = entry.riders ?? [];
  if (!Array.isArray(ridden) || !ridden.every((part) => parts.includes(part))) return null;
  const { carries: _carries, ...idle } = moves;
  void _carries;
  const clips = new Map<string, Posed>();
  const lengths = new Map<string, number>();
  for (const clip of names) {
    const rows = entry[clip];
    if (!Array.isArray(rows) || rows.length !== parts.length) return null;
    const bones = moves.bones.slice();
    parts.forEach((part, i) => {
      bones[part - 1] = rows[i] as number[];
    });
    const posed = unpackMoves({ ...idle, bones }, vertices, lights, riders);
    if (posed === null) return null;
    clips.set(clip, posed);
    lengths.set(clip, Math.max(...parts.map((part) => bones[part - 1]![3]!)));
  }
  return { parts, riders: ridden as number[], clips, lengths };
}

export const unpackStances = (
  entry: StanceEntry | null | undefined,
  moves: MoveEntry | null | undefined,
  vertices: number,
  lights: number,
  riders: Riders
) => unpackClips(entry, STANCE_CLIPS, moves, vertices, lights, riders);

function rideOn(into: Posed, from: Posed, part: number): void {
  const { turns, shifts } = into;
  const t = part * TURN_FIELDS;
  const s = part * SHIFT_FIELDS;
  const ax = from.turns[t]!;
  const ay = from.turns[t + 1]!;
  const az = from.turns[t + 2]!;
  const aw = from.turns[t + 3]!;
  const bx = turns[t]!;
  const by = turns[t + 1]!;
  const bz = turns[t + 2]!;
  const bw = turns[t + 3]!;
  turns[t] = aw * bx + ax * bw + ay * bz - az * by;
  turns[t + 1] = aw * by - ax * bz + ay * bw + az * bx;
  turns[t + 2] = aw * bz + ax * by - ay * bx + az * bw;
  turns[t + 3] = aw * bw - ax * bx - ay * by - az * bz;
  const px = shifts[s]!;
  const py = shifts[s + 1]!;
  const pz = shifts[s + 2]!;
  const cx = ay * pz - az * py + aw * px;
  const cy = az * px - ax * pz + aw * py;
  const cz = ax * py - ay * px + aw * pz;
  shifts[s] = px + 2 * (ay * cz - az * cy) + from.shifts[s]!;
  shifts[s + 1] = py + 2 * (az * cx - ax * cz) + from.shifts[s + 1]!;
  shifts[s + 2] = pz + 2 * (ax * cy - ay * cx) + from.shifts[s + 2]!;
}

export function overlayParts(
  into: Posed,
  from: Posed,
  parts: readonly number[],
  riders: readonly number[] = []
): void {
  for (const part of parts) {
    if (riders.includes(part)) {
      rideOn(into, from, part);
      continue;
    }
    for (let field = 0; field < TURN_FIELDS; field++)
      into.turns[part * TURN_FIELDS + field] = from.turns[part * TURN_FIELDS + field]!;
    for (let field = 0; field < SHIFT_FIELDS; field++)
      into.shifts[part * SHIFT_FIELDS + field] = from.shifts[part * SHIFT_FIELDS + field]!;
  }
}

export interface StanceFrame {
  clip: string;
  seconds: number | null;
}

export class StanceDirector<K extends string = StanceKind> {
  private at: K;
  private to: K | null = null;
  private since = 0;
  private next: K | null = null;
  private held = false;

  constructor(
    kind: NoInfer<K>,
    private readonly length: (clip: string) => number
  ) {
    this.at = kind;
  }

  get kind(): K {
    return this.next ?? this.to ?? this.at;
  }

  request(kind: K, starts: number, animate: boolean, now = starts): void {
    if (!animate) {
      this.at = kind;
      this.to = this.next = null;
      return;
    }
    if (this.held && this.to !== null && now < this.since) this.to = null;
    if (this.to !== null) {
      this.next = kind === this.to ? null : kind;
      return;
    }
    if (kind === this.at) return;
    this.start(kind, starts);
    this.held = starts > now;
  }

  settlesAt(seconds: number): number {
    this.settle(seconds);
    if (this.to === null) return seconds;
    const then = this.next === null ? 0 : this.length(shiftKey(this.to, this.next));
    return Math.max(seconds, this.since + this.length(this.shiftClip) + then);
  }

  moving(seconds: number): boolean {
    this.settle(seconds);
    return this.to !== null;
  }

  private readonly shown: StanceFrame = { clip: '', seconds: null };
  private shiftClip = '';

  frame(seconds: number): StanceFrame {
    this.settle(seconds);
    if (this.to === null || (this.held && seconds < this.since)) {
      this.shown.clip = this.at;
      this.shown.seconds = seconds;
      return this.shown;
    }
    this.shown.clip = this.shiftClip;
    this.shown.seconds = Math.max(0, seconds - this.since);
    return this.shown;
  }

  private start(kind: K, seconds: number) {
    this.to = kind;
    this.held = false;
    this.since = seconds;
    this.shiftClip = shiftKey(this.at, kind);
  }

  private settle(seconds: number) {
    while (this.to !== null && seconds - this.since >= this.length(this.shiftClip)) {
      const ended = this.since + this.length(this.shiftClip);
      this.at = this.to;
      this.to = null;
      const next = this.next;
      this.next = null;
      if (next !== null && next !== this.at) this.start(next, ended);
    }
  }
}
