// Guilloché patterns: the fine, interlaced line work printed on banknotes and
// diplomas to make them hard to forge. Generated mathematically as SVG paths.

const TAU = Math.PI * 2;

/** One set of hypotrochoid curves drawn n times with a slowly growing pen offset. */
export interface RosetteFamily {
  R: number; // fixed circle radius
  r: number; // rolling circle radius
  d0: number; // first pen offset
  dd: number; // offset step between curves
  n: number; // number of curves
  s: number; // scale
  rot?: number; // rotation in radians
  steps?: number; // path resolution
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** Hypotrochoid: a point on a circle rolling inside another circle. */
export function rosettePath(R: number, r: number, d: number, scale: number, rot = 0, steps = 2400): string {
  const k = (R - r) / r;
  const turns = r / gcd(R, r);
  const c = Math.cos(rot);
  const sn = Math.sin(rot);
  let path = "";
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * TAU * turns;
    const x = ((R - r) * Math.cos(t) + d * Math.cos(k * t)) * scale;
    const y = ((R - r) * Math.sin(t) - d * Math.sin(k * t)) * scale;
    path += `${i ? "L" : "M"}${(x * c - y * sn).toFixed(2)} ${(x * sn + y * c).toFixed(2)}`;
  }
  return path;
}

export function familyPaths(families: RosetteFamily[]): string[] {
  return families.flatMap((f) =>
    Array.from({ length: f.n }, (_, i) => rosettePath(f.R, f.r, f.d0 + i * f.dd, f.s, f.rot ?? 0, f.steps))
  );
}

/** Interlaced sine waves across a width × height box, used as a document border. */
export function bandPaths(width: number, height: number, lines: number, waves: number): string[] {
  const paths: string[] = [];
  const steps = waves * 16;
  for (let j = 0; j < lines; j++) {
    const phase = (j / lines) * TAU;
    let p = "";
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * width;
      const t = (i / steps) * waves * TAU;
      const y = height / 2 + Math.sin(t + phase) * (height / 2 - 2) * Math.cos(t / 9 + phase / 2);
      p += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(2)}`;
    }
    paths.push(p);
  }
  return paths;
}

export const HERO: RosetteFamily[] = [
  { R: 100, r: 5, d0: 14, dd: 1.6, n: 12, s: 0.78 },
  { R: 60, r: 4, d0: 8, dd: 1.2, n: 10, s: 0.7, rot: 0.05 },
];

export const SEAL: RosetteFamily[] = [{ R: 96, r: 12, d0: 40, dd: 6, n: 5, s: 0.66, steps: 900 }];
