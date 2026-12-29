import { W, CANNON } from '../engine/hex-grid.js';
import { Game } from '../game.js';

export class Battle {
  constructor(app) {
    this.app = app;
    this.game = null; this.paused = false; this.running = false; this.dragging = false;
    this.last = 0; this.cache = {};
    const s = app.screens.game;
    this.canvas = s.querySelector('#game-canvas');
    this.hud = {
      score: s.querySelector('#hud-score'), title: s.querySelector('#hud-title'), coins: s.querySelector('#hud-coins'),
      pause: s.querySelector('#hud-pause'), dock: s.querySelector('#dock'),
    };
    this.bindPointer();
    this.hud.pause.onclick = () => this.pause();
    this.hud.dock.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-pu]'); if (b) this.usePowerup(b.dataset.pu);
    });
    this.tick = this.tick.bind(this);
  }

  start(mode, level) {
    const app = this.app;
    this.mode = mode; this.level = level;
    this.game = new Game({
      mode, level, config: app.config, profile: app.Storage.profile,
      on: (t, d) => this.onEvent(t, d), save: () => app.Storage.save(),
    });
    app.renderer.particles.items.length = 0;
    this.paused = false; this.dragging = false;
    this.buildDock();
    this.hud.title.textContent = mode === 'endless' ? 'Vô Tận' : `Màn ${level.id}`;
    this.cache = {};
    app.show('game');
    this.running = true; this.last = performance.now();
    this.updateHud(true);
    requestAnimationFrame(this.tick);
  }

  stop() { this.running = false; }

  buildDock() {
    const dock = this.hud.dock; dock.innerHTML = '';
    for (const p of this.app.config.powerups) {
      const b = this.app.el('button', 'pu'); b.dataset.pu = p.id; b.title = p.name;
      b.innerHTML = `<span class="ic">${p.icon}</span><span class="cnt" data-cnt="${p.id}">0</span>`;
      dock.appendChild(b);
    }
  }

  usePowerup(id) {
    if (!this.game || this.paused) return;
    const r = this.game.activatePowerup(id);
    if (!r.ok) {
      if (r.reason === 'coins') this.app.toast('Không đủ xu để mua!');
      return;
    }
    this.updateHud(true);
  }

  onEvent(type, d) {
    const app = this.app;
    app.sound.play(type, d);
    app.renderer.handle(type, d);
    if (type === 'win' || type === 'lose') setTimeout(() => this.showResult(d), 450);
  }

  tick(ts) {
    if (!this.running) return;
    const dt = Math.min(0.033, (ts - this.last) / 1000 || 0.016);
    this.last = ts;
    if (this.game) {
      if (!this.paused) this.game.update(dt);
      this.app.renderer.render(this.game, { showAim: !this.paused }, this.paused ? 0 : dt);
      this.updateHud(false);
    }
    requestAnimationFrame(this.tick);
  }

  updateHud(force) {
    const g = this.game, c = this.cache;
    const sc = String(g.score);
    if (force || c.score !== sc) { this.hud.score.textContent = sc; c.score = sc; }
    const co = String(this.app.Storage.profile.coins + g.runCoins);
    if (force || c.coins !== co) { this.hud.coins.textContent = co; c.coins = co; }
    for (const p of this.app.config.powerups) {
      const n = this.app.Storage.profile.items[p.id] || 0;
      const key = 'pu' + p.id + n + (g.armed === p.id) + (g.laserShots > 0 && p.id === 'laser') + (g.state === 'aim');
      if (force || c[p.id] !== key) {
        c[p.id] = key;
        const b = this.hud.dock.querySelector(`button[data-pu="${p.id}"]`);
        const cnt = b.querySelector('.cnt');
        cnt.textContent = n > 0 ? String(n) : `${p.price}`;
        cnt.classList.toggle('buy', n <= 0);
        b.classList.toggle('on', g.armed === p.id || (p.id === 'laser' && g.laserShots > 0));
        b.disabled = g.state !== 'aim';
      }
    }
  }

  toLogical(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * 704 };
  }

  aimTo(p) {
    const g = this.game; if (!g) return;
    const dy = CANNON.y - p.y;
    if (dy < 8) return;
    g.angle = g.clampAngle(Math.atan2(dy, p.x - CANNON.x));
  }

  bindPointer() {
    const cv = this.canvas;
    cv.addEventListener('pointerdown', (e) => {
      if (!this.game || this.paused) return;
      e.preventDefault();
      this.app.sound.unlock();
      const p = this.toLogical(e);
      if (Math.hypot(p.x - 96, p.y - (CANNON.y + 14)) < 34) { this.game.swap(); return; }
      this.dragging = true;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      this.aimTo(p);
    });
    cv.addEventListener('pointermove', (e) => {
      if (!this.game || this.paused) return;
      if (this.dragging || e.pointerType === 'mouse') { e.preventDefault(); this.aimTo(this.toLogical(e)); }
    });
    const up = (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      if (!this.game || this.paused) return;
      const p = this.toLogical(e);
      if (CANNON.y - p.y >= 24) { this.aimTo(p); this.game.shoot(); }
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', () => { this.dragging = false; });
    cv.addEventListener('contextmenu', (e) => { e.preventDefault(); if (this.game && !this.paused) this.game.swap(); });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && this.running && this.game && !this.paused) { e.preventDefault(); this.game.swap(); }
    });
  }

  pause() {
    if (!this.game || this.paused || this.game.state === 'won' || this.game.state === 'lost') return;
    this.paused = true;
    const app = this.app; const box = app.el('div', 'modal-box');
    box.innerHTML = `<h2>Tạm dừng</h2>
      <div class="row"><button class="btn primary" data-a="resume">Tiếp tục</button></div>
      <div class="row"><button class="btn" data-a="restart">Chơi lại</button>
      <button class="btn" data-a="sfx">${app.Storage.profile.settings.sfx ? '🔊 Âm thanh: Bật' : '🔇 Âm thanh: Tắt'}</button></div>
      <div class="row"><button class="btn" data-a="music">${app.Storage.profile.settings.music ? '🎵 Nhạc: Bật' : '🎵 Nhạc: Tắt'}</button>
      <button class="btn ghost" data-a="quit">${this.mode === 'endless' ? 'Kết thúc & nhận xu' : 'Thoát ra menu'}</button></div>`;
    box.onclick = (e) => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'resume') { app.closeModal(); this.paused = false; this.last = performance.now(); }
      else if (a === 'restart') { app.closeModal(); this.start(this.mode, this.level); }
      else if (a === 'sfx') { app.toggleSetting('sfx'); e.target.textContent = app.Storage.profile.settings.sfx ? '🔊 Âm thanh: Bật' : '🔇 Âm thanh: Tắt'; }
      else if (a === 'music') { app.toggleSetting('music'); e.target.textContent = app.Storage.profile.settings.music ? '🎵 Nhạc: Bật' : '🎵 Nhạc: Tắt'; }
      else if (a === 'quit') {
        app.closeModal();
        if (this.mode === 'endless') { this.paused = false; this.game.quitEndless(); }
        else { this.stop(); app.show('menu'); }
      }
    };
    app.showModal(box);
  }

  showResult(r) {
    const app = this.app; const box = app.el('div', 'modal-box result');
    const next = this.mode === 'campaign' ? app.levels.find((l) => l.id === this.level.id + 1) : null;
    let html;
    if (r.mode === 'campaign' && r.won) {
      html = `<h2>🎉 Hoàn thành màn ${r.levelId}!</h2><div class="stars">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</div>
        <p>Điểm: <b>${r.score}</b> · Combo cao nhất: <b>x${r.bestCombo}</b> · Lượt dư: <b>${r.shotsLeft}</b></p>
        <p class="coins">+${r.coins} Xu ${r.goldCoins ? `(gồm ${r.goldCoins} Xu từ trứng vàng)` : ''}</p>`;
    } else if (r.mode === 'campaign') {
      html = `<h2>😢 Thất bại</h2><p>Điểm: <b>${r.score}</b></p>${r.coins ? `<p class="coins">+${r.coins} Xu từ trứng vàng</p>` : ''}`;
    } else {
      html = `<h2>${r.newHigh ? '🏆 Kỷ lục mới!' : 'Kết thúc'}</h2><p>Điểm: <b>${r.score}</b> · Combo: <b>x${r.bestCombo}</b></p>
        <p>Kỷ lục: <b>${app.Storage.profile.endlessHigh}</b></p><p class="coins">+${r.coins} Xu</p>`;
    }
    html += '<div class="row">';
    if (next && r.won) html += '<button class="btn primary" data-a="next">Màn tiếp ▶</button>';
    html += '<button class="btn" data-a="again">Chơi lại</button><button class="btn ghost" data-a="menu">Menu</button></div>';
    box.innerHTML = html;
    box.onclick = (e) => {
      const a = e.target.dataset.a; if (!a) return;
      app.closeModal();
      if (a === 'next') this.start('campaign', next);
      else if (a === 'again') this.start(this.mode, this.level);
      else { this.stop(); app.show(this.mode === 'campaign' ? 'levels' : 'menu'); }
    };
    app.showModal(box);
  }
}
