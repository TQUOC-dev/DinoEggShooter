"""Đồng bộ game-core -> android-app/app/src/main/assets/game (bỏ thư mục tests)."""
import shutil
from common import GAME, ASSETS_GAME, game_files, log, setup_utf8


def sync():
    if ASSETS_GAME.exists():
        shutil.rmtree(ASSETS_GAME)
    n = 0
    for ap, rel in game_files():
        dst = ASSETS_GAME / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ap, dst)
        n += 1
    log(f"[sync-assets] Đã chép {n} file từ game-core vào assets/game")
    return n


if __name__ == "__main__":
    setup_utf8()
    sync()
