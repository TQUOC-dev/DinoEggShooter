import { W, R, TOP, ROW_H, HIT_DIST, CANNON, EMPTY, cellX } from './hex-grid.js';

export function hitsGrid(grid, x, y) {
  const r0 = Math.round((y - TOP - grid.offsetY - R) / ROW_H);
  const lim = HIT_DIST * HIT_DIST;
  const a = Math.max(0, r0 - 1), b = Math.min(grid.rows.length - 1, r0 + 1);
  for (let r = a; r <= b; r++) {
    const row = grid.rows[r];
    const ry = grid.rowY(r);
    for (let c = 0; c < row.cells.length; c++) {
      if (row.cells[c] === EMPTY) continue;
      const dx = cellX(row.parity, c) - x, dy = ry - y;
      if (dx * dx + dy * dy < lim) return true;
    }
  }
  return false;
}

export const atCeiling = (grid, y) => y - R <= TOP + grid.offsetY;

// Di chuyển đạn với bước nhỏ (<=5px). Trả về 'land' khi chạm trứng/trần, và danh sách số lần nảy tường.
export function stepProjectile(p, dt, grid) {
  const dist = Math.hypot(p.vx, p.vy) * dt;
  const n = Math.max(1, Math.ceil(dist / 5));
  const sdt = dt / n;
  let bounced = 0;
  for (let i = 0; i < n; i++) {
    p.x += p.vx * sdt;
    p.y += p.vy * sdt;
    if (p.x < R) { p.x = R + (R - p.x); p.vx = Math.abs(p.vx); bounced++; }
    else if (p.x > W - R) { p.x = (W - R) - (p.x - (W - R)); p.vx = -Math.abs(p.vx); bounced++; }
    if (atCeiling(grid, p.y) || hitsGrid(grid, p.x, p.y)) return { land: true, bounced };
  }
  return { land: false, bounced };
}

// Tia ngắm: phản xạ tường chính xác. angle: góc toán học (PI/2 = thẳng đứng).
export function computeAimRay(grid, angle, { maxLen = 380, maxBounces = 99 } = {}) {
  let x = CANNON.x, y = CANNON.y;
  let dx = Math.cos(angle), dy = -Math.sin(angle);
  const pts = [{ x, y }];
  let total = 0, bounces = 0, hit = false;
  const step = 4;
  while (total < maxLen) {
    x += dx * step; y += dy * step; total += step;
    if (x < R) { x = R + (R - x); dx = Math.abs(dx); bounces++; pts.push({ x: R, y }); if (bounces > maxBounces) break; }
    else if (x > W - R) { x = (W - R) - (x - (W - R)); dx = -Math.abs(dx); bounces++; pts.push({ x: W - R, y }); if (bounces > maxBounces) break; }
    if (atCeiling(grid, y) || hitsGrid(grid, x, y)) { hit = true; break; }
  }
  pts.push({ x, y });
  const land = hit ? grid.snap(x, y) : null;
  return { points: pts, land, hit, bounces };
}
