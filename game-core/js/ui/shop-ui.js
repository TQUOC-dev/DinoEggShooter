import { renderCannonPreview } from '../engine/sprite-cache.js';

export function renderShop(app, root, tab = 'items') {
  const { config, Storage } = app;
  const prof = Storage.profile;
  root.innerHTML = '';
  const head = app.el('div', 'shop-tabs');
  head.innerHTML = `<button class="tab ${tab === 'items' ? 'on' : ''}" data-t="items">Vật Phẩm Bổ Trợ</button><button class="tab ${tab === 'cannons' ? 'on' : ''}" data-t="cannons">Kho Đại Bác</button>`;
  head.onclick = (e) => { const t = e.target.dataset.t; if (t) { app.sound.play('click'); renderShop(app, root, t); } };
  root.appendChild(head);
  const list = app.el('div', 'shop-list');
  root.appendChild(list);

  if (tab === 'items') {
    for (const p of config.powerups) {
      const row = app.el('div', 'shop-row');
      row.innerHTML = `<div class="ico">${p.icon}</div><div class="info"><b>${p.name}</b><span>${p.desc}</span><em>Đang có: ${prof.items[p.id] || 0}</em></div>
        <button class="btn small primary" data-buy="${p.id}">${p.price} Xu</button>`;
      list.appendChild(row);
    }
    list.onclick = (e) => {
      const id = e.target.dataset.buy; if (!id) return;
      const p = config.powerups.find((x) => x.id === id);
      if (prof.coins < p.price) { app.toast('Không đủ xu!'); return; }
      prof.coins -= p.price; prof.items[id] = (prof.items[id] || 0) + 1;
      Storage.save(); app.sound.play('buy'); app.refreshCoins(); renderShop(app, root, 'items');
    };
  } else {
    for (const c of config.cannons) {
      const owned = prof.cannons.owned.includes(c.id);
      const eq = prof.cannons.equipped === c.id;
      const row = app.el('div', 'shop-row');
      const badges = [];
      if (c.speedMult !== 1) badges.push(`Tốc độ ${c.speedMult > 1 ? '+' : ''}${Math.round((c.speedMult - 1) * 100)}%`);
      if (c.aimMult !== 1) badges.push(`Tia ngắm +${Math.round((c.aimMult - 1) * 100)}%`);
      if (c.dropScoreMult !== 1) badges.push(`Điểm rơi +${Math.round((c.dropScoreMult - 1) * 100)}%`);
      if (c.coinMult !== 1) badges.push(`Xu +${Math.round((c.coinMult - 1) * 100)}%`);
      let btn;
      if (eq) btn = '<button class="btn small" disabled>Đang dùng</button>';
      else if (owned) btn = `<button class="btn small primary" data-equip="${c.id}">Trang bị</button>`;
      else btn = `<button class="btn small primary" data-buyc="${c.id}">${c.price} Xu</button>`;
      row.innerHTML = `<canvas class="prev" data-id="${c.id}"></canvas><div class="info"><b>${c.name}</b><span>${c.desc}</span><em>${badges.join(' · ') || 'Cân bằng'}</em></div>${btn}`;
      list.appendChild(row);
    }
    list.querySelectorAll('canvas.prev').forEach((cv) => renderCannonPreview(cv, cv.dataset.id));
    list.onclick = (e) => {
      const buy = e.target.dataset.buyc, eqid = e.target.dataset.equip;
      if (buy) {
        const c = config.cannons.find((x) => x.id === buy);
        if (prof.coins < c.price) { app.toast('Không đủ xu!'); return; }
        prof.coins -= c.price; prof.cannons.owned.push(c.id); prof.cannons.equipped = c.id;
        Storage.save(); app.sound.play('buy'); app.refreshCoins(); renderShop(app, root, 'cannons');
      } else if (eqid) {
        prof.cannons.equipped = eqid; Storage.save(); app.sound.play('click'); renderShop(app, root, 'cannons');
      }
    };
  }
}
