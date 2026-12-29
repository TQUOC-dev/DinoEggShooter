import { W, R, D, ROW_H, CANNON, DANGER_Y, BASKET_Y, EMPTY, STONE, GOLD, isColor, cellX } from './engine/hex-grid.js';
import { stepProjectile, computeAimRay } from './engine/physics.js';
import { Campaign, Endless } from './modes/campaign.js';

// Logic trận đấu (không phụ thuộc DOM) để dễ kiểm thử tự động.
export class Game {
  constructor({ mode, level, config, profile, rng, on, save }) {
    this.mode = mode;
    this.level = level || null;
    this.config = config;
    this.profile = profile;
    this.rng = rng || Math.random;
    this.on = on || (() => {});
    this.saveHook = save || (() => {});
    this.cannon = config.cannons.find((c) => c.id === profile.cannons.equipped) || config.cannons[0];
    this.impl = mode === 'endless' ? Endless : Campaign;
    this.score = 0; this.combo = 0; this.bestCombo = 0;
    this.falling = []; this.proj = null; this.armed = null;
    this.laserShots = 0; this.freezeShots = 0; this.freezeTime = 0;
    this.misses = 0; this.runCoins = 0; this.time = 0; this.shotsMade = 0;
    this.angle = Math.PI / 2; this.state = 'aim';
    this.endTimer = 0; this.endKind = null; this.dropAnim = 0; this.result = null;
    this.lastFallCount = 0;
    this.impl.init(this);
    this.cur = this.pickColor();
    this.next = this.pickColor();
  }

  emit(type, data) { this.on(type, data || {}); }
  coloredLeft() { return this.grid.coloredCount(); }

  pickColor() {
    const present = [...this.grid.colorsPresent()];
    if (!present.length) return 0;
    return present[Math.floor(this.rng() * present.length)];
  }
  refreshQueue() {
    const present = this.grid.colorsPresent();
    if (!present.has(this.cur)) this.cur = this.pickColor();
    if (!present.has(this.next)) this.next = this.pickColor();
  }

  swap() {
    if (this.state !== 'aim') return false;
    [this.cur, this.next] = [this.next, this.cur];
    this.emit('swap');
    return true;
  }

  get minAngle() { return (this.config.physics.minAngleDeg * Math.PI) / 180; }
  clampAngle(a) { return Math.max(this.minAngle, Math.min(Math.PI - this.minAngle, a)); }

  getAim() {
    const aimMult = this.cannon.aimMult;
    const laser = this.laserShots > 0;
    return computeAimRay(this.grid, this.angle, {
      maxLen: laser ? 2200 : this.config.physics.aimBaseLength * aimMult,
      maxBounces: laser ? 3 : 99,
    });
  }

  shoot(angle) {
    if (this.state !== 'aim') return false;
    if (angle !== undefined) this.angle = this.clampAngle(angle);
    const speed = this.config.physics.projectileSpeed * this.cannon.speedMult;
    const type = this.armed || 'normal';
    this.proj = {
      x: CANNON.x, y: CANNON.y,
      vx: Math.cos(this.angle) * speed, vy: -Math.sin(this.angle) * speed,
      type, color: type === 'normal' ? this.cur : -1,
    };
    if (this.armed) { this.profile.items[this.armed] = Math.max(0, (this.profile.items[this.armed] || 0) - 1); this.armed = null; this.saveHook(); }
    if (this.laserShots > 0) this.laserShots--;
    this.cur = this.next;
    this.next = this.pickColor();
    this.shotsMade++;
    this.impl.onShoot(this);
    this.state = 'flying';
    this.emit('shoot', { cannon: this.cannon.id });
    return true;
  }

