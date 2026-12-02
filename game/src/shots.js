// LINGKAR SENJA — deterministic screenshot states.
//
// ?shot=1..4 freezes the race into a staged frame: the cover (mid-pack
// at the Tangga Naga hairpin, dusk falling), the start grid on the
// checkered line, a drift through the pine-forest S-curves, and the
// finish. Every car, speed, lap and particle is placed by hand from the
// track itself, so the same URL always renders the same picture —
// nothing here is random, and nothing is edited after the fact.

function findHairpinS(track) {
  let best = 0;
  let bestCurv = 0;
  for (const s of track.samples) {
    if (s.y < 420 && Math.abs(s.curv) > bestCurv) {
      bestCurv = Math.abs(s.curv);
      best = s.dist;
    }
  }
  return best;
}

function findSCurveS(track) {
  let best = 0;
  let bestX = 0;
  for (const s of track.samples) {
    if (s.y > 850 && s.y < 1050 && s.x > bestX) {
      bestX = s.x;
      best = s.dist;
    }
  }
  return best;
}

function placeOnTrack(game, car, s, lateral, kmh) {
  const { track } = game;
  const p = track.pointAt(s);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  const b = car.body;
  b.x = p.x + nx * lateral;
  b.y = p.y + ny * lateral;
  b.angle = p.angle;
  const v = kmh / 0.85;
  b.vx = Math.cos(p.angle) * v;
  b.vy = Math.sin(p.angle) * v;
  b.speed = v;
  b.s = (((s % track.length) + track.length) % track.length);
  b.lateral = lateral;
  b.drifting = false;
  b.driftTime = 0;
  b.boostTime = 0;
  b.slip = false;
}

function smokeTrail(game, car, count, spread) {
  const b = car.body;
  const fx = Math.cos(b.angle);
  const fy = Math.sin(b.angle);
  for (let i = 0; i < count; i++) {
    const back = 26 + i * 16;
    const side = (Math.sin(i * 2.7) * spread) | 0;
    game.world.particles.push({
      x: b.x - fx * back - fy * side,
      y: b.y - fy * back + fx * side,
      vx: 0, vy: 0,
      life: 0.55 + (i % 3) * 0.18,
      maxLife: 1.1,
      size: 9 + (i % 4) * 3,
      color: '#cfc8bd',
    });
  }
}

function baseSetup(game, { lap, raceTime, dusk, camX, camY, zoom }) {
  const { world, race, cars } = game;
  world.shot = true;
  world.frozen = true;
  world.dusk = dusk;
  world.shake = 0;
  world.particles.length = 0;
  race.raceTime = raceTime;
  for (const car of cars) {
    car.lap = lap;
    car.lapStart = raceTime - 24 - cars.indexOf(car) * 0.4;
    car.bestLap = 31.4 + cars.indexOf(car) * 0.7;
    car.nextCheckpoint = 4;
    car.finished = false;
    car.finishTime = null;
  }
  world.camera = { x: camX, y: camY, zoom };
  game.hud.hideMenu();
  game.hud.hideFinish();
  game.hud.showPause(false);
  game.hud.countdown(null);
}

function finishSetup(game) {
  const { world, race, cars } = game;
  for (const car of cars) {
    car.totalDist = (car.lap - 1) * race.track.length + car.body.s;
  }
  game.hud.update(world, race);
}

