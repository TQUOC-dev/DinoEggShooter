r"""Kiểm thử toàn trình hệ thống Dino Egg Shooter (Keystore, Dữ liệu, APK v1 & v2, OTA HTTP/SHA-256/UDP).
Chạy: python D:\DinoEggShooter\scripts\verify_all.py
"""
import hashlib
import json
import os
import re
import socket
import subprocess
import sys
import time
import urllib.request
import zipfile
from io import BytesIO
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import common as C  # noqa: E402
import gen_levels  # noqa: E402


def assert_true(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print(f"PASS: {msg}")


def apksigner_sha256(apk_path: Path):
    r = subprocess.run(
        ["cmd", "/c", C.APKSIGNER, "verify", "--verbose", "--print-certs", str(apk_path)],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    if r.returncode != 0:
        raise AssertionError(f"apksigner thất bại cho {apk_path.name}: {r.stdout}\n{r.stderr}")
    m = re.search(r"Signer #1 certificate SHA-256 digest:\s*([0-9a-fA-F]+)", r.stdout)
    assert_true(m is not None, f"Đã đọc chứng chỉ SHA-256 của {apk_path.name} ({apk_path.stat().st_size // 1024} KB)")
    assert_true("Verified using v2 scheme (APK Signature Scheme v2): true" in r.stdout, f"{apk_path.name} xác thực APK Signature Scheme v2")
    assert_true(apk_path.stat().st_size < 5 * 1024 * 1024, f"{apk_path.name} dung lượng nhẹ (< 5 MB)")
    return m.group(1).lower()


def main():
    C.setup_utf8()

    # 1. .antigravityignore & Keystore
    ign = ROOT / ".antigravityignore"
    assert_true(ign.is_file(), ".antigravityignore tồn tại")
    ign_txt = ign.read_text(encoding="utf-8")
    for pat in (".gradle/", "build/", "releases/apk/", "releases/ota/"):
        assert_true(pat in ign_txt, f".antigravityignore chứa '{pat}'")

    ks_file = ROOT / "keystore" / "dino-release-key.jks"
    assert_true(ks_file.is_file(), "File keystore cố định tồn tại")
    kr = subprocess.run(
        [C.JDK + r"\bin\keytool.exe", "-list", "-v", "-keystore", str(ks_file), "-storepass", "DinoEgg2026!Secure"],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    assert_true(kr.returncode == 0 and "dino_egg_key" in kr.stdout, "keytool xác minh alias dino_egg_key")

    # 2. Dữ liệu màn chơi & cấu hình shop/đại bác
    cfg = C.read_json(C.GAME / "data" / "game-config.json")
    assert_true({p["id"] for p in cfg["powerups"]} == {"bomb", "rainbow", "laser", "freeze"}, "Đủ 4 power-ups trong game-config.json")
    assert_true([c["id"] for c in cfg["cannons"]] == ["wooden", "bone", "magma", "emerald", "tesla", "frostfang", "obsidian", "inferno", "plasma", "dragonlord"], "Đủ 10 đại bác trong game-config.json")

    levels = C.read_json(C.GAME / "data" / "levels.json")["levels"]
    assert_true(len(levels) >= 20, f"Có >= 20 màn chơi ({len(levels)})")
    errs = gen_levels.validate(levels)
    assert_true(len(errs) == 0, f"Tất cả màn chơi hợp lệ và 0 trứng lơ lửng")

    # 3. APK v1 & v2 cùng chữ ký cố định
    b1 = C.APK_DIR / "DinoEggShooter-v1.0.0-b1.apk"
    b2 = C.APK_DIR / "DinoEggShooter-v1.0.1-b2.apk"
    latest = C.APK_DIR / "DinoEggShooter-latest.apk"
    assert_true(b1.is_file() and b2.is_file() and latest.is_file(), "Tồn tại đủ APK b1, b2 và latest")
    sha1 = apksigner_sha256(b1)
    sha2 = apksigner_sha256(b2)
    assert_true(sha1 == sha2, f"APK b1 và b2 dùng CÙNG 1 chứng chỉ SHA-256 ({sha1})")

    # 4. End-to-end PC Studio HTTP + OTA Publish + SHA-256 + UDP Discovery
    ver_before = int(C.read_json(C.VERSION_JSON)["otaVersion"])
    env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8")
    srv = subprocess.Popen(
        [sys.executable, str(ROOT / "pc-studio" / "studio_server.py")],
        cwd=str(ROOT), env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, encoding="utf-8", errors="replace",
    )
    try:
        base = "http://127.0.0.1:8765"
        ready = False
        for _ in range(30):
            try:
                with urllib.request.urlopen(f"{base}/api/status", timeout=0.5) as r:
                    if r.status == 200:
                        ready = True
                        break
            except Exception:
                time.sleep(0.2)
        assert_true(ready, "studio_server.py khởi động và phản hồi /api/status")

        for ep in ("/studio/index.html", "/game/index.html", "/download", "/api/game-data"):
            with urllib.request.urlopen(base + ep, timeout=3) as r:
                assert_true(r.status == 200, f"GET {ep} -> 200 OK")

        req = urllib.request.Request(
            f"{base}/api/publish-ota",
            data=json.dumps({"notes": "Bản cập nhật OTA kiểm thử tự động"}).encode("utf-8"),
            headers={"Content-Type": "application/json", "Origin": base},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=10) as r:
            pub = json.loads(r.read().decode("utf-8"))
        assert_true(pub["ok"] and pub["fields"]["otaVersion"] == ver_before + 1, f"OTA tăng từ {ver_before} lên {ver_before + 1}")

        with urllib.request.urlopen(f"{base}/ota/manifest.json", timeout=3) as r:
            man_ota = json.loads(r.read().decode("utf-8"))
        with urllib.request.urlopen(f"{base}/manifest.json", timeout=3) as r:
            man_root = json.loads(r.read().decode("utf-8"))
        assert_true(man_ota == man_root and man_ota["otaVersion"] == ver_before + 1, "Manifest /ota/manifest.json & /manifest.json khớp nhau")

        zip_url = f"{base}/{man_ota['otaZip'].lstrip('/')}"
        with urllib.request.urlopen(zip_url, timeout=5) as r:
            zbytes = r.read()
        zsha = hashlib.sha256(zbytes).hexdigest()
        assert_true(zsha == man_ota["otaSha256"], f"Tải {man_ota['otaZip']} khớp SHA-256 ({zsha})")

        with zipfile.ZipFile(BytesIO(zbytes)) as zf:
            names = zf.namelist()
            assert_true(all("\\" not in n for n in names), "Tất cả file trong gói OTA dùng dấu '/' chuẩn")
            for req_file in ("index.html", "js/main.js", "data/levels.json", "data/game-config.json", "data/version.json"):
                assert_true(req_file in names, f"Gói OTA chứa {req_file}")

        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(3.0)
        try:
            sock.sendto(b"DINO_DISCOVER", ("127.0.0.1", 8766))
            data, _ = sock.recvfrom(256)
            resp = data.decode("utf-8")
            assert_true(resp.startswith(f"DINO_OTA_SERVER|8765|") and resp.endswith(f"|{ver_before + 1}"), f"UDP Discovery :8766 phản hồi '{resp}'")
        finally:
            sock.close()
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except subprocess.TimeoutExpired:
            srv.kill()

    print("\nALL VERIFICATIONS PASSED!")


if __name__ == "__main__":
    main()
