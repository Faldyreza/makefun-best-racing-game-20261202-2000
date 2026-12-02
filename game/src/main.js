// LINGKAR SENJA — the game loop and state machine.
//
// Menu (attract camera over the whole loop) → countdown 3-2-1-GO →
// three laps against five rivals → podium. One requestAnimationFrame
// loop drives it all; physics steps at a clamped delta so a slow frame
// never teleports a car. ?shot=1..4 freezes a staged frame instead, for
// the screenshots the entry hands in.

import { buildTrack } from './track.js';
import { stepCar } from './physics.js';
import { PLAYER_DEFS, RIVAL_DEFS, makeCar, aiControl } from './car.js';
import { createRace, updateRace } from './race.js';
import { createInput } from './input.js';
import { SoundEngine } from './audio.js';
import { buildStaticLayer, renderWorld, VIEW_W, VIEW_H } from './render.js';
import { createHud } from './hud.js';
import { setupShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const track = buildTrack();
const input = createInput();
const sound = new SoundEngine();
const hud = createHud();
const staticLayer = buildStaticLayer(track);

const world = {
  track,
  cars: [],
  player: null,
  particles: [],
  camera: { x: 1280, y: 780, zoom: 0.42 },
  dusk: 0,
  shake: 0,
  staticLayer,
  frozen: false,
  shot: false,
};
let race = null;
let state = 'menu'; // menu | countdown | race | finish
let paused = false;
let selectedId = 'senja';
let countdownT = 0;
let lastCount = 4;
let attractT = 0;

window.addEventListener('error', (e) => hud.error(`Error: ${e.message}`));

function buildCars() {
  const def = PLAYER_DEFS.find((d) => d.id === selectedId) ?? PLAYER_DEFS[0];
  const cars = [makeCar(def, 2, track, true)];
  const slots = [0, 1, 3, 4, 5];
  RIVAL_DEFS.forEach((rival, i) => cars.push(makeCar(rival, slots[i], track, false)));
  world.cars = cars;
  world.player = cars[0];
  race = createRace(track, cars);
}

function startRace() {
  buildCars();
  world.particles.length = 0;
  world.dusk = 0;
  world.shake = 0;
  paused = false;
  state = 'countdown';
  countdownT = 0;
  lastCount = 4;
  sound.init();
  hud.hideMenu();
  hud.hideFinish();
  hud.showPause(false);
  hud.countdown('3');
  sound.countBeep(false);
}

function renderMenu() {
  hud.showMenu(PLAYER_DEFS, selectedId, (id) => {
    selectedId = id;
    renderMenu();
  });
}

function backToMenu() {
  buildCars();
  state = 'menu';
  hud.hideFinish();
  renderMenu();
}

function spawnParticles(car, kind, n) {
  const b = car.body;
  const fx = Math.cos(b.angle);
  const fy = Math.sin(b.angle);
  for (let i = 0; i < n; i++) {
    const back = 20 + Math.random() * 14;
    const side = (Math.random() - 0.5) * 26;
    world.particles.push({
      x: b.x - fx * back - fy * side,
      y: b.y - fy * back + fx * side,
      vx: -fx * 30 + (Math.random() - 0.5) * 40,
      vy: -fy * 30 + (Math.random() - 0.5) * 40,
      life: 0.5 + Math.random() * 0.5,
      maxLife: 1,
      size: kind === 'spark' ? 3 + Math.random() * 3 : 8 + Math.random() * 8,
      color: kind === 'spark' ? '#ffd23e' : kind === 'dust' ? '#c9ab72' : '#cfc8bd',
    });
  }
}

function updateRaceStep(dt) {
  const player = world.player;

  if (input.consume('KeyP')) {
    paused = !paused;
    hud.showPause(paused);
  }
  if (input.consume('KeyR')) {
    startRace();
    return;
  }
  if (input.consume('KeyM')) {
    sound.setMuted(!sound.muted);
    hud.message(sound.muted ? 'SUARA MATI (M)' : 'SUARA HIDUP (M)');
  }
  if (paused) return;

  const drive = input.readDrive();
  for (const car of world.cars) {
    const ctrl = car.isPlayer && !autoplay ? drive : aiControl(car, track, world.cars, dt);
    const events = stepCar(car.body, ctrl, car.stats, track, dt);
    if (car.isPlayer) {
      if (events.wall) {
        sound.thud();
        world.shake = 1;
        spawnParticles(car, 'spark', 8);
      }
      if (events.driftBoost) hud.message('DRIFT BERSIH — BOOST!');
      if (events.slipBoost) hud.message('SLIPSTREAM — BOOST!');
      if (events.spin) hud.message('SPIN! Terlalu lama drift.');
      if (car.body.drifting && car.body.speed > 150) spawnParticles(car, 'smoke', 2);
      else if (car.body.offTrack && car.body.speed > 120) spawnParticles(car, 'dust', 1);
    } else if (car.body.drifting) {
      spawnParticles(car, 'smoke', 1);
    }
  }

  const events = updateRace(race, dt);
  for (const ev of events) {
    if (ev.type === 'lap' && ev.car.isPlayer) {
      if (ev.lap === 1) hud.message('LAP 2 — senja mulai turun');
      else if (ev.lap === 2) hud.message('LAP TERAKHIR — lampu menyala!');
      if (ev.car.bestLap === ev.lapTime) hud.message(`BEST LAP ${ev.lapTime.toFixed(2)}s!`);
      sound.countBeep(false);
    }
    if (ev.type === 'finish' && ev.car.isPlayer) {
      sound.fanfare();
      hud.message('FINISH!');
    }
    if (ev.type === 'raceover') {
      state = 'finish';
      world.dusk = 3;
      hud.showFinish(race);
    }
  }

  // Particles age and drift.
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) world.particles.splice(i, 1);
  }

  // Camera: follow the player with a look-ahead, ease the zoom with speed.
  const b = player.body;
  const tx = b.x + b.vx * 0.32;
  const ty = b.y + b.vy * 0.32;
  const tz = 0.68 - Math.min(0.08, Math.abs(b.speed) / 9000);
  world.camera.x += (tx - world.camera.x) * Math.min(1, 4 * dt);
  world.camera.y += (ty - world.camera.y) * Math.min(1, 4 * dt);
  world.camera.zoom += (tz - world.camera.zoom) * Math.min(1, 2 * dt);
  world.dusk = Math.min(2, Math.max(0, player.lap - 1));
  world.shake = Math.max(0, world.shake - dt * 2.2);

  sound.update(Math.min(1, Math.abs(b.speed) / 420), drive.throttle, b.drifting, true);
  hud.update(world, race);
}

