import { LevelEditor, findFloatingCells } from './level-editor.js';
import { qrSvg } from './qr-svg.js';

let statusData = null;
let gameData = null;
let logCursor = 0;
let pollTimer = null;

async function api(url, opts = {}) {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    ...opts,
  });
  const data = await res.json();
  if (!res.ok && data && !data.error && !data.errors) {
    throw new Error(`HTTP ${res.status}`);
  }
  return data;
}

const sim = document.getElementById('sim');
const sendToSim = (msg) => {
  if (sim.contentWindow) sim.contentWindow.postMessage(msg, location.origin);
};

const editor = new LevelEditor((levels) => populateLevelDropdown(levels));

function populateLevelDropdown(levels) {
  const sel = document.getElementById('t-level');
  const prev = sel.value;
  sel.innerHTML = '';
  for (const lv of levels || []) {
    const o = document.createElement('option');
    o.value = lv.id;
    o.textContent = `Màn ${lv.id}: ${lv.name}`;
    sel.appendChild(o);
  }
  if (prev) sel.value = prev;
}

function switchTab(name) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  document.querySelectorAll('main > section.tab').forEach((s) => s.classList.toggle('on', s.id === `tab-${name}`));
}

document.getElementById('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  switchTab(b.dataset.tab);
  if (b.dataset.tab === 'ota' || b.dataset.tab === 'apk') refreshStatus();
});

// Tab 1: Giả lập
document.getElementById('t-coins').onclick = () => sendToSim({ type: '__STUDIO_ADD_COINS', amount: 1000 });
document.getElementById('t-unlock').onclick = () => sendToSim({ type: '__STUDIO_UNLOCK_ALL' });
document.getElementById('t-play').onclick = () => {
  const id = parseInt(document.getElementById('t-level').value, 10);
  if (id) sendToSim({ type: '__STUDIO_PLAY_LEVEL', id });
};
document.getElementById('t-reload').onclick = () => sendToSim({ type: '__STUDIO_RELOAD_DATA' });
document.getElementById('t-reset').onclick = () => sendToSim({ type: '__STUDIO_RESET_SAVE' });

// Tab 2: Thiết kế màn & Shop
async function saveAllLevels() {
  for (const lv of editor.levels) {
    const fl = findFloatingCells(lv.rows);
    if (fl.size > 0) {
      editor.setMsg(`Màn ${lv.id} (${lv.name}) còn ${fl.size} trứng lơ lửng không bám trần!`, true);
      return false;
    }
  }
  const r = await api('/api/save-levels', { method: 'POST', body: JSON.stringify({ levels: editor.levels }) });
  if (!r.ok) {
    editor.setMsg('Lỗi: ' + (r.errors ? r.errors.join('; ') : r.error), true);
    return false;
  }
  editor.setMsg(`Đã lưu ${r.count} màn chơi thành công!`);
  populateLevelDropdown(editor.levels);
  return true;
}

document.getElementById('lv-save').onclick = () => saveAllLevels().catch((e) => editor.setMsg(String(e), true));
document.getElementById('lv-test').onclick = async () => {
  const ok = await saveAllLevels();
  if (!ok) return;
  const lv = editor.current();
  switchTab('play');
  sim.src = `/game/index.html#level=${lv ? lv.id : 1}`;
};

document.getElementById('cfg-save').onclick = async () => {
  const msg = document.getElementById('cfg-msg');
  msg.classList.remove('err');
  try {
    const r = await api('/api/save-config', { method: 'POST', body: JSON.stringify({ config: editor.config }) });
    if (!r.ok) {
      msg.textContent = 'Lỗi: ' + r.error;
      msg.classList.add('err');
      return;
    }
    msg.textContent = 'Đã lưu cấu hình Shop & Đại bác! Bấm "Tải lại game" để thử ngay.';
  } catch (e) {
    msg.textContent = String(e);
    msg.classList.add('err');
  }
};

// Tab 3: Phát hành OTA
document.getElementById('o-publish').onclick = async () => {
  const msg = document.getElementById('o-msg');
  msg.classList.remove('err');
  msg.textContent = 'Đang đóng gói OTA…';
  try {
    const notes = document.getElementById('o-notes').value.trim();
    const r = await api('/api/publish-ota', { method: 'POST', body: JSON.stringify({ notes }) });
    if (!r.ok) {
      msg.textContent = 'Lỗi: ' + r.error;
      msg.classList.add('err');
      return;
    }
    msg.textContent = `Đã phát hành OTA v${r.fields.otaVersion} (${Math.round(r.fields.otaSize / 1024)} KB)!`;
    await refreshStatus();
  } catch (e) {
    msg.textContent = String(e);
    msg.classList.add('err');
  }
};

