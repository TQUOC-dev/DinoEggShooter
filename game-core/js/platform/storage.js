// Lưu trữ bền vững kép: file native Android (player_save.json + .bak) + localStorage.
const KEY = 'dino_egg_save_v1';

const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
const clone = (o) => JSON.parse(JSON.stringify(o));

function merge(def, src) {
  const out = clone(def);
  if (!isObj(src)) return out;
  for (const k of Object.keys(src)) {
    if (isObj(def[k]) && isObj(src[k])) out[k] = merge(def[k], src[k]);
    else out[k] = src[k];
  }
  return out;
}

export function defaultProfile(config) {
  const items = {};
  for (const p of config.powerups) items[p.id] = 1;
  return {
    v: 1,
    updatedAt: 0,
    coins: config.economy.startCoins,
    items,
    cannons: { owned: ['wooden'], equipped: 'wooden' },
    progress: { unlocked: 1, stars: {} },
    endlessHigh: 0,
    settings: { sfx: true, music: true },
    ota: { serverUrl: '' },
    claimedGrants: [],
  };
}

function readNative() {
  try {
    if (window.DinoNative && window.DinoNative.loadSave) {
      const s = window.DinoNative.loadSave();
      if (s) return JSON.parse(s);
    }
  } catch (e) { /* ignore */ }
  return null;
}
function readLocal() {
  try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
}

export const Storage = {
  profile: null,
  config: null,

  init(config) {
    this.config = config;
    const a = readNative(), b = readLocal();
    let src = null;
    if (a && b) src = (a.updatedAt || 0) >= (b.updatedAt || 0) ? a : b;
    else src = a || b;
    const p = merge(defaultProfile(config), src);
    if (!p.cannons.owned.includes('wooden')) p.cannons.owned.push('wooden');
    if (!p.cannons.owned.includes(p.cannons.equipped)) p.cannons.equipped = 'wooden';
    for (const pu of config.powerups) if (typeof p.items[pu.id] !== 'number') p.items[pu.id] = 0;
    if (!Array.isArray(p.claimedGrants)) p.claimedGrants = [];
    let granted = false;
    for (const g of (config.economy.grants || [])) {
      if (g && g.id && !p.claimedGrants.includes(g.id)) {
        if (typeof g.setCoins === 'number') p.coins = g.setCoins;
        if (typeof g.minCoins === 'number' && p.coins < g.minCoins) p.coins = g.minCoins;
        if (typeof g.addCoins === 'number') p.coins += g.addCoins;
        p.claimedGrants.push(g.id);
        granted = true;
      }
    }
    if (granted) p.updatedAt = Date.now();
    this.profile = p;
    this.persist();
    return p;
  },

  save() { this.profile.updatedAt = Date.now(); this.persist(); },

  persist() {
    const json = JSON.stringify(this.profile);
    try { localStorage.setItem(KEY, json); } catch (e) { /* ignore */ }
    try { if (window.DinoNative && window.DinoNative.writeSave) window.DinoNative.writeSave(json); } catch (e) { /* ignore */ }
  },

  reset() {
    const keepOta = this.profile && this.profile.ota;
    this.profile = defaultProfile(this.config);
    if (keepOta) this.profile.ota = keepOta;
    this.save();
    return this.profile;
  },
};
