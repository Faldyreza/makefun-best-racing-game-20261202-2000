// LINGKAR SENJA — car physics.
//
// Arcade vector physics: each car keeps a velocity vector and a heading.
// The engine pushes along the heading, lateral grip drags the velocity
// back toward the heading, and the handbrake (Space) loosens that grip so
// the car slides — a clean drift exit pays a short boost, a drift held
// too long spins the car. Grass and sand cut grip and top speed; the
// track edge is a wall that bounces the car back and costs speed.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function makeBody(x, y, angle) {
  return {
    x, y, angle,
    vx: 0, vy: 0,
    speed: 0,
    s: 0, lateral: 0, offTrack: false,
    drifting: false, driftTime: 0, driftClean: true,
    boostTime: 0, slipTime: 0, slip: false,
    spinTime: 0, wallCooldown: 0,
  };
}

// ctrl: { throttle 0..1, brake 0..1, steer -1..1, drift bool }
// stats: { accel, topSpeed, grip, turn }
// Returns events the race layer (and the sound engine) can react to.
export function stepCar(car, ctrl, stats, track, dt) {
  const events = { wall: false, driftBoost: false, slipBoost: false, spin: false };
  car.wallCooldown = Math.max(0, car.wallCooldown - dt);

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let forward = car.vx * fx + car.vy * fy;
  let lateral = -car.vx * fy + car.vy * fx;
  const speed = Math.hypot(car.vx, car.vy);
  car.speed = speed;

  const boost = car.boostTime > 0;
  if (boost) car.boostTime -= dt;
  const topSpeed = stats.topSpeed * (boost ? 1.18 : 1) * (car.offTrack ? 0.6 : 1);
  const accel = stats.accel * (boost ? 1.45 : 1) * (car.offTrack ? 0.5 : 1);

  // Spinning: no control, the car pirouettes and scrubs speed off.
  if (car.spinTime > 0) {
    car.spinTime -= dt;
    car.angle += 5.5 * dt;
    forward *= 1 - 2.2 * dt;
    lateral *= 1 - 2.2 * dt;
  } else {
    // Engine and brakes work along the heading.
    forward += accel * ctrl.throttle * dt;
    if (ctrl.brake > 0) {
      if (forward > 12) forward -= 560 * ctrl.brake * dt;
      else forward -= 260 * ctrl.brake * dt; // reverse, capped below
    }
    forward -= forward * 0.12 * dt;
    forward -= Math.sign(forward) * 6 * dt;
    if (forward < -95) forward = -95;

    // Steering: sharper when slow, heavier when fast; drift exaggerates it.
    // A floor keeps the car steerable at crawling speed, so a driver
    // pinned against a wall can always turn away and recover.
    const speedFactor = clamp(0.28 + speed / 220, 0, 1) * (1 - clamp(speed / 560, 0, 0.5));
    const wantDrift = ctrl.drift && speed > 150 && Math.abs(ctrl.steer) > 0.15;
    if (wantDrift && !car.drifting) {
      car.drifting = true;
      car.driftTime = 0;
      car.driftClean = true;
    }
    if (wantDrift) car.driftTime += dt;
    const yaw = ctrl.steer * stats.turn * speedFactor * (car.drifting ? 1.85 : 1);
    car.angle += yaw * dt;

    // Lateral grip: strong on asphalt, loose while drifting, weak off-track.
    let gripLat = stats.grip;
    if (car.drifting) gripLat = 1.15;
    if (car.offTrack) gripLat *= 0.45;
    lateral *= Math.exp(-gripLat * dt);
    if (car.drifting) lateral += ctrl.steer * 90 * dt; // the slide feeds the slide

    // Drift verdict when the driver lets go of Space.
    if (car.drifting && !wantDrift) {
      if (car.driftTime > 1.6) {
        car.spinTime = 0.7;
        forward *= 0.5;
        events.spin = true;
      } else if (car.driftTime > 0.35 && car.driftClean) {
        car.boostTime = Math.max(car.boostTime, 1.1);
        events.driftBoost = true;
      }
      car.drifting = false;
      car.driftTime = 0;
    }
    if (car.drifting && car.driftTime > 1.6) car.driftClean = false;

    // Slipstream: tucked behind a rival for a full second pays a boost.
    if (car.slip) {
      car.slipTime += dt;
      if (car.slipTime > 1.0) {
        car.boostTime = Math.max(car.boostTime, 1.0);
        car.slipTime = 0;
        events.slipBoost = true;
      }
    } else {
      car.slipTime = Math.max(0, car.slipTime - dt * 2);
    }
  }

  // Soft top speed: the car leans into the limit instead of hitting a wall.
  if (forward > topSpeed) forward += (topSpeed - forward) * Math.min(1, 3 * dt);

  car.vx = fx * forward - fy * lateral;
  car.vy = fy * forward + fx * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Where am I on the road? Off-track slows the car; the edge bounces it.
  const near = track.nearestS(car.x, car.y, car.s);
  car.s = near.s;
  car.lateral = near.lateral;
  car.offTrack = Math.abs(near.lateral) > track.halfWidth - 8;
  const edge = track.halfWidth + 12;
  if (Math.abs(near.lateral) > edge) {
    const p = track.pointAt(near.s);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const sign = Math.sign(near.lateral);
    car.x = p.x + nx * sign * edge;
    car.y = p.y + ny * sign * edge;
    const outward = car.vx * nx * sign + car.vy * ny * sign;
    if (outward > 0) {
      // Kill only the velocity into the wall; speed along the wall
      // survives, so the car slides instead of stopping dead.
      car.vx -= nx * sign * outward;
      car.vy -= ny * sign * outward;
      car.vx *= 0.92;
      car.vy *= 0.92;
    }
    if (car.drifting) car.driftClean = false;
    if (car.wallCooldown <= 0) {
      car.wallCooldown = 0.35;
      events.wall = true;
    }
  }

  car.speed = Math.hypot(car.vx, car.vy);
  return events;
}

/** Speedometer reading: world units per second mapped to km/h. */
export function speedKmh(car) {
  return Math.round(Math.abs(car.speed) * 0.85);
}
