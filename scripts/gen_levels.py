"""Sinh 20 màn chơi cho Dino Egg Shooter -> game-core/data/levels.json
Chạy: python scripts/gen_levels.py   (có xác thực: mọi trứng phải bám trần)
"""
import json, math, random, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "game-core" / "data" / "levels.json"
D, R = 36, 18


def cols(p): return 11 if p == 0 else 10
def cellx(p, c): return c * D + R if p == 0 else c * D + D


def neighbors(rows, r, c):
    p = r % 2
    out = []
    if c > 0: out.append((r, c - 1))
    if c < cols(p) - 1: out.append((r, c + 1))
    x = cellx(p, c)
    for dr in (-1, 1):
        rr = r + dr
        if rr < 0 or rr >= len(rows): continue
        q = rr % 2
        for dx in (-R, R):
            cc = round((x + dx - cellx(q, 0)) / D)
            if 0 <= cc < cols(q): out.append((rr, cc))
    return out


def anchored(grid):
    seen, q = set(), []
    for c, v in enumerate(grid[0]):
        if v != '.': seen.add((0, c)); q.append((0, c))
    while q:
        r, c = q.pop()
        for n in neighbors(grid, r, c):
            if n not in seen and grid[n[0]][n[1]] != '.':
                seen.add(n); q.append(n)
    return seen


# Mặt nạ hình dạng: f(r, nrows, x) với x chuẩn hóa 0..1
def m_rect(r, n, x): return True
def m_tri(r, n, x): return abs(x - 0.5) <= 0.5 - r * 0.5 / max(n, 1) + 0.04
def m_diamond(r, n, x):
    mid = (n - 1) / 2
    half = 0.5 - abs(r - mid) * 0.38 / max(mid, 1)
    return abs(x - 0.5) <= half + 0.02
def m_pillars(r, n, x): return r < 2 or (x % (1 / 3)) < 0.22
def m_jaw(r, n, x): return r < 2 or (int(x * 11) % 2 == 0 and r < n - 1) or (r == n - 1 and int(x * 11) % 2 == 0 and r % 2 == 0)
def m_crater(r, n, x): return r < 2 or x < 0.30 + r * 0.01 or x > 0.70 - r * 0.01
def m_fortress(r, n, x): return r < 3 or x < 0.2 or x > 0.8 or (0.4 < x < 0.6)
def m_boss(r, n, x):
    if r < 2: return True
    if r < n - 2: return 0.12 < x < 0.88
    return 0.28 < x < 0.72 and (int(x * 11) % 2 == 0)
def m_zig(r, n, x): return r < 2 or ((x * 6 + r * 0.5) % 1.0) < 0.62
def m_wave(r, n, x): return r < 2 or abs(math.sin(x * math.pi * 3 + r * 0.6)) > 0.18

# (tên, mask, số màu, số hàng)
LEVELS = [
    ("Bình Minh Rừng Xanh", m_rect, 3, 4),
    ("Suối Trứng Nhỏ", m_tri, 3, 5),
    ("Bãi Cỏ Raptor", m_rect, 3, 5),
    ("Kho Báu Hang Động", m_diamond, 4, 6),
    ("Đầm Lầy Stego", m_wave, 4, 6),
    ("Đồi Sừng Ba Cạnh", m_tri, 4, 7),
    ("Thung Lũng Vàng", m_zig, 4, 7),
    ("Cầu Đá Hóa Thạch", m_rect, 5, 7),
    ("Vách Đá Ptero", m_pillars, 5, 8),
    ("Hồ Plesio", m_wave, 5, 8),
    ("Rừng Dương Xỉ Cổ", m_diamond, 5, 8),
    ("Hai Tháp Cổ", m_pillars, 5, 9),
    ("Miệng Núi Lửa", m_crater, 5, 9),
    ("Hàm T-Rex", m_jaw, 6, 9),
    ("Mê Cung Xương Rồng", m_zig, 6, 9),
    ("Pháo Đài Pha Lê", m_fortress, 6, 10),
    ("Tổ Chim Khổng Lồ", m_diamond, 6, 10),
    ("Thác Dung Nham", m_crater, 6, 10),
    ("Lăng Mộ Hóa Thạch", m_fortress, 6, 10),
    ("Chúa Tể Khủng Long", m_boss, 6, 10),
]


