"""Build APK release đã ký bằng keystore cố định.
Dùng: python scripts/build-apk.py [--bump]
  --bump : tăng VERSION_CODE (+1) và patch của VERSION_NAME trước khi build (bản cài đè không mất dữ liệu).
"""
import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path
from common import (ANDROID, APK_DIR, JDK, SDK, APKSIGNER, VERSION_PROPS, MANIFEST, read_props, write_props,
                    sha256_file, update_manifest, log, setup_utf8, read_json)
import importlib.util

spec = importlib.util.spec_from_file_location("sync_assets", Path(__file__).with_name("sync-assets.py"))
sync_assets = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync_assets)


def build(bump=False):
    props = read_props()
    if bump:
        props["VERSION_CODE"] = str(int(props["VERSION_CODE"]) + 1)
        a, b, c = (props["VERSION_NAME"].split(".") + ["0", "0", "0"])[:3]
        props["VERSION_NAME"] = f"{a}.{b}.{int(c) + 1}"
        write_props(props)
    code, name = props["VERSION_CODE"], props["VERSION_NAME"]
    log(f"[build-apk] versionCode={code} versionName={name}")
    sync_assets.sync()

    env = dict(os.environ, JAVA_HOME=JDK, ANDROID_HOME=SDK, ANDROID_SDK_ROOT=SDK)
    env["PATH"] = JDK + r"\bin;" + env.get("PATH", "")
    cmd = ["cmd", "/c", "gradlew.bat", "assembleRelease", "--no-daemon", "--console=plain"]
    p = subprocess.Popen(cmd, cwd=ANDROID, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         text=True, encoding="utf-8", errors="replace")
    for line in p.stdout:
        log(line.rstrip())
    if p.wait() != 0:
        log("[build-apk] BUILD THẤT BẠI")
        return 1
    src = ANDROID / "app" / "build" / "outputs" / "apk" / "release" / "app-release.apk"
    if not src.exists():
        log("[build-apk] Không thấy app-release.apk")
        return 1
    APK_DIR.mkdir(parents=True, exist_ok=True)
    dst = APK_DIR / f"DinoEggShooter-v{name}-b{code}.apk"
    shutil.copyfile(src, dst)
    latest = APK_DIR / "DinoEggShooter-latest.apk"
    shutil.copyfile(src, latest)
    v = subprocess.run(["cmd", "/c", APKSIGNER, "verify", "--verbose", "--print-certs", str(dst)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    log(v.stdout.strip())
    if v.returncode != 0:
        log("[build-apk] XÁC MINH CHỮ KÝ THẤT BẠI: " + v.stderr)
        return 1
    update_manifest(apkVersionCode=int(code), apkVersionName=name, apk="apk/DinoEggShooter-latest.apk",
                    apkSha256=sha256_file(latest), apkSize=latest.stat().st_size)
    log(f"[build-apk] XONG -> {dst} ({dst.stat().st_size // 1024} KB)")
    return 0


if __name__ == "__main__":
    setup_utf8()
    ap = argparse.ArgumentParser()
    ap.add_argument("--bump", action="store_true")
    sys.exit(build(ap.parse_args().bump))