/** Freeze the game into screenshot `n` (1..4). Returns false for other n. */
export function setupShot(n, game) {
  const { world, race, track, cars } = game;
  const player = cars.find((c) => c.isPlayer);
  const rivals = cars.filter((c) => !c.isPlayer);
  const hairpinS = findHairpinS(track);
  const sCurveS = findSCurveS(track);

  if (n === 1) {
    // Cover: mid-pack through the Tangga Naga double hairpin at dusk.
    baseSetup(game, { lap: 2, raceTime: 58.2, dusk: 2, camX: track.pointAt(hairpinS).x, camY: track.pointAt(hairpinS).y, zoom: 0.6 });
    placeOnTrack(game, rivals[0], hairpinS - 150, -24, 175);
    placeOnTrack(game, rivals[1], hairpinS - 60, 26, 185);
    placeOnTrack(game, player, hairpinS + 30, -12, 205);
    player.body.drifting = true;
    player.body.driftTime = 0.8;
    placeOnTrack(game, rivals[2], hairpinS + 130, 30, 195);
    placeOnTrack(game, rivals[3], hairpinS + 210, -28, 180);
    placeOnTrack(game, rivals[4], hairpinS + 300, 12, 170);
    player.position = 3;
    rivals[0].position = 1;
    rivals[1].position = 2;
    rivals[2].position = 4;
    rivals[3].position = 5;
    rivals[4].position = 6;
    smokeTrail(game, player, 12, 14);
    smokeTrail(game, rivals[1], 6, 10);
    game.hud.message('TANGGA NAGA — HAIRPIN GANDA', 60000);
    finishSetup(game);
    return true;
  }

  if (n === 2) {
    // Start grid: six cars staged on the straight, checkered line ahead.
    baseSetup(game, { lap: 1, raceTime: 0.6, dusk: 0, camX: track.pointAt(-40).x, camY: track.pointAt(-40).y, zoom: 0.68 });
    cars.forEach((car, i) => {
      const slot = track.grid[i];
      const s = track.nearestS(slot.x, slot.y, 0).s;
      placeOnTrack(game, car, s + 26 + i * 2, i % 2 === 0 ? -30 : 30, 52 + i * 4);
      car.position = i + 1;
      car.lapStart = 0;
      car.bestLap = null;
    });
    player.position = 3;
    game.hud.message('GO! — GAS!', 60000);
    finishSetup(game);
    return true;
  }

  if (n === 3) {
    // Drift: the player slides through the pine-forest S-curves, boost lit.
    // Camera sits a little inside the curve so the frame stays full of road.
    const sc = track.pointAt(sCurveS);
    baseSetup(game, { lap: 2, raceTime: 74.6, dusk: 2, camX: sc.x - 280, camY: sc.y + 30, zoom: 0.66 });
    placeOnTrack(game, rivals[0], sCurveS + 170, -20, 235);
    placeOnTrack(game, player, sCurveS + 20, 14, 252);
    player.body.drifting = true;
    player.body.driftTime = 0.9;
    player.body.boostTime = 0.6;
    placeOnTrack(game, rivals[1], sCurveS - 190, -26, 228);
    placeOnTrack(game, rivals[2], sCurveS - 420, 22, 215);
    placeOnTrack(game, rivals[3], sCurveS - 640, -18, 205);
    placeOnTrack(game, rivals[4], sCurveS - 880, 26, 198);
    player.position = 2;
    rivals[0].position = 1;
    rivals[1].position = 3;
    rivals[2].position = 4;
    rivals[3].position = 5;
    rivals[4].position = 6;
    smokeTrail(game, player, 16, 18);
    game.hud.message('DRIFT BERSIH — BOOST!', 60000);
    finishSetup(game);
    return true;
  }

  if (n === 4) {
    // Finish: lap 3, the player crosses the checkered line first at dusk.
    baseSetup(game, { lap: 3, raceTime: 96.4, dusk: 3, camX: track.pointAt(60).x, camY: track.pointAt(60).y, zoom: 0.7 });
    placeOnTrack(game, player, 34, -8, 372);
    placeOnTrack(game, rivals[0], track.length - 160, 24, 330);
    placeOnTrack(game, rivals[1], track.length - 340, -22, 318);
    placeOnTrack(game, rivals[2], track.length - 520, 18, 305);
    placeOnTrack(game, rivals[3], track.length - 760, -26, 292);
    placeOnTrack(game, rivals[4], track.length - 980, 20, 280);
    player.position = 1;
    rivals[0].position = 2;
    rivals[1].position = 3;
    rivals[2].position = 4;
    rivals[3].position = 5;
    rivals[4].position = 6;
    player.bestLap = 29.8;
    game.hud.message('FINISH! — JUARA LINGKAR SENJA', 60000);
    finishSetup(game);
    return true;
  }

  return false;
}
