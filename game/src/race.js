// LINGKAR SENJA — race rules.
//
// Laps, checkpoints, positions and the finish. Eight checkpoints ring
// the loop and must be passed in order: cut the track and the lap simply
// does not count — the driver has to come around again and do it
// properly. Positions come from total distance covered, so a car a lap
// down never shows ahead of a car on the lead lap. Slipstream is checked
// here too: tuck in behind a rival on a straight and the car gains speed.

const SECTORS = 8;

export function createRace(track, cars) {
  return {
    track,
    cars,
    raceTime: 0,
    lapCount: 3,
    over: false,
    winner: null,
    events: [],
  };
}

function sectorOf(track, s) {
  const size = track.length / SECTORS;
  return Math.floor((((s % track.length) + track.length) % track.length) / size);
}

/** Advance every car one step: checkpoints, laps, positions, slipstream. */
export function updateRace(race, dt) {
  const { track, cars } = race;
  race.raceTime += dt;
  race.events.length = 0;

  for (const car of cars) {
    const b = car.body;
    car.totalDist = (car.lap - 1) * track.length + b.s;

    // Checkpoint in order: only the next sector advances the count.
    const sector = sectorOf(track, b.s);
    if (sector === car.nextCheckpoint % SECTORS) {
      car.nextCheckpoint += 1;
    }
    if (sector === 0 && car.nextCheckpoint >= SECTORS + 1) {
      // Crossed the line having passed every checkpoint: a lap counts.
      const lapTime = race.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lap += 1;
      car.lapStart = race.raceTime;
      car.nextCheckpoint = 1;
      race.events.push({ type: 'lap', car, lapTime, lap: car.lap - 1 });
      if (car.lap > race.lapCount && !car.finished) {
        car.finished = true;
        car.finishTime = race.raceTime;
        race.events.push({ type: 'finish', car });
      }
    }

    // Slipstream: within 140 units behind a car, nearly on its line.
    b.slip = false;
    if (b.speed > 150) {
      for (const other of cars) {
        if (other === car) continue;
        let ds = other.body.s - b.s;
        ds = ((ds % track.length) + track.length) % track.length;
        if (ds > 6 && ds < 150 && Math.abs(other.body.lateral - b.lateral) < 34) {
          b.slip = true;
          break;
        }
      }
    }
  }

  // Positions: finishers first by time, the rest by distance covered.
  const order = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalDist - a.totalDist;
  });
  order.forEach((car, i) => {
    const prev = car.position;
    car.position = i + 1;
    if (car.isPlayer && prev !== car.position) {
      race.events.push({ type: 'position', car, position: car.position });
    }
  });

  const player = cars.find((c) => c.isPlayer);
  if (player && player.finished && !race.over) {
    const allDone = cars.every((c) => c.finished);
    if (allDone || race.raceTime > player.finishTime + 25) {
      race.over = true;
      race.winner = order[0];
      race.events.push({ type: 'raceover', winner: race.winner });
    }
  }
  return race.events;
}

/** Gap from the player to the car ahead, in seconds (null on lap one). */
export function gapToAhead(race) {
  const player = race.cars.find((c) => c.isPlayer);
  if (!player || player.position <= 1) return null;
  const ahead = race.cars.find((c) => c.position === player.position - 1);
  if (!ahead) return null;
  const ds = ahead.totalDist - player.totalDist;
  const speed = Math.max(60, player.body.speed);
  return ds / speed;
}

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t % 1) * 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th'][n - 1] ?? `${n}th`;
}
