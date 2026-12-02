// LINGKAR SENJA — the HUD and the screens around the race.
//
// Everything the driver needs, kept off the road: position top-left,
// lap top-centre, speed top-right, with a boost bar under the speed.
// The menu, the countdown, the pause card and the podium are DOM
// overlays so they stay crisp at any window size.

import { formatTime, gapToAhead, ordinal } from './race.js';
import { speedKmh } from './physics.js';

export function createHud() {
  const $ = (id) => document.getElementById(id);
  const el = {
    hud: $('hud'),
    pos: $('hud-pos'),
    gap: $('hud-gap'),
    lap: $('hud-lap'),
    speedNum: $('hud-speed-num'),
    boostFill: $('boost-fill'),
    boostLabel: $('boost-label'),
    best: $('hud-best'),
    msg: $('hud-msg'),
    count: $('hud-count'),
    menu: $('menu'),
    pause: $('pause'),
    finish: $('finish'),
    podium: $('podium'),
    finishTitle: $('finish-title'),
    finishSub: $('finish-sub'),
    err: $('err'),
  };
  let msgTimer = null;

  const show = (node, on) => {
    if (node) node.classList.toggle('hidden', !on);
  };

  return {
    update(world, race) {
      const player = world.cars.find((c) => c.isPlayer);
      if (!player) return;
      const b = player.body;
      el.pos.textContent = `POS ${player.position}/6`;
      const gap = gapToAhead(race);
      el.gap.textContent = gap === null
        ? (player.position === 1 ? 'LEADER' : '')
        : `GAP +${gap.toFixed(1)}s`;
      el.lap.textContent = `LAP ${Math.min(player.lap, race.lapCount)}/${race.lapCount}`;
      el.speedNum.textContent = `${speedKmh(b)}`;
      el.best.textContent = `BEST ${formatTime(player.bestLap)}`;
      const boostPct = Math.round(Math.min(1, Math.max(0, b.boostTime / 1.1)) * 100);
      el.boostFill.style.width = `${boostPct}%`;
      el.boostLabel.textContent = b.boostTime > 0
        ? 'BOOST!'
        : b.slip
          ? 'SLIPSTREAM…'
          : b.drifting
            ? 'DRIFT…'
            : 'DRIFT — SPACE';
      el.boostLabel.classList.toggle('lit', b.boostTime > 0 || b.slip);
    },

    message(text, ms = 1600) {
      el.msg.textContent = text;
      show(el.msg, true);
      if (msgTimer) window.clearTimeout(msgTimer);
      msgTimer = window.setTimeout(() => show(el.msg, false), ms);
    },

    countdown(text) {
      if (text === null) {
        show(el.count, false);
        return;
      }
      el.count.textContent = text;
      el.count.classList.toggle('go', text === 'GO!');
      show(el.count, true);
    },

    showMenu(playerDefs, selectedId, onPick) {
      const list = $('car-list');
      list.innerHTML = '';
      for (const def of playerDefs) {
        const btn = document.createElement('button');
        btn.className = `car-btn${def.id === selectedId ? ' selected' : ''}`;
        btn.innerHTML = `<span class="car-swatch" style="background:${def.color}"></span>
          <span class="car-name">${def.name}</span>
          <span class="car-blurb">${def.blurb}</span>`;
        btn.addEventListener('click', () => onPick(def.id));
        list.appendChild(btn);
      }
      show(el.menu, true);
      show(el.hud, false);
    },

    hideMenu() {
      show(el.menu, false);
      show(el.hud, true);
    },

    showPause(on) {
      show(el.pause, on);
    },

    showFinish(race) {
      const player = race.cars.find((c) => c.isPlayer);
      const order = [...race.cars].sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.totalDist - a.totalDist;
      });
      el.finishTitle.textContent = player.position === 1
        ? 'JUARA LINGKAR SENJA!'
        : `FINISH — ${ordinal(player.position)}`;
      el.finishSub.textContent = player.position === 1
        ? 'Tiga lap, lima rival, satu senja. Podium milikmu.'
        : `Total ${formatTime(player.finishTime)} · Best lap ${formatTime(player.bestLap)}`;
      el.podium.innerHTML = '';
      order.forEach((car, i) => {
        const row = document.createElement('div');
        row.className = `podium-row${car.isPlayer ? ' me' : ''}`;
        const time = car.finished ? formatTime(car.finishTime) : `LAP ${Math.min(car.lap, race.lapCount)}/${race.lapCount}`;
        row.innerHTML = `<span class="pod-pos">${i + 1}</span>
          <span class="pod-swatch" style="background:${car.color}"></span>
          <span class="pod-name">${car.name}</span>
          <span class="pod-time">${time}</span>
          <span class="pod-best">${formatTime(car.bestLap)}</span>`;
        el.podium.appendChild(row);
      });
      show(el.finish, true);
    },

    hideFinish() {
      show(el.finish, false);
    },

    error(text) {
      el.err.textContent = text;
      show(el.err, true);
    },
  };
}
