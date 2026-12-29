import { HexGrid, ROW_H, DANGER_Y, EMPTY, STONE, GOLD, isColor } from '../engine/hex-grid.js';

export const Campaign = {
  id: 'campaign',
  init(g) {
    g.grid = HexGrid.fromLevel(g.level.rows);
    g.shotsLeft = g.level.shotsLimit;
    g.dropEvery = g.level.dropEveryShots || 4;
  },
  onShoot(g) { g.shotsLeft--; },
  afterShot(g, popCount) {
    if (popCount > 0) g.misses = 0; else g.misses++;
    if (g.freezeShots > 0) { g.freezeShots--; return; }
    if (g.misses >= g.dropEvery) {
      g.misses = 0;
      g.dropAnim += ROW_H;
      g.emit('drop', {});
    }
  },
  update() {},
  checkEnd(g) {
    if (g.coloredLeft() === 0) return 'won';
    if (g.shotsLeft <= 0) return 'lost';
    return null;
  },
  result(g, won) {
    const lv = g.level, eco = g.config.economy;
    const th = lv.starScores || [0, 0, 0];
    let stars = 0;
    if (won) { stars = 1; if (g.score >= th[1]) stars = 2; if (g.score >= th[2]) stars = 3; }
    let coins = g.runCoins;
    let bonus = 0;
    if (won) {
      bonus = (lv.baseRewardCoins || 30) + stars * eco.starCoinBonus + Math.floor(g.score / eco.scorePerCoin)
        + g.bestCombo * eco.comboCoinBonus + Math.max(0, g.shotsLeft) * eco.shotLeftCoin;
      bonus = Math.floor(bonus * g.cannon.coinMult);
      coins += bonus;
    }
    return { mode: 'campaign', won, stars, score: g.score, coins, bonus, goldCoins: g.runCoins, bestCombo: g.bestCombo, shotsLeft: g.shotsLeft, levelId: lv.id };
  },
};

function randColor(g, n) { return Math.floor(g.rng() * n); }

export function makeEndlessRow(g, ncols, nColors) {
  const cells = [];
  let prev = randColor(g, nColors);
  for (let c = 0; c < ncols; c++) {
    let v = g.rng() < 0.45 ? prev : randColor(g, nColors);
    if (g.time > 60 && g.rng() < 0.04) v = STONE;
    else if (g.rng() < 0.03) v = GOLD;
    cells.push(v);
    if (isColor(v)) prev = v;
  }
  return cells;
}

export const Endless = {
  id: 'endless',
  palette(g) { return Math.min(6, 4 + Math.floor(g.time / 60)); },
  init(g) {
    g.grid = new HexGrid();
    const n = g.config.endless.startRows;
    for (let i = 0; i < n; i++) {
      g.grid.ensureRow(i);
      const row = g.grid.rows[i];
      row.cells = makeEndlessRow(g, row.cells.length, 4);
    }
    g.shotsLeft = Infinity;
  },
  onShoot() {},
  speed(g) {
    const e = g.config.endless;
    return e.startSpeed * (1 + e.speedGrow * Math.floor(g.time / e.speedGrowEvery));
  },
  afterShot(g) {
    if (g.lastFallCount >= 6) g.grid.offsetY = Math.max(0, g.grid.offsetY - ROW_H * 0.6);
  },
  update(g, dt) {
    if (g.state !== 'aim' && g.state !== 'flying') return;
    if (g.freezeTime > 0) return;
    g.grid.offsetY += this.speed(g) * dt;
    if (g.grid.offsetY >= ROW_H) {
      g.grid.offsetY -= ROW_H;
      const parity = 1 - g.grid.rows[0].parity;
      g.grid.prependRow(makeEndlessRow(g, parity === 0 ? 11 : 10, this.palette(g)));
      g.emit('scroll', {});
    }
  },
  checkEnd() { return null; },
  result(g) {
    const eco = g.config.economy;
    let coins = Math.floor(g.score / eco.endlessScorePerCoin);
    if (g.score >= 5000) coins += 20;
    if (g.score >= 10000) coins += 40;
    coins = Math.floor(coins * g.cannon.coinMult) + g.runCoins;
    const high = g.score > (g.profile.endlessHigh || 0);
    return { mode: 'endless', won: false, stars: 0, score: g.score, coins, bonus: coins - g.runCoins, goldCoins: g.runCoins, bestCombo: g.bestCombo, newHigh: high, time: g.time };
  },
};

export { DANGER_Y, EMPTY };
