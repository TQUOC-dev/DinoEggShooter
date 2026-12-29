import { R } from './hex-grid.js';

// Vẽ trứng/đại bác vector một lần vào OffscreenCanvas, về sau chỉ drawImage -> 60 FPS.
const PAL = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#06b6d4'];

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + amt * (amt < 0 ? v : 255 - v))));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

function mk(w, h, scale) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * scale); c.height = Math.ceil(h * scale);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  return { c, ctx };
}

function eggBase(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, shade(color, 0.55));
  g.addColorStop(0.55, color);
  g.addColorStop(1, shade(color, -0.35));
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 1.4; ctx.strokeStyle = shade(color, -0.55); ctx.stroke();
}

function gloss(ctx, x, y, r) {
  ctx.beginPath(); ctx.ellipse(x - r * 0.38, y - r * 0.42, r * 0.28, r * 0.17, -0.7, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fill();
}

function pattern(ctx, x, y, r, idx) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r - 0.8, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
  const dot = (dx, dy, rr) => { ctx.beginPath(); ctx.arc(x + dx, y + dy, rr, 0, 7); ctx.fill(); };
  if (idx === 0) { dot(3, 2, 3.4); dot(-4, 6, 2.4); dot(7, -4, 2); dot(-1, -2, 1.8); }
  else if (idx === 1) { for (const dy of [-1, 4, 9]) { ctx.beginPath(); ctx.moveTo(x - r, y + dy); ctx.lineTo(x + r, y + dy); ctx.stroke(); } }
  else if (idx === 2) { for (const [dx, dy] of [[-6, 6], [0, 7], [6, 6], [-3, 1], [3, 1]]) { ctx.beginPath(); ctx.moveTo(x + dx - 3, y + dy + 3); ctx.lineTo(x + dx, y + dy - 3); ctx.lineTo(x + dx + 3, y + dy + 3); ctx.closePath(); ctx.fill(); } }
  else if (idx === 3) { for (let i = -1; i <= 1; i++) for (let j = 0; j <= 2; j++) dot(i * 6 + (j % 2) * 3, j * 5 - 1, 1.7); }
  else if (idx === 4) { ctx.beginPath(); ctx.moveTo(x - r, y + 2); for (let i = 0; i < 6; i++) ctx.lineTo(x - r + (i + 1) * (r / 3), y + (i % 2 ? 2 : 8)); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - r, y + 8); for (let i = 0; i < 6; i++) ctx.lineTo(x - r + (i + 1) * (r / 3), y + (i % 2 ? 8 : 14)); ctx.stroke(); }
  else { for (const dy of [0, 6]) { ctx.beginPath(); ctx.moveTo(x - r, y + dy); for (let i = 0; i <= 12; i++) ctx.lineTo(x - r + i * (r / 6), y + dy + Math.sin(i * 1.3) * 2); ctx.stroke(); } }
  ctx.restore();
}

function drawEgg(ctx, key, x, y, r) {
  if (typeof key === 'number' && key >= 0 && key <= 5) {
    eggBase(ctx, x, y, r - 1, PAL[key]); pattern(ctx, x, y, r - 1, key); gloss(ctx, x, y, r - 1);
  } else if (key === 7) { // trứng đá
    eggBase(ctx, x, y, r - 1, '#8b8f98');
    ctx.strokeStyle = '#3f434b'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - 6, y - 10); ctx.lineTo(x - 1, y - 3); ctx.lineTo(x - 7, y + 3); ctx.lineTo(x - 2, y + 11); ctx.moveTo(x - 1, y - 3); ctx.lineTo(x + 8, y - 1); ctx.stroke();
    gloss(ctx, x, y, r - 1);
  } else if (key === 8) { // trứng vàng
    eggBase(ctx, x, y, r - 1, '#fbbf24');
    ctx.fillStyle = '#fff7d1'; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? 3.2 : 8; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill(); gloss(ctx, x, y, r - 1);
  } else if (key === 'bomb') {
    eggBase(ctx, x, y + 1, r - 2, '#2d2a32');
    ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.arc(x, y + 1, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(x, y + 1, 2.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 4, y - 11); ctx.quadraticCurveTo(x + 8, y - 16, x + 12, y - 13); ctx.stroke();
    ctx.fillStyle = '#ff5a1f'; ctx.beginPath(); ctx.arc(x + 12, y - 13, 3, 0, 7); ctx.fill();
  } else if (key === 'rainbow' || key === 9) {
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r - 1, 0, 7); ctx.clip();
    const cs = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7'];
    cs.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x - r, y - r + (i * 2 * r) / 6, 2 * r, (2 * r) / 6 + 1); });
    ctx.restore();
    ctx.lineWidth = 1.4; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r - 1, 0, 7); ctx.stroke();
    gloss(ctx, x, y, r - 1);
  }
}

