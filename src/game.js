import {
  TILE, WALK_SPEED, DAY_MS, TROUGH_MEALS, START_COINS,
  T, CROPS, CROP_KEYS, GOODS, LIVESTOCK, PEN_NAME,
} from './config.js';
import {
  world, till, clearPlot, plant, plotAt, reap, isRipe,
  troughAt, atBarnDoor, canTill, boxFree,
} from './world.js';
import { updateAnimals, newDay, spawnAnimal, penOf, penCapacity, penPopulation } from './animals.js';

/** Hotbar: two tools, one slot per seed, then feed.  Keys 1-9. */
export const SLOTS = [
  { type: 'tool', id: 'hoe', tile: T.hoe, name: '锄刀' },
  { type: 'tool', id: 'scythe', tile: T.scythe, name: '镰刀' },
  ...CROP_KEYS.map(k => ({ type: 'seed', kind: k, tile: CROPS[k].bag, name: CROPS[k].name + '种子' })),
  { type: 'good', kind: 'feed', tile: GOODS.feed.tile, name: '饲料' },
];

export function createGame() {
  const game = {
    player: {
      x: world.spawn.col * TILE, y: world.spawn.row * TILE,
      face: 'down', moving: false,
    },
    slot: 0,
    coins: START_COINS,
    seeds: Object.fromEntries(CROP_KEYS.map(k => [k, 0])),
    produce: Object.fromEntries(CROP_KEYS.map(k => [k, 0])),
    goods: { feed: 2, milk: 0, wool: 0, egg: 0 },
    animals: [],
    drops: [],
    day: 1,
    dayStart: 0,
    aim: null,
    toasts: [],
    onChange: () => {},
  };
  game.seeds.carrot = 6;
  game.seeds.wheat = 6;

  game.toast = msg => {
    game.toasts.push(msg);
    if (game.onToast) game.onToast(msg);   // no `?.` — keeps old WeChat X5 kernels happy
  };
  game.heldTile = () => {
    const s = SLOTS[game.slot];
    if (s.type === 'seed') return game.seeds[s.kind] > 0 ? s.tile : -1;
    if (s.type === 'good') return game.goods[s.kind] > 0 ? s.tile : -1;
    return s.tile;
  };
  return game;
}

const FACE_DELTA = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export function facingTile(game) {
  const p = game.player;
  const [dx, dy] = FACE_DELTA[p.face];
  return { c: Math.floor((p.x + 8) / TILE) + dx, r: Math.floor((p.y + 10) / TILE) + dy };
}

export function standingTile(game) {
  const p = game.player;
  return { c: Math.floor((p.x + 8) / TILE), r: Math.floor((p.y + 11) / TILE) };
}

/* ---------------------------------------------------------- movement --- */
export function update(game, dt, now, input) {
  const p = game.player;
  let vx = 0, vy = 0;
  if (input.left) vx -= 1;
  if (input.right) vx += 1;
  if (input.up) vy -= 1;
  if (input.down) vy += 1;
  p.moving = !!(vx || vy);
  if (p.moving) {
    if (vy < 0 && !vx) p.face = 'up';
    else if (vy > 0 && !vx) p.face = 'down';
    else if (vx < 0) p.face = 'left';
    else if (vx > 0) p.face = 'right';
    const len = Math.hypot(vx, vy) || 1;
    const step = WALK_SPEED * dt;
    const nx = p.x + (vx / len) * step, ny = p.y + (vy / len) * step;
    if (boxFree(nx + 3, p.y + 9, 10, 6)) p.x = nx;
    if (boxFree(p.x + 3, ny + 9, 10, 6)) p.y = ny;
  }

  // Walking over ripe veg with the scythe in hand reaps it automatically.
  if (SLOTS[game.slot].id === 'scythe') {
    const { c, r } = standingTile(game);
    const kind = reap(c, r, now);
    if (kind) {
      game.produce[kind]++;
      game.toast(`收割了 ${CROPS[kind].name} ×1`);
      game.onChange();
    }
  }

  // pick drops up by walking into them
  for (let i = game.drops.length - 1; i >= 0; i--) {
    const d = game.drops[i];
    if (Math.abs(d.x - p.x) < 11 && Math.abs(d.y - p.y) < 11) {
      game.goods[d.kind]++;
      game.drops.splice(i, 1);
      game.toast(`捡到${GOODS[d.kind].name} ×1`);
      game.onChange();
    }
  }

  updateAnimals(game, dt, now);

  const dayNow = 1 + Math.floor(now / DAY_MS);
  if (dayNow !== game.day) {
    game.day = dayNow;
    newDay(game);
    game.toast(`第 ${game.day} 天 — 牲畜饿了，去添饲料吧`);
    game.onChange();
  }

  // targeting reticle
  const f = facingTile(game);
  const s = SLOTS[game.slot];
  let ok = false;
  if (s.type === 'tool' && s.id === 'hoe') ok = !!plotAt(f.c, f.r) || canTill(f.c, f.r);
  else if (s.type === 'seed') ok = !!plotAt(f.c, f.r) && !plotAt(f.c, f.r).crop && game.seeds[s.kind] > 0;
  else if (s.type === 'good') ok = !!troughAt(f.c, f.r) && game.goods.feed > 0;
  else if (s.id === 'scythe') { const pl = plotAt(f.c, f.r); ok = !!(pl && pl.crop && isRipe(pl.crop, now)); }
  game.aim = { c: f.c, r: f.r, ok };
}

