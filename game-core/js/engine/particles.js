import { EGG_COLORS } from './sprite-cache.js';

// Hạt, chữ nổi, vệt đạn: dùng mảng tái sử dụng, không tạo rác mỗi khung hình.
export class Particles {
  constructor() { this.items = []; this.shake = 0; }

  burst(x, y, color, n = 8, speed = 160) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.8);
      this.items.push({ k: 'shard', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: 0.55, max: 0.55, color, size: 2 + Math.random() * 3 });
    }
  }
  popEgg(x, y, v) {
    const color = v >= 0 && v <= 5 ? EGG_COLORS[v] : v === 8 ? '#fbbf24' : v === 7 ? '#9ca3af' : '#fff';
    this.burst(x, y, color, 9);
  }
  text(x, y, str, color = '#fff', size = 16) {
    this.items.push({ k: 'text', x, y, vx: 0, vy: -50, life: 1, max: 1, str, color, size });
  }
  trail(x, y, kind) {
    const colors = {
      leaf: '#4ade80', bone: '#f5f0dc', fire: '#fb923c', crystal: '#6ee7b7', electric: '#fde047',
      frost: '#7dd3fc', shadow: '#c084fc', phoenix: '#f97316', plasma: '#22d3ee', dragon: '#fde047',
    };
    const c = colors[kind] || '#fff';
    const big = kind === 'fire' || kind === 'phoenix' || kind === 'dragon';
    this.items.push({ k: 'dot', x: x + (Math.random() - 0.5) * 4, y: y + (Math.random() - 0.5) * 4, vx: (Math.random() - 0.5) * 30, vy: (big ? -20 : 10) + Math.random() * 10, life: 0.35, max: 0.35, color: c, size: big ? 4 : 3 });
  }
  flash(x, y, color) { this.items.push({ k: 'ring', x, y, vx: 0, vy: 0, life: 0.3, max: 0.3, color, size: 6 }); }
  boom(x, y) {
    this.shake = 0.35;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 7, s = 80 + Math.random() * 280;
      this.items.push({ k: 'shard', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.7, max: 0.7, color: i % 2 ? '#fb923c' : '#fde047', size: 3 + Math.random() * 4 });
    }
    this.items.push({ k: 'ring', x, y, vx: 0, vy: 0, life: 0.45, max: 0.45, color: '#fb923c', size: 10 });
  }

  update(dt) {
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);
    const a = this.items;
    for (let i = a.length - 1; i >= 0; i--) {
      const p = a[i];
      p.life -= dt;
      if (p.life <= 0) { a[i] = a[a.length - 1]; a.pop(); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.k === 'shard') p.vy += 520 * dt;
    }
  }

  draw(ctx) {
    for (const p of this.items) {
      const t = Math.max(0, p.life / p.max);
      ctx.globalAlpha = t;
      if (p.k === 'text') {
        ctx.font = `bold ${p.size}px system-ui, sans-serif`; ctx.textAlign = 'center';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.strokeText(p.str, p.x, p.y);
        ctx.fillStyle = p.color; ctx.fillText(p.str, p.x, p.y);
      } else if (p.k === 'ring') {
        ctx.strokeStyle = p.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size + (1 - t) * 60, 0, 7); ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }
}
