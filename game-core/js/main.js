import { Storage } from './platform/storage.js';
import { Ota } from './platform/ota-client.js';
import { SoundEngine } from './audio/sound-engine.js';
import { Renderer } from './engine/renderer.js';
import { buildScreens, refreshScreen } from './ui/screens.js';
import { Battle } from './ui/battle.js';

const app = {
  Storage, ota: Ota, screens: {}, current: null, config: null, levels: [], otaVersion: 0,
  sound: new SoundEngine(),
  el(tag, cls) { const e = document.createElement(tag); if (cls) e.className = cls; return e; },
  h(s) { return s; },
  show(name) {
    for (const k of Object.keys(this.screens)) this.screens[k].classList.toggle('hidden', k !== name);
    this.current = name;
    refreshScreen(this, name);
    this.refreshCoins();
    if (name !== 'game' && this.battle) this.battle.stop();
  },
  refreshCoins() {
    const v = String(this.Storage.profile.coins);
    document.querySelectorAll('.coin-val').forEach((e) => { e.textContent = v; });
  },
  showModal(node) {
    const m = document.getElementById('modal'); m.innerHTML = ''; m.appendChild(node); m.classList.remove('hidden');
  },
  closeModal() { const m = document.getElementById('modal'); m.classList.add('hidden'); m.innerHTML = ''; },
  toast(msg) {
    const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('show'), 1800);
  },
  toggleSetting(k) {
    const s = this.Storage.profile.settings; s[k] = !s[k]; this.Storage.save();
    if (k === 'sfx') this.sound.setSfx(s.sfx); else this.sound.setMusic(s.music);
  },
  syncSettingsIcons() {
    const s = this.Storage.profile.settings;
    const a = document.getElementById('m-sfx'), b = document.getElementById('m-music');
    if (a) a.textContent = s.sfx ? '🔊' : '🔇';
    if (b) b.style.opacity = s.music ? '1' : '0.4';
  },
  back() {
    // Trả về true nếu đã xử lý nút Back (Android).
    if (!document.getElementById('modal').classList.contains('hidden')) { this.closeModal(); if (this.battle && this.battle.paused) this.battle.paused = false; return true; }
    if (this.current === 'game') { this.battle.pause(); return true; }
    if (this.current === 'levels' || this.current === 'shop') { this.show('menu'); return true; }
    return false;
  },
};

function fit() {
  const stage = document.getElementById('stage');
  const s = Math.min(window.innerWidth / 396, window.innerHeight / 704);
  stage.style.transform = `translate(-50%,-50%) scale(${s})`;
  if (app.renderer) app.renderer.resize(s);
}

async function loadJson(path) {
  const r = await fetch(path, { cache: 'no-store' });
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return r.json();
}

async function boot() {
  app.stage = document.getElementById('stage');
  const [config, lv, ver] = await Promise.all([loadJson('data/game-config.json'), loadJson('data/levels.json'), loadJson('data/version.json')]);
  app.config = config; app.levels = lv.levels; app.otaVersion = ver.otaVersion;
  Storage.init(config);
  const s = Storage.profile.settings;
  app.sound.sfxOn = s.sfx; app.sound.musicOn = s.music;
  buildScreens(app);
  app.renderer = new Renderer(app.screens.game.querySelector('#game-canvas'));
  app.battle = new Battle(app);
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  document.addEventListener('pointerdown', () => app.sound.unlock(), { once: true });
  app.show('menu');
  window.__onAndroidBack = () => app.back();
  window.__dinoApp = app;
  Ota.markBootSuccess();
  const sp = document.getElementById('splash'); sp.classList.add('gone'); setTimeout(() => sp.remove(), 400);
  // Đường tắt qua URL (dùng cho Studio/kiểm thử): #level=3 | #endless | #shop | #levels
  const hash = location.hash.slice(1);
  if (hash.startsWith('level=')) { const l = app.levels.find((x) => x.id === +hash.slice(6)); if (l) app.battle.start('campaign', l); }
  else if (hash === 'endless') app.battle.start('endless', null);
  else if (hash === 'shop' || hash === 'levels') app.show(hash);
  // Lệnh từ Dino Egg Studio (khung giả lập) – chỉ nhận từ cùng origin.
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || typeof e.data !== 'object') return;
    const d = e.data, p = Storage.profile;
    if (d.type === '__STUDIO_ADD_COINS') { p.coins += d.amount || 1000; Storage.save(); app.refreshCoins(); }
    else if (d.type === '__STUDIO_UNLOCK_ALL') { p.progress.unlocked = app.levels.length + 1; Storage.save(); refreshScreen(app, app.current); }
    else if (d.type === '__STUDIO_PLAY_LEVEL') { const l = app.levels.find((x) => x.id === d.id); if (l) app.battle.start('campaign', l); }
    else if (d.type === '__STUDIO_RELOAD_DATA') location.reload();
    else if (d.type === '__STUDIO_RESET_SAVE') { Storage.reset(); app.show('menu'); }
  });
}

boot().catch((err) => {
  console.error(err);
  const sp = document.getElementById('splash');
  if (sp) sp.querySelector('p').textContent = 'Lỗi khởi động: ' + err.message;
});
