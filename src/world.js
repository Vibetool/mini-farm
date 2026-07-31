import { MAP } from './mapdata.js';
import { TILE, SOIL, CROPS, GROW_MS, RIPE, T } from './config.js';

const key = (c, r) => c + ',' + r;

export const world = {
  w: MAP.w, h: MAP.h,
  pxW: MAP.w * TILE, pxH: MAP.h * TILE,
  dirt: new Set(MAP.dirt.map(([c, r]) => key(c, r))),
  fence: new Set(MAP.fence.map(([c, r]) => key(c, r))),
  /** key -> { axis:'h'|'v', crop: null | { kind, plantedAt } } */
  plots: new Map(),
  decor: MAP.decor,
  singles: MAP.singles,
  troughs: [],
  barn: MAP.barn,
  pens: { cow: MAP.cowPen, sheep: MAP.sheepPen },
  spawn: MAP.spawn,
  /** 8px collision cells that the player and animals cannot enter. */
  blocked: new Set(),
  groundDirty: true,
};

for (const [c, r, axis] of MAP.farm) world.plots.set(key(c, r), { axis, crop: null });

for (const p of MAP.props) {
  world.troughs.push({
    kind: p.kind, col: p.col, row: p.row,
    wooden: p.kind === 'waterTrough',
    meals: 0,
    pen: p.kind === 'feedTrough' ? 'cow' : 'sheep',
  });
}

/* ------------------------------------------------------------ queries -- */
export const inBounds = (c, r) => c >= 0 && r >= 0 && c < world.w && r < world.h;
export const plotAt = (c, r) => world.plots.get(key(c, r)) || null;
export const isDirt = (c, r) => world.dirt.has(key(c, r));
export const isFence = (c, r) => world.fence.has(key(c, r));

export function isBarn(c, r) {
  const b = world.barn;
  return c >= b.col && c <= b.col + 2 && r >= b.row && r <= b.row + 4;
}

/** The barn doorway — stand here to open the shop. */
export function atBarnDoor(c, r) {
  const b = world.barn;
  return c === b.col + 1 && (r === b.row + 5 || r === b.row + 6);
}

export function troughAt(c, r) {
  return world.troughs.find(t => t.row === r && (c === t.col || c === t.col + 1)) || null;
}

export function penRect(name) { return world.pens[name]; }

export function insidePen(name, c, r) {
  const [c0, r0, c1, r1] = world.pens[name];
  return c > c0 && c < c1 && r > r0 && r < r1;
}

/* --------------------------------------------------------- collision --- */
function block(px, py, w, h) {
  for (let y = py; y < py + h; y += 4)
    for (let x = px; x < px + w; x += 4)
      world.blocked.add(((x / 8) | 0) + ':' + ((y / 8) | 0));
}

function buildCollision() {
  world.blocked.clear();
  for (const k of world.fence) {
    const [c, r] = k.split(',').map(Number);
    block(c * TILE + 3, r * TILE + 3, 10, 10);
  }
  const b = world.barn;
  block(b.col * TILE, (b.row + 3) * TILE, 3 * TILE, 2 * TILE);
  for (const t of world.troughs) block(t.col * TILE + 1, t.row * TILE + 4, 2 * TILE - 2, 10);
  for (const s of world.singles) block(s.col * TILE + 3, s.row * TILE + 6, 10, 8);
  // Trees and logs are scenery only — you walk straight through the wood.
  // Stones and the berry bush still have a small footprint at their base.
  const SOLID_DECOR = new Set([77, 89, 78]);
  for (const [tile, x, y] of world.decor) {
    if (!SOLID_DECOR.has(tile)) continue;
    block(x + 4, y + 8, 8, 7);
  }
}
buildCollision();

export function solidPx(x, y) {
  return world.blocked.has(((x / 8) | 0) + ':' + ((y / 8) | 0));
}

/** AABB test against the collision grid and the world edge. */
export function boxFree(x, y, w, h) {
  if (x < 1 || y < 1 || x + w > world.pxW - 1 || y + h > world.pxH - 1) return false;
  for (let py = y; py < y + h + 2; py += 3) {
    const sy = Math.min(py, y + h - 1);
    for (let px = x; px < x + w + 2; px += 3)
      if (solidPx(Math.min(px, x + w - 1), sy)) return false;
  }
  return true;
}