  activatePowerup(id) {
    if (this.state !== 'aim') return { ok: false, reason: 'busy' };
    const p = this.config.powerups.find((x) => x.id === id);
    if (!p) return { ok: false, reason: 'unknown' };
    const items = this.profile.items;
    if ((id === 'bomb' || id === 'rainbow') && this.armed === id) { this.armed = null; this.emit('click'); return { ok: true, armed: null }; }
    if (!(items[id] > 0)) {
      if (this.profile.coins < p.price) return { ok: false, reason: 'coins' };
      this.profile.coins -= p.price;
      items[id] = (items[id] || 0) + 1;
      this.emit('buy', { id });
    }
    const pp = this.config.powerupParams;
    if (id === 'bomb' || id === 'rainbow') {
      this.armed = id;
    } else {
      items[id]--;
      if (id === 'laser') { this.laserShots += pp.laserShots; this.emit('laser'); }
      if (id === 'freeze') {
        if (this.mode === 'campaign') this.freezeShots += pp.freezeShots; else this.freezeTime += pp.freezeSeconds;
        this.emit('freeze');
      }
    }
    this.saveHook();
    this.emit('powerup', { id });
    return { ok: true };
  }

  update(dt) {
    if (this.state === 'won' || this.state === 'lost') return;
    this.time += dt;
    if (this.freezeTime > 0) this.freezeTime = Math.max(0, this.freezeTime - dt);
    this.impl.update(this, dt);
    if (this.dropAnim > 0) {
      const s = Math.min(this.dropAnim, this.config.physics.dropAnimSpeed * dt);
      this.grid.offsetY += s; this.dropAnim -= s;
    }
    if (this.proj) {
      const res = stepProjectile(this.proj, dt, this.grid);
      for (let i = 0; i < res.bounced; i++) this.emit('bounce');
      if (res.land) this.land();
    }
    this.updateFalling(dt);
    if ((this.state === 'aim' || this.state === 'flying') && this.grid.lowestBottom() >= DANGER_Y) this.startEnding('lost');
    if (this.state === 'ending' && !this.falling.length && !this.proj) {
      this.endTimer += dt;
      if (this.endTimer > 0.7) this.finish(this.endKind);
    }
  }

  land() {
    const p = this.proj; this.proj = null;
    const g = this.grid;
    const cell = g.snap(p.x, p.y);
    let popped = [];
    if (p.type === 'bomb') {
      const radius = this.config.powerupParams.bombSteps * D + 0.5;
      popped = g.withinRadius(cell.r, cell.c, radius);
      this.emit('bomb', { x: g.cellPos(cell.r, cell.c).x, y: g.cellPos(cell.r, cell.c).y });
    } else if (p.type === 'rainbow') {
      g.set(cell.r, cell.c, 9);
      const seen = new Set();
      const groups = [];
      for (const [nr, nc] of g.neighbors(cell.r, cell.c)) {
        const v = g.get(nr, nc);
        if (!isColor(v) || seen.has(nr * 100 + nc)) continue;
        const cl = g.cluster(nr, nc);
        cl.forEach(([a, b]) => seen.add(a * 100 + b));
        groups.push(cl);
      }
      for (const cl of groups) if (cl.length + 1 >= 3) popped.push(...cl);
      if (popped.length) popped.push([cell.r, cell.c]);
      else {
        const cnt = {};
        for (const [nr, nc] of g.neighbors(cell.r, cell.c)) { const v = g.get(nr, nc); if (isColor(v)) cnt[v] = (cnt[v] || 0) + 1; }
        const keys = Object.keys(cnt);
        let col = keys.length ? +keys.sort((a, b) => cnt[b] - cnt[a])[0] : this.pickColor();
        g.set(cell.r, cell.c, col);
      }
    } else {
      g.set(cell.r, cell.c, p.color);
      const cl = g.cluster(cell.r, cell.c);
      if (cl.length >= 3) popped = cl;
    }
    this.emit('land', { r: cell.r, c: cell.c });
    let popCount = 0;
    if (popped.length) {
      // trứng vàng kề bên cũng nổ
      const set = new Set(popped.map(([r, c]) => r * 100 + c));
      for (const [r, c] of [...popped]) {
        for (const [nr, nc] of g.neighbors(r, c)) {
          if (g.get(nr, nc) === GOLD && !set.has(nr * 100 + nc)) { set.add(nr * 100 + nc); popped.push([nr, nc]); }
        }
      }
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      const items = [];
      for (const [r, c] of popped) {
        const v = g.get(r, c);
        const pos = g.cellPos(r, c);
        items.push({ x: pos.x, y: pos.y, v });
        g.rows[r].cells[c] = EMPTY;
        if (v === GOLD) this.addGold(pos.x, pos.y);
      }
      popCount = popped.length;
      const mult = 1 + 0.25 * (this.combo - 1);
      let pts = popCount * 10 + (p.type === 'normal' ? Math.max(0, popCount - 3) * 10 : 0);
      pts = Math.round(pts * mult);
      this.score += pts;
      this.emit('pop', { count: popCount, combo: this.combo, points: pts, items });
    } else {
      this.combo = 0;
    }
    const fl = g.floating();
    this.lastFallCount = fl.length;
    if (fl.length) this.detach(fl);
    g.trim();
    this.impl.afterShot(this, popCount);
    this.afterResolve();
  }