function updateCountdown(dt) {
  countdownT += dt;
  const count = 3 - Math.floor(countdownT / 0.8);
  if (count !== lastCount && count >= 0) {
    lastCount = count;
    hud.countdown(count === 0 ? 'GO!' : String(count));
    sound.countBeep(count === 0);
  }
  sound.update(0.12, 0.6, false, true);
  if (countdownT >= 3.2) {
    state = 'race';
    hud.countdown(null);
  }
}

function updateMenu(dt) {
  attractT += dt;
  world.camera.x = 1280 + Math.sin(attractT * 0.07) * 260;
  world.camera.y = 780 + Math.cos(attractT * 0.05) * 190;
  world.camera.zoom = 0.4;
  world.dusk = 1;
  if (input.consume('Enter')) startRace();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  if (!world.frozen) {
    if (state === 'menu') updateMenu(dt);
    else if (state === 'countdown') updateCountdown(dt);
    else if (state === 'race') updateRaceStep(dt);
    else if (state === 'finish') {
      if (input.consume('Enter') || input.consume('KeyR')) backToMenu();
    }
  }
  renderWorld(ctx, world);
  requestAnimationFrame(loop);
}

// Boot.
buildCars();
const params = new URLSearchParams(window.location.search);
const autoplay = params.get('autoplay') === '1';
const shot = Number(params.get('shot'));
if (shot >= 1 && shot <= 4 && setupShot(shot, { world, race, track, cars: world.cars, hud })) {
  state = 'race';
} else {
  renderMenu();
  const startBtn = document.getElementById('start-btn');
  if (startBtn) startBtn.addEventListener('click', () => startRace());
}
window.__lingkar = { world, get race() { return race; }, track, get state() { return state; } };
requestAnimationFrame(loop);
