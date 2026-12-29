// Cầu nối OTA: app Android làm việc mạng ở phía Kotlin (tránh chặn mixed-content), trả kết quả qua sự kiện.
const listeners = new Set();

window.__dinoNativeEvent = (e) => { for (const fn of [...listeners]) { try { fn(e); } catch (err) { console.error(err); } } };

export const Ota = {
  get hasNative() { return !!(window.DinoNative && window.DinoNative.getVersionInfo); },

  onEvent(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  info(fallbackOta) {
    try {
      if (this.hasNative) return JSON.parse(window.DinoNative.getVersionInfo());
    } catch (e) { /* ignore */ }
    return { apkVersionCode: 0, apkVersionName: 'PC / Trình duyệt', bundledOta: fallbackOta || 0, activeOta: fallbackOta || 0, native: false };
  },

  markBootSuccess() { try { if (this.hasNative) window.DinoNative.markBootSuccess(); } catch (e) { /* ignore */ } },

  discover() { if (this.hasNative) window.DinoNative.discoverLanServer(); else window.__dinoNativeEvent({ type: 'discover', ok: false, error: 'Chỉ hoạt động trong app Android' }); },

  check(url) {
    if (this.hasNative) { window.DinoNative.checkUpdate(url); return; }
    // Trên PC: đọc thử manifest để xem thông tin.
    const base = (url || location.origin).trim().replace(/\/(ota\/)?manifest\.json$/i, '').replace(/\/+$/, '');
    fetch(base + '/manifest.json', { cache: 'no-store' })
      .then((r) => r.json())
      .then((m) => window.__dinoNativeEvent({ type: 'check', ok: true, manifest: m, base, web: true }))
      .catch((e) => window.__dinoNativeEvent({ type: 'check', ok: false, error: String(e) }));
  },

  apply(manifest, base) { if (this.hasNative) window.DinoNative.applyOtaUpdate(JSON.stringify(manifest), base); },
  installApk(url) { if (this.hasNative) window.DinoNative.downloadAndInstallApk(url); },
  reset() { if (this.hasNative) window.DinoNative.resetOtaToBuiltin(); },
};
