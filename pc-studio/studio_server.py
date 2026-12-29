"""Dino Egg Studio - máy chủ cục bộ cho phần mềm quản lý trên Windows.

 - HTTP :8765  -> /studio/ (giao diện), /game/ (chơi thử), /manifest.json + /ota/* + /apk/* (phát OTA qua LAN), /download (trang tải cho điện thoại)
 - UDP  :8766  -> trả lời "DINO_DISCOVER" để điện thoại tự tìm máy tính (không cần gõ IP)
 - /api/*      -> quản trị (chỉ chấp nhận từ máy này, kiểm tra Origin)
Chỉ dùng thư viện chuẩn của Python.
"""
import importlib.util
import json
import mimetypes
import os
import socket
import subprocess
import sys
import threading
import time
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT / "scripts"))
import common as C  # noqa: E402
import gen_levels  # noqa: E402

HTTP_PORT = int(os.environ.get("DINO_PORT", "8765"))
UDP_PORT = int(os.environ.get("DINO_UDP_PORT", "8766"))
UI_DIR = HERE / "ui"

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("application/json", ".json")
mimetypes.add_type("application/vnd.android.package-archive", ".apk")


def load_script(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), C.ROOT / "scripts" / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except Exception:
        try:
            return socket.gethostbyname(socket.gethostname())
        except Exception:
            return "127.0.0.1"
    finally:
        s.close()


def ota_version():
    return (C.read_json(C.VERSION_JSON, {}) or {}).get("otaVersion", 0)


# ---------- build APK nền ----------
class BuildJob:
    def __init__(self):
        self.lines = []
        self.running = False
        self.exit = None
        self.lock = threading.Lock()

    def start(self, bump):
        with self.lock:
            if self.running:
                return False
            self.running = True
            self.exit = None
            self.lines = []
        threading.Thread(target=self._run, args=(bump,), daemon=True).start()
        return True

    def _run(self, bump):
        cmd = [sys.executable, str(C.ROOT / "scripts" / "build-apk.py")] + (["--bump"] if bump else [])
        env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8")
        try:
            p = subprocess.Popen(cmd, cwd=str(C.ROOT), env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                 text=True, encoding="utf-8", errors="replace", creationflags=0x08000000)
            for line in p.stdout:
                self.lines.append(line.rstrip())
            self.exit = p.wait()
        except Exception as e:  # noqa: BLE001
            self.lines.append(f"Lỗi: {e}")
            self.exit = 1
        self.running = False


BUILD = BuildJob()


def keystore_info():
    try:
        out = subprocess.run([C.JDK + r"\bin\keytool.exe", "-list", "-v", "-keystore", str(C.ROOT / "keystore" / "dino-release-key.jks"),
                              "-storepass", "DinoEgg2026!Secure"], capture_output=True, text=True, creationflags=0x08000000).stdout
        for line in out.splitlines():
            if "SHA256:" in line:
                return line.split("SHA256:")[1].strip()
    except Exception:
        pass
    return ""


KS_SHA = {"v": None}


def adb_devices():
    try:
        out = subprocess.run([C.ADB, "devices"], capture_output=True, text=True, timeout=8, creationflags=0x08000000).stdout
        return [l.split()[0] for l in out.splitlines()[1:] if l.strip().endswith("device")]
    except Exception:
        return []


def validate_levels(levels):
    errs = []
    if not isinstance(levels, list) or not levels:
        return ["Danh sách màn trống"]
    for lv in levels:
        for i, row in enumerate(lv.get("rows", [])):
            need = 11 if i % 2 == 0 else 10
            if len(row) != need or any(ch not in ".012345SG" for ch in row):
                errs.append(f"Màn {lv.get('id')}: hàng {i} sai độ dài/ký tự")
    errs += gen_levels.validate([{"id": l.get("id"), "rows": l.get("rows", [])} for l in levels if l.get("rows")])
    return errs[:20]