def build(idx, spec, rng):
    name, mask, ncol, nrows = spec
    lvl = idx + 1
    grid = []
    for r in range(nrows):
        p = r % 2
        row = []
        for c in range(cols(p)):
            x = cellx(p, c) / 396
            row.append('X' if (r == 0 or mask(r, nrows, x)) else '.')
        grid.append(row)
    # tô màu theo cụm
    for r in range(nrows):
        for c in range(len(grid[r])):
            if grid[r][c] == '.': continue
            left = grid[r][c - 1] if c > 0 and grid[r][c - 1] not in '.X' else None
            up = None
            if r > 0:
                nb = [n for n in neighbors(grid, r, c) if n[0] == r - 1 and grid[n[0]][n[1]] not in '.X']
                if nb: up = grid[nb[0][0]][nb[0][1]]
            t = rng.random()
            if left and t < 0.45: col = left
            elif up and t < 0.75: col = up
            else: col = str(rng.randrange(ncol))
            grid[r][c] = col
    # đá hóa thạch (từ màn 8): rải trên hàng 2-3, vẫn bám trần
    if lvl >= 8:
        for r in (2, 3):
            if r < nrows:
                for c in range(len(grid[r])):
                    if grid[r][c] != '.' and rng.random() < 0.16 + 0.01 * (lvl - 8): grid[r][c] = 'S'
    # trứng vàng (từ màn 4)
    if lvl >= 4:
        cand = [(r, c) for r in range(2, nrows) for c in range(len(grid[r])) if grid[r][c] not in '.S']
        for (r, c) in rng.sample(cand, min(len(cand), 2 + lvl // 5)):
            grid[r][c] = 'G'
    seen = anchored(grid)
    for r in range(nrows):
        for c in range(len(grid[r])):
            if grid[r][c] != '.' and (r, c) not in seen: grid[r][c] = '.'
    rows = [''.join(row) for row in grid]
    colored = sum(1 for row in rows for ch in row if ch in '012345')
    slack = max(5, 12 - lvl // 2)
    shots = math.ceil(colored / (2.3 + lvl * 0.03)) + slack
    drop = 5 if lvl <= 4 else (4 if lvl <= 10 else 3)
    return {
        "id": lvl, "name": name, "shotsLimit": shots, "dropEveryShots": drop,
        "baseRewardCoins": 20 + lvl * 4,
        "starScores": [colored * 5, colored * 12, colored * 20],
        "rows": rows,
    }


def validate(levels):
    errs = []
    for lv in levels:
        grid = [list(r) for r in lv["rows"]]
        for i, row in enumerate(lv["rows"]):
            if len(row) != cols(i % 2): errs.append(f"L{lv['id']} row{i} len {len(row)}")
        seen = anchored(grid)
        for r in range(len(grid)):
            for c in range(len(grid[r])):
                if grid[r][c] != '.' and (r, c) not in seen: errs.append(f"L{lv['id']} floating {r},{c}")
    return errs


def main():
    rng = random.Random(20261229)
    levels = [build(i, s, rng) for i, s in enumerate(LEVELS)]
    errs = validate(levels)
    if errs:
        print("INVALID:", errs[:10]); sys.exit(1)
    OUT.write_text(json.dumps({"levels": levels}, ensure_ascii=False, indent=1), encoding="utf-8")
    for lv in levels:
        n = sum(ch in '012345' for r in lv['rows'] for ch in r)
        print(f"L{lv['id']:2d} {lv['name']:<22} colored={n:3d} shots={lv['shotsLimit']:2d} rows={len(lv['rows'])}")
    print("OK ->", OUT)


if __name__ == "__main__":
    main()
