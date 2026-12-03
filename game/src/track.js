// LINGKAR SENJA — track definition: the sunset mountain loop.
// A closed Catmull-Rom centreline through the control points below, sampled
// by arc length. The loop's shape is the game's signature: a beach straight
// along the bottom, pine-forest S-curves up the right side, the "Tangga Naga"
// double hairpin across the top, and a coastal straight down the left.

export const WORLD_W = 3600;
export const WORLD_H = 2400;
export const TRACK_HALF = 82; // road half-width in world units

// Control points in order of travel. s = 0 (the start/finish line) sits on
// the bottom straight, cars heading east.
const CONTROL = [
  [1500, 2000],
  [2600, 2000],
  [3150, 1880],
  [3300, 1560],
  [3200, 1280],
  [3260, 1000],
  [3080, 720],
  [2700, 470],
  [2250, 400],
  [1800, 430],
  [1700, 430],
  [1534, 499],
  [1465, 665],
  [1534, 831],
  [1700, 900],
  [2050, 910],
  [2210, 910],
  [2360, 890],
  [2473, 843],
  [2520, 730],
  [2473, 617],
  [2360, 600],
  [2150, 630],
  [1600, 600],
  [1050, 700],
  [560, 1100],
  [440, 1600],
  [600, 2000],
];

const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

// Centripetal Catmull-Rom: one segment between p1 and p2, neighbours p0, p3.
function catmullRom(p0, p1, p2, p3, t) {
  const t0 = 0;
  const t1 = Math.pow(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 0.5) + t0;
  const t2 = Math.pow(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), 0.5) + t1;
  const t3 = Math.pow(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]), 0.5) + t2;
  const tt = t1 + (t2 - t1) * t;
  const lerp = (a, b, u, v) => {
    const f = (tt - u) / (v - u);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
  const a1 = lerp(p0, p1, t0, t1);
  const a2 = lerp(p1, p2, t1, t2);
  const a3 = lerp(p2, p3, t2, t3);
  const b1 = lerp(a1, a2, t0, t2);
  const b2 = lerp(a2, a3, t1, t3);
  return lerp(b1, b2, t1, t2);
}

