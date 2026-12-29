// Trình thiết kế màn chơi lưới lục giác & cân bằng cấu hình Shop/Đại bác cho Dino Egg Studio
const PALETTE = [
  { ch: '0', label: 'Đỏ', color: '#ef4444' },
  { ch: '1', label: 'Lam', color: '#3b82f6' },
  { ch: '2', label: 'Lục', color: '#22c55e' },
  { ch: '3', label: 'Vàng', color: '#eab308' },
  { ch: '4', label: 'Tím', color: '#a855f7' },
  { ch: '5', label: 'Ngọc', color: '#06b6d4' },
  { ch: 'S', label: 'Đá', color: '#64748b' },
  { ch: 'G', label: 'Xu', color: '#f59e0b' },
  { ch: '.', label: 'Xóa', color: '#0f172a' },
];

const R = 22;
const D = 44;
const ROW_H = 38.1;
const PAD_X = 28;
const PAD_Y = 28;
const colsOf = (r) => (r % 2 === 0 ? 11 : 10);
const cellX = (r, c) => PAD_X + (r % 2 === 0 ? c * D : c * D + R);
const cellY = (r) => PAD_Y + r * ROW_H;

function hexNeighbors(rows, r, c) {
  const n = colsOf(r);
  const out = [];
  if (c > 0) out.push([r, c - 1]);
  if (c < n - 1) out.push([r, c + 1]);
  const x = cellX(r, c);
  for (const dr of [-1, 1]) {
    const rr = r + dr;
    if (rr < 0 || rr >= rows.length) continue;
    const base = cellX(rr, 0);
    for (const dx of [-R, R]) {
      const cc = Math.round((x + dx - base) / D);
      if (cc >= 0 && cc < colsOf(rr)) out.push([rr, cc]);
    }
  }
  return out;
}

export function findFloatingCells(rows) {
  if (!rows || !rows.length) return new Set();
  const seen = new Set();
  const q = [];
  const row0 = rows[0] || '';
  for (let c = 0; c < row0.length; c++) {
    if (row0[c] !== '.') {
      const k = `0,${c}`;
      seen.add(k);
      q.push([0, c]);
    }
  }
  for (let i = 0; i < q.length; i++) {
    const [r, c] = q[i];
    for (const [nr, nc] of hexNeighbors(rows, r, c)) {
      const k = `${nr},${nc}`;
      if (!seen.has(k) && rows[nr] && rows[nr][nc] && rows[nr][nc] !== '.') {
        seen.add(k);
        q.push([nr, nc]);
      }
    }
  }
  const floating = new Set();
  rows.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      if (line[c] !== '.' && !seen.has(`${r},${c}`)) floating.add(`${r},${c}`);
    }
  });
  return floating;
}

export class LevelEditor {
  constructor(onLevelsChanged) {
    this.levels = [];
    this.config = null;
    this.sel = 0;
    this.brush = '0';
    this.painting = false;
    this.onLevelsChanged = onLevelsChanged || (() => {});

    this.elList = document.getElementById('lv-list');
    this.elPalette = document.getElementById('palette');
    this.cv = document.getElementById('lv-canvas');
    this.ctx = this.cv.getContext('2d');
    this.elStats = document.getElementById('lv-stats');
    this.elMsg = document.getElementById('lv-msg');
    this.elCfg = document.getElementById('cfg-box');

    this.fName = document.getElementById('f-name');
    this.fShots = document.getElementById('f-shots');
    this.fDrop = document.getElementById('f-drop');
    this.fReward = document.getElementById('f-reward');
    this.fS1 = document.getElementById('f-s1');
    this.fS2 = document.getElementById('f-s2');
    this.fS3 = document.getElementById('f-s3');

    this.buildPalette();
    this.bindEvents();
  }

  setData(levels, config) {
    this.levels = JSON.parse(JSON.stringify(levels || []));
    this.config = JSON.parse(JSON.stringify(config || {}));
    if (this.sel >= this.levels.length) this.sel = Math.max(0, this.levels.length - 1);
    this.renderList();
    this.loadCurrent();
    this.renderConfig();
  }

  current() {
    return this.levels[this.sel] || null;
  }

  setMsg(text, isErr = false) {
    this.elMsg.textContent = text || '';
    this.elMsg.classList.toggle('err', !!isErr);
  }

  buildPalette() {
    this.elPalette.innerHTML = '';
    for (const p of PALETTE) {
      const b = document.createElement('button');
      b.className = 'sw' + (p.ch === this.brush ? ' on' : '');
      b.style.background = p.color;
      b.textContent = p.label;
      b.title = `Cọ: ${p.label} (${p.ch})`;
      b.onclick = () => {
        this.brush = p.ch;
        this.elPalette.querySelectorAll('.sw').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
      };
      this.elPalette.appendChild(b);
    }
  }

