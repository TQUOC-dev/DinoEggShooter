"""Đóng gói bản cập nhật OTA: tăng otaVersion, nén game-core, tính SHA-256, cập nhật releases/manifest.json.
Dùng: python scripts/pack-ota.py --notes "Sửa màn 5" [--no-increment]
"""
import argparse
import zipfile
from common import (GAME, OTA_DIR, VERSION_JSON, APK_DIR, VERSION_PROPS, game_files, read_json, write_json,
                    sha256_file, update_manifest, now_iso, log, setup_utf8, read_props)


def pack(notes="", increment=True):
    ver = read_json(VERSION_JSON, {}) or {}
    v = int(ver.get("otaVersion", 100))
    if increment:
        v += 1
    ver.update({"otaVersion": v, "versionLabel": f"1.0.0-ota.{v}", "updatedAt": now_iso()})
    if notes:
        ver["notes"] = notes
    write_json(VERSION_JSON, ver)

    OTA_DIR.mkdir(parents=True, exist_ok=True)
    zpath = OTA_DIR / f"ota-v{v}.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for ap, rel in game_files():
            zi = zipfile.ZipInfo(rel, date_time=(2026, 1, 1, 0, 0, 0))  # rel luôn dùng dấu "/"
            zi.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(zi, ap.read_bytes())
    sha = sha256_file(zpath)
    size = zpath.stat().st_size
    fields = dict(otaVersion=v, otaZip=f"ota/{zpath.name}", otaSha256=sha, otaSize=size,
                  notes=ver.get("notes", ""), publishedAt=now_iso())
    props = read_props(VERSION_PROPS)
    fields.setdefault("apkVersionCode", int(props.get("VERSION_CODE", 1)))
    fields.setdefault("apkVersionName", props.get("VERSION_NAME", "1.0.0"))
    latest = APK_DIR / "DinoEggShooter-latest.apk"
    old = read_json(__import__("common").MANIFEST, {}) or {}
    if latest.exists():
        fields.update(apk="apk/DinoEggShooter-latest.apk", apkSha256=sha256_file(latest), apkSize=latest.stat().st_size,
                      apkVersionCode=old.get("apkVersionCode", fields["apkVersionCode"]),
                      apkVersionName=old.get("apkVersionName", fields["apkVersionName"]))
    update_manifest(**fields)
    log(f"[pack-ota] otaVersion={v} size={size} bytes sha256={sha}")
    return fields


if __name__ == "__main__":
    setup_utf8()
    ap = argparse.ArgumentParser()
    ap.add_argument("--notes", default="")
    ap.add_argument("--no-increment", action="store_true")
    a = ap.parse_args()
    pack(a.notes, not a.no_increment)