function buildSamples() {
  const n = CONTROL.length;
  const raw = [];
  const SUB = 24;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < SUB; k++) raw.push(catmullRom(p0, p1, p2, p3, k / SUB));
  }
  // Cumulative arc length, then resample uniformly every STEP units.
  const STEP = 6;
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  const count = Math.max(64, Math.round(total / STEP));
  const pts = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const target = (i / count) * total;
    while (j < raw.length - 1 && cum[j + 1] < target) j++;
    const segLen = cum[j + 1] - cum[j] || 1;
    const f = (target - cum[j]) / segLen;
    const a = raw[j];
    const b = raw[(j + 1) % raw.length];
    pts.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f });
  }
  // Heading per sample from neighbours.
  for (let i = 0; i < count; i++) {
    const a = pts[(i - 1 + count) % count];
    const b = pts[(i + 1) % count];
    pts[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // Two gentle smoothing passes round the spline's kinks (the hairpin
  // apexes and the S-curve inflections) without moving the road far from
  // its control points: a kinked apex drives like a wall, a round one
  // drives like a corner.
  for (let pass = 0; pass < 2; pass++) {
    const smoothed = pts.map((p, i) => {
      const a = pts[(i - 2 + count) % count];
      const b = pts[(i - 1 + count) % count];
      const c = pts[(i + 1) % count];
      const d = pts[(i + 2) % count];
      return {
        x: (a.x + b.x * 2 + p.x * 4 + c.x * 2 + d.x) / 10,
        y: (a.y + b.y * 2 + p.y * 4 + c.y * 2 + d.y) / 10,
      };
    });
    for (let i = 0; i < count; i++) {
      pts[i].x = smoothed[i].x;
      pts[i].y = smoothed[i].y;
    }
    for (let i = 0; i < count; i++) {
      const a = pts[(i - 1 + count) % count];
      const b = pts[(i + 1) % count];
      pts[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
    }
  }
  return { pts, total: (count / count) * total, step: total / count };
}

export function buildTrack() {
  const { pts, total, step } = buildSamples();
  const count = pts.length;
  const length = total;

  const normS = (s) => {
    let v = s % length;
    if (v < 0) v += length;
    return v;
  };
  const indexAt = (s) => Math.floor(normS(s) / step) % count;

  function pointAt(s) {
    const ns = normS(s);
    const i = Math.floor(ns / step);
    const f = (ns - i * step) / step;
    const a = pts[i % count];
    const b = pts[(i + 1) % count];
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      angle: a.angle + wrapAngle(b.angle - a.angle) * f,
    };
  }

  function curvatureAt(s) {
    const a1 = pointAt(s - 24).angle;
    const a2 = pointAt(s + 24).angle;
    return wrapAngle(a2 - a1) / 48;
  }

  // Braking paint: only on the approach to a sharp corner — where the road
  // ahead bends hard but the road under the car is still straight. Never
  // inside the corner itself, or the paint drowns the hairpin.
  const braking = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const s = i * step;
    if (Math.abs(curvatureAt(s)) > 0.0012) continue;
    let worst = 0;
    for (let d = 80; d <= 320; d += 40) worst = Math.max(worst, Math.abs(curvatureAt(s + d)));
    braking[i] = worst > 0.0021 ? 1 : 0;
  }

  // Nearest-centreline lookup. A plain nearest-point search can snap to a
  // parallel leg of the loop (the S-curves run ~250 units apart), so the
  // score penalises arc distance from the last known index: the car stays
  // on the leg it was on, and only the leg it was on.
  function locate(x, y, hint) {
    let best = -1;
    let bestScore = Infinity;
    for (let i = 0; i < count; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d2 = dx * dx + dy * dy;
      let score = d2;
      if (hint !== undefined && hint >= 0) {
        let di = Math.abs(i - hint);
        di = Math.min(di, count - di);
        const arc = di * step;
        score = d2 + arc * arc * 0.25;
      }
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    const p = pts[best];
    const nx = x - p.x;
    const ny = y - p.y;
    const dist = Math.sqrt(nx * nx + ny * ny);
    // Signed lateral offset: +ve is to the left of travel.
    const side = -Math.sin(p.angle) * nx + Math.cos(p.angle) * ny;
    return { s: best * step, index: best, dist, side, point: p };
  }

  // Eight sector gates, evenly spaced; a lap only counts when all were hit.
  const checkpoints = [];
  for (let k = 0; k < 8; k++) checkpoints.push((k / 8) * length);

  // Zona Turbo: three boost pads laid on the straights, where a car can
  // actually use the speed — the beach straight after the line (0.08),
  // the link straight between the hairpin legs (0.55), and the coastal
  // straight down the left side (0.85). Each pad is a band of road: cross
  // it on the asphalt and the car gets a 1.6 s boost. Fractions were
  // picked where the curvature is near zero, so no pad sits in a corner.
  const turboPads = [0.08, 0.55, 0.85].map((f) => ({ s: f * length, len: 110 }));

  // Start grid: two columns behind the line, staggered.
  function gridSlot(row, col) {
    const back = 46 + row * 120;
    const lat = col === 0 ? -40 : 40;
    const p = pointAt(-back);
    return {
      x: p.x + -Math.sin(p.angle) * lat,
      y: p.y + Math.cos(p.angle) * lat,
      angle: p.angle,
      s: normS(-back),
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }

  return {
    pts,
    count,
    step,
    length,
    braking,
    checkpoints,
    turboPads,
    pointAt,
    curvatureAt,
    locate,
    gridSlot,
    bounds: { minX, minY, maxX, maxY },
    start: pointAt(0),
    wrapAngle,
  };
}
