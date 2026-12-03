// LINGKAR SENJA — game loop and state machine: menu (pick a car) ->
// countdown (3-2-1-GO) -> race (3 laps, 6 cars) -> finish (podium).
// Owns the world, the clock, the camera mode, the banners, and the
// window.__lingkar handle the play-test tools read.

import { buildTrack } from './track.js';
import { DRIVERS, makeCar, aiControl, driveCar } from './car.js';
import { slipstreamGain, separateCars } from './physics.js';
import { makeRace, updateCarProgress, rankCars, gapToAhead, TOTAL_LAPS, formatTime } from './race.js';
import { createRenderer } from './render.js';
import { drawHud, drawMenu, drawFinish } from './hud.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const track = buildTrack();
const renderer = createRenderer(canvas, track);
const input = makeInput();
const audio = makeAudio();
input.attach();

const params = new URLSearchParams(location.search);
const shotNum = Number(params.get('shot') || 0);
const autoplay = params.get('autoplay') === '1';

// The three cars the menu offers: same track, different temperaments.
const MENU_CARS = [
  { name: 'Senja GT', color: '#e8442e', blurb: 'Seimbang — pilihan aman' },
  { name: 'Kumbang', color: '#f2c200', blurb: 'Akselerasi galak, top speed rendah' },
  { name: 'Rajawali', color: '#2e7de8', blurb: 'Top speed tinggi, handling berat' },
];

const game = {
  track,
  renderer,
  race: makeRace(track),
  state: 'menu',
  cars: [],
  player: null,
  ordered: [],
  menuSel: 0,
  menuCars: MENU_CARS,
  best: null,
  autoDrive: autoplay,
  cameraModeOverride: null,
  banner: null,
  bannerUntil: 0,
  countdownT: 0,
  countdownBeep: 4,
  finishDelay: 0,
  muted: false,
  time: 0,
};

try {
  const saved = localStorage.getItem('lingkar-best');
  if (saved) game.best = Number(saved);
} catch {
  game.best = null;
}

function setBanner(text, seconds) {
  game.banner = text;
  game.bannerUntil = game.race.raceTime + seconds;
}
game.setBanner = setBanner;

// Build the grid from the chosen menu car. The other five drivers fill
// the remaining slots in their fixed order.
function buildGrid() {
  const chosen = MENU_CARS[game.menuSel];
  const chosenDriver = DRIVERS.find((d) => d.name === chosen.name);
  const rivals = DRIVERS.filter((d) => d.name !== chosen.name);
  const grid = [chosenDriver, ...rivals];
  game.cars = grid.map((d) => {
    const slot = track.gridSlot(0, 0);
    return makeCar(d, slot.x, slot.y, slot.angle, slot.s);
  });
  game.player = game.cars[0];
  game.gridCars();
  game.ordered = [...game.cars];
  game.race = makeRace(track);
}

function gridCars() {
  // Front row first: Kumbang, Rajawali | Senja GT, Lumba | Badak, Kunang.
  // The player starts 3rd, so the opening lap is a fight, not a cruise.
  const slots = [
    [game.cars[1], 0, 0],
    [game.cars[2], 0, 1],
    [game.player, 1, 0],
    [game.cars[3], 1, 1],
    [game.cars[4], 2, 0],
    [game.cars[5], 2, 1],
  ];
  for (const [car, row, col] of slots) {
    const s = track.gridSlot(row, col);
    car.body.x = s.x;
    car.body.y = s.y;
    car.body.angle = s.angle;
    car.body.s = s.s;
    car.body.speed = 0;
    car.body.lat = 0;
    car.body.trackIndex = -1;
    car.lap = 1;
    car.lapStart = 0;
    car.lapTimes = [];
    car.checkpointsHit = 0;
    car.prevS = s.s;
    car.started = false;
    // Distance from the rearmost grid slot, so the front row starts ahead.
    car.dist = s.s - track.gridSlot(2, 0).s;
    car.progress = car.dist;
    car.finishTime = null;
  }
  game.ordered = rankCars(game.cars, game.player);
}
game.gridCars = gridCars;

function startCountdown() {
  buildGrid();
  game.state = 'countdown';
  game.countdownT = 2.4;
  game.countdownBeep = 4;
  game.banner = null;
  audio.ensure();
}

