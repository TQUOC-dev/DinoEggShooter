// Lưới lục giác (tổ ong) cho game bắn trứng. Hàng chẵn: 11 cột, hàng lẻ: 10 cột.
export const W = 396, H = 704, R = 18, D = 36;
export const ROW_H = 31.177;
export const TOP = 56;
export const CANNON = { x: 198, y: 590 };
export const DANGER_Y = CANNON.y - 58;
export const BASKET_Y = 640;
export const HIT_DIST = D * 0.86;
export const EMPTY = -1, STONE = 7, GOLD = 8;
export const isColor = (v) => v >= 0 && v <= 5;

export const cols = (parity) => (parity === 0 ? 11 : 10);
export const cellX = (parity, c) => (parity === 0 ? c * D + R : c * D + D);

export function charToCell(ch) {
  if (ch >= '0' && ch <= '5') return ch.charCodeAt(0) - 48;
  if (ch === 'S') return STONE;
  if (ch === 'G') return GOLD;
  return EMPTY;
}
export function cellToChar(v) {
  if (v >= 0 && v <= 5) return String(v);
  if (v === STONE) return 'S';
  if (v === GOLD) return 'G';
  return '.';
}

export class HexGrid {
  constructor() {
    this.rows = [];
    this.offsetY = 0;
  }

  static fromLevel(lines) {
    const g = new HexGrid();
    lines.forEach((line, i) => {
      const parity = i % 2;
      const cells = [];
      for (let c = 0; c < cols(parity); c++) cells.push(charToCell(line[c] || '.'));
      g.rows.push({ parity, cells });
    });
    return g;
  }

  toLines() {
    return this.rows.map((r) => r.cells.map(cellToChar).join(''));
  }

  rowY(r) { return TOP + this.offsetY + R + r * ROW_H; }
  cellPos(r, c) { return { x: cellX(this.rows[r].parity, c), y: this.rowY(r) }; }

  ensureRow(r) {
    while (this.rows.length <= r) {
      const last = this.rows[this.rows.length - 1];
      const parity = last ? 1 - last.parity : 0;
      this.rows.push({ parity, cells: new Array(cols(parity)).fill(EMPTY) });
    }
  }

  prependRow(cells) {
    const parity = this.rows.length ? 1 - this.rows[0].parity : 0;
    const arr = cells && cells.length === cols(parity) ? cells : new Array(cols(parity)).fill(EMPTY);
    this.rows.unshift({ parity, cells: arr });
    return parity;
  }

  get(r, c) {
    const row = this.rows[r];
    if (!row || c < 0 || c >= row.cells.length) return EMPTY;
    return row.cells[c];
  }
  set(r, c, v) { this.ensureRow(r); this.rows[r].cells[c] = v; }

  trim() {
    while (this.rows.length > 1) {
      const last = this.rows[this.rows.length - 1];
      if (last.cells.some((v) => v !== EMPTY)) break;
      this.rows.pop();
    }
  }

  neighbors(r, c) {
    const row = this.rows[r];
    const out = [];
    const n = row.cells.length;
    if (c > 0) out.push([r, c - 1]);
    if (c < n - 1) out.push([r, c + 1]);
    const x = cellX(row.parity, c);
    for (const dr of [-1, 1]) {
      const rr = r + dr;
      if (rr < 0 || rr >= this.rows.length) continue;
      const q = this.rows[rr].parity;
      const base = cellX(q, 0);
      for (const dx of [-R, R]) {
        const cc = Math.round((x + dx - base) / D);
        if (cc >= 0 && cc < cols(q)) out.push([rr, cc]);
      }
    }
    return out;
  }

  // Ô trống gần (x,y) nhất để đạn bám vào.
  snap(x, y) {
    const r0 = Math.round((y - TOP - this.offsetY - R) / ROW_H);
    let best = null, bd = Infinity;
    for (let r = Math.max(0, r0 - 1); r <= Math.max(0, r0) + 1; r++) {
      this.ensureRow(r);
      const row = this.rows[r];
      for (let c = 0; c < row.cells.length; c++) {
        if (row.cells[c] !== EMPTY) continue;
        const dx = cellX(row.parity, c) - x, dy = this.rowY(r) - y;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = { r, c }; }
      }
    }
    return best;
  }

  cluster(r, c) {
    const color = this.get(r, c);
    if (!isColor(color)) return [];
    const seen = new Set([r * 100 + c]);
    const out = [[r, c]];
    for (let i = 0; i < out.length; i++) {
      const [cr, cc] = out[i];
      for (const [nr, nc] of this.neighbors(cr, cc)) {
        const k = nr * 100 + nc;
        if (seen.has(k) || this.get(nr, nc) !== color) continue;
        seen.add(k);
        out.push([nr, nc]);
      }
    }
    return out;
  }

  // Các trứng không còn bám trần (BFS từ hàng 0).
  floating() {
    const seen = new Set();
    const queue = [];
    if (!this.rows.length) return [];
    this.rows[0].cells.forEach((v, c) => { if (v !== EMPTY) { seen.add(c); queue.push([0, c]); } });
    for (let i = 0; i < queue.length; i++) {
      const [r, c] = queue[i];
      for (const [nr, nc] of this.neighbors(r, c)) {
        const k = nr * 100 + nc;
        if (seen.has(k) || this.get(nr, nc) === EMPTY) continue;
        seen.add(k);
        queue.push([nr, nc]);
      }
    }
    const out = [];
    this.rows.forEach((row, r) => row.cells.forEach((v, c) => {
      if (v !== EMPTY && !seen.has(r * 100 + c)) out.push([r, c]);
    }));
    return out;
  }

  withinRadius(r, c, maxDist) {
    const p = this.cellPos(r, c);
    const out = [];
    this.rows.forEach((row, rr) => row.cells.forEach((v, cc) => {
      if (v === EMPTY) return;
      const dx = cellX(row.parity, cc) - p.x, dy = this.rowY(rr) - p.y;
      if (dx * dx + dy * dy <= maxDist * maxDist) out.push([rr, cc]);
    }));
    return out;
  }

  colorsPresent() {
    const s = new Set();
    for (const row of this.rows) for (const v of row.cells) if (isColor(v)) s.add(v);
    return s;
  }
  coloredCount() {
    let n = 0;
    for (const row of this.rows) for (const v of row.cells) if (isColor(v)) n++;
    return n;
  }
  occupiedCount() {
    let n = 0;
    for (const row of this.rows) for (const v of row.cells) if (v !== EMPTY) n++;
    return n;
  }
  lowestBottom() {
    for (let r = this.rows.length - 1; r >= 0; r--) {
      if (this.rows[r].cells.some((v) => v !== EMPTY)) return this.rowY(r) + R;
    }
    return 0;
  }
}