/* ------------------------------------------------------------ action --- */
export function useTool(game, now) {
  const s = SLOTS[game.slot];
  const { c, r } = facingTile(game);
  const p = game.player;

  if (s.type === 'tool' && s.id === 'hoe') {
    const existing = plotAt(c, r);
    if (existing) {
      if (existing.crop) return game.toast('这块田里还长着东西');
      clearPlot(c, r);
      return game.toast('铲平了一块田');
    }
    // the farmer's facing decides the run direction when it could go either way
    const prefer = p.face === 'left' || p.face === 'right' ? 'h' : 'v';
    if (!till(c, r, prefer)) return game.toast('这里开不了田');
    return;
  }

  if (s.id === 'scythe') {
    const kind = reap(c, r, now);
    if (!kind) return game.toast('拿着镰刀走过成熟的作物就会自动收割');
    game.produce[kind]++;
    game.toast(`收割了 ${CROPS[kind].name} ×1`);
    return game.onChange();
  }

  if (s.type === 'seed') {
    if (game.seeds[s.kind] <= 0) return game.toast(`没有${CROPS[s.kind].name}种子了`);
    const plot = plotAt(c, r);
    if (!plot) return game.toast('得先用锄刀开一块田');
    if (plot.crop) return game.toast('这块田已经种上了');
    plant(c, r, s.kind, now);
    game.seeds[s.kind]--;
    game.toast(`种下 ${CROPS[s.kind].name}（每 15 秒长一个阶段）`);
    return game.onChange();
  }

  if (s.type === 'good' && s.kind === 'feed') {
    const t = troughAt(c, r) || troughAt(standingTile(game).c, standingTile(game).r);
    if (!t) return game.toast('走到饲料槽旁边，对着它按空格');
    if (t.meals >= TROUGH_MEALS) return game.toast('这个槽已经是满的');
    const useWheat = game.goods.feed <= 0 && game.produce.wheat > 0;
    if (game.goods.feed <= 0 && !useWheat) return game.toast('没有饲料了（可以用小麦，或去商店买）');
    if (useWheat) game.produce.wheat--; else game.goods.feed--;
    t.meals = TROUGH_MEALS;
    game.toast(`饲料槽装满了，可供 ${TROUGH_MEALS} 次进食`);
    return game.onChange();
  }
}

export function canOpenShop(game) {
  const { c, r } = standingTile(game);
  return atBarnDoor(c, r) || atBarnDoor(c, r - 1);
}

/* -------------------------------------------------------------- shop --- */
export function buySeed(game, kind, n = 1) {
  const cost = CROPS[kind].seed * n;
  if (game.coins < cost) return false;
  game.coins -= cost; game.seeds[kind] += n;
  game.onChange();
  return true;
}

export function buyFeed(game, n = 1) {
  const cost = GOODS.feed.price * n;
  if (game.coins < cost) return false;
  game.coins -= cost; game.goods.feed += n;
  game.onChange();
  return true;
}

export function buyAnimal(game, kind, now) {
  const info = LIVESTOCK[kind];
  const pen = penOf(kind);
  if (penPopulation(game, pen) >= penCapacity(pen)) {
    game.toast(`${PEN_NAME[pen]}满了`);
    return false;
  }
  if (game.coins < info.price) return false;
  if (!spawnAnimal(game, kind, now)) { game.toast('圈里没地方了'); return false; }
  game.coins -= info.price;
  game.toast(`${info.name}进圈了 — 记得每天喂一次饲料`);
  game.onChange();
  return true;
}

export function sellAll(game) {
  let total = 0;
  for (const k of CROP_KEYS) { total += game.produce[k] * CROPS[k].sell; game.produce[k] = 0; }
  for (const k of ['milk', 'wool', 'egg']) { total += game.goods[k] * GOODS[k].sell; game.goods[k] = 0; }
  game.coins += total;
  game.onChange();
  return total;
}
