import { TILE } from './config.js';

// resolved against this module so any page under the project can load the game
const SHEET = new URL('../assets/Tilemap/tilemap_packed.png', import.meta.url).href;
const EXTRAS = new URL('../assets/extras.png', import.meta.url).href;

export const sheet = { img: null, cols: 12 };
export const extras = { img: null };

/** extras.png cells, 16x16 unless noted. */
export const EX = {
  fenceH: [0, 0],     // rail across the tile, post at its left edge
  fenceV: [16, 0],    // rail down the tile, post at its top edge
  cornTL: [0, 16], cornTR: [16, 16], cornBL: [32, 16], cornBR: [48, 16],
  flower: [64, 0],
};

function load(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('无法载入 ' + src));
    i.src = src;
  });
}

export async function loadAssets() {
  [sheet.img, extras.img] = await Promise.all([load(SHEET), load(EXTRAS)]);
}

/** Source rect of tile `id` inside the packed tilesheet. */
export function src(id) {
  return [(id % sheet.cols) * TILE, ((id / sheet.cols) | 0) * TILE, TILE, TILE];
}

export function drawTile(ctx, id, x, y, w = TILE, h = TILE) {
  const [sx, sy, sw, sh] = src(id);
  ctx.drawImage(sheet.img, sx, sy, sw, sh, x, y, w, h);
}

/** Draw part of a tile — used to stop fence rails at a corner post. */
export function drawTileClipped(ctx, id, x, y, cx0, cy0, cx1, cy1) {
  const [sx, sy] = src(id);
  const w = cx1 - cx0, h = cy1 - cy0;
  if (w <= 0 || h <= 0) return;
  ctx.drawImage(sheet.img, sx + cx0, sy + cy0, w, h, x + cx0, y + cy0, w, h);
}

export function drawExtra(ctx, cell, x, y, cx0 = 0, cy0 = 0, cx1 = TILE, cy1 = TILE) {
  const w = cx1 - cx0, h = cy1 - cy0;
  if (w <= 0 || h <= 0) return;
  ctx.drawImage(extras.img, cell[0] + cx0, cell[1] + cy0, w, h, x + cx0, y + cy0, w, h);
}

/** A standalone <canvas> showing one tile — for hotbar slots and shop rows. */
export function tileIcon(id, size = 32) {
  const c = document.createElement('canvas');
  c.width = c.height = TILE;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  drawTile(g, id, 0, 0);
  c.style.width = c.style.height = size + 'px';
  return c;
}