export function drawBarrel(ctx, id, t = 0) {
  // gốc (0,0) = trục xoay, nòng hướng lên (-y), vùng vẽ an toàn x:[-32..32], y:[-62..14]
  const body = {
    wooden: '#a16a3a', bone: '#f1ead7', magma: '#3a2a2a', emerald: '#10b981', tesla: '#64748b',
    frostfang: '#0284c7', obsidian: '#1e1b2e', inferno: '#b91c1c', plasma: '#1e293b', dragonlord: '#d97706',
  }[id] || '#a16a3a';
  const rim = {
    wooden: '#6b4423', bone: '#c9bf9d', magma: '#ff6a1a', emerald: '#a7f3d0', tesla: '#fde047',
    frostfang: '#bae6fd', obsidian: '#a855f7', inferno: '#fbbf24', plasma: '#22d3ee', dragonlord: '#fef08a',
  }[id] || '#6b4423';
  const heavy = ['frostfang', 'obsidian', 'inferno', 'plasma', 'dragonlord'].includes(id);
  const wB = heavy ? 14 : 12, wT = heavy ? 11 : 9;
  const g = ctx.createLinearGradient(-wB, 0, wB, 0);
  g.addColorStop(0, shade(body, -0.4)); g.addColorStop(0.45, shade(body, 0.35)); g.addColorStop(1, shade(body, -0.45));
  ctx.fillStyle = g; ctx.strokeStyle = shade(body, -0.65); ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-wB, 7); ctx.lineTo(-wT, -47); ctx.lineTo(wT, -47); ctx.lineTo(wB, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = rim; ctx.strokeStyle = shade(rim, -0.5);
  ctx.beginPath(); ctx.rect(-wT - 3, -54, (wT + 3) * 2, 9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#0b1220'; ctx.beginPath(); ctx.ellipse(0, -54, wT - 1, 2.8, 0, 0, 7); ctx.fill();

  if (id === 'wooden') { ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 1.3; for (const y of [-30, -14]) { ctx.beginPath(); ctx.moveTo(-11, y); ctx.lineTo(11, y); ctx.stroke(); } ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.ellipse(-15, -20, 7, 3, -0.8, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(15, -24, 7, 3, 0.8, 0, 7); ctx.fill(); }
  if (id === 'bone') { ctx.fillStyle = '#f8f3e3'; ctx.strokeStyle = '#b9ae89'; for (const sx of [-1, 1]) for (const y of [-34, -16]) { ctx.beginPath(); ctx.arc(sx * 13, y, 4, 0, 7); ctx.fill(); ctx.stroke(); } }
  if (id === 'magma') { ctx.strokeStyle = '#ff8a1a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-2, -14); ctx.lineTo(-6, -26); ctx.moveTo(5, -4); ctx.lineTo(3, -20); ctx.stroke(); }
  if (id === 'emerald') { ctx.fillStyle = '#6ee7b7'; ctx.strokeStyle = '#047857'; for (const [x, y] of [[-14, -20], [14, -28], [-13, -38]]) { ctx.beginPath(); ctx.moveTo(x, y - 7); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 7); ctx.lineTo(x - 5, y); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
  if (id === 'tesla') { ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-3, -6); ctx.lineTo(3, -18); ctx.lineTo(-3, -22); ctx.lineTo(4, -38); ctx.stroke(); ctx.fillStyle = '#fde047'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 13, -44, 3.2, 0, 7); ctx.fill(); } }

  if (id === 'frostfang') {
    ctx.fillStyle = '#e0f2fe'; ctx.strokeStyle = '#0369a1'; ctx.lineWidth = 1.3;
    for (const sx of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(sx * 11, -45); ctx.lineTo(sx * 24, -58); ctx.lineTo(sx * 14, -24); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx * 13, -22); ctx.lineTo(sx * 23, -10); ctx.lineTo(sx * 14, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(5, -22); ctx.lineTo(0, -10); ctx.lineTo(-5, -22); ctx.closePath(); ctx.fill();
  }
  if (id === 'obsidian') {
    ctx.fillStyle = '#312e4a'; ctx.strokeStyle = '#09090b'; ctx.lineWidth = 1.4;
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 13, -8); ctx.lineTo(sx * 24, -18); ctx.lineTo(sx * 21, -42); ctx.lineTo(sx * 11, -36); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#c084fc'; ctx.fillRect(-2.5, -40, 5, 34);
    ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.arc(0, -24, 5, 0, 7); ctx.fill();
  }
  if (id === 'inferno') {
    ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#92400e'; ctx.lineWidth = 1.3;
    for (const sx of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(sx * 12, -10); ctx.lineTo(sx * 30, -36); ctx.lineTo(sx * 25, -44); ctx.lineTo(sx * 16, -32);
      ctx.lineTo(sx * 24, -52); ctx.lineTo(sx * 11, -42); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(5, -26); ctx.lineTo(0, -12); ctx.lineTo(-5, -26); ctx.closePath(); ctx.fill();
  }
  if (id === 'plasma') {
    ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1.6;
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.rect(sx > 0 ? 11 : -19, -56, 8, 52); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#67e8f9'; for (const y of [-38, -24, -10]) ctx.fillRect(-9, y, 18, 3);
    ctx.strokeStyle = '#a5f3fc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, -48, 22, 4, 0, 0, 7); ctx.stroke();
  }
  if (id === 'dragonlord') {
    ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.4;
    for (const sx of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(sx * 10, -46); ctx.quadraticCurveTo(sx * 26, -62, sx * 28, -40);
      ctx.lineTo(sx * 18, -32); ctx.lineTo(sx * 26, -20); ctx.lineTo(sx * 13, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#dc2626'; ctx.fillRect(-10, -34, 20, 12);
    ctx.fillStyle = '#22c55e'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 5, -28, 3, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(0, -12, 4.5, 0, 7); ctx.fill();
  }
}

export function drawCannonBase(ctx, id) {
  const col = {
    wooden: '#7c4f27', bone: '#d9d0b0', magma: '#4a3030', emerald: '#047857', tesla: '#475569',
    frostfang: '#0369a1', obsidian: '#272038', inferno: '#7f1d1d', plasma: '#0f172a', dragonlord: '#b45309',
  }[id] || '#7c4f27';
  const accent = {
    frostfang: '#7dd3fc', obsidian: '#a855f7', inferno: '#fbbf24', plasma: '#22d3ee', dragonlord: '#fde047',
  }[id];
  const g = ctx.createLinearGradient(0, -14, 0, 18);
  g.addColorStop(0, shade(col, 0.3)); g.addColorStop(1, shade(col, -0.4));
  ctx.fillStyle = g; ctx.strokeStyle = shade(col, -0.65); ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-36, 18); ctx.lineTo(-28, -7); ctx.quadraticCurveTo(0, -21, 28, -7); ctx.lineTo(36, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (accent) {
    ctx.fillStyle = accent; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.2;
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 32, 4); ctx.lineTo(sx * 41, -6); ctx.lineTo(sx * 35, 16); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  }
  ctx.fillStyle = '#1f2937'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 28, 16, 9, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = accent || '#9ca3af'; ctx.beginPath(); ctx.arc(sx * 28, 16, 3.3, 0, 7); ctx.fill(); ctx.fillStyle = '#1f2937'; }
  ctx.fillStyle = accent || shade(col, 0.15); ctx.beginPath(); ctx.arc(0, -4, 13, 0, 7); ctx.fill(); ctx.stroke();
}

export class Sprites {
  constructor(scale) {
    this.scale = scale;
    this.eggs = {};
    for (const k of [0, 1, 2, 3, 4, 5, 7, 8, 9, 'bomb', 'rainbow']) {
      const { c, ctx } = mk(2 * R + 6, 2 * R + 6, scale);
      drawEgg(ctx, k, R + 3, R + 3, R);
      this.eggs[k] = c;
    }
    this.barrels = {}; this.bases = {};
    this.ids = ['wooden', 'bone', 'magma', 'emerald', 'tesla', 'frostfang', 'obsidian', 'inferno', 'plasma', 'dragonlord'];
    for (const id of this.ids) {
      let o = mk(70, 90, scale); o.ctx.translate(35, 68); drawBarrel(o.ctx, id); this.barrels[id] = o.c;
      o = mk(90, 50, scale); o.ctx.translate(45, 22); drawCannonBase(o.ctx, id); this.bases[id] = o.c;
    }
  }
  egg(ctx, key, x, y, size = 2 * R + 6) {
    const c = this.eggs[key] || this.eggs[0];
    ctx.drawImage(c, x - size / 2, y - size / 2, size, size);
  }
  barrel(ctx, id, x, y, rot) {
    const c = this.barrels[id] || this.barrels.wooden;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.drawImage(c, -35, -68, 70, 90); ctx.restore();
  }
  base(ctx, id, x, y) {
    const c = this.bases[id] || this.bases.wooden;
    ctx.drawImage(c, x - 45, y - 22, 90, 50);
  }
}

// Xem trước đại bác trong cửa hàng (vẽ trực tiếp, chỉ gọi vài lần).
export function renderCannonPreview(canvas, id) {
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 90, h = canvas.clientHeight || 90;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const s = Math.min(w / 80, h / 120) * 1.0;
  ctx.translate(w / 2, h * 0.72); ctx.scale(s, s);
  drawCannonBase(ctx, id);
  drawBarrel(ctx, id);
}

export const EGG_COLORS = PAL;
