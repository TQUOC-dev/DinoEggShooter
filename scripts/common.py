"""Tiện ích dùng chung cho các script của Dino Egg Shooter."""
import hashlib
import json
import os
import re
import shutil
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "game-core"
ANDROID = ROOT / "android-app"
ASSETS_GAME = ANDROID / "app" / "src" / "main" / "assets" / "game"
RELEASES = ROOT / "releases"
OTA_DIR = RELEASES / "ota"
APK_DIR = RELEASES / "apk"
MANIFEST = RELEASES / "manifest.json"
VERSION_JSON = GAME / "data" / "version.json"
VERSION_PROPS = ANDROID / "version.properties"

JDK = r"D:\dev\jdk-21"
SDK = r"D:\dev\Android\Sdk"
APKSIGNER = SDK + r"\build-tools\36.0.0\apksigner.bat"
ADB = SDK + r"\platform-tools\adb.exe"
EXCLUDE_DIRS = {"tests", "__pycache__", ".git"}


def now_iso():
    return datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds")


def read_json(p, default=None):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except Exception:
        return default


def write_json(p, obj):
    Path(p).parent.mkdir(parents=True, exist_ok=True)
    Path(p).write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def sha256_file(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def game_files():
    """Danh sách (đường dẫn tuyệt đối, đường dẫn tương đối dạng POSIX) của game-core, bỏ qua thư mục test."""
    out = []
    for dp, dn, fn in os.walk(GAME):
        dn[:] = sorted(d for d in dn if d not in EXCLUDE_DIRS)
        for f in sorted(fn):
            if f.endswith(".pyc"):
                continue
            ap = Path(dp) / f
            out.append((ap, ap.relative_to(GAME).as_posix()))
    return out


def read_props(p=VERSION_PROPS):
    d = {}
    for line in Path(p).read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.split("=", 1)
            d[k.strip()] = v.strip()
    return d


def write_props(d, p=VERSION_PROPS):
    Path(p).write_text("".join(f"{k}={v}\n" for k, v in d.items()), encoding="utf-8")


def update_manifest(**fields):
    m = read_json(MANIFEST, {}) or {}
    m.update(fields)
    m["updatedAt"] = now_iso()
    write_json(MANIFEST, m)
    return m


def log(*a):
    print(*a, flush=True)


def setup_utf8():
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8")
        except Exception:
            pass
