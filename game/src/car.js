// LINGKAR SENJA — the six drivers: their cars, their numbers, and the AI
// that drives the five rivals (and the player car in staged shots and
// autoplay). Each rival brakes for corners from the road's curvature,
// holds its own racing line, tries a pass on the straights, and sometimes
// gets a corner wrong — so the field stays close for a whole race.

import { makeBody, stepBody, wrapAngle, maxCornerSpeed } from './physics.js';

// top: top speed (world units/s, ~ x0.85 = km/h). accel: pull at low speed.
// brake: braking strength. grip: cornering confidence (higher = later braking).
export const DRIVERS = [
  { name: 'Senja GT', color: '#e8442e', dark: '#8f1d10', num: '07', shape: 'gt', top: 452, accel: 300, brake: 620, grip: 1.0, player: true },
  { name: 'Kumbang', color: '#f2c200', dark: '#8a6d00', num: '12', shape: 'round', top: 418, accel: 360, brake: 640, grip: 1.06 },
  { name: 'Rajawali', color: '#2e7de8', dark: '#173f7d', num: '21', shape: 'long', top: 478, accel: 255, brake: 560, grip: 0.9 },
  { name: 'Lumba', color: '#2fae5f', dark: '#145c31', num: '33', shape: 'small', top: 438, accel: 315, brake: 660, grip: 1.12 },
  { name: 'Badak', color: '#8a5cf6', dark: '#452a86', num: '44', shape: 'boxy', top: 428, accel: 275, brake: 590, grip: 0.97 },
  { name: 'Kunang', color: '#ff7a1a', dark: '#8a3d00', num: '55', shape: 'wedge', top: 445, accel: 300, brake: 610, grip: 1.02 },
];

export function makeCar(driver, x, y, angle, s) {
  return {
    name: driver.name,
    color: driver.color,
    dark: driver.dark,
    num: driver.num,
    shape: driver.shape,
    stats: driver,
    body: makeBody(x, y, angle, s),
    lap: 1,
    lapTimes: [],
    lapStart: 0,
    checkpointsHit: 0,
    checkpointMask: 0,
    started: false, // set on the first line crossing (the race start)
    dist: 0, // continuous distance from the grid, for ranking
    position: 1,
    progress: 0,
    finishTime: null,
    isPlayer: !!driver.player,
    // AI state
    lane: 0, // lateral offset from the centreline, changes per corner
    laneTarget: 0,
    mistake: 0, // seconds of deliberate error left
    mistakeIn: 6 + Math.random() * 14,
    rubber: 1, // rubber-band multiplier, set by race.js
  };
}

// The AI's control for this frame. `cars` is every car, for overtaking.
export function aiControl(car, track, cars, dt) {
  const b = car.body;
  const look = 90 + Math.abs(b.speed) * 0.28;
  const ahead = track.pointAt(b.s + look);
  // Racing line: drift toward the lane target, which wanders per corner.
  if (Math.abs(car.laneTarget - car.lane) < 2) {
    car.laneTarget = (Math.random() - 0.5) * 70;
  }
  car.lane += (car.laneTarget - car.lane) * Math.min(1, dt * 0.6);
  // Overtake: if a slower car is just ahead, step to the open side.
  let overtake = 0;
  for (const other of cars) {
    if (other === car) continue;
    let ds = other.body.s - b.s;
    const L = track.length;
    if (ds > L / 2) ds -= L;
    if (ds < -L / 2) ds += L;
    if (ds > 0 && ds < 190 && other.body.speed < b.speed + 25) {
      overtake = other.body.x - b.x > 0 ? -1 : 1;
      // Decide by lateral side: pass on the side the other car is not on.
      const side = (other.body.x - b.x) * -Math.sin(b.angle) + (other.body.y - b.y) * Math.cos(b.angle);
      overtake = side > 0 ? -1 : 1;
      break;
    }
  }
  const lane = car.lane + overtake * 44;
  const tx = ahead.x + -Math.sin(ahead.angle) * lane;
  const ty = ahead.y + Math.cos(ahead.angle) * lane;
  let want = Math.atan2(ty - b.y, tx - b.x) - b.angle;
  want = wrapAngle(want);

  // Corner speed from the sharpest bend in the next 300 units — capped by
  // what the steering can actually hold, so the AI brakes early instead of
  // running wide into the wall.
  let worst = 0;
  for (const d of [70, 140, 220, 300]) worst = Math.max(worst, Math.abs(track.curvatureAt(b.s + d)));
  const cornerSpeed = maxCornerSpeed(worst);
  let target = Math.min(car.stats.top * car.rubber, cornerSpeed * car.stats.grip);
  // Mistakes: sometimes the AI brakes late and runs wide.
  car.mistakeIn -= dt;
  if (car.mistakeIn <= 0) {
    car.mistake = 0.9;
    car.mistakeIn = 9 + Math.random() * 16;
  }
  if (car.mistake > 0) {
    car.mistake -= dt;
    target *= 1.18; // late braking: carries too much speed in
  }

  const steer = Math.max(-1, Math.min(1, want * 2.4));
  const brake = b.speed > target * 1.04 ? 1 : 0;
  const throttle = brake ? 0 : 1;
  return { throttle, brake, steer, drift: false };
}

export function driveCar(car, ctl, track, dt) {
  stepBody(car.body, ctl, car.stats, track, dt);
}