class Handler(SimpleHTTPRequestHandler):
    server_version = "DinoStudio/1.0"

    def log_message(self, fmt, *args):  # im lặng
        pass

    # ----- tiện ích -----
    def send_json(self, obj, code=200):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def send_bytes(self, data, ctype, code=200, extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def serve_file(self, base: Path, rel: str):
        rel = unquote(rel).lstrip("/")
        p = (base / rel).resolve()
        if rel == "" or p.is_dir():
            p = p / "index.html"
        if base.resolve() not in p.parents and p != base.resolve():
            return self.send_error(403)
        if not p.is_file():
            return self.send_error(404)
        ctype = mimetypes.guess_type(str(p))[0] or "application/octet-stream"
        if ctype.startswith("text/") or "javascript" in ctype or "json" in ctype:
            ctype += "; charset=utf-8"
        size = p.stat().st_size
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(size))
        if p.suffix == ".apk":
            self.send_header("Content-Disposition", f'attachment; filename="{p.name}"')
        self.end_headers()
        with open(p, "rb") as f:
            while True:
                chunk = f.read(1 << 16)
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except (ConnectionAbortedError, BrokenPipeError, ConnectionResetError):
                    break

    def is_local(self):
        return self.client_address[0] in ("127.0.0.1", "::1", "::ffff:127.0.0.1")

    def origin_ok(self):
        o = self.headers.get("Origin")
        if not o:
            return True
        return o in (f"http://127.0.0.1:{HTTP_PORT}", f"http://localhost:{HTTP_PORT}")

    def read_body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 5_000_000:
            return {}
        raw = self.rfile.read(n) if n else b""
        try:
            return json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            return {}

    # ----- định tuyến -----
    def do_GET(self):
        u = urlparse(self.path)
        path = u.path
        if path.startswith("/api/"):
            return self.api_get(path, parse_qs(u.query))
        if path == "/" or path == "":
            self.send_response(302); self.send_header("Location", "/studio/"); self.end_headers(); return
        if path == "/download":
            return self.download_page()
        if path.startswith("/studio"):
            return self.serve_file(UI_DIR, path[len("/studio"):])
        if path.startswith("/game"):
            return self.serve_file(C.GAME, path[len("/game"):])
        if path == "/ota/manifest.json":
            return self.serve_file(C.RELEASES, "manifest.json")
        if path == "/manifest.json" or path.startswith("/ota/") or path.startswith("/apk/"):
            return self.serve_file(C.RELEASES, path)
        self.send_error(404)

    def do_POST(self):
        u = urlparse(self.path)
        if not u.path.startswith("/api/"):
            return self.send_error(404)
        if not self.is_local() or not self.origin_ok():
            return self.send_json({"ok": False, "error": "Chỉ cho phép từ máy tính này"}, 403)
        self.api_post(u.path, self.read_body())

    # ----- API -----
    def api_get(self, path, q):
        if not self.is_local() or not self.origin_ok():
            return self.send_json({"ok": False, "error": "Chỉ cho phép từ máy tính này"}, 403)
        if path == "/api/status":
            props = C.read_props()
            if KS_SHA["v"] is None:
                KS_SHA["v"] = keystore_info()
            apks = sorted(p.name for p in C.APK_DIR.glob("*.apk")) if C.APK_DIR.exists() else []
            return self.send_json({
                "ok": True, "lanIp": lan_ip(), "port": HTTP_PORT, "udpPort": UDP_PORT,
                "otaVersion": ota_version(), "apkVersionCode": int(props["VERSION_CODE"]), "apkVersionName": props["VERSION_NAME"],
                "applicationId": "com.dinoeggshooter.game", "keystoreSha256": KS_SHA["v"],
                "manifest": C.read_json(C.MANIFEST, {}), "apks": apks, "building": BUILD.running,
            })
        if path == "/api/game-data":
            return self.send_json({
                "ok": True,
                "config": C.read_json(C.GAME / "data" / "game-config.json"),
                "levels": (C.read_json(C.GAME / "data" / "levels.json") or {}).get("levels", []),
                "version": C.read_json(C.VERSION_JSON),
            })
        if path == "/api/build-log":
            since = int((q.get("since") or ["0"])[0])
            return self.send_json({"ok": True, "lines": BUILD.lines[since:], "next": len(BUILD.lines), "running": BUILD.running, "exit": BUILD.exit})
        if path == "/api/adb-devices":
            return self.send_json({"ok": True, "devices": adb_devices()})
        self.send_json({"ok": False, "error": "Không có API này"}, 404)

    def api_post(self, path, body):
        try:
            if path == "/api/save-levels":
                levels = body.get("levels")
                errs = validate_levels(levels)
                if errs:
                    return self.send_json({"ok": False, "errors": errs}, 400)
                C.write_json(C.GAME / "data" / "levels.json", {"levels": levels})
                (C.GAME / "data" / "levels.json").write_text(json.dumps({"levels": levels}, ensure_ascii=False, indent=1), encoding="utf-8")
                return self.send_json({"ok": True, "count": len(levels)})
            if path == "/api/save-config":
                cfg = body.get("config")
                if not isinstance(cfg, dict) or "cannons" not in cfg or "powerups" not in cfg:
                    return self.send_json({"ok": False, "error": "Cấu hình không hợp lệ"}, 400)
                C.write_json(C.GAME / "data" / "game-config.json", cfg)
                return self.send_json({"ok": True})
            if path == "/api/publish-ota":
                mod = load_script("pack-ota")
                fields = mod.pack(str(body.get("notes", "")).strip(), True)
                return self.send_json({"ok": True, "manifest": C.read_json(C.MANIFEST), "fields": fields})
            if path == "/api/build-apk":
                started = BUILD.start(bool(body.get("bump", True)))
                return self.send_json({"ok": started, "error": None if started else "Đang build, vui lòng đợi"})
            if path == "/api/adb-install":
                apk = C.APK_DIR / "DinoEggShooter-latest.apk"
                if not apk.exists():
                    return self.send_json({"ok": False, "error": "Chưa có APK, hãy build trước"})
                r = subprocess.run([C.ADB, "install", "-r", str(apk)], capture_output=True, text=True, timeout=180, creationflags=0x08000000)
                return self.send_json({"ok": r.returncode == 0, "output": (r.stdout + r.stderr).strip()})
            if path == "/api/open-folder":
                which = {"apk": C.APK_DIR, "ota": C.OTA_DIR, "root": C.ROOT, "keystore": C.ROOT / "keystore"}.get(body.get("which"), C.ROOT)
                os.startfile(str(which))  # noqa: S606
                return self.send_json({"ok": True})
        except Exception as e:  # noqa: BLE001
            return self.send_json({"ok": False, "error": f"{type(e).__name__}: {e}"}, 500)
        self.send_json({"ok": False, "error": "Không có API này"}, 404)

    def download_page(self):
        props = C.read_props()
        m = C.read_json(C.MANIFEST, {}) or {}
        has_apk = (C.APK_DIR / "DinoEggShooter-latest.apk").exists()
        ip = lan_ip()
        html = f"""<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tải Bắn Trứng Khủng Long</title><style>body{{font-family:system-ui;background:#0f172a;color:#fff;padding:24px;max-width:480px;margin:auto}}
a.b{{display:block;background:#f59e0b;color:#2a1700;padding:16px;border-radius:14px;text-align:center;font-weight:700;text-decoration:none;margin:14px 0}}
code{{background:#1e293b;padding:2px 6px;border-radius:6px}}</style></head><body>
<h1>🥚 Bắn Trứng Khủng Long</h1>
<p>Phiên bản app <b>{props['VERSION_NAME']}</b> (mã {props['VERSION_CODE']}) · nội dung OTA <b>v{ota_version()}</b></p>
{'<a class="b" href="/apk/DinoEggShooter-latest.apk">⬇ Tải & cài APK mới nhất</a>' if has_apk else '<p>Chưa có APK. Hãy build trong Dino Egg Studio.</p>'}
<p>Cập nhật nóng trong game: mở <b>Cập Nhật OTA</b> rồi bấm <b>Dò máy tính qua Wi-Fi</b> hoặc nhập <code>http://{ip}:{HTTP_PORT}</code>.</p>
<p style="opacity:.7">Cài đè APK mới (cùng chữ ký) sẽ giữ nguyên xu, màn chơi và đại bác.</p></body></html>"""
        self.send_bytes(html.encode("utf-8"), "text/html; charset=utf-8")


def udp_responder():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        s.bind(("0.0.0.0", UDP_PORT))
    except OSError as e:
        print(f"[udp] không mở được cổng {UDP_PORT}: {e}", flush=True)
        return
    while True:
        try:
            data, addr = s.recvfrom(256)
            if data.startswith(b"DINO_DISCOVER"):
                msg = f"DINO_OTA_SERVER|{HTTP_PORT}|{socket.gethostname()}|{ota_version()}".encode("utf-8")
                s.sendto(msg, addr)
        except Exception:
            time.sleep(0.2)


def main():
    threading.Thread(target=udp_responder, daemon=True).start()
    srv = ThreadingHTTPServer(("0.0.0.0", HTTP_PORT), Handler)
    srv.daemon_threads = True
    print(f"Dino Egg Studio: http://127.0.0.1:{HTTP_PORT}/studio/  (LAN: http://{lan_ip()}:{HTTP_PORT})", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    C.setup_utf8()
    main()
