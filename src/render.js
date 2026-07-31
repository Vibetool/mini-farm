import { TILE, T, CROPS } from './config.js';
import { drawTile, drawExtra, EX, extras } from './assets.js';
import { world, isDirt, isFence, plotTile, cropTile } from './world.js';

export const VIEW_W = 448, VIEW_H = 272;    // logical pixels; ~28x17 tiles

const GRASS = '#84c669';
const EARTH = '#eaa56c';

export const camera = { x: 0, y: 0 };

/* --------------------------------------------------------- ground ------ */
const ground = document.createElement('canvas');
ground.width = world.pxW; ground.height = world.pxH;
const gctx = ground.getContext('2d');
gctx.imageSmoothingEnabled = false;

/** Stable pseudo-random in [0,1) so the earth's speckled fringe never flickers. */
function noise(a, b, c) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Packed earth is a blob layer: solid fill, bumpy fringe, rounded corners. */
function paintEarth(c, r) {
  const x = c * TILE, y = r * TILE;
  const N = isDirt(c, r - 1), S = isDirt(c, r + 1);
  const E = isDirt(c + 1, r), W = isDirt(c - 1, r);
  gctx.fillStyle = EARTH;
  gctx.fillRect(x, y, TILE, TILE);

  // fringe: nibble the outer row/column, then push a few crumbs into the grass
  gctx.fillStyle = GRASS;
  if (!N) for (let i = 0; i < TILE; i++) if (noise(c, r, i) < .45) gctx.fillRect(x + i, y, 1, 1);
  if (!S) for (let i = 0; i < TILE; i++) if (noise(c, r, i + 40) < .45) gctx.fillRect(x + i, y + TILE - 1, 1, 1);
  if (!W) for (let i = 0; i < TILE; i++) if (noise(c, r, i + 80) < .45) gctx.fillRect(x, y + i, 1, 1);
  if (!E) for (let i = 0; i < TILE; i++) if (noise(c, r, i + 120) < .45) gctx.fillRect(x + TILE - 1, y + i, 1, 1);
  // rounded outside corners
  if (!N && !W) gctx.fillRect(x, y, 2, 1), gctx.fillRect(x, y, 1, 2);
  if (!N && !E) gctx.fillRect(x + TILE - 2, y, 2, 1), gctx.fillRect(x + TILE - 1, y, 1, 2);
  if (!S && !W) gctx.fillRect(x, y + TILE - 1, 2, 1), gctx.fillRect(x, y + TILE - 2, 1, 2);
  if (!S && !E) gctx.fillRect(x + TILE - 2, y + TILE - 1, 2, 1), gctx.fillRect(x + TILE - 1, y + TILE - 2, 1, 2);

  gctx.fillStyle = EARTH;
  if (!N) for (let i = 1; i < TILE - 1; i++) if (noise(c, r, i + 160) < .30) gctx.fillRect(x + i, y - 1, 1, 1);
  if (!S) for (let i = 1; i < TILE - 1; i++) if (noise(c, r, i + 200) < .30) gctx.fillRect(x + i, y + TILE, 1, 1);
  if (!W) for (let i = 1; i < TILE - 1; i++) if (noise(c, r, i + 240) < .30) gctx.fillRect(x - 1, y + i, 1, 1);
  if (!E) for (let i = 1; i < TILE - 1; i++) if (noise(c, r, i + 280) < .30) gctx.fillRect(x + TILE, y + i, 1, 1);

  // a sprinkling of grit so big yards don't read as flat colour
  gctx.fillStyle = '#d0825b';
  for (let i = 0; i < 3; i++) {
    const n = noise(c, r, i + 320);
    if (n < .55) gctx.fillRect(x + 2 + ((n * 97) % 12 | 0), y + 3 + ((n * 53) % 11 | 0), 1, 1);
  }
}

export function repaintGround() {
  gctx.fillStyle = GRASS;
  gctx.fillRect(0, 0, ground.width, ground.height);
  for (let r = 0; r < world.h; r++)
    for (let c = 0; c < world.w; c++)
      if (isDirt(c, r)) paintEarth(c, r);
  for (const [k] of world.plots) {
    const [c, r] = k.split(',').map(Number);
    drawTile(gctx, plotTile(c, r), c * TILE, r * TILE);
  }
  world.groundDirty = false;
}

/* ---------------------------------------------------------- fences ----- */
function drawFence(ctx, c, r) {
  const x = c * TILE, y = r * TILE;
  const W = isFence(c - 1, r), E = isFence(c + 1, r);
  const N = isFence(c, r - 1), S = isFence(c, r + 1);
  const h = W || E, v = N || S;
  if (h && v) {
    const cell = E && S ? EX.cornTL : W && S ? EX.cornTR : E && N ? EX.cornBL : EX.cornBR;
    if (E) drawExtra(ctx, EX.fenceH, x, y, 3, 0, TILE, TILE);
    if (W) drawExtra(ctx, EX.fenceH, x, y, 0, 0, 12, TILE);
    drawExtra(ctx, cell, x, y);
    return;
  }
  if (h) drawExtra(ctx, EX.fenceH, x, y, W ? 0 : 3, 0, E ? TILE : 12, TILE);
  else if (v) drawExtra(ctx, EX.fenceV, x, y, 0, N ? 0 : 2, TILE, S ? TILE : 14);
  else drawExtra(ctx, EX.fenceH, x, y, 3, 0, 12, TILE);
}

