// LINGKAR SENJA — race bookkeeping: laps, sector checkpoints that stop
// corner-cutting, live positions, gaps, and the finish order.

export const TOTAL_LAPS = 3;

export function makeRace(track) {
  return {
    raceTime: 0,
    state: 'menu',
    winner: null,
    finishAt: 0, // raceTime when the last car may be called finished
  };
}

// Advance one car across the start line and its sector gates.
// `now` is the race clock in seconds.
export function updateCarProgress(car, track, now) {
  const L = track.length;
  // Sector gates: the car must cross them in order for the lap to count.
  const nextCp = track.checkpoints[car.checkpointsHit % 8];
  let ds = nextCp - car.body.s;
  if (ds > L / 2) ds -= L;
  if (ds < -L / 2) ds += L;
  // Crossed the next gate if it just passed behind us (within 90 units).
  if (ds < 0 && ds > -90) {
    car.checkpointsHit++;
    car.checkpointMask |= 1 << (car.checkpointsHit - 1) % 8;
  }
  // Lap line: s wrapped from near L back to near 0.
  if (car.prevS !== undefined) {
    let d = car.body.s - car.prevS;
    if (d > L / 2) d -= L;
    if (d < -L / 2) d += L;
    car.wrappedS = (car.wrappedS || 0) + d;
    if (car.body.s < 120 && car.prevS > L - 120 && d > 0) {
      // Crossed the line backwards/forwards: only counts with all 8 gates.
      if (car.checkpointsHit >= 8) {
        const lapTime = now - car.lapStart;
        car.lapTimes.push(lapTime);
        car.lap++;
        car.lapStart = now;
        car.checkpointsHit = 0;
        car.checkpointMask = 0;
        if (car.lap > TOTAL_LAPS && car.finishTime === null) {
          car.finishTime = now;
        }
      } else {
        // Cut the track: no lap, gates reset, the car keeps its old lap.
        car.checkpointsHit = 0;
        car.checkpointMask = 0;
      }
    }
  }
  car.prevS = car.body.s;
  car.progress = (car.lap - 1) * L + car.body.s;
}

// Rank every car by progress; returns the ordered array. Also sets each
// car's `position` and the rubber-band multiplier that keeps the field tight.
export function rankCars(cars, player) {
  const ordered = [...cars].sort((a, b) => b.progress - a.progress);
  ordered.forEach((c, i) => {
    c.position = i + 1;
  });
  const pProg = player.progress;
  for (const c of cars) {
    if (c.isPlayer) {
      c.rubber = 1;
      continue;
    }
    const gap = pProg - c.progress; // +ve: the AI trails the player
    if (gap > 800) c.rubber = 1.05; // catch up
    else if (gap < -800) c.rubber = 0.96; // let the player catch up
    else c.rubber = 1;
  }
  return ordered;
}

// Time gap from `car` to the car directly ahead of it, in seconds.
export function gapToAhead(car, ordered) {
  const i = ordered.indexOf(car);
  if (i <= 0) return null;
  const ahead = ordered[i - 1];
  const dProg = ahead.progress - car.progress;
  const speed = Math.max(60, car.body.speed);
  return dProg / speed;
}

export function bestLap(car) {
  if (car.lapTimes.length === 0) return null;
  return Math.min(...car.lapTimes);
}

export function formatTime(t) {
  if (t === null || t === undefined) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
