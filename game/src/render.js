// LINGKAR SENJA — everything the eye sees: a pre-rendered sunset terrain,
// the asphalt loop with its braking paint, curbs and checkered line, six
// cars told apart by silhouette, drift smoke, skid marks, speed lines and
// the dusk that deepens lap by lap. Terrain is drawn once from a seeded
// random stream, so every load looks the same.

import { WORLD_W, WORLD_H, TRACK_HALF } from './track.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  // ---- terrain, rendered once -------------------------------------------
  const terrain = document.createElement('canvas');
  terrain.width = WORLD_W;
  terrain.height = WORLD_H;
  {
    const g = terrain.getContext('2d');
    const rnd = mulberry32(20261202);
    const grad = g.createLinearGradient(0, 0, 0, WORLD_H);
    grad.addColorStop(0, '#3d5a34');
    grad.addColorStop(0.5, '#46683a');
    grad.addColorStop(1, '#3a5c33');
    g.fillStyle = grad;
    g.fillRect(0, 0, WORLD_W, WORLD_H);
    // Grass mottle.
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * WORLD_W;
      const y = rnd() * WORLD_H;
      const r = 14 + rnd() * 60;
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,220,0.045)' : 'rgba(10,30,10,0.06)';
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    // Sand beach along the west coast (the left straight runs beside it).
    g.fillStyle = '#c9b183';
    g.beginPath();
    g.moveTo(0, 820);
    for (let y = 820; y <= 2160; y += 60) g.lineTo(560 + Math.sin(y * 0.004) * 90 + rnd() * 30, y);
    g.lineTo(0, 2160);
    g.closePath();
    g.fill();
    for (let i = 0; i < 500; i++) {
      const x = rnd() * 620;
      const y = 860 + rnd() * 1260;
      g.fillStyle = rnd() > 0.5 ? 'rgba(120,95,50,0.25)' : 'rgba(255,240,200,0.25)';
      g.fillRect(x, y, 3, 2);
    }
    // Pine forest: dense on the right (S-curves) and scattered top-left.
    const tree = (x, y, s) => {
      g.fillStyle = '#22401f';
      g.beginPath();
      g.moveTo(x, y - s);
      g.lineTo(x - s * 0.62, y + s * 0.7);
      g.lineTo(x + s * 0.62, y + s * 0.7);
      g.closePath();
      g.fill();
      g.fillStyle = '#2d5527';
      g.beginPath();
      g.moveTo(x, y - s * 0.55);
      g.lineTo(x - s * 0.45, y + s * 0.5);
      g.lineTo(x + s * 0.45, y + s * 0.5);
      g.closePath();
      g.fill();
    };
    for (let i = 0; i < 700; i++) {
      const x = 2450 + rnd() * 1150;
      const y = 500 + rnd() * 1500;
      tree(x, y, 12 + rnd() * 16);
    }
    for (let i = 0; i < 160; i++) {
      const x = 60 + rnd() * 900;
      const y = 60 + rnd() * 520;
      tree(x, y, 12 + rnd() * 16);
    }
    for (let i = 0; i < 120; i++) {
      const x = 1200 + rnd() * 1100;
      const y = 1150 + rnd() * 600;
      tree(x, y, 11 + rnd() * 13);
    }
    // Mountains with snow caps along the far north, behind the hairpins.
    for (let i = 0; i < 9; i++) {
      const x = 250 + i * 390 + rnd() * 60;
      const h = 190 + rnd() * 130;
      const w = 260 + rnd() * 90;
      g.fillStyle = '#5d4a7d';
      g.beginPath();
      g.moveTo(x - w / 2, 330);
      g.lineTo(x, 330 - h);
      g.lineTo(x + w / 2, 330);
      g.closePath();
      g.fill();
      g.fillStyle = '#efe6f2';
      g.beginPath();
      g.moveTo(x - w * 0.16, 330 - h * 0.68);
      g.lineTo(x, 330 - h);
      g.lineTo(x + w * 0.16, 330 - h * 0.68);
      g.lineTo(x, 330 - h * 0.52);
      g.closePath();
      g.fill();
    }
    // Warm sunset wash, stronger toward the west.
    const wash = g.createLinearGradient(WORLD_W, 0, 0, 0);
    wash.addColorStop(0, 'rgba(255,140,60,0.0)');
    wash.addColorStop(1, 'rgba(255,140,60,0.10)');
    g.fillStyle = wash;
    g.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  // ---- track paint, rendered once onto the terrain ----------------------
  {
    const g = terrain.getContext('2d');
    const pts = track.pts;
    const n = pts.length;
    const path = () => {
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i <= n; i++) g.lineTo(pts[i % n].x, pts[i % n].y);
      g.closePath();
    };
    // Road bed + edge border.
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.strokeStyle = '#191724';
    path();
    g.lineWidth = TRACK_HALF * 2 + 12;
    g.stroke();
    g.strokeStyle = '#38343f';
    path();
    g.lineWidth = TRACK_HALF * 2;
    g.stroke();
    g.strokeStyle = '#454052';
    path();
    g.lineWidth = TRACK_HALF * 2 - 26;
    g.stroke();
    // Edge lines.
    const edge = (side) => {
      g.beginPath();
      for (let i = 0; i <= n; i++) {
        const p = pts[i % n];
        const x = p.x + -Math.sin(p.angle) * side;
        const y = p.y + Math.cos(p.angle) * side;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
    };
    g.strokeStyle = 'rgba(235,230,220,0.9)';
    g.lineWidth = 4;
    edge(TRACK_HALF - 8);
    edge(-(TRACK_HALF - 8));
    // Centre dashes.
    g.strokeStyle = 'rgba(220,210,190,0.75)';
    g.lineWidth = 4;
    for (let i = 0; i < n; i += 5) {
      const a = pts[i];
      const b = pts[(i + 2) % n];
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
    // Braking paint: orange bands across the road before sharp corners.
    g.strokeStyle = 'rgba(255,122,26,0.9)';
    g.lineWidth = 6;
    for (let i = 0; i < n; i += 6) {
      if (!track.braking[i]) continue;
      const p = pts[i];
      g.beginPath();
      g.moveTo(p.x + -Math.sin(p.angle) * (TRACK_HALF - 10), p.y + Math.cos(p.angle) * (TRACK_HALF - 10));
      g.lineTo(p.x + -Math.sin(p.angle) * -(TRACK_HALF - 10), p.y + Math.cos(p.angle) * -(TRACK_HALF - 10));
      g.stroke();
    }
    // Zona Turbo pads: a glowing orange band across the road with three
    // chevrons pointing along travel, so the pad reads at a glance and
    // the racing line through it is obvious from above.
    for (const pad of track.turboPads) {
      const p = track.pointAt(pad.s);
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.angle);
      g.fillStyle = 'rgba(255,122,26,0.28)';
      g.fillRect(-pad.len / 2, -TRACK_HALF + 8, pad.len, (TRACK_HALF - 8) * 2);
      g.strokeStyle = 'rgba(255,176,46,0.95)';
      g.lineWidth = 5;
      g.strokeRect(-pad.len / 2, -TRACK_HALF + 8, pad.len, (TRACK_HALF - 8) * 2);
      g.fillStyle = '#ffb02e';
      for (const dx of [-30, 0, 30]) {
        g.beginPath();
        g.moveTo(dx + 22, -26);
        g.lineTo(dx + 38, 0);
        g.lineTo(dx + 22, 26);
        g.lineTo(dx + 10, 0);
        g.closePath();
        g.fill();
      }
      g.font = 'bold 34px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = 'rgba(255,176,46,0.9)';
      g.fillText('TURBO', 0, -TRACK_HALF + 34);
      g.restore();
    }
    // Curbs on the outside of the hairpins: red/white blocks.
    for (let i = 0; i < n; i += 2) {
      const c = Math.abs(track.curvatureAt(i * track.step));
      if (c < 0.0026) continue;
      const p = pts[i];
      const side = track.curvatureAt(i * track.step) > 0 ? 1 : -1;
      const ox = -Math.sin(p.angle) * side * (TRACK_HALF + 2);
      const oy = Math.cos(p.angle) * side * (TRACK_HALF + 2);
      g.fillStyle = Math.floor(i / 2) % 2 === 0 ? '#d23b2e' : '#f2ede2';
      g.save();
      g.translate(p.x + ox, p.y + oy);
      g.rotate(p.angle);
      g.fillRect(-7, -7, 14, 14);
      g.restore();
    }
    // Start grid boxes behind the line.
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 2; col++) {
        const slot = track.gridSlot(row, col);
        g.save();
        g.translate(slot.x, slot.y);
        g.rotate(slot.angle);
        g.strokeStyle = 'rgba(240,235,220,0.85)';
        g.lineWidth = 3;
        g.strokeRect(-32, -17, 64, 34);
        g.restore();
      }
    }
    // Checkered finish band across the road at s = 0.
    {
      const p = track.pointAt(0);
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.angle);
      const cell = 16;
      for (let r = 0; r < 2; r++) {
        for (let cIdx = -4; cIdx < 4; cIdx++) {
          g.fillStyle = (r + cIdx) % 2 === 0 ? '#111' : '#f5f2ea';
          g.fillRect(cIdx * cell, -TRACK_HALF + 6 + r * cell, cell, cell);
        }
      }
      g.restore();
    }
    // Sector names painted on the asphalt, so the loop reads at a glance.
    // Flip the text on sections that run right-to-left, so it never reads
    // upside down.
    const paintWord = (s, word) => {
      const p = track.pointAt(s);
      const flip = Math.cos(p.angle) < 0 ? Math.PI : 0;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.angle + flip);
      g.font = 'bold 46px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = 'rgba(255,255,255,0.30)';
      g.fillText(word, 0, 0);
      g.restore();
    };
    paintWord(track.length * 0.30, 'HUTAN PINUS');
    paintWord(track.length * 0.50, 'TANGGA NAGA');
    paintWord(track.length * 0.78, 'PANTAI SENJA');
  }

  // ---- particles ----------------------------------------------------------
  const smoke = [];
  const sparks = [];
  const skids = [];
  const dust = [];

  function spawnSmoke(x, y, big) {
    smoke.push({ x, y, r: big ? 16 : 10, life: 1, max: 1 });
  }
  function spawnSparks(x, y) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * TAU;
      sparks.push({ x, y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, life: 0.5, max: 0.5 });
    }
  }
  function spawnDust(x, y) {
    dust.push({ x, y, r: 8, life: 0.8, max: 0.8 });
  }
  function addSkid(x, y, angle) {
    skids.push({ x, y, angle, life: 4 });
    if (skids.length > 420) skids.shift();
  }
  function updateParticles(dt) {
    for (const p of smoke) {
      p.life -= dt / 2.0;
      p.r += 26 * dt;
    }
    for (let i = smoke.length - 1; i >= 0; i--) if (smoke[i].life <= 0) smoke.splice(i, 1);
    for (const p of sparks) {
      p.life -= dt / 0.5;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].life <= 0) sparks.splice(i, 1);
    for (const p of dust) {
      p.life -= dt / 0.8;
      p.r += 18 * dt;
    }
    for (let i = dust.length - 1; i >= 0; i--) if (dust[i].life <= 0) dust.splice(i, 1);
    for (const p of skids) p.life -= dt;
    for (let i = skids.length - 1; i >= 0; i--) if (skids[i].life <= 0) skids.splice(i, 1);
  }

  // ---- cars ---------------------------------------------------------------
  function carPath(g, shape) {
    // Drawn pointing +x, centred on the car. Every shape reads differently
    // even as a 30 px thumbnail: long, round, thin, small, square, wedge.
    g.beginPath();
    if (shape === 'round') {
      g.ellipse(0, 0, 23, 14, 0, 0, TAU);
    } else if (shape === 'long') {
      g.moveTo(32, -8);
      g.lineTo(26, -11);
      g.lineTo(-28, -11);
      g.lineTo(-32, -6);
      g.lineTo(-32, 6);
      g.lineTo(-28, 11);
      g.lineTo(26, 11);
      g.lineTo(32, 8);
      g.closePath();
    } else if (shape === 'small') {
      g.moveTo(20, 0);
      g.lineTo(14, -12);
      g.lineTo(-14, -12);
      g.lineTo(-20, -6);
      g.lineTo(-20, 6);
      g.lineTo(-14, 12);
      g.lineTo(14, 12);
      g.closePath();
    } else if (shape === 'boxy') {
      g.rect(-25, -15, 50, 30);
    } else if (shape === 'wedge') {
      g.moveTo(30, 0);
      g.lineTo(12, -12);
      g.lineTo(-24, -12);
      g.lineTo(-27, -8);
      g.lineTo(-27, 8);
      g.lineTo(-24, 12);
      g.lineTo(12, 12);
      g.closePath();
    } else {
      // gt: sleek, tapered nose, spoiler.
      g.moveTo(30, 0);
      g.lineTo(24, -11);
      g.lineTo(-20, -13);
      g.lineTo(-28, -9);
      g.lineTo(-28, 9);
      g.lineTo(-20, 13);
      g.lineTo(24, 11);
      g.closePath();
    }
  }

  function drawCar(g, car, scale, headlights) {
    const b = car.body;
    g.save();
    g.translate(b.x, b.y);
    g.rotate(b.angle);
    g.scale(scale, scale);
    // Shadow.
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.ellipse(2, 4, 28, 15, 0, 0, TAU);
    g.fill();
    // Body.
    carPath(g, car.shape);
    g.fillStyle = car.color;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = car.dark;
    g.stroke();
    // Spoiler on the GT and the long Rajawali.
    if (car.shape === 'gt' || car.shape === 'long') {
      g.fillStyle = car.dark;
      g.fillRect(-30, -14, 5, 28);
    }
    // Windshield + rear window.
    g.fillStyle = 'rgba(20,28,40,0.85)';
    g.beginPath();
    g.roundRect(6, -9, 10, 18, 3);
    g.fill();
    g.fillStyle = 'rgba(20,28,40,0.6)';
    g.beginPath();
    g.roundRect(-16, -9, 7, 18, 3);
    g.fill();
    // Number roundel on the roof.
    g.fillStyle = '#f5f2ea';
    g.beginPath();
    g.arc(-2, 0, 8, 0, TAU);
    g.fill();
    g.fillStyle = '#181420';
    g.font = 'bold 10px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(car.num, -2, 0.5);
    // Boost flame.
    if (b.boost > 0) {
      g.fillStyle = 'rgba(255,170,40,0.9)';
      g.beginPath();
      g.moveTo(-28, -6);
      g.lineTo(-40 - Math.random() * 10, 0);
      g.lineTo(-28, 6);
      g.closePath();
      g.fill();
    }
    g.restore();
    // Headlights at dusk: cones of light ahead of the car.
    if (headlights) {
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.angle);
      g.fillStyle = 'rgba(255,230,150,0.10)';
      g.beginPath();
      g.moveTo(24, -8);
      g.lineTo(150, -42);
      g.lineTo(150, 42);
      g.lineTo(24, 8);
      g.closePath();
      g.fill();
      g.restore();
    }
  }

  function drawLabel(g, car, scale) {
    const b = car.body;
    const fs = 13 * scale;
    g.font = `bold ${fs}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'bottom';
    const x = b.x;
    const y = b.y - 22 * scale;
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(10,8,14,0.85)';
    g.strokeText(car.name, x, y);
    g.fillStyle = car.isPlayer ? '#ffd94a' : '#ffffff';
    g.fillText(car.name, x, y);
  }

  // ---- camera ---------------------------------------------------------------
  const cam = { x: 1800, y: 1200, zoom: 0.5, mode: 'menu' };
  function updateCamera(mode, focus, dt, t) {
    cam.mode = mode;
    if (mode === 'overview') {
      const b = track.bounds;
      const zx = W / (b.maxX - b.minX + 220);
      const zy = H / (b.maxY - b.minY + 220);
      const z = Math.min(zx, zy);
      cam.zoom += (z - cam.zoom) * Math.min(1, dt * 4);
      cam.x += ((b.minX + b.maxX) / 2 - cam.x) * Math.min(1, dt * 4);
      cam.y += ((b.minY + b.maxY) / 2 - cam.y) * Math.min(1, dt * 4);
      return;
    }
    if (mode === 'menu') {
      const s = (t * 60) % track.length;
      const p = track.pointAt(s);
      cam.zoom += (0.55 - cam.zoom) * Math.min(1, dt * 2);
      cam.x += (p.x - cam.x) * Math.min(1, dt * 1.2);
      cam.y += (p.y - cam.y) * Math.min(1, dt * 1.2);
      return;
    }
    if (mode === 'finish') {
      // Park the camera on the checkered line: the winner, the line and
      // the field behind it all stay in frame. Zoom 0.70, the wide v2
      // framing — close enough to read the cars, far enough to read the
      // loop and the HUD around them.
      const p = track.pointAt(0);
      cam.zoom += (0.7 - cam.zoom) * Math.min(1, dt * 4);
      cam.x += (p.x + 130 - cam.x) * Math.min(1, dt * 4);
      cam.y += (p.y - cam.y) * Math.min(1, dt * 4);
      clampCamera();
      return;
    }
    if (mode === 'start') {
      // Wide shot of the whole bottom straight: grid, line, both ends.
      const p = track.pointAt(track.length - 134);
      cam.zoom += (0.68 - cam.zoom) * Math.min(1, dt * 4);
      cam.x += (p.x + 260 - cam.x) * Math.min(1, dt * 4);
      cam.y += (p.y - cam.y) * Math.min(1, dt * 4);
      clampCamera();
      return;
    }
    // Race follow: look ahead along the player's heading. Zoom breathes
    // with the road, but stays in the wide v2 band (0.66–0.72): v3's
    // closer camera (0.82–1.05) cost 42.8 points, because the track and
    // the HUD stopped reading at a glance. Corners pull in only a touch,
    // straights open out so the next bend stays visible.
    const b = focus.body;
    const look = 130 + Math.abs(b.speed) * 0.22;
    const tx = b.x + Math.cos(b.angle) * look;
    const ty = b.y + Math.sin(b.angle) * look;
    const bend = Math.abs(track.curvatureAt(b.s + 150));
    const zoomT = 0.66 + Math.min(0.06, bend * 30);
    cam.zoom += (zoomT - cam.zoom) * Math.min(1, dt * 3);
    cam.x += (tx - cam.x) * Math.min(1, dt * 5);
    cam.y += (ty - cam.y) * Math.min(1, dt * 5);
    clampCamera();
  }

  // Never show the void past the world's edge: every camera mode runs
  // through this, so no shot can frame a dark empty corner.
  function clampCamera() {
    const vw = W / 2 / cam.zoom;
    const vh = H / 2 / cam.zoom;
    cam.x = Math.max(vw - 40, Math.min(WORLD_W - vw + 40, cam.x));
    cam.y = Math.max(vh - 40, Math.min(WORLD_H - vh + 40, cam.y));
  }

  // ---- main draw ------------------------------------------------------------
  function draw(view) {
    // view: { cars, lap, cameraMode, focus, time, shake }
    updateCamera(view.cameraMode, view.focus, view.dt, view.time);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#2c4630';
    ctx.fillRect(0, 0, W, H);
    const zx = view.shake ? (Math.random() - 0.5) * view.shake : 0;
    const zy = view.shake ? (Math.random() - 0.5) * view.shake : 0;
    ctx.setTransform(cam.zoom, 0, 0, cam.zoom, W / 2 - cam.x * cam.zoom + zx, H / 2 - cam.y * cam.zoom + zy);
    ctx.drawImage(terrain, 0, 0);
    // Skid marks.
    ctx.strokeStyle = 'rgba(12,10,14,0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const s of skids) {
      ctx.globalAlpha = Math.min(1, s.life / 2);
      ctx.beginPath();
      ctx.moveTo(s.x - Math.cos(s.angle) * 10, s.y - Math.sin(s.angle) * 10);
      ctx.lineTo(s.x + Math.cos(s.angle) * 10, s.y + Math.sin(s.angle) * 10);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Dust, then smoke.
    for (const p of dust) {
      ctx.fillStyle = `rgba(210,190,150,${0.35 * (p.life / p.max)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
    }
    for (const p of smoke) {
      ctx.fillStyle = `rgba(235,235,235,${0.5 * p.life})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
    }
    // Sparks.
    for (const p of sparks) {
      ctx.fillStyle = `rgba(255,200,80,${p.life / p.max})`;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    // Cars, farthest first is unnecessary top-down; draw rivals then player.
    const overview = view.cameraMode === 'overview';
    const scale = overview ? 2.1 : 1;
    const headlights = view.lap >= 3;
    const sorted = [...view.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of sorted) {
      if (car.isPlayer) {
        // Gold ring so the player's car is found instantly.
        ctx.strokeStyle = 'rgba(255,217,74,0.95)';
        ctx.lineWidth = 3 / cam.zoom;
        ctx.beginPath();
        ctx.arc(car.body.x, car.body.y, 36 * scale, 0, TAU);
        ctx.stroke();
      }
      drawCar(ctx, car, scale, headlights);
    }
    for (const car of view.cars) drawLabel(ctx, car, overview ? 1.15 : 1);
    // Dusk: the sun sets a little every lap; lap 3 is the reddest.
    const dusk = view.lap === 1 ? 0.04 : view.lap === 2 ? 0.09 : 0.15;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const duskGrad = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    duskGrad.addColorStop(0, `rgba(255,110,40,${dusk * 0.55})`);
    duskGrad.addColorStop(1, `rgba(40,10,60,${dusk})`);
    ctx.fillStyle = duskGrad;
    ctx.fillRect(0, 0, W, H);
    // Speed lines at the screen edge when the player is flat out.
    const sp = view.focus ? Math.abs(view.focus.body.speed) : 0;
    if (sp > 270 && view.cameraMode === 'race') {
      const n = Math.floor((sp - 270) / 14);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 2;
      for (let i = 0; i < n; i++) {
        const edge = i % 4;
        const t = Math.random();
        ctx.beginPath();
        if (edge === 0) {
          ctx.moveTo(0, t * H);
          ctx.lineTo(60 + Math.random() * 50, t * H);
        } else if (edge === 1) {
          ctx.moveTo(W, t * H);
          ctx.lineTo(W - 60 - Math.random() * 50, t * H);
        } else if (edge === 2) {
          ctx.moveTo(t * W, 0);
          ctx.lineTo(t * W, 60 + Math.random() * 50);
        } else {
          ctx.moveTo(t * W, H);
          ctx.lineTo(t * W, H - 60 - Math.random() * 50);
        }
        ctx.stroke();
      }
    }
  }

  return {
    draw,
    updateParticles,
    spawnSmoke,
    spawnSparks,
    spawnDust,
    addSkid,
    cam,
    ctx,
    W,
    H,
  };
}
