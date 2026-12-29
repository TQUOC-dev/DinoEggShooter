"""Launcher cửa sổ độc lập cho Dino Egg Studio (không hiện cửa sổ console đen)."""
import os
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
PORT = int(os.environ.get("DINO_PORT", "8765"))
STATUS_URL = f"http://127.0.0.1:{PORT}/api/status"
STUDIO_URL = f"http://127.0.0.1:{PORT}/studio/"
PROFILE_DIR = ROOT / ".studio-profile"


def server_up():
    try:
        with urllib.request.urlopen(STATUS_URL, timeout=0.6) as r:
            return r.status == 200
    except Exception:
        return False


def find_browser():
    candidates = [
        Path(os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")) / "Microsoft" / "Edge" / "Application" / "msedge.exe",
        Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "Microsoft" / "Edge" / "Application" / "msedge.exe",
        Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "Google" / "Chrome" / "Application" / "chrome.exe",
        Path(os.environ.get("LocalAppData", "")) / "Google" / "Chrome" / "Application" / "chrome.exe",
    ]
    for p in candidates:
        if p.is_file():
            return str(p)
    return None


def main():
    started_srv = None
    if not server_up():
        py = sys.executable
        if py.lower().endswith("python.exe"):
            pw = Path(py).with_name("pythonw.exe")
            if pw.is_file():
                py = str(pw)
        started_srv = subprocess.Popen(
            [py, str(HERE / "studio_server.py")],
            cwd=str(ROOT),
            creationflags=0x08000000,
        )
        deadline = time.time() + 6.0
        while time.time() < deadline:
            if server_up():
                break
            time.sleep(0.15)

    browser = find_browser()
    if browser:
        PROFILE_DIR.mkdir(parents=True, exist_ok=True)
        t0 = time.time()
        bp = subprocess.Popen([
            browser,
            f"--app={STUDIO_URL}",
            "--window-size=1400,880",
            f"--user-data-dir={PROFILE_DIR}",
            "--no-first-run",
            "--no-default-browser-check",
        ])
        bp.wait()
        # Nếu trình duyệt chỉ chuyển tab cho tiến trình nền rồi thoát ngay (< 3s) thì giữ server chạy;
        # còn nếu giữ cửa sổ app riêng đến khi người dùng đóng (>= 3s) thì tắt server đi kèm theo.
        if started_srv and (time.time() - t0) >= 3.0:
            started_srv.terminate()
    else:
        webbrowser.open(STUDIO_URL)


if __name__ == "__main__":
    main()
