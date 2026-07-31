import { loadAssets } from './assets.js';
import { world } from './world.js';
import { createGame, update, useTool, canOpenShop, SLOTS } from './game.js';
import { draw, repaintGround, VIEW_W, VIEW_H } from './render.js';
import { initUI, refresh, tick, openShop, closeModals, toggleHelp, anyModalOpen } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

function fit() {
  // Integer scale keeps the pixels crisp on desktop; on phones the window is
  // smaller than one full view, so fall back to fractional "contain" scaling.
  let s = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  s = s >= 2 ? Math.floor(s) : Math.max(0.4, s);
  canvas.style.width = Math.round(VIEW_W * s) + 'px';
  canvas.style.height = Math.round(VIEW_H * s) + 'px';
}
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', fit);

const input = { up: false, down: false, left: false, right: false };
const KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};

(async function boot() {
  try {
    await loadAssets();
  } catch (e) {
    document.getElementById('loading').textContent = e.message;
    return;
  }
  document.getElementById('loading').classList.add('hidden');
  fit();
  repaintGround();

  const game = createGame();
  initUI(game);
  // handy from the console: farm.game.coins = 999, farm.input.right = true, ...
  window.farm = { game, input, world, useTool };
  initTouch(game);

  addEventListener('keydown', e => {
    if (e.code === 'Escape') { closeModals(); return; }
    if (e.code === 'KeyH') { toggleHelp(); return; }
    if (anyModalOpen()) return;
    if (KEYS[e.code]) { input[KEYS[e.code]] = true; e.preventDefault(); return; }
    if (e.code === 'Space') { useTool(game, performance.now()); e.preventDefault(); return; }
    if (e.code === 'KeyE') {
      if (canOpenShop(game)) openShop(game);
      else game.toast('走到谷仓门口才能开门做买卖');
      return;
    }
    const n = e.code.match(/^Digit([1-9])$/);
    if (n) { game.slot = Math.min(SLOTS.length - 1, +n[1] - 1); refresh(game); }
  });
  addEventListener('keyup', e => { if (KEYS[e.code]) input[KEYS[e.code]] = false; });
  addEventListener('blur', () => { for (const k in input) input[k] = false; });
  addEventListener('wheel', e => {
    if (anyModalOpen()) return;
    game.slot = (game.slot + (e.deltaY > 0 ? 1 : -1) + SLOTS.length) % SLOTS.length;
    refresh(game);
  }, { passive: true });

  function initTouch(game) {
    const coarse = matchMedia('(pointer: coarse)').matches
      || 'ontouchstart' in window || /\btouch=1\b/.test(location.search);
    if (!coarse) return;
    document.body.classList.add('touch');
    document.getElementById('touch').classList.remove('hidden');

    // floating joystick: direction is measured from where the finger lands
    const joy = document.getElementById('joy');
    const knob = document.getElementById('knob');
    let jid = null, cx = 0, cy = 0;
    const DEAD = 12;
    const steer = e => {
      if (e.pointerId !== jid) return;
      const dx = e.clientX - cx, dy = e.clientY - cy;
      input.left = dx < -DEAD; input.right = dx > DEAD;
      input.up = dy < -DEAD; input.down = dy > DEAD;
      const m = Math.min(34, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
      knob.style.transform = `translate(${Math.cos(a) * m}px, ${Math.sin(a) * m}px)`;
      e.preventDefault();
    };
    const release = e => {
      if (e.pointerId !== jid) return;
      jid = null;
      input.left = input.right = input.up = input.down = false;
      knob.style.transform = '';
    };
    joy.addEventListener('pointerdown', e => {
      jid = e.pointerId; cx = e.clientX; cy = e.clientY;
      joy.setPointerCapture(jid);
      e.preventDefault();
    });
    joy.addEventListener('pointermove', steer);
    joy.addEventListener('pointerup', release);
    joy.addEventListener('pointercancel', release);

    document.getElementById('btnUse').addEventListener('pointerdown', e => {
      e.preventDefault();
      if (!anyModalOpen()) useTool(game, performance.now());
    });
    document.getElementById('btnShop').addEventListener('click', () => {
      if (anyModalOpen()) return;
      if (canOpenShop(game)) openShop(game);
      else game.toast('走到谷仓门口才能开门做买卖');
    });
    document.getElementById('btnHelp').addEventListener('click', () => toggleHelp());

    game.toast('拖左下摇杆移动 · 右下「使用」· 点道具栏切换');
  }

  let last = performance.now();
  (function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!anyModalOpen()) update(game, dt, now, input);
    draw(ctx, game, now);
    tick(game, now);
    requestAnimationFrame(frame);
  })(last);
})();
