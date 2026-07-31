"""Recover the scattered decoration of Kenney's promo farm as sprite placements.

Greedy matching pursuit: start from a bare grass canvas, repeatedly stamp the
(tile, position) that removes the most squared error from the promo art, stop
when no stamp pays for itself.  Structures that gen_map.py places by hand (the
barn, troughs, livestock, the farmer) are dropped from the result; the meadow
flowers, which have no tilesheet entry, are found by colour instead.

Writes tools/decor.json as [[tileId, x, y], ...] in 16px-tile pixel space,
where tileId -1 means "meadow flower" from extras.png.
"""
from PIL import Image
import numpy as np, json, os

HERE = os.path.dirname(os.path.abspath(__file__))
SHEET = os.path.join(HERE, "..", "assets", "Tilemap", "tilemap_packed.png")
PROMO = os.path.join(HERE, "promo_native.png")
OUT = os.path.join(HERE, "decor.json")

T = np.asarray(Image.open(PROMO).convert("RGB")).astype(np.float64)
NH, NW, _ = T.shape
S = 16
GRASS = np.array([132, 198, 105.0])

# Kenney's own watermark and logo sit on top of the art; exclude them, along
# with the mirrored fade along the very bottom edge.
Wt = np.ones((NH, NW))
Wt[258:, :] = 0
Wt[228:256, 12:292] = 0
Wt[222:256, 388:465] = 0

sheet = Image.open(SHEET).convert("RGBA")
tiles, masks = [], []
for i in range(132):
    c, r = i % 12, i // 12
    t = np.asarray(sheet.crop((c*S, r*S, c*S+S, r*S+S))).astype(np.float64)
    tiles.append(t[:, :, :3]); masks.append((t[:, :, 3] >= 128).astype(np.float64))
tiles, masks = np.array(tiles), np.array(masks)

rf = lambda x: np.fft.rfft2(x, s=(NH, NW))
cr = lambda fi, fk: np.fft.irfft2(fi * fk, s=(NH, NW))[S-1:, S-1:]

Fm = [rf(masks[i][::-1, ::-1]) for i in range(132)]
Ftm = [[rf((tiles[i][:, :, ch] * masks[i])[::-1, ::-1]) for ch in range(3)] for i in range(132)]
Ft2m = [rf((masks[i] * (tiles[i] ** 2).sum(axis=2))[::-1, ::-1]) for i in range(132)]
FTW = [rf(T[:, :, ch] * Wt) for ch in range(3)]
FT2W, FW = rf((T ** 2).sum(axis=2) * Wt), rf(Wt)

# sum over the sprite's opaque pixels of (promo - sprite)^2 — fixed per tile
static = []
for i in range(132):
    s = cr(FT2W, Fm[i])
    for ch in range(3):
        s -= 2 * cr(FTW[ch], Ftm[i][ch])
    static.append(s + cr(FW, Ft2m[i]))
static = np.array(static)

canvas = np.zeros_like(T); canvas[:, :] = GRASS
placed = []
for _ in range(900):
    D = ((T - canvas) ** 2).sum(axis=2) * Wt
    FD = rf(D)
    best = None
    for i in range(132):
        g = cr(FD, Fm[i]) - static[i]
        k = int(np.argmax(g))
        if best is None or g.flat[k] > best[0]:
            y, x = divmod(k, g.shape[1])
            best = (g.flat[k], i, x, y)
    gain, i, x, y = best
    if gain < 200:
        break
    m = masks[i].astype(bool)
    canvas[y:y+S, x:x+S][m] = tiles[i][m]
    placed.append((i, int(x), int(y), float(gain)))

# Keep only free-standing scenery.  Everything else — barn panels, soil strips,
# crops, livestock, troughs, the farmer — is authored explicitly in gen_map.py.
SCENERY = {3, 15, 27, 39,       # conifers and bushes
           2, 14, 26, 38,       # fallen logs / dead trees
           77, 89,              # stones
           78, 79, 80, 83}      # berry bush, stump, grass tuft, sunflower
out, seen = [], set()
for t, x, y, g in placed:
    if t not in SCENERY or g < 15000:
        continue
    key = (t, round(x / 3), round(y / 3))
    if key in seen:
        continue
    seen.add(key)
    out.append([t, x, y])

# meadow flowers: unique gold, not present anywhere in the tilesheet
gold = (np.abs(T - np.array([253, 190, 83.0])).sum(axis=2) < 12) & (Wt > 0)
ys, xs = np.nonzero(gold)
taken = []
for y, x in zip(ys, xs):
    if any(abs(x - a) < 7 and abs(y - b) < 7 for a, b in taken):
        continue
    taken.append((x, y))
    out.append([-1, int(x) - 4, int(y) - 4])

with open(OUT, "w") as f:
    json.dump(out, f)
print("wrote", OUT, len(out), "sprites;", len(taken), "flowers")