  bindEvents() {
    this.elList.onchange = () => {
      this.sel = Math.max(0, this.elList.selectedIndex);
      this.loadCurrent();
    };

    const syncMeta = () => {
      const lv = this.current();
      if (!lv) return;
      lv.name = this.fName.value.trim() || `Màn ${lv.id}`;
      lv.shotsLimit = Math.max(1, parseInt(this.fShots.value, 10) || 25);
      lv.dropEveryShots = Math.max(1, parseInt(this.fDrop.value, 10) || 4);
      lv.baseRewardCoins = Math.max(0, parseInt(this.fReward.value, 10) || 20);
      lv.starScores = [
        Math.max(0, parseInt(this.fS1.value, 10) || 0),
        Math.max(0, parseInt(this.fS2.value, 10) || 0),
        Math.max(0, parseInt(this.fS3.value, 10) || 0),
      ];
      this.renderList(true);
    };
    [this.fName, this.fShots, this.fDrop, this.fReward, this.fS1, this.fS2, this.fS3].forEach((inp) => {
      inp.addEventListener('input', syncMeta);
    });

    document.getElementById('lv-add').onclick = () => {
      const id = this.levels.length + 1;
      this.levels.push({
        id,
        name: `Màn mới ${id}`,
        shotsLimit: 30,
        dropEveryShots: 4,
        baseRewardCoins: 30 + id * 3,
        starScores: [250, 600, 1000],
        rows: [
          '00112200112',
          '0112233221',
          '.12233221.',
          '...........',
        ],
      });
      this.sel = this.levels.length - 1;
      this.renumber();
      this.renderList();
      this.loadCurrent();
      this.onLevelsChanged(this.levels);
    };

    document.getElementById('lv-dup').onclick = () => {
      const cur = this.current();
      if (!cur) return;
      const copy = JSON.parse(JSON.stringify(cur));
      copy.name = cur.name + ' (Bản sao)';
      this.levels.splice(this.sel + 1, 0, copy);
      this.sel++;
      this.renumber();
      this.renderList();
      this.loadCurrent();
      this.onLevelsChanged(this.levels);
    };

    document.getElementById('lv-del').onclick = () => {
      if (this.levels.length <= 1) {
        this.setMsg('Phải giữ ít nhất 1 màn chơi.', true);
        return;
      }
      this.levels.splice(this.sel, 1);
      if (this.sel >= this.levels.length) this.sel = this.levels.length - 1;
      this.renumber();
      this.renderList();
      this.loadCurrent();
      this.onLevelsChanged(this.levels);
    };

    document.getElementById('lv-up').onclick = () => {
      if (this.sel <= 0) return;
      [this.levels[this.sel - 1], this.levels[this.sel]] = [this.levels[this.sel], this.levels[this.sel - 1]];
      this.sel--;
      this.renumber();
      this.renderList();
      this.loadCurrent();
      this.onLevelsChanged(this.levels);
    };

    document.getElementById('lv-down').onclick = () => {
      if (this.sel >= this.levels.length - 1) return;
      [this.levels[this.sel + 1], this.levels[this.sel]] = [this.levels[this.sel], this.levels[this.sel + 1]];
      this.sel++;
      this.renumber();
      this.renderList();
      this.loadCurrent();
      this.onLevelsChanged(this.levels);
    };

    document.getElementById('row-add').onclick = () => {
      const lv = this.current();
      if (!lv || lv.rows.length >= 13) return;
      const r = lv.rows.length;
      lv.rows.push('.'.repeat(colsOf(r)));
      this.drawCanvas();
    };

    document.getElementById('row-del').onclick = () => {
      const lv = this.current();
      if (!lv || lv.rows.length <= 2) return;
      lv.rows.pop();
      this.drawCanvas();
    };

    const paintAt = (e) => {
      const lv = this.current();
      if (!lv) return;
      const rect = this.cv.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * this.cv.width;
      const py = ((e.clientY - rect.top) / rect.height) * this.cv.height;
      let best = null;
      let bd = R * R;
      for (let r = 0; r < lv.rows.length; r++) {
        const cy = cellY(r);
        for (let c = 0; c < colsOf(r); c++) {
          const cx = cellX(r, c);
          const d = (cx - px) ** 2 + (cy - py) ** 2;
          if (d < bd) {
            bd = d;
            best = [r, c];
          }
        }
      }
      if (!best) return;
      const [r, c] = best;
      const ch = e.buttons === 2 ? '.' : this.brush;
      const arr = lv.rows[r].split('');
      if (arr[c] === ch) return;
      arr[c] = ch;
      lv.rows[r] = arr.join('');
      this.drawCanvas();
    };

    this.cv.addEventListener('pointerdown', (e) => {
      this.painting = true;
      try { this.cv.setPointerCapture(e.pointerId); } catch (_) {}
      paintAt(e);
    });
    this.cv.addEventListener('pointermove', (e) => {
      if (this.painting) paintAt(e);
    });
    this.cv.addEventListener('pointerup', () => { this.painting = false; });
    this.cv.addEventListener('pointercancel', () => { this.painting = false; });
    this.cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  renumber() {
    this.levels.forEach((lv, i) => { lv.id = i + 1; });
  }

  renderList(keepScroll = false) {
    const prevTop = this.elList.scrollTop;
    this.elList.innerHTML = '';
    this.levels.forEach((lv, i) => {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = `${String(lv.id).padStart(2, '0')}. ${lv.name}`;
      if (i === this.sel) opt.selected = true;
      this.elList.appendChild(opt);
    });
    if (keepScroll) this.elList.scrollTop = prevTop;
  }

  loadCurrent() {
    const lv = this.current();
    if (!lv) return;
    this.fName.value = lv.name || '';
    this.fShots.value = lv.shotsLimit ?? 30;
    this.fDrop.value = lv.dropEveryShots ?? 4;
    this.fReward.value = lv.baseRewardCoins ?? 30;
    const st = lv.starScores || [200, 500, 900];
    this.fS1.value = st[0] ?? 200;
    this.fS2.value = st[1] ?? 500;
    this.fS3.value = st[2] ?? 900;
    this.setMsg('');
    this.drawCanvas();
  }

  drawCanvas() {
    const lv = this.current();
    if (!lv) return;
    const rows = lv.rows || [];
    const w = PAD_X * 2 + 10 * D;
    const h = Math.max(260, PAD_Y * 2 + Math.max(0, rows.length - 1) * ROW_H);
    if (this.cv.width !== w || this.cv.height !== h) {
      this.cv.width = w;
      this.cv.height = h;
    }
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0b192c';
    ctx.fillRect(0, 0, w, h);

    // Thanh trần hàng 0
    ctx.fillStyle = '#5c4028';
    ctx.fillRect(0, 0, w, 10);

    const floating = findFloatingCells(rows);
    let colored = 0, stone = 0, gold = 0;

    for (let r = 0; r < rows.length; r++) {
      const cy = cellY(r);
      for (let c = 0; c < colsOf(r); c++) {
        const cx = cellX(r, c);
        const ch = (rows[r] && rows[r][c]) || '.';
        if (ch >= '0' && ch <= '5') colored++;
        else if (ch === 'S') stone++;
        else if (ch === 'G') gold++;

        const pal = PALETTE.find((p) => p.ch === ch) || PALETTE[PALETTE.length - 1];
        ctx.beginPath();
        ctx.arc(cx, cy, R - 2, 0, Math.PI * 2);
        if (ch === '.') {
          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          ctx.fillStyle = pal.color;
          ctx.fill();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ch === 'S' || ch === 'G' ? ch : String(Number(ch) + 1), cx, cy);
        }

        if (floating.has(`${r},${c}`)) {
          ctx.save();
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = '#ff3b30';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, R, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    this.elStats.innerHTML =
      `Trứng màu: <b>${colored}</b> · Đá: <b>${stone}</b> · Vàng: <b>${gold}</b> · Số hàng: <b>${rows.length}</b>` +
      (floating.size ? `<br><span style="color:#fca5a5">⚠ Có ${floating.size} trứng lơ lửng không bám trần (viền đỏ)!</span>` : '');
  }

  hasFloating() {
    const lv = this.current();
    return lv ? findFloatingCells(lv.rows).size > 0 : false;
  }

  renderConfig() {
    const cfg = this.config;
    if (!cfg) return;
    this.elCfg.innerHTML = '';

    const h1 = document.createElement('h4');
    h1.textContent = 'Giá Vật Phẩm Bổ Trợ (Xu)';
    this.elCfg.appendChild(h1);
    for (const p of cfg.powerups || []) {
      const row = document.createElement('div');
      row.className = 'cfg-row';
      row.innerHTML = `<span>${p.icon || ''} ${p.name}</span><input type="number" min="1" value="${p.price}">`;
      row.querySelector('input').oninput = (e) => { p.price = Math.max(1, parseInt(e.target.value, 10) || 1); };
      this.elCfg.appendChild(row);
    }

    const h2 = document.createElement('h4');
    h2.textContent = 'Đại Bác (Giá / Tốc / Ngắm / Rơi / Xu)';
    this.elCfg.appendChild(h2);
    for (const c of cfg.cannons || []) {
      const row = document.createElement('div');
      row.className = 'cfg-row';
      row.innerHTML = `<span>${c.name}</span><input type="number" min="0" value="${c.price}">`;
      row.querySelector('input').oninput = (e) => { c.price = Math.max(0, parseInt(e.target.value, 10) || 0); };
      this.elCfg.appendChild(row);

      const sub = document.createElement('div');
      sub.className = 'cfg-sub';
      for (const k of ['speedMult', 'aimMult', 'dropScoreMult', 'coinMult']) {
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.step = '0.05';
        inp.min = '0.5';
        inp.value = c[k];
        inp.title = k;
        inp.oninput = (e) => { c[k] = Math.max(0.5, parseFloat(e.target.value) || 1); };
        sub.appendChild(inp);
      }
      this.elCfg.appendChild(sub);
    }
  }
}
