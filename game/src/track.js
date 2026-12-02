// LINGKAR SENJA — the circuit.
//
// One closed mountain loop, driven east along the bottom straight, up the
// pine-forest S-curves on the right, through the "Tangga Naga" double
// hairpin zigzag across the top, and back down the coastal straight on
// the left. The centreline is a closed Catmull-Rom spline sampled densely
// so every other module can ask: where am I, which way is the road, and
// how sharp is the corner ahead?
//
// World units are pixels at zoom 1. The loop is about 6,400 units long;
// a quick lap takes roughly half a minute.

export const ROAD_HALF = 58;
export const LAP_CHECKPOINTS = 8;

// Control points in travel order. s = 0 is the start/finish line in the
// middle of the bottom straight, heading east — so the grid sits on the
// straight, not in the corner before it.
const CONTROL = [
  [1400, 1420], [1850, 1420], // bottom straight (coast), s = 0 mid-straight
  [2120, 1240], [1980, 1020], [2180, 800], [2020, 580], // right S-curves (pine forest)
  [1860, 380], [1620, 220], [1380, 380], [1140, 220], [900, 380], // top zigzag (Tangga Naga)
  [560, 520], [380, 820], [400, 1120], // left coast, back down
  [420, 1420], [900, 1420], // bottom straight, back to the line
];

const SAMPLES_PER_SEGMENT = 24;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function wrapLength(s, length) {
  return ((s % length) + length) % length;
}

/** Build the sampled track once; every lookup below is O(log n) or a small local scan. */
export function buildTrack() {
  const n = CONTROL.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      raw.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  // Cumulative distance + heading per sample.
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i++) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % raw.length];
    const seg = Math.hypot(nx - x, ny - y);
    samples.push({ x, y, dist: length, angle: Math.atan2(ny - y, nx - x), seg });
    length += seg;
  }
  // Signed curvature per sample, smoothed over a few neighbours.
  for (let i = 0; i < samples.length; i++) {
    let turn = 0;
    for (let k = -2; k <= 2; k++) {
      const a = samples[(i + k + samples.length) % samples.length].angle;
      const b = samples[(i + k + 1 + samples.length) % samples.length].angle;
      let d = b - a;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      turn += d;
    }
    samples[i].curv = turn / 5 / Math.max(1, samples[i].seg);
  }

  const indexAt = (s) => {
    const w = wrapLength(s, length);
    let lo = 0;
    let hi = samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].dist <= w) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  const pointAt = (s) => {
    const i = indexAt(s);
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    const span = (b.dist - a.dist + length) % length || a.seg;
    const t = Math.min(1, Math.max(0, (wrapLength(s, length) - a.dist + length) % length / span));
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: a.angle,
      curv: a.curv,
    };
  };

  const curvatureAt = (s) => pointAt(s).curv;

  // Nearest centreline point, seeded with the caller's last answer so a
  // car racing at speed only ever scans a small window. Falls back to a
  // full scan when the hint is stale (a respawn, a teleport, a first lap).
  const nearestS = (x, y, hintS = 0) => {
    const hintIdx = indexAt(hintS);
    const scan = (from, to) => {
      let best = null;
      for (let k = from; k <= to; k++) {
        const i = ((k % samples.length) + samples.length) % samples.length;
        const p = samples[i];
        const d2 = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
        if (!best || d2 < best.d2) best = { i, d2, p };
      }
      return best;
    };
    let best = scan(hintIdx - 48, hintIdx + 48);
    if (Math.sqrt(best.d2) > 320) best = scan(0, samples.length - 1);
    const p = best.p;
    const nx = Math.cos(p.angle);
    const ny = Math.sin(p.angle);
    // Signed lateral offset: positive = left of the travel direction.
    const lateral = (x - p.x) * -ny + (y - p.y) * nx;
    const along = (x - p.x) * nx + (y - p.y) * ny;
    return { s: wrapLength(p.dist + along, length), lateral, dist: Math.sqrt(best.d2) };
  };

  // Braking zones: orange paint on the road before every sharp corner, so
  // a driver (and the AI) can see where to brake.
  const brakingZones = [];
  const SHARP = 0.007;
  let inZone = false;
  let zoneStart = 0;
  for (let i = 0; i < samples.length; i++) {
    const sharp = Math.abs(samples[i].curv) > SHARP;
    if (sharp && !inZone) {
      inZone = true;
      zoneStart = samples[i].dist;
    } else if (!sharp && inZone) {
      inZone = false;
      const entry = samples[i].dist;
      brakingZones.push({ s0: wrapLength(zoneStart - 170, length), s1: entry });
    }
  }
  if (inZone) brakingZones.push({ s0: wrapLength(zoneStart - 170, length), s1: samples[samples.length - 1].dist });

  const checkpoints = [];
  for (let i = 0; i < LAP_CHECKPOINTS; i++) checkpoints.push((i / LAP_CHECKPOINTS) * length);

  // Start grid: six slots just behind the line, two columns.
  const grid = [];
  for (let i = 0; i < 6; i++) {
    const s = wrapLength(-90 - Math.floor(i / 2) * 85, length);
    const lateral = i % 2 === 0 ? -30 : 30;
    const p = pointAt(s);
    const nx = Math.cos(p.angle);
    const ny = Math.sin(p.angle);
    grid.push({ x: p.x - ny * lateral, y: p.y + nx * lateral, angle: p.angle });
  }

  return {
    samples,
    length,
    halfWidth: ROAD_HALF,
    pointAt,
    curvatureAt,
    nearestS,
    brakingZones,
    checkpoints,
    grid,
    bounds: { minX: -80, minY: -80, maxX: 2560, maxY: 1780 },
  };
}
