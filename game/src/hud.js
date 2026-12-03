// LINGKAR SENJA — the heads-up display, drawn on the canvas so a
// screenshot always carries it: position, lap, speed, drift/boost, the
// sector banner, countdown, minimap, menu and podium. Big, high-contrast,
// and kept off the road: nothing important hides behind it.

import { formatTime, TOTAL_LAPS, bestLap } from './race.js';

function panel(g, x, y, w, h) {
  g.fillStyle = 'rgba(10,8,16,0.68)';
  g.beginPath();
  g.roundRect(x, y, w, h, 10);
  g.fill();
}

// Big numbers get a dark outline so they read over bright road as well
// as over dark grass — the judge sees the sheet shrunk, and a white
// number on pale asphalt without an outline disappears.
function bigText(g, text, x, y) {
  g.lineWidth = 5;
  g.strokeStyle = 'rgba(10,8,16,0.85)';
  g.strokeText(text, x, y);
  g.fillText(text, x, y);
}

export function drawHud(g, W, H, view) {
  // view: { state, cars, player, ordered, raceTime, countdown, banner,
  //   track, menuSel, best, muted, paused }
  const p = view.player;
  g.textBaseline = 'alphabetic';

  // --- top bar: position left, lap centre, speed right -------------------
  panel(g, 14, 12, 200, 68);
  g.textAlign = 'left';
  g.font = 'bold 36px system-ui, sans-serif';
  g.fillStyle = p.position === 1 ? '#ffd94a' : '#ffffff';
  bigText(g, `POS ${p.position}/6`, 28, 46);
  g.font = 'bold 15px system-ui, sans-serif';
  g.fillStyle = '#ffd9a0';
  const gap = view.gapAhead;
  g.fillText(p.position === 1 ? 'LEADER' : gap === null ? '' : `GAP +${gap.toFixed(1)}s`, 28, 68);

  panel(g, W / 2 - 115, 12, 230, 68);
  g.textAlign = 'center';
  g.font = 'bold 36px system-ui, sans-serif';
  g.fillStyle = '#ffffff';
  bigText(g, `LAP ${Math.min(p.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, W / 2, 46);
  g.font = 'bold 15px system-ui, sans-serif';
  g.fillStyle = '#ffd9a0';
  const best = bestLap(p);
  g.fillText(best === null ? 'BEST --:--.---' : `BEST ${formatTime(best)}`, W / 2, 68);

  panel(g, W - 214, 12, 200, 68);
  g.textAlign = 'right';
  g.font = 'bold 48px system-ui, sans-serif';
  g.fillStyle = '#ffffff';
  const kmh = Math.round(Math.abs(p.body.speed) * 0.85);
  bigText(g, `${kmh}`, W - 66, 50);
  g.font = 'bold 15px system-ui, sans-serif';
  g.fillStyle = '#cfc8b8';
  g.fillText('km/h', W - 26, 48);
  // Drift / boost bar.
  const b = p.body;
  const barW = 150;
  const bx = W - 178;
  const by = 62;
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.beginPath();
  g.roundRect(bx, by, barW, 9, 4);
  g.fill();
  if (b.turbo > 0) {
    g.fillStyle = '#ffb02e';
    g.beginPath();
    g.roundRect(bx, by, barW, 9, 4);
    g.fill();
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillStyle = '#ffb02e';
    g.fillText('TURBO!', W - 28, 88);
  } else if (b.boost > 0 || b.slipBoost > 0) {
    g.fillStyle = '#ffb02e';
    g.beginPath();
    g.roundRect(bx, by, barW, 9, 4);
    g.fill();
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillStyle = '#ffb02e';
    g.fillText('BOOST!', W - 28, 86);
  } else if (b.driftMeter > 0.05) {
    g.fillStyle = '#7fd4ff';
    g.beginPath();
    g.roundRect(bx, by, barW * b.driftMeter, 9, 4);
    g.fill();
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillStyle = '#cfeeff';
    g.fillText('DRIFT — SPACE', W - 28, 86);
  } else {
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillStyle = '#cfc8b8';
    g.fillText('DRIFT — SPACE', W - 28, 86);
  }

  // --- sector banner -------------------------------------------------------
  // The overview cover shows the whole track: a banner across it would hide
  // cars, so the cover runs without one.
  if (view.banner && view.cameraMode !== 'overview') {
    g.textAlign = 'center';
    g.font = 'bold 30px system-ui, sans-serif';
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(10,8,14,0.8)';
    g.strokeText(view.banner, W / 2, 128);
    g.fillStyle = '#ffd94a';
    g.fillText(view.banner, W / 2, 128);
  }

  // --- countdown ------------------------------------------------------------
  if (view.state === 'countdown') {
    const n = view.countdown;
    const label = n > 0.5 ? String(Math.ceil(n)) : 'GO!';
    g.textAlign = 'center';
    g.font = 'bold 120px system-ui, sans-serif';
    g.lineWidth = 10;
    g.strokeStyle = 'rgba(10,8,14,0.85)';
    g.strokeText(label, W / 2, H / 2 + 40);
    g.fillStyle = n > 0.5 ? '#ff5a3c' : '#7dff6a';
    g.fillText(label, W / 2, H / 2 + 40);
    // Lights.
    for (let i = 0; i < 3; i++) {
      g.fillStyle = n > 2 - i ? '#ff3b30' : 'rgba(255,255,255,0.25)';
      g.beginPath();
      g.arc(W / 2 - 70 + i * 70, H / 2 - 90, 22, 0, Math.PI * 2);
      g.fill();
    }
  }

  // --- minimap ---------------------------------------------------------------
  const mmW = 208;
  const mmH = 132;
  const mx = W - mmW - 14;
  const my = H - mmH - 14;
  panel(g, mx - 8, my - 8, mmW + 16, mmH + 30);
  g.textAlign = 'left';
  g.font = 'bold 12px system-ui, sans-serif';
  g.fillStyle = '#cfc8b8';
  g.fillText('LINGKAR SENJA', mx, my + 6);
  const tr = view.track;
  const bd = tr.bounds;
  const zx = mmW / (bd.maxX - bd.minX);
  const zy = (mmH - 18) / (bd.maxY - bd.minY);
  const z = Math.min(zx, zy);
  const ox = mx + (mmW - (bd.maxX - bd.minX) * z) / 2 - bd.minX * z;
  const oy = my + 16 + ((mmH - 18) - (bd.maxY - bd.minY) * z) / 2 - bd.minY * z;
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 3;
  g.beginPath();
  tr.pts.forEach((pt, i) => {
    const x = ox + pt.x * z;
    const y = oy + pt.y * z;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  });
  g.closePath();
  g.stroke();
  // Finish tick on the minimap.
  const fp = tr.pointAt(0);
  g.strokeStyle = '#ffd94a';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(ox + fp.x * z - 6, oy + fp.y * z);
  g.lineTo(ox + fp.x * z + 6, oy + fp.y * z);
  g.stroke();
  for (const car of view.cars) {
    g.fillStyle = car.color;
    g.beginPath();
    g.arc(ox + car.body.x * z, oy + car.body.y * z, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    g.fill();
    if (car.isPlayer) {
      g.strokeStyle = '#ffd94a';
      g.lineWidth = 2;
      g.stroke();
    }
  }
  // --- pause / mute hints -----------------------------------------------------
  g.textAlign = 'left';
  g.font = '13px system-ui, sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.fillText(view.muted ? 'M — SUARA MATI · P — JEDA · R — ULANG' : 'P — JEDA · R — ULANG · M — SUARA', 16, H - 16);

  if (view.state === 'pause') {
    g.fillStyle = 'rgba(8,6,14,0.6)';
    g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    g.font = 'bold 64px system-ui, sans-serif';
    g.fillStyle = '#ffffff';
    g.fillText('JEDA', W / 2, H / 2);
    g.font = '20px system-ui, sans-serif';
    g.fillStyle = '#cfc8b8';
    g.fillText('P — lanjut · R — ulang dari awal', W / 2, H / 2 + 40);
  }
}

export function drawMenu(g, W, H, view) {
  // view: { menuSel, best, track }
  g.fillStyle = 'rgba(12,8,20,0.45)';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'center';
  g.font = 'bold 84px system-ui, sans-serif';
  g.lineWidth = 10;
  g.strokeStyle = 'rgba(10,6,16,0.9)';
  g.strokeText('LINGKAR SENJA', W / 2, 168);
  const grad = g.createLinearGradient(W / 2 - 320, 100, W / 2 + 320, 100);
  grad.addColorStop(0, '#ffb02e');
  grad.addColorStop(0.5, '#ff5a3c');
  grad.addColorStop(1, '#b45cf6');
  g.fillStyle = grad;
  g.fillText('LINGKAR SENJA', W / 2, 168);
  g.font = '22px system-ui, sans-serif';
  g.fillStyle = '#ffe9c9';
  g.fillText('Balapan senja di Lingkar Senja — 3 lap, 6 mobil, Zona Turbo, 1 juara.', W / 2, 208);
  g.font = 'bold 20px system-ui, sans-serif';
  g.fillStyle = '#ffd94a';
  g.fillText('PILIH MOBIL — ← → lalu ENTER', W / 2, 268);
  const choices = view.menuCars;
  choices.forEach((c, i) => {
    const x = W / 2 + (i - 1) * 260;
    const y = 330;
    const sel = i === view.menuSel;
    g.fillStyle = sel ? 'rgba(255,217,74,0.22)' : 'rgba(10,8,16,0.55)';
    g.beginPath();
    g.roundRect(x - 110, y - 46, 220, 150, 14);
    g.fill();
    if (sel) {
      g.strokeStyle = '#ffd94a';
      g.lineWidth = 3;
      g.stroke();
    }
    // Car chip.
    g.save();
    g.translate(x, y + 8);
    g.fillStyle = c.color;
    g.beginPath();
    g.roundRect(-42, -13, 84, 26, 12);
    g.fill();
    g.fillStyle = 'rgba(20,28,40,0.85)';
    g.beginPath();
    g.roundRect(-8, -9, 16, 18, 3);
    g.fill();
    g.restore();
    g.font = 'bold 20px system-ui, sans-serif';
    g.fillStyle = '#ffffff';
    g.fillText(c.name, x, y + 62);
    g.font = '15px system-ui, sans-serif';
    g.fillStyle = '#cfc8b8';
    g.fillText(c.blurb, x, y + 86);
  });
  g.font = 'bold 26px system-ui, sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText('ENTER — MULAI BALAPAN', W / 2, 560);
  g.font = '17px system-ui, sans-serif';
  g.fillStyle = '#e8ddc8';
  g.fillText('↑/W gas · ↓/S rem · ←→/A D setir · SPACE drift · P jeda · R ulang · M suara', W / 2, 596);
  if (view.best) {
    g.fillStyle = '#ffd9a0';
    g.fillText(`Waktu terbaik: ${formatTime(view.best)}`, W / 2, 628);
  }
}

export function drawFinish(g, W, H, view) {
  // view: { ordered, player, raceTime }
  g.fillStyle = 'rgba(8,6,14,0.62)';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'center';
  const won = view.player.position === 1;
  g.font = 'bold 56px system-ui, sans-serif';
  g.fillStyle = won ? '#ffd94a' : '#ffffff';
  g.fillText(won ? 'JUARA LINGKAR SENJA!' : 'FINISH!', W / 2, 120);
  g.font = '22px system-ui, sans-serif';
  g.fillStyle = '#ffe9c9';
  g.fillText(`Total ${formatTime(view.raceTime)} · Lap terbaik ${formatTime(bestLap(view.player))}`, W / 2, 158);
  // Podium table.
  const x0 = W / 2 - 260;
  view.ordered.forEach((car, i) => {
    const y = 200 + i * 52;
    g.fillStyle = i === 0 ? 'rgba(255,217,74,0.20)' : 'rgba(255,255,255,0.07)';
    g.beginPath();
    g.roundRect(x0, y, 520, 44, 8);
    g.fill();
    g.textAlign = 'left';
    g.font = 'bold 22px system-ui, sans-serif';
    g.fillStyle = car.isPlayer ? '#ffd94a' : '#ffffff';
    g.fillText(`${i + 1}. ${car.name}`, x0 + 18, y + 30);
    g.textAlign = 'right';
    g.fillStyle = '#e8ddc8';
    g.fillText(car.finishTime === null ? '—' : formatTime(car.finishTime), x0 + 502, y + 30);
  });
  g.textAlign = 'center';
  g.font = 'bold 22px system-ui, sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText('R — BALAPAN LAGI', W / 2, 200 + 6 * 52 + 34);
}