/* ------------------------------------------------------------ barn ----- */
const BARN_FACADE_A = [90, 91, 92];        // hayloft band with the three crosses
const BARN_FACADE_B = [114, 127, 116];     // planks either side of the door
const BARN_ROOF = [[93, 94, 95], [105, 106, 107], [117, 118, 119], [129, 130, 131]];

function drawBarn(ctx) {
  const { col, row } = world.barn;
  BARN_FACADE_A.forEach((t, i) => drawTile(ctx, t, (col + i) * TILE, (row + 3) * TILE));
  BARN_FACADE_B.forEach((t, i) => drawTile(ctx, t, (col + i) * TILE, (row + 4) * TILE));
  BARN_ROOF.forEach((rowTiles, j) =>
    rowTiles.forEach((t, i) => drawTile(ctx, t, (col + i) * TILE, (row + j) * TILE)));
}

/* ----------------------------------------------------------- scene ----- */
export function draw(ctx, game, now) {
  const p = game.player;
  camera.x = Math.max(0, Math.min(world.pxW - VIEW_W, Math.round(p.x + 8 - VIEW_W / 2)));
  camera.y = Math.max(0, Math.min(world.pxH - VIEW_H, Math.round(p.y + 8 - VIEW_H / 2)));

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = GRASS;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  drawScene(ctx, game, now);
  ctx.restore();
}

/** The whole farm in world coordinates; `draw` just points a camera at it. */
export function drawScene(ctx, game, now, showPlayer = true) {
  if (world.groundDirty) repaintGround();
  const p = game.player;
  ctx.drawImage(ground, 0, 0);

  // growing crops sit flat on their plot
  for (const [k, plot] of world.plots) {
    if (!plot.crop) continue;
    const [c, r] = k.split(',').map(Number);
    drawTile(ctx, cropTile(plot.crop, now), c * TILE, r * TILE);
  }
  for (const it of game.drops) drawTile(ctx, it.tile, it.x, it.y);

  /* everything with height gets sorted back-to-front by its base line */
  const layer = [];
  for (const [tile, x, y] of world.decor)
    layer.push({ y: y + TILE, f: () => tile === -1 ? drawExtra(ctx, EX.flower, x, y) : drawTile(ctx, tile, x, y) });
  for (const k of world.fence) {
    const [c, r] = k.split(',').map(Number);
    layer.push({ y: r * TILE + 13, f: () => drawFence(ctx, c, r) });
  }
  for (const s of world.singles)
    layer.push({ y: s.row * TILE + TILE, f: () => drawTile(ctx, s.tile, s.col * TILE, s.row * TILE) });
  for (const t of world.troughs) {
    const full = t.meals > 0;
    const l = t.wooden ? (full ? T.troughWoodFullL : T.troughWoodL) : (full ? T.troughMetalFullL : T.troughMetalL);
    const rt = t.wooden ? (full ? T.troughWoodFullR : T.troughWoodR) : (full ? T.troughMetalFullR : T.troughMetalR);
    layer.push({ y: t.row * TILE + TILE, f: () => {
      drawTile(ctx, l, t.col * TILE, t.row * TILE);
      drawTile(ctx, rt, (t.col + 1) * TILE, t.row * TILE);
      if (full) pips(ctx, t.col * TILE + 3, t.row * TILE - 4, t.meals);
    } });
  }
  layer.push({ y: (world.barn.row + 5) * TILE, f: () => drawBarn(ctx) });
  for (const a of game.animals)
    layer.push({ y: a.y + TILE, f: () => {
      drawTile(ctx, a.tile, Math.round(a.x), Math.round(a.y));
      if (a.hungry) bubble(ctx, Math.round(a.x) + 5, Math.round(a.y) - 7, '#f4c95d');
    } });
  if (showPlayer) layer.push({ y: p.y + TILE, f: () => drawPlayer(ctx, game, now) });

  layer.sort((a, b) => a.y - b.y);
  for (const e of layer) e.f();

  if (showPlayer && game.aim) highlight(ctx, game.aim);
}

function drawPlayer(ctx, game, now) {
  const p = game.player;
  const x = Math.round(p.x), y = Math.round(p.y);
  const bob = p.moving ? Math.sin(now / 90) * 0.9 : 0;
  drawTile(ctx, T.player, x, y + (bob < -0.3 ? -1 : 0));
  const held = game.heldTile();
  if (held >= 0) {
    const dx = p.face === 'left' ? -7 : p.face === 'right' ? 7 : 4;
    const dy = p.face === 'up' ? -5 : 3;
    ctx.save();
    ctx.globalAlpha = .95;
    drawTile(ctx, held, x + dx, y + dy, 11, 11);
    ctx.restore();
  }
}

function highlight(ctx, { c, r, ok }) {
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = ok ? '#ffffffcc' : '#ff6a6acc';
  ctx.strokeRect(c * TILE + .5, r * TILE + .5, TILE - 1, TILE - 1);
  ctx.restore();
}

/** Little dots over a trough showing how many meals are left in it. */
function pips(ctx, x, y, n) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = '#3f2631';
    ctx.fillRect(x + i * 5, y, 4, 4);
    ctx.fillStyle = '#f4c95d';
    ctx.fillRect(x + i * 5 + 1, y + 1, 2, 2);
  }
}

function bubble(ctx, x, y, colour) {
  ctx.fillStyle = '#3f2631';
  ctx.fillRect(x - 1, y - 1, 7, 8);
  ctx.fillStyle = colour;
  ctx.fillRect(x + 2, y, 2, 4);
  ctx.fillRect(x + 2, y + 5, 2, 2);
}
