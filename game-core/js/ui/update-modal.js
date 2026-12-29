import { Ota } from '../platform/ota-client.js';

export function openUpdateModal(app) {
  const { Storage, el, h, closeModal } = app;
  const info = Ota.info(app.otaVersion);
  const prof = Storage.profile;
  const box = el('div', 'modal-box');
  box.innerHTML = `
    <h2>Cập nhật (OTA)</h2>
    <p class="muted">App: <b>${info.apkVersionName}</b> (mã ${info.apkVersionCode}) · Nội dung game: <b>v${info.activeOta}</b></p>
    <label class="lbl">Máy chủ cập nhật (LAN hoặc GitHub/Cloud)</label>
    <input id="ota-url" class="inp" type="url" inputmode="url" placeholder="http://192.168.1.x:8765" value="${prof.ota.serverUrl || ''}">
    <div class="row"><button class="btn small" id="ota-discover">📡 Dò máy tính qua Wi-Fi</button></div>
    <div class="bar"><i id="ota-bar"></i></div>
    <div id="ota-msg" class="msg">${Ota.hasNative ? 'Nhập địa chỉ hoặc bấm dò tự động.' : 'Đang chạy trên PC: chỉ xem thông tin. Việc cập nhật áp dụng trong app Android.'}</div>
    <div class="row">
      <button class="btn primary" id="ota-check">Kiểm tra & Cập nhật ngay</button>
      <button class="btn" id="ota-apk" style="display:none">Cài APK mới</button>
    </div>
    <div class="row"><button class="btn ghost small" id="ota-reset">Về bản gốc trong APK</button><button class="btn ghost" id="ota-close">Đóng</button></div>`;
  const q = (id) => box.querySelector('#' + id);
  const msg = (t) => { q('ota-msg').textContent = t; };
  let lastManifest = null, lastBase = '';
  const off = Ota.onEvent((e) => {
    if (e.type === 'discover') {
      if (e.ok) { q('ota-url').value = e.url; prof.ota.serverUrl = e.url; Storage.save(); msg('Đã tìm thấy máy tính: ' + e.url); }
      else msg('Không tìm thấy máy tính. ' + (e.error || 'Hãy mở Dino Egg Studio và kiểm tra cùng Wi-Fi.'));
    } else if (e.type === 'check') {
      if (!e.ok) { msg('Lỗi kết nối: ' + (e.error || '')); return; }
      const m = e.manifest; lastManifest = m; lastBase = e.base;
      const cur = Ota.info(app.otaVersion);
      if (m.apkVersionCode && m.apkVersionCode > cur.apkVersionCode && cur.apkVersionCode > 0) q('ota-apk').style.display = '';
      if (m.otaVersion > cur.activeOta) {
        msg(`Có bản mới v${m.otaVersion} (${Math.round((m.otaSize || 0) / 1024)} KB): ${m.notes || ''}`);
        if (e.web) msg(`Bản mới v${m.otaVersion} sẵn sàng. Hãy mở app Android để cập nhật.`);
        else Ota.apply(m, e.base);
      } else msg('Bạn đang dùng bản mới nhất (v' + cur.activeOta + ').');
    } else if (e.type === 'progress') {
      q('ota-bar').style.width = Math.round(e.pct) + '%';
      msg(e.stage || 'Đang tải…');
    } else if (e.type === 'applied') {
      msg('Cập nhật xong! Đang khởi động lại game…');
    } else if (e.type === 'error') msg('Lỗi: ' + e.error);
  });
  q('ota-discover').onclick = () => { msg('Đang dò trong mạng Wi-Fi…'); Ota.discover(); };
  q('ota-check').onclick = () => {
    const url = q('ota-url').value.trim();
    if (!url) { msg('Hãy nhập địa chỉ máy chủ hoặc bấm dò tự động.'); return; }
    prof.ota.serverUrl = url; Storage.save();
    msg('Đang kiểm tra…'); Ota.check(url);
  };
  q('ota-apk').onclick = () => { if (lastManifest && lastManifest.apk) Ota.installApk(lastBase + '/' + lastManifest.apk.replace(/^\/+/, '')); };
  q('ota-reset').onclick = () => { Ota.reset(); msg('Đã yêu cầu quay về bản gốc.'); };
  q('ota-close').onclick = () => { off(); closeModal(); };
  app.showModal(box);
  void h;
}