/* ------------------------------------------------------------- plots --- */
/** Two plots join only when they sit along their shared run direction. */
const runsH = (c, r) => { const p = plotAt(c, r); return !!p && p.axis === 'h'; };
const runsV = (c, r) => { const p = plotAt(c, r); return !!p && p.axis === 'v'; };

export function plotLinks(c, r, p = plotAt(c, r)) {
  if (!p) return { a: 0, b: 0 };
  return p.axis === 'h'
    ? { a: runsH(c - 1, r) ? 1 : 0, b: runsH(c + 1, r) ? 1 : 0 }
    : { a: runsV(c, r - 1) ? 1 : 0, b: runsV(c, r + 1) ? 1 : 0 };
}

/** Which soil sprite a plot shows: lone plots are circles, runs get round caps. */
export function plotTile(c, r) {
  const p = plotAt(c, r);
  if (!p) return -1;
  const { a, b } = plotLinks(c, r, p);
  if (!a && !b) return p.axis === 'h' ? SOIL.singleH : SOIL.singleV;
  if (p.axis === 'h') {
    if (a && b) return SOIL.hMid;
    return a ? SOIL.hRight : SOIL.hLeft;
  }
  if (a && b) return SOIL.vMid;
  return a ? SOIL.vBot : SOIL.vTop;
}

const isLone = (c, r) => { const l = plotLinks(c, r); return !l.a && !l.b; };

export function canTill(c, r) {
  if (!inBounds(c, r)) return false;
  // the packed-earth yards and tracks are trodden hard — plots go on grass
  if (isDirt(c, r)) return false;
  if (isFence(c, r) || isBarn(c, r) || troughAt(c, r)) return false;
  if (world.singles.some(s => s.col === c && s.row === r)) return false;
  return !solidPx(c * TILE + 8, r * TILE + 10);
}

/**
 * Cut a new plot.  A plot with no neighbour is a circle; touching an existing
 * plot links the two into one horizontal or vertical run.  `preferAxis` breaks
 * ties using the direction the farmer is facing.
 */
export function till(c, r, preferAxis) {
  if (plotAt(c, r) || !canTill(c, r)) return false;
  const L = !!plotAt(c - 1, r), R = !!plotAt(c + 1, r);
  const U = !!plotAt(c, r - 1), D = !!plotAt(c, r + 1);
  let axis;
  if ((L || R) && !(U || D)) axis = 'h';
  else if ((U || D) && !(L || R)) axis = 'v';
  else if (L || R || U || D) {
    // both sides occupied: follow whichever neighbour already runs that way
    const h = (L && runsH(c - 1, r)) || (R && runsH(c + 1, r));
    const v = (U && runsV(c, r - 1)) || (D && runsV(c, r + 1));
    axis = h && !v ? 'h' : v && !h ? 'v' : preferAxis;
  } else axis = preferAxis;

  world.plots.set(key(c, r), { axis, crop: null });
  // a neighbouring circle swivels to join the new run
  const nb = axis === 'h' ? [[c - 1, r], [c + 1, r]] : [[c, r - 1], [c, r + 1]];
  for (const [nc, nr] of nb) {
    const n = plotAt(nc, nr);
    if (n && n.axis !== axis && !n.crop && isLone(nc, nr)) n.axis = axis;
  }
  world.groundDirty = true;
  return true;
}

export function clearPlot(c, r) {
  const p = plotAt(c, r);
  if (!p || p.crop) return false;
  world.plots.delete(key(c, r));
  world.groundDirty = true;
  return true;
}

/* ------------------------------------------------------------- crops --- */
export function plant(c, r, kind, now) {
  const p = plotAt(c, r);
  if (!p || p.crop) return false;
  p.crop = { kind, plantedAt: now };   // goes in at the first stage
  return true;
}

export function cropStage(crop, now) {
  return Math.min(RIPE, Math.floor((now - crop.plantedAt) / GROW_MS));
}

export const isRipe = (crop, now) => cropStage(crop, now) >= RIPE;

export function cropTile(crop, now) {
  return CROPS[crop.kind].stages[cropStage(crop, now)];
}

/** Reap the plot at (c,r) if it holds a ripe crop.  Returns the item kind. */
export function reap(c, r, now) {
  const p = plotAt(c, r);
  if (!p || !p.crop || !isRipe(p.crop, now)) return null;
  const kind = p.crop.kind;
  p.crop = null;
  return kind;
}
