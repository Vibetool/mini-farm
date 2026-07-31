export const TILE = 16;

/** Growth: a seed goes in at stage 0 and advances one stage every 15 s. */
export const GROW_MS = 15_000;
/** One in-game day — 24 minutes. Livestock get hungry once per day. */
export const DAY_MS = 24 * 60_000;
/** A brimming trough feeds five mouths before it runs dry. */
export const TROUGH_MEALS = 5;

export const WALK_SPEED = 62;      // px per second
export const START_COINS = 140;

/* ------------------------------------------------------------- tiles --- */
/** Tilled earth, the dark variant.  The pack draws plots as rounded strips:
 *  a lone plot is a circle, joined plots become a bar with rounded ends. */
export const SOIL = {
  singleH: 51, singleV: 1,          // a plot on its own is a rounded blob
  vTop: 13, vMid: 25, vBot: 37,
  hLeft: 48, hMid: 49, hRight: 50,  // a run gets rounded caps at both ends
};

export const T = {
  hoe: 87,            // the blade-like tool that cuts new plots
  scythe: 88,         // walk over ripe veg with this and it reaps itself
  feed: 96,           // bale of feed
  cow: 121, sheep: 120, chicken: 122,
  milk: 123, wool: 125, egg: 124,
  troughMetalL: 100, troughMetalR: 101,   // empty
  troughMetalFullL: 112, troughMetalFullR: 113,
  troughWoodL: 98, troughWoodR: 99,       // empty
  troughWoodFullL: 110, troughWoodFullR: 111,
  player: 109,
};

export const CROPS = {
  carrot:  { name: '胡萝卜', stages: [4, 5, 6],    item: 8,  bag: 9,  seed: 6,  sell: 15 },
  turnip:  { name: '紫萝卜', stages: [16, 17, 18], item: 20, bag: 21, seed: 8,  sell: 20 },
  corn:    { name: '玉米',   stages: [28, 29, 30], item: 32, bag: 33, seed: 11, sell: 27 },
  tomato:  { name: '番茄',   stages: [40, 41, 42], item: 44, bag: 45, seed: 10, sell: 24 },
  cabbage: { name: '卷心菜', stages: [52, 53, 54], item: 56, bag: 57, seed: 7,  sell: 17 },
  wheat:   { name: '小麦',   stages: [64, 65, 66], item: 68, bag: 69, seed: 5,  sell: 12 },
};
export const CROP_KEYS = Object.keys(CROPS);
/** The last stage is ripe. */
export const RIPE = CROPS.carrot.stages.length - 1;

/** The farm has two pens: the small one by the barn, and the big square one. */
export const LIVESTOCK = {
  cow:     { name: '奶牛', tile: T.cow,     price: 120, pen: 'cow',   yields: 'milk' },
  sheep:   { name: '绵羊', tile: T.sheep,   price: 90,  pen: 'sheep', yields: 'wool' },
  chicken: { name: '母鸡', tile: T.chicken, price: 45,  pen: 'sheep', yields: 'egg'  },
};
export const PEN_NAME = { cow: '牛圈', sheep: '羊圈' };

export const GOODS = {
  milk: { name: '牛奶', tile: T.milk, sell: 55 },
  wool: { name: '羊毛', tile: T.wool, sell: 40 },
  egg:  { name: '鸡蛋', tile: T.egg,  sell: 22 },
  feed: { name: '饲料', tile: T.feed, sell: 4, price: 12 },
};
