// LINGKAR SENJA — the cars and their drivers.
//
// Six cars, six personalities. The player picks one of three; the other
// five slots are filled by rivals, each with its own stats, silhouette
// and driving style. The AI reads the road ahead like a driver: it aims
// for a point up the racing line, brakes for the corner it can see
// coming, slips past slower cars on the straights, and sometimes —
// because every rival is a little bit human — brakes too late.

import { makeBody } from './physics.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Deterministic random, so a screenshot setup replays the same race. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PLAYER_DEFS = [
  { id: 'senja', name: 'Senja GT', color: '#e63b2e', trim: '#ffd23e', shape: 'gt', length: 46, width: 24, stats: { accel: 330, topSpeed: 400, grip: 7.0, turn: 2.6 }, blurb: 'Seimbang — andalan segala cuaca senja.' },
  { id: 'angin', name: 'Angin R-7', color: '#2e7de6', trim: '#e8f2ff', shape: 'long', length: 52, width: 22, stats: { accel: 295, topSpeed: 445, grip: 6.4, turn: 2.3 }, blurb: 'Top speed tertinggi — raja lurusan pantai.' },
  { id: 'kumbangx', name: 'Kumbang-X', color: '#f2c200', trim: '#22201a', shape: 'round', length: 42, width: 26, stats: { accel: 380, topSpeed: 365, grip: 7.6, turn: 2.9 }, blurb: 'Akselerasi galak — melesat dari tikungan.' },
];

export const RIVAL_DEFS = [
  { id: 'kumbang', name: 'Kumbang', color: '#f2c200', trim: '#22201a', shape: 'round', length: 42, width: 26, stats: { accel: 385, topSpeed: 360, grip: 7.4, turn: 2.9 }, aggression: 0.55, skill: 0.72 },
  { id: 'rajawali', name: 'Rajawali', color: '#2e6fe6', trim: '#cfe4ff', shape: 'long', length: 52, width: 22, stats: { accel: 290, topSpeed: 448, grip: 6.2, turn: 2.25 }, aggression: 0.6, skill: 0.8 },
  { id: 'lumba', name: 'Lumba', color: '#2fae5f', trim: '#d8ffe9', shape: 'small', length: 40, width: 22, stats: { accel: 335, topSpeed: 385, grip: 7.8, turn: 3.0 }, aggression: 0.5, skill: 0.86 },
  { id: 'badak', name: 'Badak', color: '#7a4fd0', trim: '#efe6ff', shape: 'boxy', length: 48, width: 28, stats: { accel: 300, topSpeed: 375, grip: 6.8, turn: 2.2 }, aggression: 0.45, skill: 0.78 },
  { id: 'kunang', name: 'Kunang', color: '#ff7a1a', trim: '#fff1d6', shape: 'gt', length: 46, width: 24, stats: { accel: 340, topSpeed: 395, grip: 7.0, turn: 2.6 }, aggression: 0.92, skill: 0.84 },
];

export function makeCar(def, slot, track, isPlayer = false) {
  const grid = track.grid[slot];
  const body = makeBody(grid.x, grid.y, grid.angle);
  const near = track.nearestS(grid.x, grid.y, 0);
  body.s = near.s;
  body.lateral = near.lateral;
  return {
    ...def,
    isPlayer,
    body,
    lap: 1,
    nextCheckpoint: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    totalDist: 0,
    position: slot + 1,
    finished: false,
    finishTime: null,
    targetOffset: 0,
    mistakeTimer: 4 + Math.random() * 8,
    mistakeKind: null,
    mistakeTime: 0,
    lateBrake: 0,
    rng: mulberry32(1234 + slot * 777),
  };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** AI: pick throttle, brake, steering and drift for one rival this step. */
export function aiControl(car, track, cars, dt) {
  const b = car.body;
  const rng = car.rng;

  // A mistake now and then: brake late, take the wide line, or dip a wheel
  // in the grass. Better drivers make fewer of them.
  car.mistakeTimer -= dt;
  if (car.mistakeTimer <= 0) {
    car.mistakeTimer = 7 + rng() * 9;
    if (rng() > car.skill) {
      const roll = rng();
      car.mistakeKind = roll < 0.4 ? 'late' : roll < 0.75 ? 'wide' : 'grass';
      car.mistakeTime = car.mistakeKind === 'late' ? 0.7 : 1.4;
    }
  }
  if (car.mistakeTime > 0) {
    car.mistakeTime -= dt;
    if (car.mistakeKind === 'late') car.lateBrake = 0.7;
    else car.targetOffset = (car.mistakeKind === 'wide' ? 62 : 105) * (rng() > 0.5 ? 1 : -1);
    if (car.mistakeTime <= 0) {
      car.mistakeKind = null;
      car.targetOffset = 0;
      car.lateBrake = 0;
    }
  }

  // How fast can the road ahead be taken? Read the curvature up ahead
  // and brake for the sharpest corner in view — that is the whole race.
  const lookSpeed = b.speed;
  let targetSpeed = car.stats.topSpeed;
  for (const ahead of [90, 170, 260, 380]) {
    const curv = Math.abs(track.curvatureAt(b.s + ahead));
    if (curv > 0.0004) {
      const safe = Math.sqrt(420 / curv);
      targetSpeed = Math.min(targetSpeed, safe);
    }
  }
  if (car.lateBrake > 0) {
    car.lateBrake -= dt;
    targetSpeed = car.stats.topSpeed; // braked too late: carry the speed in
  }

  // Overtaking: if a car is just ahead on my line, step to the open side.
  let overtake = 0;
  for (const other of cars) {
    if (other === car || other.finished) continue;
    const ds = other.body.s - b.s;
    const along = ((ds % track.length) + track.length) % track.length;
    if (along > 8 && along < 260 && Math.abs(other.body.lateral - b.lateral) < 46) {
      overtake = other.body.lateral > 0 ? -52 : 52;
      if (rng() < car.aggression * 0.5) overtake *= 1.15;
      break;
    }
  }
  const wantOffset = car.mistakeTime > 0 ? car.targetOffset : overtake;
  car.targetOffset += (wantOffset - car.targetOffset) * Math.min(1, 2.5 * dt);

  const lookAhead = 70 + lookSpeed * 0.55;
  const tp = track.pointAt(b.s + lookAhead);
  const nx = -Math.sin(tp.angle);
  const ny = Math.cos(tp.angle);
  const tx = tp.x + nx * car.targetOffset;
  const ty = tp.y + ny * car.targetOffset;
  const wantAngle = Math.atan2(ty - b.y, tx - b.x);
  const steer = clamp(angleDiff(wantAngle, b.angle) * 2.4, -1, 1);

  return {
    throttle: b.speed < targetSpeed ? 1 : 0.12,
    brake: b.speed > targetSpeed * 1.08 ? 1 : 0,
    steer,
    drift: false,
  };
}
