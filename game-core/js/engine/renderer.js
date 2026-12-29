import { W, H, R, TOP, CANNON, DANGER_Y, BASKET_Y, EMPTY, cellX } from './hex-grid.js';
import { Sprites } from './sprite-cache.js';
import { Particles } from './particles.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.sprites = null; this.rs = 1; this.bg = null;
    this.particles = new Particles();
    this.t = 0;
    this.pointerAim = false;
  }

  resize(stageScale) {
    const rs = Math.min(2.5, Math.max(1, (window.devicePixelRatio || 1) * stageScale));
    this.canvas.width = Math.round(W * rs); this.canvas.height = Math.round(H * rs);
    if (!this.sprites || Math.abs(rs - this.sprites.scale) / rs > 0.15) {
      this.sprites = new Sprites(rs);
      this.bg = this.makeBg(rs);
    }
    this.rs = rs;
  }

  makeBg(rs) {
    const c = document.createElement('canvas');
    c.width = Math.round(W * rs); c.height = Math.round(H * rs);
    const x = c.getContext('2d'); x.scale(rs, rs);
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1b3a4b'); g.addColorStop(0.45, '#2f5d62'); g.addColorStop(0.8, '#3d7a4f'); g.addColorStop(1, '#2a4d2f');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // núi lửa xa
    x.fillStyle = 'rgba(15,40,45,0.55)';
    x.beginPath(); x.moveTo(0, 520); x.lineTo(80, 380); x.lineTo(110, 380); x.lineTo(190, 520); x.fill();
    x.beginPath(); x.moveTo(170, 540); x.lineTo(280, 340); x.lineTo(310, 340); x.lineTo(420, 540); x.fill();
    x.fillStyle = 'rgba(255,120,40,0.5)'; x.fillRect(86, 376, 20, 5); x.fillRect(284, 336, 20, 5);
    // cây dương xỉ / lá
    x.fillStyle = 'rgba(20,70,40,0.55)';
    for (let i = 0; i < 9; i++) { const px = i * 50 - 10; x.beginPath(); x.ellipse(px, 600 + (i % 2) * 10, 34, 70, -0.5 + (i % 3) * 0.3, 0, 7); x.fill(); }
    // đáy sân
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, BASKET_Y - 6, W, H - BASKET_Y + 6);
    x.strokeStyle = 'rgba(255,255,255,0.12)'; x.lineWidth = 1;
    for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo((W / 5) * i, BASKET_Y - 6); x.lineTo((W / 5) * i, H); x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,0.5)'; x.font = 'bold 11px system-ui,sans-serif'; x.textAlign = 'center';
    ['100', '250', '500', '250', '100'].forEach((s, i) => x.fillText(s, (W / 5) * (i + 0.5), BASKET_Y + 3));
    return c;
  }

  handle(type, d) {
    const p = this.particles;
    if (type === 'pop') {
      d.items.forEach((it) => p.popEgg(it.x, it.y, it.v));
      const mid = d.items[Math.floor(d.items.length / 2)];
      if (mid) {
        p.text(mid.x, mid.y - 10, `+${d.points}`, '#fff', 17);
        if (d.combo >= 2) p.text(mid.x, mid.y - 34, `COMBO x${d.combo}!`, '#fde047', 20);
      }
    } else if (type === 'bomb') p.boom(d.x, d.y);
    else if (type === 'gold') p.text(d.x, d.y, `+${d.coins} XU`, '#fbbf24', 17);
    else if (type === 'basket') { p.text(d.x, d.y, `+${d.points}`, '#a7f3d0', 15); p.burst(d.x, BASKET_Y, '#a7f3d0', 5, 90); }
    else if (type === 'fall' && d.count >= 4) p.shake = Math.max(p.shake, 0.2);
    else if (type === 'drop') p.shake = Math.max(p.shake, 0.18);
  }

  render(game, ui, dt) {
    const ctx = this.ctx; this.t += dt;
    this.particles.update(dt);
    ctx.setTransform(this.rs, 0, 0, this.rs, 0, 0);
    ctx.drawImage(this.bg, 0, 0, W, H);
    ctx.save();
    if (this.particles.shake > 0) { const s = this.particles.shake * 14; ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s); }
    const g = game.grid;
    // trần đá
    const slabH = 10 + g.offsetY;
    const sg = ctx.createLinearGradient(0, TOP - 10, 0, TOP + g.offsetY);
    sg.addColorStop(0, '#7a5c44'); sg.addColorStop(1, '#4a3626');
    ctx.fillStyle = sg; ctx.fillRect(0, TOP - 10, W, slabH);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 44) { ctx.beginPath(); ctx.moveTo(x, TOP - 10); ctx.lineTo(x - 6, TOP + g.offsetY); ctx.stroke(); }
    ctx.fillStyle = '#2b1d12'; ctx.fillRect(0, TOP + g.offsetY - 3, W, 3);
    if (game.freezeShots > 0 || game.freezeTime > 0) {
      ctx.fillStyle = 'rgba(147,230,255,0.55)'; ctx.fillRect(0, TOP - 10, W, slabH);
      ctx.fillStyle = 'rgba(220,250,255,0.9)';
      for (let x = 6; x < W; x += 22) { ctx.beginPath(); ctx.moveTo(x, TOP + g.offsetY); ctx.lineTo(x + 6, TOP + g.offsetY + 12 + ((x * 7) % 9)); ctx.lineTo(x + 12, TOP + g.offsetY); ctx.fill(); }
    }
    // tường bên
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(0, TOP, 3, DANGER_Y - TOP + 40); ctx.fillRect(W - 3, TOP, 3, DANGER_Y - TOP + 40);
    // vạch nguy hiểm
    const low = g.lowestBottom();
    const warn = low > DANGER_Y - 70;
    ctx.setLineDash([8, 6]); ctx.lineWidth = 2;
    ctx.strokeStyle = warn ? `rgba(255,70,70,${0.55 + 0.4 * Math.sin(this.t * 8)})` : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.moveTo(0, DANGER_Y); ctx.lineTo(W, DANGER_Y); ctx.stroke(); ctx.setLineDash([]);
    // trứng trên lưới
    const sp = this.sprites;
    for (let r = 0; r < g.rows.length; r++) {
      const row = g.rows[r]; const y = g.rowY(r);
      for (let c = 0; c < row.cells.length; c++) {
        const v = row.cells[c];
        if (v !== EMPTY) sp.egg(ctx, v, cellX(row.parity, c), y);
      }
    }
    // gợi ý ô đáp
    let ray = null;
    if (game.state === 'aim' && ui.showAim) {
      ray = game.getAim();
      this.drawAim(ctx, game, ray);
    }
    for (const f of game.falling) sp.egg(ctx, f.v, f.x, f.y);
    const pr = game.proj;
    if (pr) {
      sp.egg(ctx, pr.type === 'normal' ? pr.color : pr.type, pr.x, pr.y);
      if ((this.t * 60) % 2 < 1) this.particles.trail(pr.x, pr.y, game.cannon.trail);
    }
    this.particles.draw(ctx);
    // đại bác
    const rot = Math.PI / 2 - game.angle;
    sp.base(ctx, game.cannon.id, CANNON.x, CANNON.y + 8);
    sp.barrel(ctx, game.cannon.id, CANNON.x, CANNON.y, rot);
    if (game.state === 'aim') {
      const key = game.armed ? game.armed : game.cur;
      sp.egg(ctx, key, CANNON.x + Math.sin(rot) * 6, CANNON.y - Math.cos(rot) * 6 - 2, 30);
    }
    ctx.restore();
    // trứng kế tiếp + lượt còn lại
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(96, CANNON.y + 14, 25, 0, 7); ctx.fill();
    sp.egg(ctx, game.next, 96, CANNON.y + 14, 38);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ĐỔI ⇄', 96, CANNON.y - 17);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(306, CANNON.y + 14, 25, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui,sans-serif';
    ctx.fillText(game.mode === 'campaign' ? String(Math.max(0, game.shotsLeft)) : '∞', 306, CANNON.y + 21);
    ctx.font = 'bold 11px system-ui,sans-serif';
    ctx.fillText('LƯỢT BẮN', 306, CANNON.y - 17);
    // trạng thái hiệu ứng
    let tag = [];
    if (game.armed === 'bomb') tag.push('💣 Trứng Bom');
    if (game.armed === 'rainbow') tag.push('🌈 Trứng Cầu Vồng');
    if (game.laserShots > 0) tag.push(`🎯 Laser x${game.laserShots}`);
    if (game.freezeShots > 0) tag.push(`❄️ Đóng băng ${game.freezeShots} lượt`);
    if (game.freezeTime > 0) tag.push(`❄️ ${Math.ceil(game.freezeTime)}s`);
    if (game.mode === 'campaign' && game.freezeShots <= 0) tag.push(`⬇ Tụt trần sau ${Math.max(0, game.dropEvery - game.misses)} lượt hụt`);
    ctx.font = '12px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(tag.join('   '), W / 2, CANNON.y + 66);
  }

  drawAim(ctx, game, ray) {
    const laser = game.laserShots > 0;
    const pts = ray.points;
    ctx.save();
    ctx.lineCap = 'round';
    if (laser) {
      ctx.strokeStyle = 'rgba(255,60,60,0.95)'; ctx.lineWidth = 3; ctx.shadowColor = '#ff2a2a'; ctx.shadowBlur = 8;
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3; ctx.setLineDash([2, 9]);
    }
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.restore();
    if (ray.land) {
      const g = game.grid; const row = g.rows[ray.land.r];
      if (row) {
        const x = cellX(row.parity, ray.land.c), y = g.rowY(ray.land.r);
        ctx.strokeStyle = laser ? 'rgba(255,80,80,0.95)' : 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, R - 2, 0, 7); ctx.stroke();
      }
    }
  }
}