  detach(list) {
    const g = this.grid;
    for (const [r, c] of list) {
      const v = g.get(r, c);
      const pos = g.cellPos(r, c);
      g.rows[r].cells[c] = EMPTY;
      this.falling.push({ x: pos.x, y: pos.y, vx: (this.rng() - 0.5) * 70, vy: -40 - this.rng() * 60, v });
    }
    if (list.length) this.emit('fall', { count: list.length });
  }

  addGold(x, y) {
    const n = this.config.economy.goldEggCoins;
    this.runCoins += n;
    this.emit('gold', { x, y, coins: n });
  }

  updateFalling(dt) {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.vy += 1500 * dt;
      f.y += f.vy * dt; f.x += f.vx * dt;
      if (f.x < R) { f.x = R; f.vx = Math.abs(f.vx); } else if (f.x > W - R) { f.x = W - R; f.vx = -Math.abs(f.vx); }
      if (f.y >= BASKET_Y) {
        const zone = Math.min(4, Math.floor((f.x / W) * 5));
        const base = [100, 250, 500, 250, 100][zone];
        const pts = Math.round(base * this.cannon.dropScoreMult);
        this.score += pts;
        if (f.v === GOLD) this.addGold(f.x, BASKET_Y - 20);
        this.emit('basket', { x: f.x, y: BASKET_Y - 10, points: pts });
        this.falling.splice(i, 1);
      }
    }
  }

  afterResolve() {
    if (this.state === 'ending') return;
    this.refreshQueue();
    const end = this.impl.checkEnd(this);
    if (end) { this.startEnding(end); return; }
    this.state = 'aim';
  }

  startEnding(kind) {
    if (this.state === 'ending' || this.state === 'won' || this.state === 'lost') return;
    this.state = 'ending';
    this.endKind = kind;
    this.endTimer = 0;
    if (kind === 'lost') this.proj = null;
    if (kind === 'won') {
      const rest = [];
      this.grid.rows.forEach((row, r) => row.cells.forEach((v, c) => { if (v !== EMPTY) rest.push([r, c]); }));
      this.detach(rest);
    }
  }

  finish(kind) {
    const won = kind === 'won';
    this.result = this.impl.result(this, won);
    const prof = this.profile;
    prof.coins += this.result.coins;
    if (this.mode === 'campaign' && won) {
      const id = this.level.id;
      prof.progress.stars[id] = Math.max(prof.progress.stars[id] || 0, this.result.stars);
      prof.progress.unlocked = Math.max(prof.progress.unlocked, id + 1);
    }
    if (this.mode === 'endless' && this.score > (prof.endlessHigh || 0)) prof.endlessHigh = this.score;
    this.state = won ? 'won' : 'lost';
    this.saveHook();
    this.emit(won ? 'win' : 'lose', this.result);
  }

  // Kết thúc chế độ vô tận thủ công (nút Thoát) – vẫn nhận xu theo điểm.
  quitEndless() {
    if (this.mode === 'endless' && this.state !== 'lost' && this.state !== 'won') this.finish('lost');
  }
}