// Tab 4: Build APK & ADB
function renderBuildLog(lines, reset = false) {
  const el = document.getElementById('a-log');
  if (reset) el.textContent = '';
  if (lines && lines.length) {
    el.textContent += (el.textContent ? '\n' : '') + lines.join('\n');
    el.scrollTop = el.scrollHeight;
  }
}

async function pollBuildLog() {
  try {
    const r = await api(`/api/build-log?since=${logCursor}`);
    logCursor = r.next;
    renderBuildLog(r.lines);
    if (!r.running) {
      clearInterval(pollTimer);
      pollTimer = null;
      document.getElementById('a-build').disabled = false;
      renderBuildLog([r.exit === 0 ? '=== BUILD THÀNH CÔNG ===' : `=== BUILD LỖI (exit ${r.exit}) ===`]);
      await refreshStatus();
    }
  } catch (_) {}
}

document.getElementById('a-build').onclick = async () => {
  const bump = document.getElementById('a-bump').checked;
  const r = await api('/api/build-apk', { method: 'POST', body: JSON.stringify({ bump }) });
  if (!r.ok) {
    renderBuildLog(['Không thể bắt đầu: ' + r.error]);
    return;
  }
  logCursor = 0;
  renderBuildLog(['Bắt đầu build APK Release…'], true);
  document.getElementById('a-build').disabled = true;
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(pollBuildLog, 800);
};

document.getElementById('a-folder').onclick = () => api('/api/open-folder', { method: 'POST', body: JSON.stringify({ which: 'apk' }) });
document.getElementById('a-ks').onclick = () => api('/api/open-folder', { method: 'POST', body: JSON.stringify({ which: 'keystore' }) });

document.getElementById('a-devs').onclick = async () => {
  const r = await api('/api/adb-devices');
  document.getElementById('a-dev').textContent = r.devices.length ? `Đã kết nối: ${r.devices.join(', ')}` : 'Chưa thấy điện thoại / giả lập ADB';
};

document.getElementById('a-install').onclick = async () => {
  const devEl = document.getElementById('a-dev');
  devEl.textContent = 'Đang cài đặt APK qua ADB…';
  const r = await api('/api/adb-install', { method: 'POST', body: '{}' });
  devEl.textContent = r.ok ? 'Cài đặt thành công!' : `Lỗi: ${r.output || r.error}`;
  if (r.output) renderBuildLog(['[ADB] ' + r.output]);
};

async function refreshStatus() {
  try {
    statusData = await api('/api/status');
    const lanUrl = `http://${statusData.lanIp}:${statusData.port}`;
    document.getElementById('hdr-info').textContent = `LAN ${lanUrl} · OTA v${statusData.otaVersion} · APK ${statusData.apkVersionName} (b${statusData.apkVersionCode})`;
    document.getElementById('o-url').textContent = lanUrl;
    document.getElementById('o-ver').textContent = `v${statusData.otaVersion}`;
    const dlUrl = `${lanUrl}/download`;
    document.getElementById('o-qr').innerHTML = qrSvg(dlUrl, 5, 3);
    document.getElementById('o-qr-url').textContent = dlUrl;
    document.getElementById('o-manifest').textContent = JSON.stringify(statusData.manifest || {}, null, 2);

    document.getElementById('a-appid').textContent = statusData.applicationId;
    document.getElementById('a-ver').textContent = `${statusData.apkVersionCode} / ${statusData.apkVersionName}`;
    document.getElementById('a-sha').textContent = statusData.keystoreSha256 || '(chưa đọc được)';
    document.getElementById('a-apks').textContent = (statusData.apks || []).join(', ') || '(chưa build)';
    if (statusData.building && !pollTimer) {
      document.getElementById('a-build').disabled = true;
      pollTimer = setInterval(pollBuildLog, 800);
    }
  } catch (e) {
    console.error(e);
  }
}

async function init() {
  gameData = await api('/api/game-data');
  editor.setData(gameData.levels, gameData.config);
  populateLevelDropdown(gameData.levels);
  await refreshStatus();
}

init();
