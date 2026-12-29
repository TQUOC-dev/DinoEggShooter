import { renderShop } from './shop-ui.js';
import { openUpdateModal } from './update-modal.js';
import { renderCannonPreview } from '../engine/sprite-cache.js';

// Dựng các màn hình (DOM nhẹ) và gắn sự kiện.
export function buildScreens(app) {
  const stage = app.stage;
  const mk = (id, html) => { const d = app.el('div', 'screen hidden'); d.id = 'screen-' + id; d.innerHTML = html; stage.insertBefore(d, stage.querySelector('#modal')); app.screens[id] = d; return d; };

  const menu = mk('menu', `
    <div class="topbar"><div class="pill">🪙 <b class="coin-val">0</b></div><div class="grow"></div>
      <button class="icon" id="m-sfx">🔊</button><button class="icon" id="m-music">🎵</button></div>
    <div class="logo"><div class="egg-logo">🥚</div><h1>BẮN TRỨNG<br>KHỦNG LONG</h1><p>Dino Egg Shooter</p><p class="byline">By TQuoc123</p></div>
    <canvas id="menu-cannon" class="menu-cannon"></canvas>
    <div class="menu-btns">
      <button class="btn big primary" data-go="levels">▶ Chơi Vượt Màn</button>
      <button class="btn big" data-go="endless">♾ Sinh Tồn Vô Tận</button>
      <button class="btn big" data-go="shop">🛒 Cửa Hàng & Đại Bác</button>
      <button class="btn" data-go="update">⟳ Cập Nhật OTA</button>
    </div>
    <div class="ver" id="menu-ver"></div>`);
  menu.addEventListener('click', (e) => {
    const go = e.target.dataset && e.target.dataset.go;
    app.sound.unlock();
    if (e.target.id === 'm-sfx') { app.toggleSetting('sfx'); app.syncSettingsIcons(); return; }
    if (e.target.id === 'm-music') { app.toggleSetting('music'); app.syncSettingsIcons(); return; }
    if (!go) return;
    app.sound.play('click');
    if (go === 'levels') app.show('levels');
    else if (go === 'shop') app.show('shop');
    else if (go === 'endless') app.battle.start('endless', null);
    else if (go === 'update') openUpdateModal(app);
  });

  const levels = mk('levels', `
    <div class="topbar"><button class="icon" data-back>◀</button><h2 class="ttl">Chọn Màn</h2><div class="grow"></div><div class="pill">🪙 <b class="coin-val">0</b></div></div>
    <div class="level-grid" id="level-grid"></div>`);
  levels.addEventListener('click', (e) => {
    if (e.target.closest('[data-back]')) { app.sound.play('click'); app.show('menu'); return; }
    const b = e.target.closest('button[data-lv]');
    if (!b || b.disabled) return;
    app.sound.unlock(); app.sound.play('click');
    app.battle.start('campaign', app.levels.find((l) => l.id === +b.dataset.lv));
  });

  const shop = mk('shop', `
    <div class="topbar"><button class="icon" data-back>◀</button><h2 class="ttl">Cửa Hàng</h2><div class="grow"></div><div class="pill">🪙 <b class="coin-val">0</b></div></div>
    <div id="shop-root"></div>`);
  shop.addEventListener('click', (e) => { if (e.target.closest('[data-back]')) { app.sound.play('click'); app.show('menu'); } });

  mk('game', `
    <canvas id="game-canvas" width="396" height="704"></canvas>
    <div class="hud-top"><button class="icon" id="hud-pause">⏸</button>
      <div class="hud-score">ĐIỂM<b id="hud-score">0</b></div><div class="hud-title" id="hud-title"></div>
      <div class="pill">🪙 <b id="hud-coins">0</b></div></div>
    <div class="dock" id="dock"></div>`);
}

export function refreshScreen(app, name) {
  const prof = app.Storage.profile;
  if (name === 'menu') {
    app.syncSettingsIcons();
    const cv = app.screens.menu.querySelector('#menu-cannon');
    renderCannonPreview(cv, prof.cannons.equipped);
    const info = app.ota.info(app.otaVersion);
    app.screens.menu.querySelector('#menu-ver').textContent = `v${info.apkVersionName} · nội dung ${info.activeOta}`;
  } else if (name === 'levels') {
    const grid = app.screens.levels.querySelector('#level-grid');
    grid.innerHTML = '';
    for (const lv of app.levels) {
      const locked = lv.id > prof.progress.unlocked;
      const st = prof.progress.stars[lv.id] || 0;
      const b = app.el('button', 'lv' + (locked ? ' locked' : ''));
      b.dataset.lv = lv.id; b.disabled = locked;
      b.innerHTML = locked ? `<span class="n">🔒</span>` : `<span class="n">${lv.id}</span><span class="s">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span>`;
      grid.appendChild(b);
    }
  } else if (name === 'shop') {
    renderShop(app, app.screens.shop.querySelector('#shop-root'));
  }
}
