import { TILE, LIVESTOCK, GOODS, TROUGH_MEALS } from './config.js';
import { world, boxFree, penRect } from './world.js';

const PRODUCE_DELAY = 22_000;   // a well-fed animal gives something back
const SPEED = 22;               // px per second — livestock amble

let nextId = 1;

export const penOf = kind => LIVESTOCK[kind].pen;

export function penCapacity(pen) {
  const [c0, r0, c1, r1] = penRect(pen);
  const inner = (c1 - c0 - 1) * (r1 - r0 - 1);
  return Math.min(12, Math.max(3, Math.round(inner / 3)));
}

export function penPopulation(game, pen) {
  return game.animals.filter(a => a.pen === pen).length;
}

/** Drop a newly bought animal somewhere free inside its pen. */
export function spawnAnimal(game, kind, now) {
  const pen = penOf(kind);
  const [c0, r0, c1, r1] = penRect(pen);
  for (let tries = 0; tries < 200; tries++) {
    const c = c0 + 1 + Math.floor(Math.random() * (c1 - c0 - 1));
    const r = r0 + 1 + Math.floor(Math.random() * (r1 - r0 - 1));
    const x = c * TILE, y = r * TILE;
    if (!boxFree(x + 3, y + 9, 10, 6)) continue;
    const a = {
      id: nextId++, kind, pen, tile: LIVESTOCK[kind].tile,
      x, y, tx: x, ty: y,
      hungry: true, readyAt: null, restUntil: now + Math.random() * 2000,
    };
    game.animals.push(a);
    return a;
  }
  return null;
}

function troughFor(pen) {
  return world.troughs.find(t => t.pen === pen) || null;
}

/** Walk one tick towards (tx,ty), sliding along whatever is in the way.
 *  Returns true once the target is reached — or given up on. */
function step(a, dt) {
  const dx = a.tx - a.x, dy = a.ty - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 1.5) { a.stuck = 0; return true; }
  const m = Math.min(d, SPEED * dt);
  const nx = a.x + (dx / d) * m, ny = a.y + (dy / d) * m;
  let moved = false;
  if (boxFree(nx + 3, a.y + 9, 10, 6)) { a.x = nx; moved = true; }
  if (boxFree(a.x + 3, ny + 9, 10, 6)) { a.y = ny; moved = true; }
  if (moved) { a.stuck = 0; return false; }
  // wedged in a corner: shuffle sideways so the next tick has somewhere to go
  a.stuck = (a.stuck || 0) + 1;
  const slide = a.stuck % 2 ? 1.5 : -1.5;
  if (Math.abs(dx) > Math.abs(dy)) {
    if (boxFree(a.x + 3, a.y + slide + 9, 10, 6)) a.y += slide;
  } else if (boxFree(a.x + slide + 3, a.y + 9, 10, 6)) a.x += slide;
  return a.stuck > 40;
}

function roam(a, now) {
  const [c0, r0, c1, r1] = penRect(a.pen);
  for (let i = 0; i < 30; i++) {
    const c = c0 + 1 + Math.floor(Math.random() * Math.max(1, c1 - c0 - 1));
    const r = r0 + 1 + Math.floor(Math.random() * Math.max(1, r1 - r0 - 1));
    if (boxFree(c * TILE + 3, r * TILE + 9, 10, 6)) { a.tx = c * TILE; a.ty = r * TILE; return; }
  }
  a.restUntil = now + 3000;
}

export function updateAnimals(game, dt, now) {
  for (const a of game.animals) {
    // A hungry animal makes for the trough — but only if there's food in it.
    if (a.hungry) {
      const t = troughFor(a.pen);
      if (t && t.meals > 0) {
        a.tx = t.col * TILE + 8;
        a.ty = (t.row + 1) * TILE + 2;      // standing room in front of the trough
        if (Math.hypot(a.x - a.tx, a.y - a.ty) < 11) {
          t.meals--;
          a.hungry = false;
          a.readyAt = now + PRODUCE_DELAY;
          a.restUntil = now + 1500;
          game.toast(`${LIVESTOCK[a.kind].name}吃了一份饲料（槽里还剩 ${t.meals}/${TROUGH_MEALS}）`);
        } else {
          step(a, dt);
        }
        continue;
      }
      // nothing to eat yet: keep grazing and stay hungry
    }
    if (a.readyAt && now >= a.readyAt) {
      a.readyAt = null;
      const g = GOODS[LIVESTOCK[a.kind].yields];
      game.drops.push({ kind: LIVESTOCK[a.kind].yields, tile: g.tile, x: Math.round(a.x), y: Math.round(a.y) });
      game.toast(`${LIVESTOCK[a.kind].name}产出了${g.name}`);
    }
    if (now < a.restUntil) continue;
    if (step(a, dt)) { roam(a, now); a.restUntil = now + 900 + Math.random() * 2600; }
  }
}

/** A new day makes every animal hungry again. */
export function newDay(game) {
  for (const a of game.animals) a.hungry = true;
}
