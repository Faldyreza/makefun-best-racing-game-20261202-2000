// LINGKAR SENJA — staged screenshot setups (?shot=1..4). Each one places
// the six cars at fixed, meaningful moments of a race and lets the live
// simulation run from there, so the shot is a real render of the game, not
// a posed picture: every car keeps driving on its AI for the 900 ms before
// the shutter. The player car is AI-driven in staged shots too.
// v4: the race camera is back to the wide v2 framing (zoom 0.66–0.72),
// so every shot keeps the track, the pack and the HUD readable at once.

const LAP_TIME = 31.399; // a believable completed lap, for the BEST readout

function place(game, car, lap, sFrac, speed) {
  const s = sFrac * game.track.length;
  const p = game.track.pointAt(s);
  car.body.x = p.x;
  car.body.y = p.y;
  car.body.angle = p.angle;
  car.body.s = s;
  car.body.speed = speed;
  car.body.lat = 0;
  car.body.drift = 0;
  car.body.driftMeter = 0;
  car.body.boost = 0;
  car.body.turbo = 0;
  car.body.padCooldown = 0;
  car.body.slipBoost = 0;
  car.body.spin = 0;
  car.body.trackIndex = -1;
  car.lap = lap;
  car.lapStart = game.race.raceTime - 20;
  car.lapTimes = lap >= 2 ? [LAP_TIME] : [];
  // Sector gates already passed on this lap (gate 0 is the start line).
  let hit = 0;
  for (const cp of game.track.checkpoints) {
    if (cp <= s) hit++;
  }
  car.checkpointsHit = hit;
  car.prevS = s;
  car.finishTime = null;
  car.started = true;
  car.dist = (lap - 1) * game.track.length + s;
  car.progress = car.dist;
}

function orderCars(game) {
  const ordered = [...game.cars].sort((a, b) => b.progress - a.progress);
  ordered.forEach((c, i) => {
    c.position = i + 1;
  });
  return ordered;
}

export function stageShot(game, n) {
  const r = game.renderer;
  game.autoDrive = true;
  game.cameraModeOverride = null;
  game.forceDrift = false;
  game.state = 'race';
  game.race.raceTime = 62.8;
  game.banner = null;

  if (n === 1) {
    // COVER — the whole loop from above: every car mid-race, the finish
    // line on the bottom straight, LAP 2/3 and the speed in the HUD. This
    // is the one frame that must sell the track's shape.
    game.cameraModeOverride = 'overview';
    const spots = [
      [game.cars[1], 2, 0.85, 318], // Kumbang leads
      [game.cars[2], 2, 0.68, 312], // Rajawali
      [game.player, 2, 0.52, 305], // Senja GT, 3rd
      [game.cars[3], 2, 0.35, 298], // Lumba
      [game.cars[4], 2, 0.18, 290], // Badak
      [game.cars[5], 2, 0.02, 285], // Kunang
    ];
    for (const [car, lap, frac, speed] of spots) place(game, car, lap, frac, speed);
    orderCars(game);
    game.setBanner('TANGGA NAGA — HAIRPIN GANDA', 30);
    return;
  }

  if (n === 2) {
    // START — the grid at GO: all six cars on their marks, the checkered
    // line just ahead, LAP 1/3, speed climbing. Wide camera on the whole
    // bottom straight so the loop's shape reads even here.
    game.cameraModeOverride = 'start';
    game.race.raceTime = 0.6;
    game.gridCars();
    for (const car of game.cars) {
      car.body.speed = car.isPlayer ? 110 : 58;
      car.lapTimes = [];
      car.lapStart = 0;
    }
    orderCars(game);
    game.setBanner('GO! — GAS!', 3);
    return;
  }

  if (n === 3) {
    // DRIFT — the S-curves: the player mid-drift with smoke, skid marks
    // and a full boost bar, a rival just ahead, the field tight behind.
    // Speeds are held down so the player is still in the curves, drifting,
    // when the shutter falls 900 ms later.
    const spots = [
      [game.cars[1], 2, 0.365, 288], // Kumbang just ahead
      [game.player, 2, 0.33, 280], // Senja GT drifting
      [game.cars[2], 2, 0.30, 275],
      [game.cars[3], 2, 0.27, 268],
      [game.cars[4], 2, 0.235, 262],
      [game.cars[5], 2, 0.20, 258],
    ];
    for (const [car, lap, frac, speed] of spots) place(game, car, lap, frac, speed);
    orderCars(game);
    // A drift that just happened: skid marks along the road behind.
    // (No seeded smoke: the live drift lays its own trail, and a puff left
    // standing in the road ends up photographed on the wrong car.)
    const p = game.player.body;
    p.drift = 0.9;
    p.driftMeter = 0.85;
    p.boost = 1.1;
    p.lat = 130;
    for (let d = 30; d <= 220; d += 18) {
      const q = game.track.pointAt(p.s - d);
      r.addSkid(q.x, q.y, q.angle);
    }
    game.forceDrift = true;
    game.setBanner('DRIFT BERSIH — BOOST!', 3);
    return;
  }

  // FINISH — lap 3, the player about to take the checkered line in first,
  // the field strung out behind, headlights on in the dusk. The camera
  // parks on the line itself, so the line stays in frame.
  game.cameraModeOverride = 'finish';
  const spots = [
    [game.player, 3, 0.9975, 437], // Senja GT, about to cross
    [game.cars[1], 2, 0.955, 415],
    [game.cars[2], 2, 0.93, 408],
    [game.cars[3], 2, 0.905, 400],
    [game.cars[4], 2, 0.875, 392],
    [game.cars[5], 2, 0.845, 385],
  ];
  for (const [car, lap, frac, speed] of spots) place(game, car, lap, frac, speed);
  orderCars(game);
  game.setBanner('FINISH! — JUARA LINGKAR SENJA', 30);
}
