import { CROPS, CROP_KEYS, GOODS, LIVESTOCK, PEN_NAME, DAY_MS, TROUGH_MEALS } from './config.js';
import { tileIcon } from './assets.js';
import { SLOTS, buySeed, buyFeed, buyAnimal, sellAll } from './game.js';
import { penOf, penCapacity, penPopulation } from './animals.js';

const $ = s => document.querySelector(s);

export function initUI(game) {
  const bar = $('#hotbar');
  bar.innerHTML = '';
  SLOTS.forEach((s, i) => {
    const el = document.createElement('div');
    el.className = 'slot';
    el.dataset.i = i;
    el.innerHTML = `<span class="key">${i + 1}</span>`;
    el.appendChild(tileIcon(s.tile, 34));
    const qty = document.createElement('span'); qty.className = 'qty'; el.appendChild(qty);
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = s.name; el.appendChild(nm);
    el.onclick = () => { game.slot = i; refresh(game); };
    bar.appendChild(el);
  });

  for (const b of document.querySelectorAll('.modal .close')) {
    b.onclick = () => { $('#shop').classList.add('hidden'); $('#help').classList.add('hidden'); };
  }
  for (const b of document.querySelectorAll('.tabs button')) {
    b.onclick = () => {
      document.querySelectorAll('.tabs button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      renderShop(game, b.dataset.tab);
    };
  }

  game.onChange = () => refresh(game);
  game.onToast = msg => {
    const t = document.createElement('div');
    t.textContent = msg;
    $('#toast').appendChild(t);
    setTimeout(() => t.remove(), 2200);
  };
  refresh(game);
}

export function refresh(game) {
  $('#coins').textContent = game.coins;
  document.querySelectorAll('.slot').forEach(el => {
    const i = +el.dataset.i, s = SLOTS[i];
    el.classList.toggle('on', i === game.slot);
    const q = el.querySelector('.qty');
    q.textContent = s.type === 'seed' ? (game.seeds[s.kind] || '')
      : s.type === 'good' ? (game.goods[s.kind] || '') : '';
  });
  if (!$('#shop').classList.contains('hidden')) {
    renderShop(game, document.querySelector('.tabs button.on').dataset.tab);
  }
}

export function tick(game, now) {
  $('#day').textContent = `第 ${game.day} 天`;
  const f = (now % DAY_MS) / DAY_MS;
  const mins = Math.floor(f * 18 * 60) + 6 * 60;         // a day runs 06:00 -> 24:00
  $('#time').textContent =
    String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
}

/* -------------------------------------------------------------- shop --- */
export function openShop(game) {
  $('#shop').classList.remove('hidden');
  renderShop(game, document.querySelector('.tabs button.on').dataset.tab);
}
export const shopOpen = () => !$('#shop').classList.contains('hidden');
export const anyModalOpen = () => shopOpen() || !$('#help').classList.contains('hidden');
export function closeModals() {
  $('#shop').classList.add('hidden');
  $('#help').classList.add('hidden');
}
export function toggleHelp() { $('#help').classList.toggle('hidden'); }

function row(icon, title, sub, btnLabel, enabled, onClick) {
  const el = document.createElement('div');
  el.className = 'row';
  el.appendChild(tileIcon(icon, 32));
  const g = document.createElement('div');
  g.className = 'grow';
  g.innerHTML = `<div>${title}</div><div class="sub">${sub}</div>`;
  el.appendChild(g);
  if (btnLabel) {
    const b = document.createElement('button');
    b.className = 'buy'; b.textContent = btnLabel; b.disabled = !enabled;
    b.onclick = onClick;
    el.appendChild(b);
  }
  return el;
}

function renderShop(game, tab) {
  const list = $('#shop-list');
  list.innerHTML = '';
  if (tab === 'seeds') {
    for (const k of CROP_KEYS) {
      const c = CROPS[k];
      list.appendChild(row(c.bag, `${c.name}种子`,
        `${c.seed} 金 / 包 · 成熟卖 ${c.sell} 金 · 手上 ${game.seeds[k]}`,
        '买 1', game.coins >= c.seed, () => { buySeed(game, k); }));
    }
  } else if (tab === 'animals') {
    for (const [k, a] of Object.entries(LIVESTOCK)) {
      const pen = penOf(k);
      list.appendChild(row(a.tile, a.name,
        `${a.price} 金 · 住${PEN_NAME[pen]}（${penPopulation(game, pen)}/${penCapacity(pen)}）· 每天吃一次饲料，产${GOODS[a.yields].name}`,
        '买下', game.coins >= a.price, () => { buyAnimal(game, k, performance.now()); }));
    }
  } else if (tab === 'supply') {
    list.appendChild(row(GOODS.feed.tile, '饲料',
      `${GOODS.feed.price} 金 / 份 · 一份装满一个槽，可供 ${TROUGH_MEALS} 次进食 · 手上 ${game.goods.feed}`,
      '买 1', game.coins >= GOODS.feed.price, () => { buyFeed(game); }));
    list.appendChild(row(CROPS.wheat.item, '小麦也能当饲料',
      `收获的小麦可以直接倒进槽里 · 手上 ${game.produce.wheat}`, '', false, null));
  } else {
    let total = 0;
    for (const k of CROP_KEYS) {
      const n = game.produce[k];
      if (!n) continue;
      total += n * CROPS[k].sell;
      list.appendChild(row(CROPS[k].item, `${CROPS[k].name} ×${n}`, `${CROPS[k].sell} 金 / 个`, '', false, null));
    }
    for (const k of ['milk', 'wool', 'egg']) {
      const n = game.goods[k];
      if (!n) continue;
      total += n * GOODS[k].sell;
      list.appendChild(row(GOODS[k].tile, `${GOODS[k].name} ×${n}`, `${GOODS[k].sell} 金 / 个`, '', false, null));
    }
    if (!total) {
      list.appendChild(row(CROPS.carrot.item, '还没有可卖的东西', '种点菜，或者养点牲畜', '', false, null));
    } else {
      list.appendChild(row(GOODS.milk.tile, `全部卖掉`, `合计 ${total} 金`, '成交',
        true, () => { const g = sellAll(game); game.toast(`卖出，进账 ${g} 金`); }));
    }
  }
}