function startRace() {
  game.state = 'race';
  game.race.raceTime = 0;
  setBanner('GO! — GAS!', 2.2);
  audio.beep(true);
}

function stepRace(dt) {
  const r = game.race;
  r.raceTime += dt;
  const cars = game.cars;

  // Controls: the player drives, or the AI does in autoplay / staged shots.
  // A staged drift shot holds the handbrake down through the S-curves so
  // the smoke and skid marks are still there when the shutter falls.
  let pctl = game.autoDrive ? aiControl(game.player, track, cars, dt) : input.drive();
  if (game.forceDrift) {
    // Pulse the handbrake: hold it through the bend, release for a clean
    // exit, hold it again — a held drift past ~1.7 s spins the car, and a
    // spun car photographs badly.
    const on = game.race.raceTime % 1.5 < 1.1;
    pctl = { ...pctl, drift: on, throttle: 1, brake: 0 };
    game.player.body.boost = Math.max(game.player.body.boost, 0.9);
  }
  driveCar(game.player, pctl, track, dt);
  for (const car of cars) {
    if (car.isPlayer) continue;
    driveCar(car, aiControl(car, track, cars, dt), track, dt);
  }

  // Slipstream: a second tucked behind a rival pays a boost.
  for (const car of cars) {
    let best = null;
    let bestD = Infinity;
    for (const other of cars) {
      if (other === car) continue;
      const d = Math.hypot(other.body.x - car.body.x, other.body.y - car.body.y);
      if (d < bestD) {
        bestD = d;
        best = other;
      }
    }
    if (best && slipstreamGain(car, best)) {
      car.body.slip += dt;
      if (car.body.slip > 1 && car.body.slipBoost <= 0) {
        car.body.slipBoost = 1.4;
        if (car.isPlayer) setBanner('SLIPSTREAM — BOOST!', 1.8);
      }
    } else {
      car.body.slip = 0;
    }
  }

  // Car-to-car contact.
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) separateCars(cars[i], cars[j]);
  }

  // Laps, positions, gaps.
  for (const car of cars) updateCarProgress(car, track, r.raceTime);
  game.ordered = rankCars(cars, game.player);

  // The music lifts on the final lap instead of looping one phrase.
  if (game.player.lap !== game._musicLap) {
    game._musicLap = game.player.lap;
    audio.setLap(game.player.lap);
  }

  // Particles + sound from what the player car is doing.
  const pb = game.player.body;
  const rearX = pb.x - Math.cos(pb.angle) * 24;
  const rearY = pb.y - Math.sin(pb.angle) * 24;
  if (pb.drift > 0.1 && Math.abs(pb.speed) > 120) {
    // A puff and a skid mark from each rear wheel, so the drift reads as
    // two tracks with smoke — not a single faint dot.
    const nx = -Math.sin(pb.angle);
    const ny = Math.cos(pb.angle);
    for (const side of [-10, 10]) {
      renderer.spawnSmoke(rearX + nx * side, rearY + ny * side, false);
      renderer.addSkid(rearX + nx * side, rearY + ny * side, pb.angle);
    }
  }
  if (pb.offTrack && Math.abs(pb.speed) > 120) renderer.spawnDust(rearX, rearY);
  if (pb.wallHit) {
    renderer.spawnSparks(pb.x, pb.y);
    audio.thud();
  }
  audio.engine(pb.speed, pctl.throttle);
  audio.drift(pb.drift > 0.1);
  // A pad boost announces itself as TURBO, not as a drift exit: the two
  // pay from different decisions, and the banner should say which.
  if (pb.turbo > 0 && !game._turboWas) {
    setBanner('ZONA TURBO — BOOST!', 1.6);
    audio.whoosh();
  }
  game._turboWas = pb.turbo > 0;
  if (pb.boost > 0 && pb.turbo <= 0 && !game._boostWas) setBanner('DRIFT BERSIH — BOOST!', 1.6);
  game._boostWas = pb.boost > 0;

  // Sector banners as the player enters each part of the loop.
  const s = pb.s;
  const L = track.length;
  const sector =
    s > L * 0.42 && s < L * 0.58 ? 'TANGGA NAGA — HAIRPIN GANDA'
    : s > L * 0.24 && s < L * 0.42 ? 'HUTAN PINUS — S-CURVE'
    : s > L * 0.72 && s < L * 0.92 ? 'PANTAI SENJA'
    : null;
  if (sector && game._sector !== sector) {
    setBanner(sector, 2.4);
    game._sector = sector;
  } else if (!sector) {
    game._sector = null;
  }
  if (r.raceTime > game.bannerUntil) game.banner = null;

  // Finish: the player is done, then the race ends once the field is in
  // (or 20 s later, so a straggler cannot hold the podium hostage).
  if (game.player.finishTime !== null) {
    const allIn = cars.every((c) => c.finishTime !== null);
    if (allIn || r.raceTime - game.player.finishTime > 20) {
      game.state = 'finish';
      audio.fanfare();
      const best = game.player.lapTimes.length ? Math.min(...game.player.lapTimes) : null;
      if (best !== null && (game.best === null || best < game.best)) {
        game.best = best;
        try {
          localStorage.setItem('lingkar-best', String(best));
        } catch {
          // private mode: the best time just lives for this session
        }
      }
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dtMs = Math.min(100, now - (frame._last || now));
  frame._last = now;
  const dt = dtMs / 1000;
  game.time += dt;

  // Menu keys.
  if (game.state === 'menu') {
    if (input.hit('ArrowLeft', 'a')) game.menuSel = (game.menuSel + 2) % 3;
    if (input.hit('ArrowRight', 'd')) game.menuSel = (game.menuSel + 1) % 3;
    if (input.hit('Enter')) {
      audio.ensure();
      startCountdown();
    }
  } else if (game.state === 'countdown') {
    game.countdownT -= dt;
    const n = Math.ceil(game.countdownT / 0.8);
    if (n < game.countdownBeep && n >= 1) {
      game.countdownBeep = n;
      audio.beep(false);
    }
    if (game.countdownT <= 0) startRace();
  } else if (game.state === 'race') {
    if (input.hit('p', 'P')) game.state = 'pause';
    else if (input.hit('r', 'R')) startCountdown();
    else if (input.hit('m', 'M')) game.muted = audio.toggleMute();
    else stepRace(dt);
  } else if (game.state === 'pause') {
    if (input.hit('p', 'P')) game.state = 'race';
    else if (input.hit('r', 'R')) startCountdown();
    else if (input.hit('m', 'M')) game.muted = audio.toggleMute();
  } else if (game.state === 'finish') {
    if (input.hit('r', 'R') || input.hit('Enter')) startCountdown();
  }
  input.endFrame();

  // Camera shake on boost or wall hits.
  const pb = game.player ? game.player.body : null;
  const shake = pb && (pb.boost > 0 || pb.wallHit) ? 5 : 0;

  // Draw.
  const camMode = game.cameraModeOverride || (game.state === 'menu' ? 'menu' : 'race');
  renderer.updateParticles(dt);
  renderer.draw({
    cars: game.cars,
    lap: game.player ? game.player.lap : 1,
    cameraMode: camMode,
    focus: game.player,
    time: game.time,
    dt,
    shake,
  });

  const g = renderer.ctx;
  const W = renderer.W;
  const H = renderer.H;
  if (game.state === 'menu') {
    drawMenu(g, W, H, game);
  } else if (game.state === 'finish') {
    drawHud(g, W, H, hudView());
    drawFinish(g, W, H, { ordered: game.ordered, player: game.player, raceTime: game.race.raceTime });
  } else {
    drawHud(g, W, H, hudView());
  }
}

function hudView() {
  return {
    state: game.state,
    cars: game.cars,
    player: game.player,
    ordered: game.ordered,
    raceTime: game.race.raceTime,
    countdown: Math.max(0, game.countdownT),
    banner: game.banner,
    cameraMode: game.cameraModeOverride || (game.state === 'menu' ? 'menu' : 'race'),
    track,
    gapAhead: game.player ? gapToAhead(game.player, game.ordered) : null,
    muted: game.muted,
  };
}

// ---- boot ------------------------------------------------------------------
buildGrid();
if (shotNum >= 1 && shotNum <= 4) {
  stageShot(game, shotNum);
} else {
  game.state = 'menu';
}

window.__lingkar = {
  get state() {
    return game.state;
  },
  world: {
    get player() {
      return game.player;
    },
    get cars() {
      return game.cars;
    },
  },
  track,
  get race() {
    return game.race;
  },
  version: 'v3',
};

requestAnimationFrame(frame);
