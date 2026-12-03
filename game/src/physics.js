// LINGKAR SENJA — arcade car physics: forward speed plus a lateral slide
// that grip bleeds away. Asphalt grips, grass and sand do not; the handbrake
// cuts grip on purpose so a drift can be held, and a clean drift exit pays
// a short boost. Walls slide instead of stopping the car, so a bad line
// costs time instead of ending the race.

import { TRACK_HALF } from './track.js';

const TAU = Math.PI * 2;

// Steering authority curve: the fastest the car can rotate falls as speed
// rises, so full lock at top speed turns the car gently (it follows the
// road instead of whipping inside the bend) while a slowed car still has
// the authority for the hairpins.
export const STEER_A = 3.36;
export const STEER_B = 194;

/** Fastest speed that can hold a corner of curvature c (1/px), from the
 * steering curve: v*c = STEER_A / (1 + v/STEER_B). */
export function maxCornerSpeed(c) {
  if (c <= 0.0001) return 9999;
  return (-c + Math.sqrt(c * c + (4 * STEER_A * c) / STEER_B)) / ((2 * c) / STEER_B);
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export function makeBody(x, y, angle, s) {
  return {
    x,
    y,
    angle,
    s,
    speed: 0, // forward speed, world units / second (display km/h = speed * 0.85)
    lat: 0, // lateral slide velocity
    offTrack: false,
    onSand: false,
    drift: 0, // seconds spent drifting continuously
    driftMeter: 0, // 0..1, fills while drifting
    boost: 0, // seconds of boost left
    turbo: 0, // seconds of pad boost left (drives the TURBO banner/sound)
    padCooldown: 0, // seconds before this car can trigger a pad again
    slip: 0, // seconds tucked in a slipstream
    slipBoost: 0,
    spin: 0, // seconds of lost control after an over-long drift
    steerVis: 0, // smoothed steering input, for the rendered wheels
    trackIndex: -1,
  };
}

// One physics step. `ctl` is { throttle 0..1, brake 0..1, steer -1..1,
// drift bool }. `stats` is the car's tuning. Returns nothing; mutates body.
export function stepBody(body, ctl, stats, track, dt) {
  const loc = track.locate(body.x, body.y, body.trackIndex);
  body.trackIndex = loc.index;
  body.s = loc.s;
  const off = loc.dist > TRACK_HALF - 4;
  const sand = off && body.x < 640 && body.y > 900;
  body.offTrack = off;
  body.onSand = sand;

  const surface = sand ? 'sand' : off ? 'grass' : 'road';
  const gripBase = surface === 'road' ? 6.0 : surface === 'grass' ? 2.6 : 1.7;
  const topMul = surface === 'road' ? 1 : surface === 'grass' ? 0.58 : 0.45;

  if (body.spin > 0) {
    body.spin -= dt;
    body.speed *= 1 - 2.2 * dt;
  }

  const wantDrift = ctl.drift && Math.abs(body.speed) > 90 && Math.abs(ctl.steer) > 0.15;
  const drifting = wantDrift && body.spin <= 0;
  const grip = drifting ? gripBase * 0.22 : gripBase;

  // Steering: strong at low speed (so a slow car can always turn away from
  // a wall), easing off as speed rises — but never so weak that the car
  // cannot hold the tightest hairpin flat out. The input steers through a
  // rack: it ramps toward full lock instead of snapping there, so a
  // bang-bang driver (or a human tapping keys) cannot whip the heading
  // past its target and spin the car.
  const steerRate = (drifting ? 1.55 : 1) * (STEER_A / (1 + Math.abs(body.speed) / STEER_B));
  body.steerSmooth = (body.steerSmooth ?? 0) + (ctl.steer - (body.steerSmooth ?? 0)) * Math.min(1, dt * 7);
  const steer = body.steerSmooth;
  body.angle += steer * steerRate * dt * (body.spin > 0 ? 0.25 : 1);
  body.steerVis = steer;

  // Longitudinal: engine, brakes, drag, boost.
  const top = stats.top * topMul * (body.boost > 0 ? 1.28 : 1) * (body.slipBoost > 0 ? 1.1 : 1);
  if (ctl.throttle > 0 && body.spin <= 0) {
    const pull = stats.accel * (1 - Math.max(0, body.speed) / top);
    body.speed += Math.max(0, pull) * ctl.throttle * dt;
  }
  if (ctl.brake > 0) {
    body.speed -= stats.brake * ctl.brake * dt;
    if (body.speed < -70) body.speed = -70; // gentle reverse
  }
  body.speed -= body.speed * (surface === 'road' ? 0.12 : 0.55) * dt;
  if (body.boost > 0) body.boost -= dt;
  if (body.turbo > 0) body.turbo -= dt;
  if (body.padCooldown > 0) body.padCooldown -= dt;
  if (body.slipBoost > 0) body.slipBoost -= dt;

  // Drift bookkeeping: hold it to bank boost, hold it too long to spin.
  if (drifting) {
    body.drift += dt;
    body.driftMeter = Math.min(1, body.driftMeter + dt * 0.8);
  } else {
    if (body.drift > 0.55 && body.drift < 1.7 && !off) {
      body.boost = Math.max(body.boost, 1.15); // clean exit pays
    }
    if (body.drift >= 1.7) {
      body.spin = 0.7; // overcooked drift
      body.speed *= 0.55;
    }
    body.drift = 0;
    body.driftMeter = Math.max(0, body.driftMeter - dt * 1.4);
  }

  // Velocity: forward plus the lateral slide that grip bleeds off.
  const fx = Math.cos(body.angle);
  const fy = Math.sin(body.angle);
  const px = -fy;
  const py = fx;
  body.lat *= Math.max(0, 1 - grip * dt);
  if (drifting) body.lat += steer * 260 * dt;
  const vx = fx * body.speed + px * body.lat;
  const vy = fy * body.speed + py * body.lat;
  body.x += vx * dt;
  body.y += vy * dt;

  // Walls: clamp to the road edge and slide along it.
  const loc2 = track.locate(body.x, body.y, body.trackIndex);
  body.trackIndex = loc2.index;
  body.s = loc2.s;

  // Zona Turbo: a car on the asphalt crossing a pad's band takes a
  // 1.6 s boost. The cooldown stops one pad paying twice for the same
  // crossing (the band is long and the car lingers in it at low speed).
  if (loc2.dist <= TRACK_HALF - 4 && body.padCooldown <= 0 && track.turboPads) {
    for (const pad of track.turboPads) {
      let d = body.s - pad.s;
      const L = track.length;
      while (d > L / 2) d -= L;
      while (d < -L / 2) d += L;
      if (Math.abs(d) < pad.len / 2 && Math.abs(loc2.side) < TRACK_HALF - 6) {
        body.boost = Math.max(body.boost, 1.6);
        body.turbo = 1.6;
        body.padCooldown = 3;
        break;
      }
    }
  }
  const maxDist = TRACK_HALF + 8;
  if (loc2.dist > maxDist) {
    const p = loc2.point;
    const nx = (body.x - p.x) / loc2.dist;
    const ny = (body.y - p.y) / loc2.dist;
    body.x = p.x + nx * maxDist;
    body.y = p.y + ny * maxDist;
    // Remove the outward part of the velocity by recomputing from the slide.
    const outward = vx * nx + vy * ny;
    if (outward > 0) {
      // A gentle scrub, not a stop: a wall costs time, it does not end a run.
      body.speed *= 0.995;
      body.lat *= 0.85;
    }
    body.wallHit = true;
  } else {
    body.wallHit = false;
  }
}

// Slipstream: `me` gains when tucked behind `other` on a straight.
export function slipstreamGain(me, other) {
  const dx = other.body.x - me.body.x;
  const dy = other.body.y - me.body.y;
  const d = Math.hypot(dx, dy);
  if (d > 170 || d < 30) return false;
  const fx = Math.cos(me.body.angle);
  const fy = Math.sin(me.body.angle);
  const ahead = (dx * fx + dy * fy) / d;
  if (ahead < 0.82) return false;
  const angleDiff = Math.abs(wrapAngle(other.body.angle - me.body.angle));
  return angleDiff < 0.4 && me.body.speed > 200;
}

// Soft car-to-car push: separate overlaps, and the car behind yields —
// it takes the leader's speed, so a pack cannot compress into a blob and
// a faster car behind a slower one waits for a passing chance instead of
// shoving through.
export function separateCars(a, b) {
  const dx = b.body.x - a.body.x;
  const dy = b.body.y - a.body.y;
  const d = Math.hypot(dx, dy);
  const min = 58; // car length + margin: bumpers never visually overlap
  if (d >= min || d === 0) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.body.x -= nx * push;
  a.body.y -= ny * push;
  b.body.x += nx * push;
  b.body.y += ny * push;
  const ahead = a.progress >= b.progress ? a : b;
  const behind = ahead === a ? b : a;
  if (behind.body.speed > ahead.body.speed) behind.body.speed = ahead.body.speed * 0.98;
}
