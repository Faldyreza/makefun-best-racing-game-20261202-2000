// LINGKAR SENJA — rendering.
//
// The world is drawn in two parts: a static layer (terrain, beach,
// forest, mountains, road, braking paint, the checkered line) rendered
// once to an offscreen canvas, and a dynamic pass each frame (cars,
// particles, headlights, dusk, minimap). The camera follows the player
// with a little look-ahead; the whole loop is small enough that a
// zoomed-out frame still reads as one race track.

export const VIEW_W = 1280;
export const VIEW_H = 720;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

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

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function strokePath(ctx, pts, width, color, dash = null) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.setLineDash(dash ?? []);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Paint the whole circuit once: terrain, road, paint, finish line. */
export function buildStaticLayer(track) {
  const OX = 80;
  const OY = 80;
  const W = 2640;
  const H = 1860;
  const layer = document.createElement('canvas');
  layer.width = W;
  layer.height = H;
  const ctx = layer.getContext('2d');
  ctx.translate(OX, OY);
  const rng = mulberry32(20261203);

  // Ground: dark mountain green, mottled.
  ctx.fillStyle = '#2e4a34';
  ctx.fillRect(-OX, -OY, W, H);
  for (let i = 0; i < 420; i++) {
    const x = -OX + rng() * W;
    const y = -OY + rng() * H;
    const r = 12 + rng() * 46;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(20,40,26,0.20)' : 'rgba(70,100,60,0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Beach: a sand band down the left coast, rounded at both ends.
  ctx.fillStyle = '#c9ab72';
  ctx.beginPath();
  ctx.moveTo(150, 420);
  ctx.quadraticCurveTo(150, 300, 260, 330);
  for (let y = 330; y <= 1500; y += 40) ctx.lineTo(230 + Math.sin(y * 0.008) * 46, y);
  ctx.quadraticCurveTo(230, 1580, 150, 1560);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(240,220,170,0.5)';
  ctx.beginPath();
  ctx.moveTo(230, 360);
  ctx.quadraticCurveTo(240, 330, 280, 350);
  for (let y = 350; y <= 1500; y += 40) ctx.lineTo(258 + Math.sin(y * 0.008) * 46, y);
  ctx.quadraticCurveTo(258, 1560, 230, 1540);
  ctx.closePath();
  ctx.fill();

  // Pine forest: clusters of pines on the right, kept off the road.
  const nearRoad = (x, y) => {
    for (let i = 0; i < track.samples.length; i += 4) {
      const p = track.samples[i];
      const dx = p.x - x;
      const dy = p.y - y;
      if (dx * dx + dy * dy < 130 * 130) return true;
    }
    return false;
  };
  for (let i = 0; i < 260; i++) {
    const x = 1850 + rng() * 620;
    const y = 380 + rng() * 1060;
    if (nearRoad(x, y)) continue;
    const s = 10 + rng() * 16;
    ctx.fillStyle = '#1d3a26';
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.lineTo(x - s * 0.7, y + s * 0.7);
    ctx.lineTo(x + s * 0.7, y + s * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#24482f';
    ctx.beginPath();
    ctx.moveTo(x, y - s * 1.15);
    ctx.lineTo(x - s * 0.45, y);
    ctx.lineTo(x + s * 0.45, y);
    ctx.closePath();
    ctx.fill();
  }

  // Mountains: grey-violet rock with snow caps across the top.
  for (let i = 0; i < 9; i++) {
    const x = 620 + i * 165 + rng() * 60;
    const y = 60 + rng() * 120;
    const w = 130 + rng() * 90;
    const h = 90 + rng() * 80;
    ctx.fillStyle = '#4a4460';
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y + h);
    ctx.lineTo(x, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8e4f2';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.18, y + h * 0.32);
    ctx.lineTo(x, y);
    ctx.lineTo(x + w * 0.18, y + h * 0.32);
    ctx.lineTo(x, y + h * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  // Road: shoulder, asphalt, centre dashes, edge lines.
  const pts = track.samples;
  strokePath(ctx, pts, track.halfWidth * 2 + 18, '#17171f');
  strokePath(ctx, pts, track.halfWidth * 2, '#3a3a46');
  strokePath(ctx, pts, 4, 'rgba(240,240,240,0.5)', [34, 44]);
  for (const side of [-1, 1]) {
    const edge = pts.map((p) => {
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      const off = side * (track.halfWidth - 7);
      return { x: p.x + nx * off, y: p.y + ny * off };
    });
    strokePath(ctx, edge, 3, 'rgba(235,235,235,0.85)');
  }

  // Braking zones: orange paint before the sharp corners.
  for (const zone of track.brakingZones) {
    const span = ((zone.s1 - zone.s0) % track.length + track.length) % track.length;
    for (let d = 0; d < span; d += 55) {
      const p = track.pointAt(zone.s0 + d);
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      ctx.strokeStyle = 'rgba(255,140,26,0.65)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(p.x - nx * (track.halfWidth - 4), p.y - ny * (track.halfWidth - 4));
      ctx.lineTo(p.x + nx * (track.halfWidth - 4), p.y + ny * (track.halfWidth - 4));
      ctx.stroke();
    }
  }

  // The checkered finish line at s = 0, plus the start grid boxes.
  {
    const p = track.pointAt(0);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    const cell = (track.halfWidth * 2) / 8;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f5f5' : '#101010';
        ctx.fillRect(-track.halfWidth + c * cell, (r - 1) * 15, cell, 15);
      }
    }
    ctx.restore();
    for (const slot of track.grid) {
      ctx.save();
      ctx.translate(slot.x, slot.y);
      ctx.rotate(slot.angle);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-24, -13, 48, 26);
      ctx.restore();
    }
  }

  return { canvas: layer, ox: OX, oy: OY };
}

function drawCarShape(ctx, car) {
  const L = car.length;
  const Wd = car.width;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(3, 5, L / 2, Wd / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 2;
  if (car.shape === 'round') {
    ctx.beginPath();
    ctx.ellipse(0, 0, L / 2, Wd / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    roundRect(ctx, -L / 2, -Wd / 2, L, Wd, car.shape === 'boxy' ? 4 : 9);
    ctx.fill();
    ctx.stroke();
  }
  // Trim stripe down the middle.
  ctx.fillStyle = car.trim;
  ctx.fillRect(-L / 2 + 4, -2.5, L - 8, 5);
  // Windshield + rear window.
  ctx.fillStyle = '#101826';
  roundRect(ctx, L * 0.12, -Wd / 2 + 3, L * 0.2, Wd - 6, 3);
  ctx.fill();
  roundRect(ctx, -L * 0.32, -Wd / 2 + 3, L * 0.14, Wd - 6, 3);
  ctx.fill();
  // Spoiler / wing.
  if (car.shape === 'gt' || car.shape === 'long') {
    ctx.fillStyle = '#14141c';
    ctx.fillRect(-L / 2 - 3, -Wd / 2 - 2, 6, Wd + 4);
  }
  if (car.shape === 'long') {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.moveTo(L / 2, -Wd / 2 + 4);
    ctx.lineTo(L / 2 + 12, 0);
    ctx.lineTo(L / 2, Wd / 2 - 4);
    ctx.closePath();
    ctx.fill();
  }
  // Headlights.
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath();
  ctx.arc(L / 2 - 3, -Wd / 2 + 5, 2.4, 0, Math.PI * 2);
  ctx.arc(L / 2 - 3, Wd / 2 - 5, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

/** One frame: static layer, particles, cars, dusk, minimap. */
export function renderWorld(ctx, world) {
  const { track, cars, particles, camera } = world;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#1c2b21';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const shakeX = world.shake > 0 ? (Math.random() - 0.5) * world.shake * 14 : 0;
  const shakeY = world.shake > 0 ? (Math.random() - 0.5) * world.shake * 14 : 0;
  const zoom = camera.zoom;
  const ox = VIEW_W / 2 - (camera.x + shakeX) * zoom;
  const oy = VIEW_H / 2 - (camera.y + shakeY) * zoom;

  ctx.save();
  ctx.setTransform(zoom, 0, 0, zoom, ox, oy);
  ctx.drawImage(world.staticLayer.canvas, -world.staticLayer.ox, -world.staticLayer.oy);

  // Particles: drift smoke, dust, sparks.
  for (const p of particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = a * 0.55;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1 + (1 - a) * 1.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Headlight cones once the dusk deepens (lap 3).
  if (world.dusk >= 2) {
    ctx.globalCompositeOperation = 'lighter';
    for (const car of cars) {
      const b = car.body;
      const fx = Math.cos(b.angle);
      const fy = Math.sin(b.angle);
      const grad = ctx.createRadialGradient(
        b.x + fx * 24, b.y + fy * 24, 8,
        b.x + fx * 24, b.y + fy * 24, 190,
      );
      grad.addColorStop(0, 'rgba(255,240,170,0.20)');
      grad.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(b.x + fx * 20, b.y + fy * 20);
      ctx.lineTo(b.x + fx * 190 - fy * 62, b.y + fy * 190 + fx * 62);
      ctx.lineTo(b.x + fx * 190 + fy * 62, b.y + fy * 190 - fx * 62);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // Cars: rivals first, the player on top.
  const ordered = [...cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of ordered) {
    const b = car.body;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    drawCarShape(ctx, car);
    ctx.restore();
  }
  ctx.restore();

  // Name labels in screen space, so they never rotate with the car.
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const car of cars) {
    const b = car.body;
    const sx = (b.x - camera.x) * zoom + VIEW_W / 2;
    const sy = (b.y - camera.y) * zoom + VIEW_H / 2;
    if (sx < -40 || sx > VIEW_W + 40 || sy < -30 || sy > VIEW_H + 30) continue;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.strokeText(car.name, sx, sy - car.width / 2 * zoom - 8);
    ctx.fillStyle = car.isPlayer ? '#ffd23e' : '#ffffff';
    ctx.fillText(car.name, sx, sy - car.width / 2 * zoom - 8);
  }

  // Dusk: the light dies a little every lap; lap 3 is the reddest.
  const d = world.dusk;
  if (d > 0) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, `rgba(255,110,40,${0.05 * d})`);
    g.addColorStop(1, `rgba(24,8,52,${0.09 * d})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const v = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, `rgba(0,0,0,${0.12 * d})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  drawMinimap(ctx, world);
}

function drawMinimap(ctx, world) {
  const { track, cars } = world;
  const MW = 232;
  const MH = 158;
  const MX = VIEW_W - MW - 14;
  const MY = VIEW_H - MH - 14;
  ctx.fillStyle = 'rgba(8,8,16,0.55)';
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1;
  roundRect(ctx, MX, MY, MW, MH, 10);
  ctx.fill();
  ctx.stroke();

  const bounds = track.bounds;
  const sx = (MW - 24) / (bounds.maxX - bounds.minX);
  const sy = (MH - 30) / (bounds.maxY - bounds.minY);
  const s = Math.min(sx, sy);
  const px = (x) => MX + 12 + (x - bounds.minX) * s;
  const py = (y) => MY + 20 + (y - bounds.minY) * s;

  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('LINGKAR SENJA', MX + 10, MY + 14);

  ctx.beginPath();
  track.samples.forEach((p, i) => {
    if (i === 0) ctx.moveTo(px(p.x), py(p.y));
    else ctx.lineTo(px(p.x), py(p.y));
  });
  ctx.closePath();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#9aa0b5';
  ctx.stroke();

  const f = track.pointAt(0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px(f.x) - 3, py(f.y) - 3, 6, 6);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 1;
  ctx.strokeRect(px(f.x) - 3, py(f.y) - 3, 6, 6);

  for (const car of cars) {
    const b = car.body;
    ctx.beginPath();
    ctx.arc(px(b.x), py(b.y), car.isPlayer ? 5 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = car.color;
    ctx.fill();
    if (car.isPlayer) {
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  }
}
